import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import type {
  OrganicAccount,
  OrganicPost,
} from "../../shared/organic/types.js";
import { referencesBrand, disclosure } from "../../shared/organic/rules.js";
export const organicHash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export async function saveOrganicPost(
  pool: pg.Pool,
  a: Record<string, any>,
  post: OrganicPost,
  source: { dataset?: string; offset?: number; label?: string } = {},
) {
  const matched = referencesBrand(post, {
    name: a.name,
    handle: a.handle,
    hashtags: a.hashtags || [],
  });
  if (!matched.length) return false;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT id FROM organic_accounts WHERE id=$1 FOR UPDATE",
      [a.id],
    );
    const current = (
      await client.query(
        "SELECT revision,deleted_at FROM organic_accounts WHERE id=$1",
        [a.id],
      )
    ).rows[0];
    if (!current || current.deleted_at || a.revision !== current.revision) {
      await client.query("ROLLBACK");
      return false;
    }
    if (
      (
        await client.query(
          "SELECT 1 FROM organic_suppression WHERE workspace_id=$1 AND platform=$2 AND ((kind='post' AND value=$3) OR (kind='author' AND value=$4) OR (kind='account' AND value=$5))",
          [a.workspace_id, post.platform, post.id, post.author, a.id],
        )
      ).rowCount
    ) {
      await client.query("ROLLBACK");
      return false;
    }
    const prior = (
      await client.query(
        "SELECT * FROM organic_posts WHERE workspace_id=$1 AND platform=$2 AND post_id=$3 FOR UPDATE",
        [a.workspace_id, post.platform, post.id],
      )
    ).rows[0];
    // The official register has no metrics/caption. It cannot erase a public scrape.
    if (source.label && prior) {
      post = {
        ...prior.data,
        brandNames: [
          ...new Set([...(prior.data.brandNames || []), ...post.brandNames]),
        ],
        observedAt: post.observedAt,
        publishedLabel: source.label,
      };
    }
    if (!post.format && prior?.format) post = { ...post, format: prior.format };
    const stable = { ...post, observedAt: undefined },
      hash = organicHash(stable);
    await client.query(
      `INSERT INTO organic_posts(workspace_id,platform,post_id,author,published_at,url,data,content_hash,views,likes,comments,shares,saves,format,dataset_id,dataset_offset)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
   ON CONFLICT(workspace_id,platform,post_id) DO UPDATE SET author=excluded.author,published_at=excluded.published_at,url=excluded.url,data=excluded.data,content_hash=excluded.content_hash,views=excluded.views,likes=excluded.likes,comments=excluded.comments,shares=excluded.shares,saves=excluded.saves,format=COALESCE(excluded.format,organic_posts.format),last_confirmed_at=now(),dataset_id=COALESCE(excluded.dataset_id,organic_posts.dataset_id),dataset_offset=COALESCE(excluded.dataset_offset,organic_posts.dataset_offset)`,
      [
        a.workspace_id,
        post.platform,
        post.id,
        post.author,
        post.publishedAt,
        post.url,
        JSON.stringify(post),
        hash,
        post.views,
        post.likes,
        post.comments,
        post.shares,
        post.saves,
        post.format,
        source.dataset ?? null,
        source.offset ?? null,
      ],
    );
    // Keep replayable public inputs even when analysis is waiting for its budget.
    await client.query(
      "UPDATE organic_posts SET analysis_inputs=$4 WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
      [
        a.workspace_id,
        post.platform,
        post.id,
        JSON.stringify({
          version: "organic-input-v1",
          post,
          brand: { key: a.brand_key, name: a.name, domain: a.domain },
          media: prior?.media || [],
          mediaHash: prior?.media_hash || null,
        }),
      ],
    );
    if (prior?.content_hash === hash)
      await client.query(
        "UPDATE organic_observations SET last_confirmed_at=$4 WHERE id=(SELECT id FROM organic_observations WHERE workspace_id=$1 AND platform=$2 AND post_id=$3 ORDER BY observed_at DESC,id DESC LIMIT 1)",
        [a.workspace_id, post.platform, post.id, post.observedAt],
      );
    else
      await client.query(
        "INSERT INTO organic_observations(workspace_id,platform,post_id,data,content_hash,observed_at,last_confirmed_at) VALUES($1,$2,$3,$4,$5,$6,$6)",
        [
          a.workspace_id,
          post.platform,
          post.id,
          JSON.stringify(post),
          hash,
          post.observedAt,
        ],
      );
    const label =
      source.label ||
      post.publishedLabel ||
      (
        await client.query(
          "SELECT official_label FROM organic_post_brands WHERE account_id=$1 AND platform=$2 AND post_id=$3",
          [a.id, post.platform, post.id],
        )
      ).rows[0]?.official_label;
    const d = disclosure(post.caption, label || null, post.author === a.handle),
      type = d.type === "earned" ? post.disclosure : d.type,
      flags = [...new Set([...post.disclosureFlags, ...d.flags])];
    await client.query(
      `INSERT INTO organic_post_brands(account_id,workspace_id,platform,post_id,kind,matched_by,disclosure,disclosure_flags,promotional,official_label,account_revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
   ON CONFLICT(account_id,platform,post_id) DO UPDATE SET account_revision=excluded.account_revision,kind=excluded.kind,matched_by=excluded.matched_by,disclosure=excluded.disclosure,disclosure_flags=excluded.disclosure_flags,promotional=excluded.promotional,official_label=COALESCE(excluded.official_label,organic_post_brands.official_label)`,
      [
        a.id,
        a.workspace_id,
        post.platform,
        post.id,
        post.author === a.handle ? "brand" : "creator",
        JSON.stringify(matched),
        type,
        JSON.stringify(flags),
        d.promotional,
        label || null,
        a.revision,
      ],
    );
    const hashtags = post.hashtags.filter(
      (tag) =>
        !(a.hashtags || []).includes(tag) &&
        ![
          "ad",
          "gifted",
          "sponsored",
          "affiliate",
          "fyp",
          "foryou",
          "foryoupage",
          "viral",
          "trending",
          "tiktok",
        ].includes(tag),
    );
    for (const tag of hashtags.slice(0, 10))
      await client.query(
        "INSERT INTO organic_topics(workspace_id,platform,post_id,theme,basis) VALUES($1,$2,$3,$4,'Observed') ON CONFLICT DO NOTHING",
        [a.workspace_id, post.platform, post.id, tag],
      );
    await client.query("COMMIT");
    return true;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
export async function ensureOrganicAccounts(
  pool: pg.Pool,
  workspace: string,
  targets: { key: string; name: string; domain: string }[],
  platforms: ("TikTok"|"Instagram")[]=["TikTok"],
) {
  for (const t of targets) for(const platform of platforms)
    await pool.query(
      `INSERT INTO organic_accounts(id,workspace_id,brand_key,name,domain,platform) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace_id,brand_key,platform) DO UPDATE SET name=excluded.name,domain=excluded.domain,
 revision=organic_accounts.revision+CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN 1 ELSE 0 END,
 enabled=CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN false ELSE organic_accounts.enabled END,
 approved_plan=CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN NULL ELSE organic_accounts.approved_plan END,
 handle=CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN NULL ELSE organic_accounts.handle END,
 confirmed_by=CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN NULL ELSE organic_accounts.confirmed_by END,
 last_successful_check=CASE WHEN organic_accounts.domain<>excluded.domain OR organic_accounts.name<>excluded.name THEN NULL ELSE organic_accounts.last_successful_check END`,
      [randomUUID(), workspace, t.key, t.name, t.domain,platform],
    );
}
export function mapOrganicAccount(a: Record<string, any>): OrganicAccount {
  return {
    id: a.id,
    brandKey: a.brand_key,
    name: a.name,
    domain: a.domain,
    platform: a.platform,
    handle: a.handle,
    status: a.status,
    confirmedBy: a.confirmed_by,
    enabled: a.enabled,
    candidates: a.candidates,
    hashtags: a.hashtags,
    lastCheck: a.last_successful_check
      ? new Date(a.last_successful_check).toISOString()
      : null,
    posts: Number(a.posts || 0),
    error: a.error,
    revision: a.revision,
    plan: a.approved_plan,
    latestRun: a.latest_run || null,
  };
}
export async function refreshOrganicSignals(pool: pg.Pool, workspace: string) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "organic-signals:" + workspace,
    ]);
    // Material matches are scoped by account brand, platform and retained format.
    await c.query(
      `INSERT INTO organic_ad_links(account_id,workspace_id,brand_key,platform,post_id,ad_id,basis)
 SELECT DISTINCT a.id,a.workspace_id,a.brand_key,p.platform,p.post_id,m.native_id,'same_media'
 FROM organic_accounts a JOIN organic_post_brands b ON b.account_id=a.id AND b.account_revision=a.revision JOIN organic_posts p ON p.workspace_id=b.workspace_id AND p.platform=b.platform AND p.post_id=b.post_id
 JOIN ad_media_creatives m ON m.workspace_id=a.workspace_id AND m.brand_key=a.brand_key AND m.platform=p.platform AND CASE WHEN m.format='image' THEN 'static_image' ELSE m.format END=p.format
 WHERE a.workspace_id=$1 AND a.deleted_at IS NULL AND a.handle IS NOT NULL AND p.media_hash IS NOT NULL
 AND CASE WHEN p.format='carousel' THEN
   (SELECT jsonb_agg(x->'ref'->>'sha256' ORDER BY (x->>'index')::integer) FROM jsonb_array_elements(m.assets)x WHERE x->>'role'='image')=
   (SELECT jsonb_agg(x->'ref'->>'sha256' ORDER BY (x->>'index')::integer) FROM jsonb_array_elements(p.media)x WHERE x->>'role'='image')
 ELSE EXISTS(SELECT 1 FROM jsonb_array_elements(m.assets)x WHERE x->'ref'->>'sha256'=p.media_hash OR x->>'role'='video' AND EXISTS(SELECT 1 FROM jsonb_array_elements(p.media)y WHERE y->>'role'='video' AND y->>'sourceSha256' IS NOT NULL AND y->>'sourceSha256'=x->>'sourceSha256')) END ON CONFLICT DO NOTHING`,
      [workspace],
    );
    await c.query("DELETE FROM organic_ad_signals WHERE workspace_id=$1", [
      workspace,
    ]);
    await c.query(
      `WITH eligible AS MATERIALIZED (
 SELECT a.id account_id,a.brand_key,p.*,b.kind,(p.likes+p.comments+p.shares)::numeric/nullif(p.views,0) rate
 FROM organic_accounts a JOIN organic_post_brands b ON b.account_id=a.id AND b.account_revision=a.revision JOIN organic_posts p ON p.workspace_id=b.workspace_id AND p.platform=b.platform AND p.post_id=b.post_id
 WHERE a.workspace_id=$1 AND a.deleted_at IS NULL AND p.published_at>=now()-interval '90 days' AND p.published_at<=now() AND b.disclosure='earned' AND NOT b.promotional AND p.views>0 AND p.likes IS NOT NULL AND p.comments IS NOT NULL AND p.shares IS NOT NULL AND p.format IS NOT NULL
 ), baselines AS (SELECT account_id,format,percentile_cont(.5) WITHIN GROUP(ORDER BY rate) median,count(*) sample FROM eligible WHERE kind='brand' GROUP BY account_id,format HAVING count(*)>=10), matched AS (
 SELECT e.account_id,e.brand_key,e.platform,l.ad_id,e.post_id,e.url,l.basis,e.rate,b.median,b.sample FROM eligible e JOIN baselines b ON b.account_id=e.account_id AND b.format=e.format AND b.median>0
 JOIN organic_ad_links l ON l.account_id=e.account_id AND l.platform=e.platform AND l.post_id=e.post_id
 JOIN web_creative_index i ON i.workspace_id=$1 AND i.brand_key=e.brand_key AND i.platform=e.platform AND i.native_id=l.ad_id AND i.data->>'adFormat'=e.format
 WHERE jsonb_array_length(COALESCE(e.analysis->'categories','[]'::jsonb))=0 OR COALESCE(i.data->'productCategories','[]'::jsonb)?|ARRAY(SELECT jsonb_array_elements_text(e.analysis->'categories'))
 ) INSERT INTO organic_ad_signals(workspace_id,brand_key,platform,ad_id,value,baseline,baseline_sample,post_ids,evidence)
 SELECT $1,brand_key,platform,ad_id,percentile_cont(.5) WITHIN GROUP(ORDER BY rate)/max(median),max(median),max(sample),jsonb_agg(DISTINCT post_id),jsonb_agg(DISTINCT jsonb_build_object('id',post_id,'url',url,'account',account_id,'basis',basis)) FROM matched GROUP BY brand_key,platform,ad_id`,
      [workspace],
    );
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
