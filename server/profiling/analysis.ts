import {workerDiagnostic} from "../infrastructure/worker-diagnostics.js";
import {PROFILE_TRANSPORT} from "./recovery.js";
import { dirname, join, resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import type pg from "pg";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "../db.js";
import { VideoAnalysisService } from "../video/service.js";
import { ImageAnalysisService } from "../image/service.js";
import { LocalVideoMediaStore } from "../video/media.js";
import { LocalImageMediaStore } from "../image/media.js";
import { AdMediaStorage } from "../ad-media/storage.js";
import { registerTikTokMedia } from "../tiktok/analysis.js";
import { budgetStatus } from "../infrastructure/budget.js";
import {
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  profileSchema,
  type CreativeProfile,
} from "../../shared/profiling/schema.js";
import { profileHash, profileSource, type ProfileSource } from "./inputs.js";
import { saveProfile, readProfile } from "./store.js";
export class ProfileAnalysis {
  readonly db: DatabaseSync;
  readonly video: VideoAnalysisService;
  readonly images: ImageAnalysisService;
  constructor(
    private main: DatabaseSync,
    options: {
      path?: string;
      video?: VideoAnalysisService;
      images?: ImageAnalysisService;
    } = {},
  ) {
    this.db =
      options.video?.db ||
      options.images?.db ||
      openDatabase(
        options.path ||
          join(
            dirname(process.env.EXTER_DB_PATH || ".data/exter.db"),
            "profile-analysis.db",
          ),
        false,
      );
    this.video = options.video || new VideoAnalysisService(this.db);
    this.images = options.images || new ImageAnalysisService(this.db);
    this.video.recoverInterruptedJobs();
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS profile_suppression(workspace TEXT NOT NULL,ad_id TEXT NOT NULL,PRIMARY KEY(workspace,ad_id))",
    );
    for (const table of [
      "ads",
      "video_jobs",
      "video_analysis_runs",
      "video_media",
      "image_analysis_runs",
      "image_analysis_attempts",
      "image_media",
    ])
      for (const op of ["INSERT", "UPDATE"])
        this.db.exec(
          `CREATE TRIGGER IF NOT EXISTS profile_privacy_${table}_${op} BEFORE ${op} ON ${table} WHEN EXISTS(SELECT 1 FROM profile_suppression s WHERE s.workspace=NEW.brand_id AND s.ad_id=NEW.${table === "ads" ? "id" : "ad_id"}) BEGIN SELECT RAISE(IGNORE); END`,
        );
  }
  forget(w: string, ids: string[]) {
    for (const id of ids) {
      this.db
        .prepare("INSERT OR IGNORE INTO profile_suppression VALUES(?,?)")
        .run(w, id);
      for (const t of [
        "video_jobs",
        "video_analysis_runs",
        "video_media",
        "image_analysis_runs",
        "image_analysis_attempts",
        "image_media",
      ])
        this.db
          .prepare(`DELETE FROM ${t} WHERE brand_id=? AND ad_id=?`)
          .run(w, id);
      this.db.prepare("DELETE FROM ads WHERE brand_id=? AND id=?").run(w, id);
    }
  }
  private async register(
    source: ProfileSource,
    id: string,
    storage: AdMediaStorage,
  ) {
    const { input, brand } = source,
      w = input.entity.workspaceId;
    this.db
      .prepare(
        "INSERT INTO brands VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .run(w, JSON.stringify(brand));
    this.db
      .prepare(
        "INSERT INTO ads VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .run(
        id,
        w,
        "public",
        input.entity.platform,
        new Date().toISOString(),
        JSON.stringify({
          id,
          brandId: w,
          brand: input.context?.brand || brand.name,
          copy: input.copy,
          title: input.copy,
          source: "public",
          sourceUrl: input.sourceUrl,
          platform: input.entity.platform,
        }),
      );
    if (source.assets.length)
      return registerTikTokMedia(this.db, w, id, source.assets, storage);
    // Legacy retained files remain in their original object store. Only a scoped
    // manifest is added; there is no HTTP fetch or duplicate video/image byte copy.
    const old = source.legacy;
    if (!old) return null;
    if (old.videoMediaId) {
      const store = new LocalVideoMediaStore(),
        m = await store.load(old.videoMediaId);
      if (m && m.brandId === old.brandId && m.sourceAdId === old.adId) {
        const mediaId = profileHash([w, id, m.sha256]),
          v = {
            ...m,
            mediaId,
            brandId: w,
            sourceAdId: id,
            sourceUrl:
              input.sourceUrl || "https://www.facebook.com/ads/library/",
          };
        delete (v as any).absolutePath;
        await mkdir(resolve(store.root, "records"), { recursive: true });
        await mkdir(resolve(store.root, "refs"), { recursive: true });
        await writeFile(
          resolve(store.root, "records", mediaId + ".json"),
          JSON.stringify(v),
          { mode: 0o600 },
        );
        await writeFile(
          resolve(store.root, "refs", profileHash([w, id]) + ".json"),
          JSON.stringify({ brandId: w, adId: id, mediaId }),
          { mode: 0o600 },
        );
        const verified = await store.load(mediaId);
        if (!verified) return null;
        this.db
          .prepare(
            "INSERT INTO video_media VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          )
          .run(mediaId, w, id, JSON.stringify(verified));
        return { kind: "video" as const, mediaId };
      }
    }
    const image = old.imageMediaId
      ? { id: old.imageMediaId }
      : this.main
          .prepare(
            "SELECT id FROM image_media WHERE brand_id=? AND ad_id=? ORDER BY rowid DESC LIMIT 1",
          )
          .get(old.brandId, old.adId);
    if (image) {
      const store = new LocalImageMediaStore(),
        m = await store.load(String(image.id));
      if (m && m.brandId === old.brandId && m.adId === old.adId) {
        const mediaId = profileHash([w, id, "image-creative", m.sha256]),
          v = { ...m, mediaId, brandId: w, adId: id };
        await mkdir(resolve(store.root, "image-creatives"), {
          recursive: true,
        });
        await writeFile(
          resolve(store.root, "image-creatives", mediaId + ".json"),
          JSON.stringify(v),
          { mode: 0o600 },
        );
        const verified = await store.load(mediaId);
        if (!verified) return null;
        this.db
          .prepare(
            "INSERT INTO image_media VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          )
          .run(mediaId, w, id, JSON.stringify(verified));
        return { kind: m.kind, mediaId };
      }
    }
    return null;
  }
  async step(
    pool: pg.Pool,
    job: any,
    env: Record<string, string | undefined> = process.env,
    storage = new AdMediaStorage(),
  ) {
    const source = await profileSource(
        pool,
        this.main,
        job.workspace_id,
        job.entity_kind,
        job.entity_id,
        env,job.brand_key,job.platform,
      ),
      id = `profile:${job.id}:${job.input_hash || source?.input.inputHash || "pending"}`,
      w = job.workspace_id;
    const state = async (
      status: string,
      error: string | null = null,
      delay = 0,
    ) => {
      await pool.query(
        "UPDATE creative_profile_jobs SET status=$3,error=$4,available_at=now()+($5::integer*interval '1 second') WHERE id=$1 AND lease_owner=$2",
        [job.id, job.lease_owner, status, error, delay],
      );
      return true;
    };
    if (!source || !source.enabled)
      return state("paused", "The source was removed or tracking was paused.");
    const complete = async (raw: CreativeProfile, cost?: unknown) => {
      const latest = await profileSource(
        pool,
        this.main,
        w,
        job.entity_kind,
        job.entity_id,
        env,job.brand_key,job.platform,
      );
      if (!latest)
        return state("paused", "The creative was removed during analysis.");
      if (latest.input.inputHash !== raw.inputHash) {
        await saveProfile(pool, raw);
        await pool.query(
          "UPDATE creative_profile_jobs SET status='queued',native_attempt=NULL,input_hash=NULL,input=NULL,finished_at=NULL,paid_dispatch_in_flight=false,error='The creative changed. Its earlier analysis is saved.',available_at=now()+interval '30 seconds' WHERE id=$1 AND lease_owner=$2",
          [job.id, job.lease_owner],
        );
        return true;
      }
      await saveProfile(pool, raw);
      await pool.query(
        "UPDATE creative_profile_jobs SET status='complete',finished_at=now(),error=NULL,cost=$3,paid_dispatch_in_flight=false WHERE id=$1 AND lease_owner=$2",
        [job.id, job.lease_owner, JSON.stringify(cost || null)],
      );
      return true;
    };
    if (job.finished_at && job.input_hash !== source.input.inputHash) {
      await pool.query(
        "UPDATE creative_profile_jobs SET native_attempt=NULL,input=NULL,input_hash=NULL,finished_at=NULL,status='queued',paid_dispatch_in_flight=false WHERE id=$1 AND lease_owner=$2",
        [job.id, job.lease_owner],
      );
      job = {
        ...job,
        native_attempt: null,
        input_hash: null,
        status: "queued",
      };
    }
    if (job.native_attempt) {
      const image = this.images
        .history(w, id)
        .find((r) => r.id === job.native_attempt);
      if (image?.profile) return complete(image.profile, image.accounting);
      const video = this.video.job(w, job.native_attempt);
      if (video?.status === "complete") {
        const result = this.video
          .history(w, id)
          .find((r) => r.id === video.analysisId);
        if (result?.profile) return complete(result.profile, result.accounting);
      }
      if (video && !["error", "interrupted"].includes(video.status))
        return state("running", null, 10);
      return state(
        "paused",
        video?.error?workerDiagnostic(new Error(video.error),env).message:"The saved analysis stopped. Its paid attempt will not be repeated.",
      );
    }
    if (job.status === "starting" || job.paid_dispatch_in_flight)
      return state(
        "paused",
        "An analysis start needs review. It will not be charged again.",
      );
    if (source.nativeBlocked)
      return state("queued", source.nativeBlocked, 3600);
    if (source.nativePending)
      return state(
        "queued",
        "The current creative analysis is still running.",
        30,
      );
    const existing=await readProfile(pool,source.input);
    if(existing&&existing.profile.tier!=="text") return state("complete");
    if (
      source.nativeProfile?.version === PROFILE_VERSION &&
      source.nativeProfile.promptVersion === PROFILE_PROMPT_VERSION &&
      source.nativeProfile.inputHash === source.input.inputHash
    )
      return complete(source.nativeProfile);
    const cached = (
      await pool.query(
        "SELECT data FROM creative_profiles WHERE workspace_id=$1 AND input_hash=$2 AND schema_version=$3 AND prompt_version=$4 AND COALESCE(data->>'tier','full')='full' ORDER BY created_at DESC LIMIT 1",
        [w, source.input.inputHash, PROFILE_VERSION, PROFILE_PROMPT_VERSION],
      )
    ).rows[0];
    if (cached)
      return complete(
        profileSchema.parse({ ...cached.data, entity: source.input.entity }),
      );
    if (
      !source.input.mediaHash ||
      (source.input.format === "carousel" &&
        source.assets.length &&
        source.assets.filter((a) => a.role === "image").length <
          source.input.imageCount)
    )
      return state(
        "waiting_media",
        "The complete creative is needed before analysis.",
      );
    const policy=(await pool.query('SELECT installed_at FROM decision_policies WHERE workspace_id=$1',[w])).rows[0];
    if(policy){const item=(await pool.query('SELECT source_created FROM decision_items WHERE workspace_id=$1 AND kind=$2 AND entity_id=$3 AND platform=$4 AND brand_key=$5',[w,source.input.entity.kind,source.input.entity.id,source.input.entity.platform,source.input.entity.brandKey])).rows[0],approved=(await pool.query('SELECT 1 FROM decision_backfill_inputs WHERE workspace_id=$1 AND input_hash=$2',[w,source.input.inputHash])).rowCount;
      if(!approved&&(!item||new Date(item.source_created)<new Date(policy.installed_at)))return state('queued','Review and approve the historical analysis quote in Data sources.',3600);
    }
    if (!env.GEMINI_API_KEY?.trim())
      return state("queued", "Analysis needs the configured AI key.", 3600);
    if (
      (await budgetStatus(pool)).find((b) => b.cost_type === "inference")
        ?.paused !== false
    )
      return state("queued", "The AI budget is paused.", 3600);
    const media = await this.register(
      source,
      `profile:${job.id}:${source.input.inputHash}`,
      storage,
    );
    if (!media)
      return state("waiting_media", "The retained creative file is not ready.");
    const adId = `profile:${job.id}:${source.input.inputHash}`;
    // Commit the frozen inputs before any paid dispatch. An ambiguous start pauses.
    const started = await pool.query(
      "UPDATE creative_profile_jobs SET status='starting',paid_dispatch_in_flight=true,started_at=now(),input=$3,input_hash=$4,analysis_namespace='profile',error=NULL WHERE id=$1 AND lease_owner=$2 AND lease_until>now()",
      [
        job.id,
        job.lease_owner,
        JSON.stringify(source.input),
        source.input.inputHash,
      ],
    );
    if (!started.rowCount) throw new Error("The profiling lease expired.");
    if (media.kind === "video") {
      const native = this.video.enqueue({
        brandId: w,
        adId,
        provider: "gemini",
        processingMode: "static-high-fps-hook",
        force: false,
        profiling: source.input,
      });
      await pool.query(
        "UPDATE creative_profile_jobs SET status='running',native_attempt=$3,paid_dispatch_in_flight=false,transport_version='compact-json-v1',available_at=now()+interval '10 seconds' WHERE id=$1 AND lease_owner=$2",
        [job.id, job.lease_owner, native.id],
      );
      return true;
    }
    const attempt = profileHash([job.id, source.input.inputHash, "image",PROFILE_TRANSPORT]);
    await pool.query(
      "UPDATE creative_profile_jobs SET native_attempt=$3,paid_dispatch_in_flight=false,transport_version='compact-json-v1' WHERE id=$1 AND lease_owner=$2",
      [job.id, job.lease_owner, attempt],
    );
    const result = await this.images.analyse(w, adId, media.mediaId, attempt, {
      profiling: source.input,
    });
    if (!result.profile)
      throw new Error("The saved profile could not be read.");
    return complete(result.profile, result.accounting);
  }
}
