import type pg from "pg";
import { refreshOrganicSignals } from "./store.js";
export async function forgetOrganic(
  pool: pg.Pool,
  workspace: string,
  kind: "post" | "author" | "account",
  value: string,
  platform: "TikTok"|"Instagram"="TikTok",
) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(
      "SELECT id FROM organic_accounts WHERE workspace_id=$1 FOR UPDATE",
      [workspace],
    );
    await c.query(
      "INSERT INTO organic_suppression(workspace_id,platform,kind,value) VALUES($1,$4,$2,$3) ON CONFLICT DO NOTHING",
      [workspace, kind, value,platform],
    );
    if(kind==='author'&&platform==='TikTok')await c.query('DELETE FROM creator_commerce_observations WHERE workspace_id=$1 AND handle=$2',[workspace,value]);
    const posts = (
      await c.query(
        `SELECT DISTINCT p.post_id,b.account_id FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE p.workspace_id=$1 AND p.platform=$3 AND ${kind === "post" ? "p.post_id=$2" : kind === "author" ? "p.author=$2" : "b.account_id=$2"}`,
        [workspace, value,platform],
      )
    ).rows;
    if (kind === "account") {
      await c.query(
        "UPDATE organic_accounts SET enabled=false,deleted_at=now(),approved_plan=NULL,handle=NULL,candidates='[]',revision=revision+1 WHERE id=$1 AND workspace_id=$2",
        [value, workspace],
      );
      await c.query("DELETE FROM organic_post_brands WHERE account_id=$1", [
        value,
      ]);
      await c.query("DELETE FROM organic_ad_links WHERE account_id=$1", [
        value,
      ]);
    }
    await c.query(
      `DELETE FROM organic_posts p WHERE p.workspace_id=$1 AND p.platform=$3 AND ${kind === "post" ? "p.post_id=$2" : kind === "author" ? "p.author=$2" : "p.post_id=ANY($2::text[]) AND NOT EXISTS(SELECT 1 FROM organic_post_brands b WHERE b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id)"}`,
      [workspace, kind === "account" ? posts.map((p) => p.post_id) : value,platform],
    );
    const removed=(await c.query("DELETE FROM decision_items d WHERE d.workspace_id=$1 AND d.kind='organic_post' AND d.platform=$2 AND NOT EXISTS(SELECT 1 FROM organic_posts p WHERE p.workspace_id=d.workspace_id AND p.platform=d.platform AND p.post_id=d.entity_id) RETURNING input_hash,territory_key,entity_id",[workspace,platform])).rows;
    if(removed.length){const hashes=removed.map(r=>r.input_hash),ids=removed.map(r=>r.entity_id);await c.query("DELETE FROM decision_territories WHERE workspace_id=$1 AND key=ANY($2::text[])",[workspace,removed.map(r=>r.territory_key).filter(Boolean)]);
      await c.query("UPDATE decision_batches b SET items=(SELECT COALESCE(jsonb_agg(CASE WHEN b.kind<>'profiles' OR x->>'key'=ANY($2::text[]) OR COALESCE(x->'sourceIds','[]'::jsonb)?|$3::text[] THEN jsonb_build_object('key',x->>'key','forgotten',true) ELSE x END),'[]') FROM jsonb_array_elements(b.items)x) WHERE b.workspace_id=$1",[workspace,hashes,ids]);
      await c.query("DELETE FROM decision_profile_inputs i WHERE i.workspace_id=$1 AND i.hash=ANY($2::text[]) AND NOT EXISTS(SELECT 1 FROM decision_items d WHERE d.workspace_id=i.workspace_id AND d.input_hash=i.hash)",[workspace,hashes]);
    }
    const forgotten=(await c.query("DELETE FROM creative_profile_jobs j WHERE j.workspace_id=$1 AND j.entity_kind='organic_post' AND NOT EXISTS(SELECT 1 FROM organic_posts p WHERE p.workspace_id=j.workspace_id AND p.post_id=j.entity_id AND p.platform=j.platform) RETURNING id,input_hash",[workspace])).rows;
    await c.query("DELETE FROM creative_profiles j WHERE j.workspace_id=$1 AND j.entity_kind='organic_post' AND NOT EXISTS(SELECT 1 FROM organic_posts p WHERE p.workspace_id=j.workspace_id AND p.post_id=j.entity_id AND p.platform=j.data#>>'{entity,platform}')",[workspace]);
    for(const row of posts)row.profile_ids=forgotten.map(j=>`profile:${j.id}:${j.input_hash}`);
    // A leased paid run may finish, but its writes must see suppression before import.
    await c.query(
      "UPDATE organic_jobs SET stop_requested=true WHERE workspace_id=$1 AND status IN ('queued','running','starting','paused','uncertain') AND ($2::text IS NULL OR account_id=$2)",
      [workspace, kind === "account" ? value : null],
    );
    await c.query("COMMIT");
    await refreshOrganicSignals(pool, workspace);
    return posts;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
