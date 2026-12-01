import { createHash, timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import type { DatabaseSync } from "node:sqlite";
import type pg from "pg";
import { AdMediaStorage } from "../ad-media/storage.js";
import { readBrand } from "../db.js";
import { protectSettingsMutation } from "../request-guard.js";
import { configuredCreativeCompetitors } from "../demo/creative-competitors.js";
import { workerDiagnostic } from "../infrastructure/worker-diagnostics.js";
import {
  PROFILE_FACTORS,
  PROFILE_VERSION,
  type ProfileFactorKey,
} from "../../shared/profiling/schema.js";
import { profileSource } from "./inputs.js";
import { ProfileAnalysis } from "./analysis.js";
import {
  readProfile,
  correctProfile,
  beginProfileReview,
  submitProfileReview,
  profileGates,
} from "./store.js";
import { enqueueProfiles } from "./jobs.js";
const digest = (s: string) => createHash("sha256").update(s).digest();
export function attachProfileStep(
  app: Express,
  db: DatabaseSync,
  getPool: () => pg.Pool,
  env: Record<string, string | undefined> = process.env,
) {
  let analysis: ProfileAnalysis | undefined;
  app.post("/api/profiles/step/:id/:owner", async (req, res) => {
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
    const pool = getPool(),
      c = await pool.connect();
    let locked = false;
    try {
      locked = Boolean(
        (
          await c.query("SELECT pg_try_advisory_lock(hashtext($1)) locked", [
            "profile:" + id,
          ])
        ).rows[0].locked,
      );
      if (!locked) {
        res.json({ worked: false });
        return;
      }
      const job = (
        await c.query(
          "SELECT * FROM creative_profile_jobs WHERE id=$1 AND lease_owner=$2 AND lease_until>now()",
          [id, owner],
        )
      ).rows[0];
      if (!job) {
        res.status(409).json({ error: "The profile lease changed." });
        return;
      }
      analysis ??= new ProfileAnalysis(db);
      res.json({ worked: await analysis.step(pool, job, env) });
    } catch (error) {
      res.status(503).json({
        error:
          (error as any)?.name === "ZodError"
            ? "Choose a supported value. Describe any Other choice."
            : workerDiagnostic(error, env).message,
        diagnostic: workerDiagnostic(error, env),
      });
    } finally {
      if (locked)
        await c
          .query("SELECT pg_advisory_unlock(hashtext($1))", ["profile:" + id])
          .catch(() => {});
      c.release();
    }
  });
  return {
    forget: (w: string, ids: string[]) => {
      analysis ??= new ProfileAnalysis(db);
      analysis.forget(w, ids);
    },
  };
}
export function attachProfiles(
  app: Express,
  db: DatabaseSync,
  getPool: () => pg.Pool,
  env: Record<string, string | undefined> = process.env,
) {
  app.use("/api/profiles", protectSettingsMutation);
  const reviewer = digest(env.EXTER_ADMIN_USER || "local-owner").toString(
    "hex",
  );
  const workspace = (value: unknown, demo: unknown) => {
    const b = typeof value === "string" ? readBrand(db, value) : null;
    if (!b || b.mode === "demo" || demo === "1")
      throw new Error("Choose a real workspace.");
    return b;
  };
  const route = (
    method: "get" | "post",
    path: string,
    action: (p: pg.Pool, w: string, b: any) => Promise<unknown>,
  ) =>
    app[method]("/api/profiles" + path, async (req, res) => {
      try {
        const b = method === "get" ? req.query : req.body,
          w = workspace(b?.workspaceId, req.query.demo);
        res.setHeader("Cache-Control", "private, no-store");
        res.json(await action(getPool(), w.id, b || {}));
      } catch (error) {
        res
          .status(409)
          .json({
            error:
              (error as any)?.name === "ZodError"
                ? "Choose a supported value. Describe any Other choice."
                : workerDiagnostic(error, env).message,
          });
      }
    });
  const entity = (b: any) => {
    if (
      !["ad", "organic_post"].includes(b.kind) ||
      typeof b.id !== "string" ||
      b.id.length > 300
    )
      throw new Error("Choose a saved creative.");
    return b.kind as "ad" | "organic_post";
  };
  for (const client of [false, true])
    route("get", client ? "/client" : "", async (p, w, b) => {
      const source = await profileSource(p, db, w, entity(b), b.id, env,undefined,typeof b.platform==="string"?b.platform:undefined);
      if (!source)
        return {
          profile: null,
          status: "not_found",
          reason: "This creative is no longer in the workspace.",
        };
      const saved = await readProfile(p, source.input, client),
        job = (
          await p.query(
            "SELECT status,error FROM creative_profile_jobs WHERE workspace_id=$1 AND entity_kind=$2 AND entity_id=$3 AND schema_version=$4 AND platform=$5",
            [w, b.kind, source.input.entity.id, PROFILE_VERSION,source.input.entity.platform],
          )
        ).rows[0];
      if (saved && !client)
        await p.query(
          "INSERT INTO creative_profile_exposures(workspace_id,profile_id,reviewer) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [w, saved.id, reviewer],
        );
      return saved
        ? { ...saved, status: "complete" }
        : {
            profile: null,
            status: job?.status || "not_requested",
            reason:
              job?.error ||
              "Profiles are prepared for leading ads and top public posts.",
          };
    });
  route("post", "/correct", async (p, w, b) => {
    const row = (
      await p.query(
        "SELECT data FROM creative_profiles WHERE id=$1 AND workspace_id=$2",
        [b.profileId, w],
      )
    ).rows[0];
    if (!row) throw new Error("Choose a saved profile.");
    const s = await profileSource(
      p,
      db,
      w,
      row.data.entity.kind,
      row.data.entity.id,
      env,undefined,row.data.entity.platform,
    );
    if (!s || s.input.inputHash !== row.data.inputHash)
      throw new Error("The creative changed. Reopen its current profile.");
    return correctProfile(p, w, b.profileId, b.factor, b.value);
  });
  route("post", "/queue", async (p, w) => {
    const brand = readBrand(db, w)!;
    await enqueueProfiles(
      p,
      w,
      [
        w,
        ...configuredCreativeCompetitors(db, brand).map(
          (c) => c.brandId || c.key,
        ),
      ],
      brand.name,
    );
    return { queued: true };
  });
  route("get", "/accuracy", async (p, w) => ({
    gates: await profileGates(p, w),
    factors: PROFILE_FACTORS.filter((d) => !d.sourceOnly),
  }));
  route("post", "/review", async (p, w, b) => {
    const session = await beginProfileReview(
      p,
      w,
      b.factor as ProfileFactorKey,
      reviewer,
    );
    if (!session)
      return {
        session: null,
        reason: "No unseen, uncorrected creative is ready for this check.",
      };
    const s = await profileSource(
      p,
      db,
      w,
      session.entity.kind as "ad" | "organic_post",
      session.entity.id,
      env,undefined,session.entity.platform,
    );
    if (!s || s.input.inputHash !== session.inputHash)
      return { session: null, reason: "The source is no longer available." };
    return {
      session,
      copy: s.input.copy,
      sourceUrl: s.input.sourceUrl,
      format: s.input.format,
      media: s.assets.map((a) => ({
        role: a.role,
        index: a.index,
        url:
          s.input.entity.kind === "organic_post"
            ? `/api/organic/media/${encodeURIComponent(w)}/${encodeURIComponent(s.input.entity.id)}/${encodeURIComponent(a.ref.artifactId)}`
            : `/api/profiles/review-media?workspaceId=${encodeURIComponent(w)}&session=${session.id}&artifact=${encodeURIComponent(a.ref.artifactId)}`,
      })),
    };
  });
  app.get("/api/profiles/review-media", async (req, res) => {
    try {
      const w = workspace(req.query.workspaceId, req.query.demo).id,
        session = (
          await getPool().query(
            "SELECT p.data FROM creative_profile_review_sessions s JOIN creative_profiles p ON p.id=s.profile_id WHERE s.workspace_id=$1 AND s.id=$2 AND s.reviewer=$3",
            [w, req.query.session, reviewer],
          )
        ).rows[0];
      if (!session) {
        res.status(404).end();
        return;
      }
      const source = await profileSource(
          getPool(),
          db,
          w,
          session.data.entity.kind,
          session.data.entity.id,
          env,
        ),
        asset = source?.assets.find(
          (a) => a.ref.artifactId === req.query.artifact,
        );
      if (!asset || asset.ref.workspaceId !== w) {
        res.status(404).end();
        return;
      }
      const file = await new AdMediaStorage().store.load(asset.ref);
      if (!file) {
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
  route("post", "/review/submit", async (p, w, b) =>
    (async () => {
      const row = (
        await p.query(
          "SELECT p.data FROM creative_profile_review_sessions s JOIN creative_profiles p ON p.id=s.profile_id WHERE s.workspace_id=$1 AND s.id=$2",
          [w, b.sessionId],
        )
      ).rows[0];
      if (!row) throw new Error("Choose an open check.");
      const source = await profileSource(
        p,
        db,
        w,
        row.data.entity.kind,
        row.data.entity.id,
        env,
      );
      if (!source || source.input.inputHash !== row.data.inputHash)
        throw new Error("The creative changed. Start a new check.");
      return submitProfileReview(p, w, b.sessionId, b.value);
    })(),
  );
}
