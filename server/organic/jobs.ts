import { retainOrganicMedia } from "./media.js";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { ApifyCreatorProvider } from "../creators/apify.js";
import { CreatorProviderError } from "../creators/types.js";
import type { CreatorActorRun } from "../creators/run-store.js";
import type { OrganicPlan, OrganicPost } from "../../shared/organic/types.js";
import {
  normaliseOrganicPost,normalisePlatformPost,
  profileCandidate,
  organicPlan,
  ORGANIC_VERSION,
  organicUrl,
} from "../../shared/organic/rules.js";
import {
  TikTokCommercialConnector,
  TikTokCommercialError,
  tiktokCommercialStatus,
} from "../connectors/tiktok-commercial.js";
import { tikTokSlot } from "../tiktok/jobs.js";
import { metaScheduleDay } from "../infrastructure/jobs.js";
import { reserveCost } from "../infrastructure/budget.js";
import { workerClaimGate } from "../infrastructure/worker-recovery.js";
import {
  brokerAcknowledgement,
  type WorkerObserver,
} from "../infrastructure/worker-diagnostics.js";
import { mediaBrokerConfig } from "../ad-media/api.js";
import { saveOrganicPost, refreshOrganicSignals } from "./store.js";
import { AdMediaStorage } from "../ad-media/storage.js";
export const organicWindow = (now = new Date(), days = 90) => {
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() - 1);
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - days + 1);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
};
export function organicLookups(
  account: Record<string, any>,
  from: string,
  to: string,
  maxPosts: number,
) {
  if(account.platform==="Instagram")return [
    {mode:"profile",input:{directUrls:[`https://www.instagram.com/${account.handle}/`],resultsType:"posts",resultsLimit:maxPosts,onlyPostsNewerThan:from}},
    {mode:"mentions",input:{directUrls:[`https://www.instagram.com/${account.handle}/tagged/`],resultsType:"posts",resultsLimit:maxPosts,onlyPostsNewerThan:from}},
    ...(account.hashtags||[]).slice(0,8).map((tag:string)=>({mode:"hashtag",input:{directUrls:[`https://www.instagram.com/explore/tags/${tag}/`],resultsType:"posts",resultsLimit:maxPosts,onlyPostsNewerThan:from}}))
  ];
  return [
    { mode: "profile", input: { profiles: [account.handle] } },
    {
      mode: "mentions",
      input: { searchQueries: [`@${account.handle}`, account.name] },
    },
    ...(account.hashtags || [])
      .slice(0, 8)
      .map((tag: string) => ({ mode: "hashtag", input: { hashtags: [tag] } })),
  ].map((row) => ({
    ...row,
    input: {
      ...row.input,
      resultsPerPage: maxPosts,
      profileScrapeSections: ["videos"],
      profileSorting: "latest",
      excludePinnedPosts: false,
      oldestPostDateUnified: from,
      newestPostDate: to,
      shouldDownloadVideos: false,
      shouldDownloadCovers: false,
      shouldDownloadSlideshowImages: false,
      shouldDownloadAvatars: false,
      shouldDownloadMusicCovers: false,
      downloadSubtitlesOptions: "NEVER_DOWNLOAD_SUBTITLES",
      aiVideoDescription: false,
      aiVideoSummary: false,
    },
  }));
}
export async function enqueueOrganic(
  pool: pg.Pool,
  accountId: string,
  kind = "collect",
  options: {
    day?: string;
    now?: Date;
    identityPaid?: boolean;
    plan?: OrganicPlan;
    expectedRevision?: number;
  } = {},
) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const a = (
      await c.query(
        "SELECT * FROM organic_accounts WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
        [accountId],
      )
    ).rows[0];
    if (!a || !["TikTok","Instagram"].includes(a.platform))
      throw new Error("Choose a saved public account.");
    if (
      options.expectedRevision !== undefined &&
      a.revision !== options.expectedRevision
    )
      throw new Error("This account changed. Review its cost again.");
    if (kind === "collect" && (!a.enabled || !a.handle || !a.approved_plan))
      throw new Error("Confirm an account and approve its cost first.");
    if (options.day) {
      const prior = (
        await c.query(
          "SELECT job_id FROM organic_schedule_slots WHERE account_id=$1 AND day=$2",
          [a.id, options.day],
        )
      ).rows[0];
      if (prior) {
        await c.query("COMMIT");
        return prior.job_id;
      }
    }
    const active = (
      await c.query(
        "SELECT id FROM organic_jobs WHERE account_id=$1 AND revision=$2 AND kind=$3 AND COALESCE((config->>'identityPaid')::boolean,false)=$4 AND status IN ('queued','running','starting','uncertain','paused') ORDER BY started_at LIMIT 1",
        [a.id, a.revision, kind, Boolean(options.identityPaid)],
      )
    ).rows[0];
    if (active) {
      await c.query("COMMIT");
      return active.id;
    }
    const id = randomUUID(),
      now = options.now || new Date(),
      window = organicWindow(
        now,
        kind === "collect" && a.last_successful_check ? 7 : 90,
      ),
      plan = options.plan || a.approved_plan,
      config = {
        ...window,
        plan,
        version: ORGANIC_VERSION,
        identityPaid: Boolean(options.identityPaid),
        missingUrls:
          kind === "collect"
            ? (
                await c.query(
                  "SELECT p.url FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$2 AND p.media_status<>'ready' AND p.published_at>=now()-interval '90 days' ORDER BY p.published_at DESC LIMIT 50",
                  [a.id, a.revision],
                )
              ).rows.map((r) => r.url)
            : [],
      };
    await c.query(
      "INSERT INTO organic_jobs(id,account_id,workspace_id,revision,kind,config) VALUES($1,$2,$3,$4,$5,$6)",
      [id, a.id, a.workspace_id, a.revision, kind, JSON.stringify(config)],
    );
    if (options.day)
      await c.query("INSERT INTO organic_schedule_slots VALUES($1,$2,$3)", [
        a.id,
        options.day,
        id,
      ]);
    await c.query("COMMIT");
    return id;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function scheduleOrganic(
  pool: pg.Pool,
  env: Record<string, string | undefined> = process.env,
  now = new Date(),
) {
  if (!env.APIFY_TOKEN?.trim() || !organicPlan(env, 2)&&!organicPlan(env,2,100,10,"Instagram")) return;
  const day = metaScheduleDay(now);
  if (!day) return;
  const accounts = (
    await pool.query(
      "SELECT id FROM organic_accounts WHERE platform IN ('TikTok','Instagram') AND enabled AND handle IS NOT NULL AND approved_plan IS NOT NULL AND deleted_at IS NULL ORDER BY id",
    )
  ).rows;
  for (const a of accounts)
    await enqueueOrganic(pool, a.id, "collect", { day, now });
}
export async function workOrganicOnce(
  pool: pg.Pool,
  options: WorkerObserver & {
    env?: Record<string, string | undefined>;
    fetch?: typeof fetch;
  } = {},
) {
  const env = options.env || process.env,
    broker = mediaBrokerConfig(env);
  if (!broker) return false;
  const owner = randomUUID(),
    job = (
      await pool.query(
        `UPDATE organic_jobs SET lease_owner=$1,lease_until=now()+interval '6 minutes',status='running' WHERE id=(SELECT j.id FROM organic_jobs j WHERE j.status IN ('queued','running') AND j.available_at<=now() AND (j.lease_until IS NULL OR j.lease_until<=now()) AND ${workerClaimGate("organic", "j.id")} ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
        [owner],
      )
    ).rows[0];
  if (!job) return false;
  options.onClaim?.({
    id: job.id,
    owner,
    workspaceId: job.workspace_id,
    status: "queued",
  });
  try {
    const r = await (options.fetch || fetch)(
      `${broker.origin}/api/organic/step/${job.id}/${owner}`,
      {
        method: "POST",
        headers: { "X-Exter-Ad-Media-Token": broker.token },
        redirect: "error",
        signal: AbortSignal.timeout(240000),
      },
    );
    return await brokerAcknowledgement(r);
  } finally {
    await pool.query(
      "UPDATE organic_jobs SET lease_owner=NULL,lease_until=NULL WHERE id=$1 AND lease_owner=$2",
      [job.id, owner],
    );
  }
}
export interface OrganicStepOptions {
  env?: Record<string, string | undefined>;
  now?: () => Date;
  provider?: ApifyCreatorProvider;
  connector?: TikTokCommercialConnector;
  storage?: AdMediaStorage;
  discover?: (account: any) => Promise<any[]>;
  analyse?: (account: any, post: any) => Promise<boolean>;
}
/** One bounded source or retained-media checkpoint; reads never dispatch this path. */
export async function stepOrganic(
  pool: pg.Pool,
  id: string,
  owner: string,
  options: OrganicStepOptions = {},
) {
  const c = await pool.connect();
  let locked = false;
  try {
    locked = (
      await c.query("SELECT pg_try_advisory_lock(hashtext($1)) locked", [
        "organic:" + id,
      ])
    ).rows[0].locked;
    if (!locked) return false;
    const j = (
      await c.query(
        "SELECT j.*,row_to_json(a) account FROM organic_jobs j JOIN organic_accounts a ON a.id=j.account_id WHERE j.id=$1 AND j.lease_owner=$2 AND j.lease_until>now()",
        [id, owner],
      )
    ).rows[0];
    if (!j) return false;
    const a = j.account,
      state = j.state || {},
      env = options.env || process.env,
      now = options.now?.() || new Date();
    const save = async (
      status = "queued",
      error: string | null = null,
      delay = 0,
    ) =>
      c.query(
        "UPDATE organic_jobs SET status=$3,state=$4,error=$5,available_at=now()+($6*interval '1 millisecond'),finished_at=CASE WHEN $3 IN ('complete','cancelled') THEN now() END WHERE id=$1 AND lease_owner=$2 AND lease_until>now()",
        [id, owner, status, JSON.stringify(state), error, delay],
      );
    const provider =
      options.provider ||
      new ApifyCreatorProvider({
        env,
        pool,
        maxPolls: 1,
        pollIntervalMs: 5000,
      });
    if (a.deleted_at || a.revision !== j.revision || !["TikTok","Instagram"].includes(a.platform)) {
      const stopped = await provider.stopOrganic({
        workspaceId: a.workspace_id,
        organicJobId: id,
        phase: "organic",
        step: state.step || 0,
      });
      await save(
        stopped === "uncertain"
          ? "uncertain"
          : stopped === "pending"
            ? "queued"
            : "cancelled",
        stopped === "uncertain"
          ? "The earlier paid start needs its run ID for reconciliation."
          : stopped === "pending"
            ? "Waiting for the provider to confirm Stop and its charge."
            : null,
        15000,
      );
      return true;
    }
    if (j.kind === "discover" && !j.config.identityPaid) {
      const candidates = ((await options.discover?.(a)) || []).map(r=>({...r,domainMatch:r.domainMatch&&(a.brand_key===a.workspace_id||String(r.handle).replace(/[^a-z0-9]/gi,'').toLowerCase()===String(a.name).replace(/[^a-z0-9]/gi,'').toLowerCase())})),
        confirmed = candidates.find((r) => r.domainMatch === true);
      await c.query(
        "UPDATE organic_accounts SET candidates=$2,handle=CASE WHEN confirmed_by='manual' AND handle IS NOT NULL THEN handle ELSE COALESCE($3,handle) END,confirmed_by=CASE WHEN confirmed_by='manual' AND handle IS NOT NULL THEN confirmed_by WHEN $3::text IS NOT NULL THEN 'domain' ELSE confirmed_by END,status=$4,error=NULL WHERE id=$1 AND revision=$5",
        [
          a.id,
          JSON.stringify(candidates.slice(0, 3)),
          confirmed?.handle || null,
          confirmed ? "confirmed" : "needs_review",
          a.revision,
        ],
      );
      await save("complete");
      return true;
    }
    if (
      j.stop_requested &&
      ["analysis", "media", "disclosures"].includes(j.kind)
    ) {
      await save("cancelled");
      return true;
    }
    if (j.kind === "analysis") {
      const p = (
        await c.query(
          `SELECT p.* FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$2 AND p.analysis_status IN ('queued','running','starting') ORDER BY p.views DESC NULLS LAST,p.post_id LIMIT 1`,
          [a.id, a.revision],
        )
      ).rows[0];
      if (!p) {
        await save("complete");
        return true;
      }
      const worked = await options.analyse?.(a, p);
      await save(
        worked === false ? "paused" : "queued",
        worked === false ? "Analysis is waiting for the AI budget." : null,
        5000,
      );
      return true;
    }
    if (j.kind === "media") {
      const post = (
        await c.query(
          "SELECT p.* FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$2 AND p.media_status<>'ready' AND p.media_attempts<3 AND p.dataset_id IS NOT NULL ORDER BY p.post_id LIMIT 1",
          [a.id, a.revision],
        )
      ).rows[0];
      if (!post || j.stop_requested) {
        await save(j.stop_requested ? "cancelled" : "complete");
        await queueOrganicAnalysis(pool, a.id);
        await refreshOrganicSignals(pool, a.workspace_id);
        return true;
      }
      const raw = (
          await provider.readOrganicRows(
            post.dataset_id,
            post.dataset_offset,
            1,
          )
        )[0],
        normal = normalisePlatformPost(raw, now.toISOString(), [
          env.APIFY_TOKEN || "",
        ],a.platform);
      if (normal && normal.post.id === post.post_id)
        await retainOrganicMedia(
          pool,
          a,
          normal,
          options.storage || new AdMediaStorage(),
        );
      else
        await c.query(
          "UPDATE organic_posts SET media_status='source_changed',media_attempts=3 WHERE workspace_id=$1 AND platform=$3 AND post_id=$2",
          [a.workspace_id, post.post_id,a.platform],
        );
      await save("queued", null, 5000);
      return true;
    }
    if (j.kind === "disclosures") {
      if(a.platform!=="TikTok"){await save("complete");return true;}
      if (!tiktokCommercialStatus(env).configured) {
        await save(
          "paused",
          "The partnership register needs approved client keys.",
        );
        return true;
      }
      const handles = j.config.handles || [];
      if (!handles.length || state.pages >= 20) {
        await save("complete");
        return true;
      }
      const connector =
        options.connector ||
        new TikTokCommercialConnector({
          env,
          beforeRequest: () => tikTokSlot(pool),
        });
      await reserveCost(pool, "data_providers", "tiktok_organic_register", 0);
      const page = await connector.commercialContent({
        handles,
        from: j.config.from,
        to: j.config.to,
        cursor: state.cursor || undefined,
      });
      for (const row of page.rows) {
        const post: OrganicPost = {
          id: row.id,
          url: row.url,
          author: row.author,
          platform: "TikTok",
          publishedAt: row.publishedAt,
          caption: null,
          hashtags: [],
          mentions: [],
          sound: null,
          views: null,
          likes: null,
          comments: null,
          shares: null,
          saves: null,
          duration: null,
          format: "video",
          observedAt: now.toISOString(),
          disclosure: "earned",
          disclosureFlags: [],
          promotional: false,
          brandNames: row.brandNames,
        };
        await saveOrganicPost(pool, a, post, { label: row.label });
      }
      state.cursor = page.cursor;
      state.pages = (state.pages || 0) + 1;
      await save(page.cursor ? "queued" : "complete", null, 5000);
      await refreshOrganicSignals(pool, a.workspace_id);
      return true;
    }
    const plan = j.config.plan,
      current = organicPlan(
        env,
        plan?.queryCount || 2,
        plan?.maxPosts,
        plan?.maxSteps,a.platform,
      );
    if (
      !plan ||
      !current ||
      Object.keys(current).some(
        (key) => plan[key] !== current[key as keyof OrganicPlan],
      )
    ) {
      await save(
        "paused",
        "Review the current collection cost before retrying.",
      );
      return true;
    }
    if (j.kind === "collect" && !a.enabled && !j.stop_requested) {
      await save("paused", "Collection is stopped for this account.");
      return true;
    }
    state.step = state.step || 0;
    const lookups = j.config.identityPaid
      ? [
          {
            mode: "identity",
            input: {
              ...(a.platform==="Instagram"?{search:a.name,searchType:"user",searchLimit:plan.maxPosts,resultsType:"details"}:{searchQueries:[a.name]}),
              resultsPerPage: plan.maxPosts,
              shouldDownloadVideos: false,
              shouldDownloadCovers: false,
              shouldDownloadSubtitles: false,
            },
          },
        ]
      : [
          ...organicLookups(a, j.config.from, j.config.to, plan.maxPosts),
          ...(j.config.missingUrls?.length
            ? [
                {
                  mode: "media",
                  input: {
                    ...(a.platform==="Instagram"?{directUrls:j.config.missingUrls,resultsType:"posts"}:{postURLs:j.config.missingUrls}),
                    resultsPerPage: Math.min(50, plan.maxPosts),
                    shouldDownloadVideos: false,
                    shouldDownloadCovers: false,
                  },
                },
              ]
            : []),
        ];
    if (
      state.step >= Math.min(lookups.length, plan.maxSteps) ||
      (j.stop_requested && !state.actor)
    ) {
      await save(j.stop_requested ? "cancelled" : "complete");
      return true;
    }
    const lookup = lookups[state.step];
    if (j.stop_requested && state.actor && !state.stopSent) {
      state.phase = "fetch";
      state.stopSent = true;
    }
    if (state.phase !== "read") {
      let progress: CreatorActorRun | undefined;
      try {
        await provider.collectOrganic(lookup.input, plan.maxPosts, {
          scope: {
            workspaceId: a.workspace_id,
            organicJobId: id,
            phase: "organic",
            step: state.step,
          },
          shouldStop: async () =>
            Boolean(
              (
                await pool.query(
                  "SELECT stop_requested FROM organic_jobs WHERE id=$1",
                  [id],
                )
              ).rows[0]?.stop_requested,
            ),
          progress: async (r) => {
            progress = r;
            state.actor = {
              runId: r.runId,
              datasetId: r.datasetId,
              status: r.status,
              found: r.found,
            };
          },
        },a.platform==="Instagram"?"instagram":"tiktok");
        state.terminal = true;
      } catch (error) {
        if (!(error instanceof CreatorProviderError)) throw error;
        if (
          (error.accounting?.reservationId &&
            !error.accounting?.runIds?.length) ||
          error.code !== "pending"
        ) {
          await save(
            error.accounting?.reservationId && !error.accounting?.runIds?.length
              ? "uncertain"
              : "paused",
            error.code === "budget_paused"
              ? "Public-post collection is waiting for its budget."
              : error.message,
          );
          return true;
        }
        state.terminal = false;
      }
      if (progress?.datasetId) {
        state.phase = "read";
        state.offset = state.offset || 0;
      }
      await save("queued", null, state.phase === "read" ? 0 : 15000);
      return true;
    }
    if (!state.actor?.datasetId) {
      state.phase = "fetch";
      await save();
      return true;
    }
    const rows = await provider.readOrganicRows(
      state.actor.datasetId,
      state.offset || 0,
      1,
    );
    if (!rows.length || state.offset >= plan.maxPosts) {
      if (!state.terminal) {
        state.phase = "fetch";
        await save("queued", null, 15000);
        return true;
      }
      await c.query(
        "UPDATE creator_provider_runs SET read_complete=true WHERE organic_job_id=$1 AND phase=$2 AND step=$3",
        [id, "organic", state.step],
      );
      state.step++;
      state.phase = "fetch";
      state.offset = 0;
      delete state.actor;
      if (j.config.identityPaid) {
        const candidates = state.candidates || [],
          match = candidates.find((r: any) => r.domainMatch);
        await c.query(
          "UPDATE organic_accounts SET candidates=$2,handle=CASE WHEN confirmed_by='manual' AND handle IS NOT NULL THEN handle ELSE COALESCE($3,handle) END,confirmed_by=CASE WHEN confirmed_by='manual' AND handle IS NOT NULL THEN confirmed_by WHEN $3::text IS NOT NULL THEN 'domain' ELSE confirmed_by END,status=$4 WHERE id=$1",
          [
            a.id,
            JSON.stringify(candidates),
            match?.handle || null,
            match ? "confirmed" : "needs_review",
          ],
        );
      }
      if (state.step >= Math.min(lookups.length, plan.maxSteps)) {
        await c.query(
          "UPDATE organic_accounts SET last_successful_check=$2,status=CASE WHEN handle IS NULL THEN 'needs_review' ELSE 'connected' END,error=NULL WHERE id=$1",
          [a.id, now],
        );
        if (!j.stop_requested) {
          await enqueueOrganic(pool, a.id, "media");
          await queueOrganicAnalysis(pool, a.id);
          await queueOrganicDisclosures(pool, a.id, now);
        }
        await refreshOrganicSignals(pool, a.workspace_id);
      }
      await save(
        state.step >= Math.min(lookups.length, plan.maxSteps)
          ? j.stop_requested
            ? "cancelled"
            : "complete"
          : "queued",
      );
      return true;
    }
    const raw = rows[0] as Record<string, any>;
    if (j.config.identityPaid) {
      const author = raw.authorMeta || raw.author || raw,
        candidate = profileCandidate(
          a.platform==="Instagram"?raw.username:author.uniqueId || author.unique_id || author.name || raw.username,
          author.bioLink?.link ||
            author.bioLink ||
            author.externalUrl ||
            raw.externalUrl,
          author.nickName || author.nickname || raw.fullName,
          a.name,
          a.domain,a.platform,
        );
      if (
        candidate &&
        !state.candidates?.some((v: any) => v.handle === candidate.handle)
      )
        state.candidates = [...(state.candidates || []), candidate]
          .sort(
            (x: any, y: any) => Number(y.domainMatch) - Number(x.domainMatch),
          )
          .slice(0, 3);
    } else {
      const normal = normalisePlatformPost(raw, now.toISOString(), [
        env.APIFY_TOKEN || "",
      ],a.platform);
      if (
        normal &&
        normal.post.publishedAt.slice(0, 10) >=
          (lookup.mode === "media" ? organicWindow(now).from : j.config.from) &&
        normal.post.publishedAt.slice(0, 10) <= j.config.to
      ) {
        const saved = await saveOrganicPost(pool, a, normal.post, {
          dataset: state.actor.datasetId,
          offset: state.offset,
        });
        if (saved) {
          if (
            !(await retainOrganicMedia(
              pool,
              a,
              normal,
              options.storage || new AdMediaStorage(),
            ))
          ) {
            await save("queued", null, 5000);
            return true;
          }
          await c.query(
            "UPDATE organic_jobs SET posts_saved=posts_saved+1 WHERE id=$1",
            [id],
          );
        }
      }
    }
    state.offset = (state.offset || 0) + 1;
    await save("queued");
    return true;
  } catch (error) {
    await c.query("ROLLBACK").catch(() => {});
    if (error instanceof TikTokCommercialError) {
      await c.query(
        "UPDATE organic_jobs SET status='paused',error=$3 WHERE id=$1 AND lease_owner=$2",
        [id, owner, error.message],
      );
      return true;
    }
    throw error;
  } finally {
    if (locked)
      await c
        .query("SELECT pg_advisory_unlock(hashtext($1))", ["organic:" + id])
        .catch(() => {});
    c.release();
  }
}
export async function queueOrganicAnalysis(pool: pg.Pool, account: string) {
  const a = (
    await pool.query("SELECT * FROM organic_accounts WHERE id=$1", [account])
  ).rows[0];
  if (!a || a.deleted_at) return;
  await pool.query(
    `WITH ranked AS(SELECT p.post_id,p.platform,row_number() OVER(PARTITION BY b.kind ORDER BY p.views DESC NULLS LAST,p.post_id) rank FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$3 AND p.media_status='ready' AND p.published_at>=now()-interval '90 days') UPDATE organic_posts p SET analysis_status='queued' FROM ranked r WHERE r.rank<=20 AND p.workspace_id=$2 AND p.platform=r.platform AND p.post_id=r.post_id AND p.analysis_status='not_requested'`,
    [account, a.workspace_id, a.revision],
  );
  return enqueueOrganic(pool, account, "analysis");
}
export async function queueOrganicDisclosures(
  pool: pg.Pool,
  account: string,
  now = new Date(),
) {
  const a = (
    await pool.query("SELECT * FROM organic_accounts WHERE id=$1", [account])
  ).rows[0];
  if (!a || a.deleted_at || a.platform!=="TikTok") return;
  const handles = (
    await pool.query(
      "SELECT p.author FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$2 AND b.kind='creator' AND p.published_at>=now()-interval '90 days' GROUP BY p.author ORDER BY max(p.views) DESC NULLS LAST,p.author LIMIT 20",
      [account, a.revision],
    )
  ).rows.map((r) => r.author);
  if (!handles.length) return;
  const id = await enqueueOrganic(pool, account, "disclosures", { now });
  await pool.query(
    "UPDATE organic_jobs SET config=config||jsonb_build_object('handles',$2::jsonb) WHERE id=$1 AND state='{}'::jsonb",
    [id, JSON.stringify(handles)],
  );
  return id;
}
