import type pg from "pg";
import { mapOrganicAccount, organicHash } from "./store.js";
import {
  organicPlan,
  ORGANIC_REGISTER_COVERAGE,
} from "../../shared/organic/rules.js";
import type { OrganicView } from "../../shared/organic/types.js";
import { organicWindow } from "./jobs.js";
export interface OrganicQuery {
  account?: string;
  from?: string;
  to?: string;
  kind?: string;
  type?: string;
  author?: string;
  format?: string;
  hook?: string;
  sound?: string;
  theme?: string;
  week?: string;
  offset?: string;
  limit?: string;
  post?: string;
}
export function organicQuote(
  account: Record<string, any>,
  env: Record<string, string | undefined>,
  identity = false,
  maxPosts = 100,
  maxSteps = Math.max(10, 3 + (account.hashtags || []).length),
) {
  const plan = organicPlan(
    env,
    identity ? 1 : 3 + (account.hashtags || []).length,
    maxPosts,
    maxSteps,account.platform,
  );
  return plan
    ? {
        plan,
        hash: organicHash({
          id: account.id,
          name: account.name,
          domain: account.domain,
          revision: account.revision,
          handle: account.handle,
          hashtags: account.hashtags,
          identity,
          plan,
        }),
      }
    : null;
}
export async function readOrganic(
  pool: pg.Pool,
  workspace: string,
  q: OrganicQuery = {},
  env: Record<string, string | undefined> = process.env,
  now = new Date(),
): Promise<OrganicView> {
  const rows = (
    await pool.query(
      `SELECT a.*,(SELECT count(*) FROM organic_post_brands b WHERE b.account_id=a.id AND b.account_revision=a.revision)::integer posts,(SELECT jsonb_build_object('status',j.status,'kind',j.kind,'error',j.error,'posts',j.posts_saved,'at',j.started_at) FROM organic_jobs j WHERE j.account_id=a.id AND j.revision=a.revision ORDER BY j.started_at DESC,j.id DESC LIMIT 1) latest_run FROM organic_accounts a WHERE a.workspace_id=$1 AND a.deleted_at IS NULL ORDER BY a.brand_key,a.id`,
      [workspace],
    )
  ).rows;
  const account =
      rows.find((a) => a.id === q.account) ||
      rows.find((a) => a.brand_key === workspace&&a.handle&&a.posts>0) ||
      rows.find((a) => a.brand_key === workspace) ||
      rows[0],
    window = organicWindow(now),
    from = q.from || window.from,
    to = q.to || window.to;
  const valid = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const offset = Number(q.offset || 0),
    limit = Number(q.limit || 24);
  if (
    !valid(from) ||
    !valid(to) ||
    from > to ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 1e7 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 48
  )
    throw new Error("Choose valid post dates and a page of up to 48 posts.");
  const empty: OrganicView = {
    accounts: rows.map(mapOrganicAccount),
    selected: q.account === "all" ? "all" : account?.id || null,
    configured: Boolean(env.APIFY_TOKEN?.trim() && (organicPlan(env, 2)||organicPlan(env,2,100,10,"Instagram"))),
    quote: account ? organicQuote(account, env, !account.handle) : null,
    posts: [],
    total: 0,
    offset,
    limit,
    summary: {
      posts: 0,
      views: null,
      viewSample: 0,
      engagement: null,
      engagementSample: 0,
      frequency: 0,
      lastCheck: account?.last_successful_check
        ? new Date(account.last_successful_check).toISOString()
        : null,
    },
    groups: [],
    creators: [],
    trends: [],
    runs: [],
    from,
    to,
    coverage: ORGANIC_REGISTER_COVERAGE,
    sample: false,
  };
  if (!account) return empty;
  const values: unknown[] = [
      workspace,
      q.account === "all" ? "all" : account.id,
      from,
      to,
      account.revision,
    ],
    conditions = [
      "p.workspace_id=$1",
      "($2='all' OR b.account_id=$2)",
      "($2='all' OR b.account_revision=$5)",
      "p.published_at >= ($3::date::timestamp AT TIME ZONE 'Europe/London')",
      "p.published_at < (($4::date+1)::timestamp AT TIME ZONE 'Europe/London')",
    ];
  for (const [key, column, allowed] of [
    ["kind", "b.kind", ["brand", "creator"]],
    [
      "type",
      "CASE WHEN b.promotional THEN 'promotional' ELSE b.disclosure END",
      ["paid", "gifted", "affiliate", "earned", "promotional"],
    ],
    ["format", "p.format", ["video", "static_image", "carousel"]],
  ] as const) {
    const value = q[key];
    if (value && value !== "all") {
      if (!allowed.includes(value as never))
        throw new Error("Choose a valid post filter.");
      values.push(value);
      conditions.push(`${column}=$${values.length}`);
    }
  }
  for (const [key, column] of [
    ["author", "p.author"],
    ["post", "p.post_id"],
    ["hook", "p.analysis->>'hook'"],
    ["sound", "p.data#>>'{sound,name}'"],
  ] as const) {
    if (q[key]) {
      if (q[key]!.length > 200)
        throw new Error("Choose a shorter post filter.");
      values.push(q[key]);
      conditions.push(`${column}=$${values.length}`);
    }
  }
  if (q.theme) {
    values.push(q.theme.slice(0, 200));
    conditions.push(
      `EXISTS(SELECT 1 FROM organic_topics t WHERE t.workspace_id=p.workspace_id AND t.platform=p.platform AND t.post_id=p.post_id AND t.theme=$${values.length})`,
    );
  }
  if (q.week) {
    if (!valid(q.week)) throw new Error("Choose a valid week.");
    values.push(q.week);
    conditions.push(
      `date_trunc('week',p.published_at AT TIME ZONE 'Europe/London')::date=$${values.length}::date`,
    );
  }
  // A post may mention several tracked brands. Workspace totals still count it once.
  // OFFSET 0 keeps the unique post lookup ahead of date filtering. On a fresh
  // backfill without statistics, PostgreSQL otherwise rescans a date index for
  // each reference. It never needs to decompress all captions for a count.
  const scope = `FROM (
    SELECT ${q.account === "all" ? "DISTINCT ON(pb.platform,pb.post_id)" : ""} pb.*,a.brand_key,a.name brand_name FROM organic_post_brands pb
    JOIN organic_accounts a ON a.id=pb.account_id AND a.revision=pb.account_revision AND a.deleted_at IS NULL
    WHERE pb.workspace_id=$1 AND ($2='all' OR pb.account_id=$2)
    ${q.account === "all" ? "ORDER BY pb.platform,pb.post_id,a.brand_key,pb.account_id" : ""}
  ) b JOIN LATERAL (SELECT * FROM organic_posts p WHERE p.platform=b.platform AND p.post_id=b.post_id OFFSET 0) p ON p.workspace_id=b.workspace_id WHERE ${conditions.join(" AND ")}`;
  const eligible =
    "p.views>0 AND p.likes IS NOT NULL AND p.comments IS NOT NULL AND (p.platform='Instagram' OR p.shares IS NOT NULL)";
  const summary = (
    await pool.query(
      `SELECT count(*)::integer posts,sum(p.views)::float8 views,count(p.views)::integer view_sample,count(*) FILTER(WHERE ${eligible})::integer rate_sample,CASE WHEN count(DISTINCT p.platform)>1 THEN NULL ELSE 100*sum(p.likes+p.comments+CASE WHEN p.platform='Instagram' THEN 0 ELSE p.shares END) FILTER(WHERE ${eligible})::numeric/nullif(sum(p.views) FILTER(WHERE ${eligible}),0) END AS rate ${scope}`,
      values,
    )
  ).rows[0];
  const posts = (
    await pool.query(
      `SELECT p.data,p.media,p.media_status,p.analysis,b.account_id,b.brand_key,b.brand_name,b.kind,b.disclosure,b.disclosure_flags,b.promotional,b.matched_by ${scope} ORDER BY p.views DESC NULLS LAST,p.published_at DESC,p.post_id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    )
  ).rows.map((r) => {
    const asset = (role: string) => r.media.find((m: any) => m.role === role),
      poster = asset("poster") || asset("image"),
      video = asset("video"),
      url = (asset: any) =>
        asset
          ? `/api/organic/media/${encodeURIComponent(workspace)}/${encodeURIComponent(r.data.id)}/${asset.ref.artifactId}?platform=${r.data.platform}`
          : null;
    return {
      ...r.data,
      accountId: r.account_id,
      brandKey: r.brand_key,
      brandName: r.brand_name,
      disclosure: r.disclosure,
      disclosureFlags: r.disclosure_flags,
      promotional: r.promotional,
      kind: r.kind,
      matchedBy: r.matched_by,
      mediaStatus: r.media_status,
      thumbnail: url(poster),
      video: url(video),
      hook: r.analysis?.hook || null,
      analysis: r.analysis,
    };
  });
  // Saved creative profiles (Estimated) fill the breakdowns that a per-post analysis has not.
  const profile = (path: string) =>
    `(SELECT cp.data#>>'{factors,${path}}' FROM creative_profiles cp WHERE cp.workspace_id=p.workspace_id AND cp.entity_kind='organic_post' AND cp.entity_id=p.post_id ORDER BY cp.created_at DESC LIMIT 1)`;
  const groupColumns = [
    ["Brand", "b.brand_name||CASE WHEN b.kind='creator' THEN ' creators' ELSE '' END"],
    ["Format", "p.format"],
    ["Hook", `COALESCE(p.analysis->>'hook',${profile("hookType,value")})`],
    ["Angle", `COALESCE(p.analysis->>'angle',${profile("angle,value")})`],
    ["Audience", `COALESCE(${profile("primaryPersona,value,other")},${profile("primaryPersona,value,choice")})`],
    ["Story", `COALESCE(${profile("storyStructure,value,other")},${profile("storyStructure,value,choice")})`],
    ["Sound", "p.data#>>'{sound,name}'"],
    [
      "Disclosure",
      "CASE WHEN b.promotional THEN 'promotional' ELSE b.disclosure END",
    ],
  ];
  const groups = [];
  for (const [dimension, column] of groupColumns) {
    const list = (
      await pool.query(
        `SELECT ${column} AS name,count(*)::integer posts,sum(p.views)::float8 views,CASE WHEN count(DISTINCT p.platform)>1 THEN NULL ELSE 100*sum(p.likes+p.comments+CASE WHEN p.platform='Instagram' THEN 0 ELSE p.shares END) FILTER(WHERE ${eligible})::numeric/nullif(sum(p.views) FILTER(WHERE ${eligible}),0) END rate,count(*) FILTER(WHERE ${eligible})::integer sample ${scope} AND ${column} IS NOT NULL GROUP BY ${column} ORDER BY count(*) DESC,${column} LIMIT 20`,
        values,
      )
    ).rows;
    groups.push(
      ...list.map((r) => ({
        dimension,
        name: r.name,
        posts: r.posts,
        views: r.views,
        engagement: r.rate === null ? null : Number(r.rate),
        sample: r.sample,
      })),
    );
  }
  const creators = (
    await pool.query(
      `SELECT p.author AS handle,b.disclosure AS type,count(*)::integer posts,sum(p.views)::float8 views,min(p.published_at) first,max(p.published_at) last ${scope} AND b.kind='creator' GROUP BY p.author,b.disclosure ORDER BY count(*) DESC,p.author,b.disclosure LIMIT 100`,
      values,
    )
  ).rows.map((r) => ({
    ...r,
    first: new Date(r.first).toISOString(),
    last: new Date(r.last).toISOString(),
  }));
  const trends = (
    await pool.query(
      `SELECT t.theme,CASE WHEN bool_or(t.basis='Modelled') THEN 'Modelled' ELSE 'Observed' END basis,date_trunc('week',p.published_at AT TIME ZONE 'Europe/London')::date::text week,count(DISTINCT p.author)::integer accounts,count(DISTINCT p.post_id)::integer posts,sum(p.views)::float8 views FROM organic_posts p JOIN organic_topics t ON t.workspace_id=p.workspace_id AND t.platform=p.platform AND t.post_id=p.post_id WHERE p.workspace_id=$1 AND p.published_at >= ($2::date::timestamp AT TIME ZONE 'Europe/London') AND p.published_at < (($3::date+1)::timestamp AT TIME ZONE 'Europe/London') AND EXISTS(SELECT 1 FROM organic_post_brands b JOIN organic_accounts a ON a.id=b.account_id WHERE b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id AND b.kind='creator' AND a.deleted_at IS NULL AND b.account_revision=a.revision) GROUP BY t.theme,date_trunc('week',p.published_at AT TIME ZONE 'Europe/London') ORDER BY week DESC,accounts DESC,t.theme LIMIT 100`,
      [workspace, from, to],
    )
  ).rows;
  const runs = (
    await pool.query(
      `SELECT j.id,CASE WHEN j.stop_requested AND j.status IN ('queued','running','starting') THEN 'stopping' ELSE j.status END status,j.kind,j.posts_saved,j.started_at,j.error,COALESCE(sum(l.cost_gbp) FILTER(WHERE l.status='reserved'),0)::float8 held,sum(l.cost_gbp) FILTER(WHERE l.status='settled')::float8 cost,COALESCE(jsonb_agg(jsonb_build_object('id',r.actor_run_id,'status',r.status,'found',r.found)) FILTER(WHERE r.reservation_id IS NOT NULL),'[]') provider_runs FROM organic_jobs j LEFT JOIN creator_provider_runs r ON r.organic_job_id=j.id LEFT JOIN cost_ledger l ON l.id=r.reservation_id WHERE j.account_id=$1 GROUP BY j.id ORDER BY j.started_at DESC,j.id LIMIT 20`,
      [account.id],
    )
  ).rows.map((r) => ({
    id: r.id,
    accountId: account.id,
    status: r.status,
    kind: r.kind,
    posts: r.posts_saved,
    startedAt: new Date(r.started_at).toISOString(),
    error: r.error,
    held: r.held,
    cost: r.cost,
    providerRuns: r.provider_runs,
  }));
  return {
    ...empty,
    posts,
    total: summary.posts,
    groups,
    creators,
    trends,
    runs,
    summary: {
      posts: summary.posts,
      views: summary.views,
      viewSample: summary.view_sample,
      engagement: summary.rate === null ? null : Number(summary.rate),
      engagementSample: summary.rate_sample,
      frequency:
        (summary.posts /
          (Math.floor((Date.parse(to) - Date.parse(from)) / 86400000) + 1)) *
        7,
      lastCheck: empty.summary.lastCheck,
    },
  };
}
