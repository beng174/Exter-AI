import { budgetStatus } from "../infrastructure/budget.js";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import type { DatabaseSync } from "node:sqlite";
import type pg from "pg";
import { readBrand } from "../db.js";
import { protectSettingsMutation } from "../request-guard.js";
import { configuredCreativeCompetitors } from "../demo/creative-competitors.js";
import { savedPageLookupTarget } from "../infrastructure/meta-page-api.js";
import { workerDiagnostic } from "../infrastructure/worker-diagnostics.js";
import { clearWorkerFailures } from "../infrastructure/worker-recovery.js";
import { AdMediaStorage } from "../ad-media/storage.js";
import { TIKTOK_MEDIA_HOSTS } from "../tiktok/api.js";
import { organicHandle, ORGANIC_VERSION } from "../../shared/organic/rules.js";
import { ensureOrganicAccounts, refreshOrganicSignals } from "./store.js";
import { readOrganic, organicQuote, type OrganicQuery } from "./read.js";
import {
  enqueueOrganic,
  stepOrganic,
  type OrganicStepOptions,
} from "./jobs.js";
import { discoverOrganicAccount } from "./discovery.js";
import { OrganicAnalysis, organicAnalysisId } from "./analysis.js";
import { forgetOrganic } from "./privacy.js";
export async function setupOrganicAccounts(
  pool: pg.Pool,
  db: DatabaseSync,
  workspace: string,
  collection?: any,
) {
  const brand = readBrand(db, workspace);
  if (!brand || brand.mode === "demo") return;
  const keys = [
      brand.id,
      ...configuredCreativeCompetitors(db, brand, collection).map(
        (c) => c.brandId || c.key,
      ),
    ],
    targets = keys.flatMap((key) => {
      const row = savedPageLookupTarget(db, workspace, key, collection);
      return row ? [{ key, name: row.name, domain: row.domain }] : [];
    });
  await ensureOrganicAccounts(pool, workspace, targets,["TikTok","Instagram"]);
}
export function attachOrganicStep(
  app: Express,
  db: DatabaseSync,
  getPool: () => pg.Pool,
  env: Record<string, string | undefined> = process.env,
  options: OrganicStepOptions = {},
) {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  let analysis: OrganicAnalysis | undefined;
  const storage =
    options.storage ||
    new AdMediaStorage({
      images: { allowedHosts: TIKTOK_MEDIA_HOSTS },
      videos: { allowedHosts: TIKTOK_MEDIA_HOSTS },
    });
  app.post("/api/organic/step/:id/:owner", async (req, res) => {
    const token = env.EXTER_AD_MEDIA_BROKER_TOKEN || "",
      given = req.get("X-Exter-Ad-Media-Token") || "";
    if (
      token.length < 32 ||
      token.length > 4096 ||
      /\s/.test(token) ||
      !timingSafeEqual(digest(token), digest(given))
    ) {
      res.status(401).json({ error: "Worker authentication required." });
      return;
    }
    const id = String(req.params.id),
      owner = String(req.params.owner);
    if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9-]{36}$/.test(owner)) {
      res.status(400).end();
      return;
    }
    try {
      const p = getPool(),
        job = (
          await p.query("SELECT workspace_id FROM organic_jobs WHERE id=$1", [
            id,
          ])
        ).rows[0],
        brand = job ? readBrand(db, job.workspace_id) : null;
      if (!brand || brand.mode === "demo") {
        res.status(404).end();
        return;
      }
      res.json({
        worked: await stepOrganic(p, id, owner, {
          env,
          storage,
          discover: (a) => discoverOrganicAccount(p, a, { env }),
          analyse: async (a, post) => {
            analysis ??= new OrganicAnalysis(db);
            return analysis.step(p, a, post, storage);
          },
          ...options,
        }),
      });
    } catch (error) {
      res.status(503).json({
        error: "The saved public-post step could not finish.",
        diagnostic: workerDiagnostic(error),
      });
    }
  });
  return {
    forget: (workspace: string, ids: string[]) => {
      analysis ??= new OrganicAnalysis(db);
      analysis.forget(workspace, ids);
    },
  };
}
export function attachOrganic(
  app: Express,
  db: DatabaseSync,
  getPool: () => pg.Pool,
  env: Record<string, string | undefined> = process.env,
  options: { forget?: (workspace: string, ids: string[]) => void;forgetProfiles?:(workspace:string,ids:string[])=>void } = {},
) {
  app.use("/api/organic", protectSettingsMutation);
  const real = (id: unknown) =>
    typeof id === "string" ? readBrand(db, id) : null;
  app.get("/api/organic", async (req, res) => {
    const brand = real(req.query.workspaceId);
    if (!brand || brand.mode === "demo" || req.query.demo === "1") {
      res
        .status(404)
        .json({ error: "Choose a real workspace for public posts." });
      return;
    }
    try {
      res.setHeader("Cache-Control", "private, no-store");
      const q: OrganicQuery = {};
      for (const key of [
        "account",
        "from",
        "to",
        "kind",
        "type",
        "author",
        "format",
        "hook",
        "sound",
        "theme",
        "week",
        "offset",
        "limit",
        "post",
      ] as const) {
        if (typeof req.query[key] === "string") q[key] = req.query[key];
      }
      res.json(await readOrganic(getPool(), brand.id, q, env));
    } catch (error) {
      res.status(503).json({
        error: workerDiagnostic(error).code
          ? "Saved public posts could not be read."
          : workerDiagnostic(error, env).message,
      });
    }
  });
  app.get("/api/organic/authors", async (req, res) => {
    const brand = real(req.query.workspaceId);
    if (!brand || brand.mode === "demo" || req.query.demo === "1") {
      res.status(404).end();
      return;
    }
    try {
      const author =
        typeof req.query.author === "string"
          ? organicHandle(req.query.author)
          : null;
      const rows = (
        await getPool().query(
          `WITH chosen AS(SELECT DISTINCT ON(p.platform,p.post_id) p.*,b.disclosure,a.id account_id,a.name brand_name FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id JOIN organic_accounts a ON a.id=b.account_id WHERE p.workspace_id=$1 AND b.kind='creator' AND a.deleted_at IS NULL AND b.account_revision=a.revision AND p.published_at>=now()-interval '90 days' AND ($2::text IS NULL OR p.author=$2) ORDER BY p.platform,p.post_id,CASE b.disclosure WHEN 'paid' THEN 0 WHEN 'gifted' THEN 1 WHEN 'affiliate' THEN 2 ELSE 3 END,a.id) SELECT author handle,disclosure type,count(*)::integer posts,sum(views)::float8 views,min(published_at) first,max(published_at) last,jsonb_agg(DISTINCT jsonb_build_object('id',account_id,'name',brand_name)) brands FROM chosen GROUP BY author,disclosure ORDER BY count(*) DESC,author LIMIT 100`,
          [brand.id, author],
        )
      ).rows;
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ creators: rows });
    } catch {
      res
        .status(503)
        .json({ error: "Creator post references could not be read." });
    }
  });
  const mutation = (
    path: string,
    action: (pool: pg.Pool, workspace: string, body: any) => Promise<any>,
  ) =>
    app.post("/api/organic/" + path, async (req, res) => {
      const brand = real(req.body?.workspaceId);
      if (!brand || brand.mode === "demo" || req.query.demo === "1") {
        res.status(404).json({ error: "Choose a real workspace." });
        return;
      }
      try {
        res.json(await action(getPool(), brand.id, req.body || {}));
      } catch (error) {
        res.status(409).json({
          error: workerDiagnostic(error).code
            ? "The public-post action could not finish."
            : workerDiagnostic(error, env).message,
        });
      }
    });
  const account = async (pool: pg.Pool, workspace: string, id: unknown) => {
    if (typeof id !== "string" || id.length > 100)
      throw new Error("Choose an account.");
    const a = (
      await pool.query(
        "SELECT * FROM organic_accounts WHERE id=$1 AND workspace_id=$2 AND deleted_at IS NULL",
        [id, workspace],
      )
    ).rows[0];
    if (!a) throw new Error("Choose a saved account in this workspace.");
    return a;
  };
  mutation("setup", async (p, w) => {
    await setupOrganicAccounts(p, db, w, app.locals.demoCollection);
    const accounts = (
      await p.query(
        "SELECT id FROM organic_accounts WHERE workspace_id=$1 AND deleted_at IS NULL AND handle IS NULL LIMIT 20",
        [w],
      )
    ).rows;
    for (const a of accounts) await enqueueOrganic(p, a.id, "discover");
    await refreshOrganicSignals(p, w);
    return { saved: true };
  });
  mutation("discover", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    await enqueueOrganic(p, a.id, "discover");
    return { queued: true };
  });
  mutation("identity-quote", async (p, w, b) => {
    const a = await account(p, w, b.accountId),
      quote = organicQuote(a, env, true, 20, 1);
    if (!quote)
      throw new Error("Configure the public-post provider and cost reserve.");
    const budgets = await budgetStatus(p);
    return {
      ...quote,
      remainingGbp:
        budgets.find((v) => v.cost_type === "data_providers")?.remaining_gbp ||
        0,
      analysisReserveGbp:
        Number(env.GEMINI_REQUEST_RESERVE_GBP) > 0
          ? Number(env.GEMINI_REQUEST_RESERVE_GBP)
          : null,
      analysisRemainingGbp:
        budgets.find((v) => v.cost_type === "inference")?.remaining_gbp || 0,
    };
  });
  mutation("identity-search", async (p, w, b) => {
    const a = await account(p, w, b.accountId),
      quote = organicQuote(a, env, true, 20, 1);
    if (!quote || quote.hash !== b.quoteHash)
      throw new Error("Review the current account lookup cost.");
    return {
      jobId: await enqueueOrganic(p, a.id, "discover", {
        identityPaid: true,
        plan: quote.plan,
        expectedRevision: a.revision,
      }),
    };
  });
  mutation("account", async (p, w, b) => {
    const a = await account(p, w, b.accountId),
      handle = organicHandle(b.handle),
      tags = b.hashtags ?? a.hashtags;
    if (
      !handle ||
      !Array.isArray(tags) ||
      tags.length > 8 ||
      tags.some(
        (t) => typeof t !== "string" || !/^[\p{L}\p{N}_]{1,80}$/u.test(t),
      )
    )
      throw new Error("Enter a public account handle and up to eight brand hashtags.");
    const normalTags = [
      ...new Set(tags.map((tag: string) => tag.toLowerCase())),
    ];
    if (
      b.confirmCandidate &&
      !a.candidates.some((c: any) => c.handle === handle)
    )
      throw new Error("That account suggestion changed. Search again.");
    if (
      a.handle !== handle ||
      JSON.stringify(normalTags) !== JSON.stringify(a.hashtags)
    ) {
      const c = await p.connect();
      try {
        await c.query("BEGIN");
        await c.query(
          "SELECT id FROM organic_accounts WHERE id=$1 FOR UPDATE",
          [a.id],
        );
        await c.query(
          "UPDATE organic_accounts SET handle=$2,hashtags=$3,confirmed_by='manual',enabled=false,approved_plan=NULL,status='confirmed',revision=revision+1,last_successful_check=NULL,error=NULL WHERE id=$1",
          [a.id, handle, JSON.stringify(normalTags)],
        );
        await c.query(
          "UPDATE organic_jobs SET stop_requested=true WHERE account_id=$1 AND status IN ('queued','running','starting')",
          [a.id],
        );
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    } else
      await p.query(
        "UPDATE organic_accounts SET confirmed_by='manual',status='confirmed' WHERE id=$1",
        [a.id],
      );
    await refreshOrganicSignals(p, w);
    return { saved: true };
  });
  mutation("quote", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    if (!a.handle) throw new Error("Confirm the official account first.");
    const quote = organicQuote(
      a,
      env,
      false,
      Number(b.maxPosts ?? 100),
      Number(b.maxSteps ?? Math.max(10, 3 + a.hashtags.length)),
    );
    if (!quote)
      throw new Error("Configure a provider reserve and valid lookup limits.");
    const budgets = await budgetStatus(p);
    return {
      ...quote,
      remainingGbp:
        budgets.find((v) => v.cost_type === "data_providers")?.remaining_gbp ||
        0,
      analysisReserveGbp:
        Number(env.GEMINI_REQUEST_RESERVE_GBP) > 0
          ? Number(env.GEMINI_REQUEST_RESERVE_GBP)
          : null,
      analysisRemainingGbp:
        budgets.find((v) => v.cost_type === "inference")?.remaining_gbp || 0,
    };
  });
  mutation("collect", async (p, w, b) => {
    const a = await account(p, w, b.accountId),
      c = await p.connect();
    try {
      await c.query("BEGIN");
      const latest = (
          await c.query(
            "SELECT * FROM organic_accounts WHERE id=$1 AND workspace_id=$2 AND deleted_at IS NULL FOR UPDATE",
            [a.id, w],
          )
        ).rows[0],
        quote = latest
          ? organicQuote(
              latest,
              env,
              false,
              Number(b.maxPosts ?? 100),
              Number(b.maxSteps ?? Math.max(10, 3 + a.hashtags.length)),
            )
          : null;
      if (!latest?.handle || !quote || quote.hash !== b.quoteHash)
        throw new Error("Review the current collection cost first.");
      await c.query(
        "UPDATE organic_accounts SET enabled=true,approved_plan=$2,error=NULL WHERE id=$1",
        [a.id, JSON.stringify(quote.plan)],
      );
      await c.query("COMMIT");
      return {
        jobId: await enqueueOrganic(p, a.id, "collect", {
          expectedRevision: latest.revision,
        }),
      };
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  });
  mutation("retry-media", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    await p.query(
      "UPDATE organic_posts p SET media_attempts=0 WHERE p.workspace_id=$1 AND p.media_status<>'ready' AND EXISTS(SELECT 1 FROM organic_post_brands b WHERE b.account_id=$2 AND b.account_revision=$3 AND b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id)",
      [w, a.id, a.revision],
    );
    return { jobId: await enqueueOrganic(p, a.id, "media") };
  });
  mutation("pause", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    await p.query("UPDATE organic_accounts SET enabled=false WHERE id=$1", [
      a.id,
    ]);
    await p.query(
      "UPDATE organic_jobs SET stop_requested=true WHERE account_id=$1 AND status IN ('queued','running','starting')",
      [a.id],
    );
    return { stopped: true };
  });
  mutation("stop", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    await p.query(
      "UPDATE organic_jobs SET stop_requested=true WHERE id=$1 AND account_id=$2 AND status IN ('queued','running','starting')",
      [b.jobId, a.id],
    );
    return { stopping: true };
  });
  mutation("retry", async (p, w, b) => {
    const a = await account(p, w, b.accountId),
      j = (
        await p.query(
          "SELECT * FROM organic_jobs WHERE id=$1 AND account_id=$2",
          [b.jobId, a.id],
        )
      ).rows[0];
    if (
      !j ||
      (j.revision !== a.revision && !j.stop_requested) ||
      !["paused"].includes(j.status)
    )
      throw new Error("This run needs review before retrying.");
    await p.query(
      "UPDATE organic_jobs SET status='queued',available_at=now(),error=NULL WHERE id=$1 AND (lease_until IS NULL OR lease_until<now())",
      [j.id],
    );
    await clearWorkerFailures(p, "organic", [j.id]);
    return { queued: true };
  });
  mutation("link", async (p, w, b) => {
    const a = await account(p, w, b.accountId);
    if (typeof b.postId !== "string" || typeof b.adId !== "string")
      throw new Error("Choose a saved post and ad.");
    const valid = (
      await p.query(
        `SELECT 1 FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id JOIN web_creative_index i ON i.workspace_id=p.workspace_id AND i.platform=p.platform AND i.brand_key=$2 AND i.native_id=$4 AND i.data->>'adFormat'=p.format WHERE p.workspace_id=$1 AND b.account_id=$3 AND b.account_revision=$6 AND p.post_id=$5 LIMIT 1`,
        [w, a.brand_key, a.id, b.adId, b.postId, a.revision],
      )
    ).rowCount;
    if (!valid)
      throw new Error(
        "The post and ad need the same brand, platform and format.",
      );
    await p.query(
      "INSERT INTO organic_ad_links(account_id,workspace_id,brand_key,platform,post_id,ad_id,basis) VALUES($1,$2,$3,$6,$4,$5,'confirmed_concept') ON CONFLICT(account_id,platform,post_id,ad_id) DO UPDATE SET basis='confirmed_concept'",
      [a.id, w, a.brand_key, b.postId, b.adId,a.platform],
    );
    await refreshOrganicSignals(p, w);
    return { linked: true };
  });
  mutation("forget", async (p, w, b) => {
    if (
      !["account", "post", "author"].includes(b.kind) ||
      typeof b.value !== "string" ||
      b.value.length > 100
    )
      throw new Error("Choose a saved account, author or post.");
    const value = b.kind === "author" ? organicHandle(b.value) : b.value;
    if (!value || (b.kind === "post" && !/^[A-Za-z0-9_-]{1,50}$/.test(value)))
      throw new Error("Choose a saved author or post.");
    if (b.kind === "account") await account(p, w, value);
    const rows = await forgetOrganic(p, w, b.kind, value,b.platform==="Instagram"?"Instagram":"TikTok");
    options.forgetProfiles?.(w,[...new Set(rows.flatMap(r=>r.profile_ids||[]))] as string[]);
    options.forget?.(
      w,
      rows.map((r) => organicAnalysisId(r.account_id, r.post_id)),
    );
    return { deleted: true };
  });
  app.get("/api/organic/media/:workspace/:post/:artifact", async (req, res) => {
    const w = String(req.params.workspace),
      brand = real(w);
    if (!brand || brand.mode === "demo" || req.query.demo === "1") {
      res.status(404).end();
      return;
    }
    try {
      const rows = (
          await getPool().query(
            "SELECT media FROM organic_posts WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
            [w, req.query.platform==="Instagram"?"Instagram":"TikTok", req.params.post],
          )
        ).rows,
        asset = rows[0]?.media.find(
          (r: any) =>
            r.ref?.artifactId === req.params.artifact &&
            r.ref?.workspaceId === w,
        );
      if (!asset) {
        res.status(404).end();
        return;
      }
      const file = await new AdMediaStorage().store.load(asset.ref);
      if (!file) {
        await getPool().query(
          "UPDATE organic_posts SET media_status='file_missing' WHERE workspace_id=$1 AND platform=$3 AND post_id=$2",
          [w, req.params.post,req.query.platform==="Instagram"?"Instagram":"TikTok"],
        );
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", file.ref.mimeType);
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.sendFile(file.absolutePath, { dotfiles: "deny" });
    } catch {
      res.status(503).end();
    }
  });
}
