import { randomUUID } from "node:crypto";
import type pg from "pg";
import { PROFILE_VERSION } from "../../shared/profiling/schema.js";
import { INDEX_ROWS_SQL } from "../infrastructure/creative-pages.js";
import { mediaBrokerConfig } from "../ad-media/api.js";
import { assertProxySupport } from "../connectors/http.js";
import {
  brokerAcknowledgement,
  type WorkerObserver,
} from "../infrastructure/worker-diagnostics.js";
import { workerClaimGate } from "../infrastructure/worker-recovery.js";
/** Worker-only metadata selection. No raw payloads or full creative projection enters Node. */
export async function enqueueProfiles(
  pool: Pick<pg.Pool, "query">,
  workspace: string,
  keys: string[],
  brandName: string,
  now = new Date(),
) {
  const values = [
    workspace,
    null,
    now,
    keys,
    new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10),
    now.toISOString().slice(0, 10),
    brandName,
  ];
  // $2 is reserved by the shared read relation; bind it explicitly to retain SQL types.
  await pool.query(
    `${INDEX_ROWS_SQL}, ranked_profiles AS(SELECT *,row_number() OVER(PARTITION BY brand_key,platform ORDER BY (data#>>'{workingScore,score}')::float8 DESC NULLS LAST,uk_reach DESC NULLS LAST,days DESC NULLS LAST,ad_id) profile_rank FROM indexed WHERE public AND NOT owned), eligible_profiles AS(SELECT * FROM ranked_profiles WHERE profile_rank<=50 OR data#>>'{workingScore,label}' IN ('Proven winner','Rising')) INSERT INTO creative_profile_jobs(workspace_id,entity_kind,entity_id,brand_key,platform,native_id,schema_version) SELECT $1,'ad',ad_id,brand_key,platform,native_id,'${PROFILE_VERSION}' FROM eligible_profiles WHERE $2::text IS NULL ON CONFLICT(workspace_id,entity_kind,entity_id,platform,schema_version) DO UPDATE SET requested_at=now(),status=CASE WHEN creative_profile_jobs.status='complete' OR creative_profile_jobs.status='waiting_media' THEN 'queued' ELSE creative_profile_jobs.status END,available_at=CASE WHEN creative_profile_jobs.status IN ('complete','waiting_media') THEN now() ELSE creative_profile_jobs.available_at END`,
    values,
  );
  await pool.query(
    `WITH ranked AS(SELECT p.post_id,p.platform,a.brand_key,row_number() OVER(PARTITION BY a.id,b.kind ORDER BY p.views DESC NULLS LAST,p.post_id) rank FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id JOIN organic_accounts a ON a.id=b.account_id AND a.revision=b.account_revision WHERE p.workspace_id=$1 AND a.brand_key=ANY($2::text[]) AND a.enabled AND a.deleted_at IS NULL AND p.published_at>=$3::timestamptz-interval '90 days') INSERT INTO creative_profile_jobs(workspace_id,entity_kind,entity_id,brand_key,platform,native_id,schema_version) SELECT DISTINCT $1,'organic_post',post_id,brand_key,platform,post_id,$4 FROM ranked WHERE rank<=20 ON CONFLICT(workspace_id,entity_kind,entity_id,platform,schema_version) DO UPDATE SET requested_at=now(),status=CASE WHEN creative_profile_jobs.status IN ('complete','waiting_media') THEN 'queued' ELSE creative_profile_jobs.status END,available_at=CASE WHEN creative_profile_jobs.status IN ('complete','waiting_media') THEN now() ELSE creative_profile_jobs.available_at END`,
    [workspace, keys, now, PROFILE_VERSION],
  );
}
export async function workProfilesOnce(
  pool: pg.Pool,
  options: WorkerObserver & {
    env?: Record<string, string | undefined>;
    fetch?: typeof fetch;
  } = {},
) {
  const env = options.env || process.env,
    config = mediaBrokerConfig(env);
  if (!config) return false;
  const owner = randomUUID(),
    j = (
      await pool.query(
        `UPDATE creative_profile_jobs SET lease_owner=$1,lease_until=now()+interval '10 minutes' WHERE id=(SELECT j.id FROM creative_profile_jobs j WHERE j.status IN ('queued','running','starting') AND available_at<=now() AND (lease_until IS NULL OR lease_until<now()) AND ${workerClaimGate("profiling", "j.id")} ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
        [owner],
      )
    ).rows[0];
  if (!j) return false;
  options.onClaim?.({
    id: j.id,
    owner,
    workspaceId: j.workspace_id,
    status: j.status,
  });
  try {
    assertProxySupport(Boolean(options.fetch), env);
    const response = await (options.fetch || fetch)(
      `${config.origin}/api/profiles/step/${j.id}/${owner}`,
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(540000),
        headers: { "X-Exter-Ad-Media-Token": config.token },
      },
    );
    await brokerAcknowledgement(response);
    return true;
  } finally {
    await pool.query(
      "UPDATE creative_profile_jobs SET lease_owner=NULL,lease_until=NULL WHERE id=$1 AND lease_owner=$2",
      [j.id, owner],
    );
  }
}
