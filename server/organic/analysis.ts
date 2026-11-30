import {organicProfileInput,profileVocabularyInput} from '../profiling/inputs.js';
import {saveProfile} from '../profiling/store.js';
import {PROFILE_VERSION} from '../../shared/profiling/schema.js';
import type { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { openDatabase, readBrand } from "../db.js";
import type { Ad } from "../../shared/types.js";
import { VideoAnalysisService } from "../video/service.js";
import { ImageAnalysisService } from "../image/service.js";
import { AdMediaStorage } from "../ad-media/storage.js";
import { registerTikTokMedia } from "../tiktok/analysis.js";
import { budgetStatus } from "../infrastructure/budget.js";
import { organicHash, refreshOrganicSignals } from "./store.js";
export const organicAnalysisId = (account: string, post: string) =>
  `organic:${account}:${post}`;
/** Organic analysis uses the same services/prompts, in a separate SQLite namespace. */
export class OrganicAnalysis {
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
            "organic-analysis.db",
          ),
        false,
      );
    this.video = options.video || new VideoAnalysisService(this.db);
    this.images = options.images || new ImageAnalysisService(this.db);
    // Fence asynchronous completions after a privacy deletion. Generic analysis
    // services stay unchanged; this applies only to the organic namespace.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS organic_analysis_suppression (workspace TEXT NOT NULL,ad_id TEXT NOT NULL,PRIMARY KEY(workspace,ad_id))",
    );
    for (const table of [
      "ads",
      "video_jobs",
      "video_analysis_runs",
      "video_media",
      "image_analysis_runs",
      "image_analysis_attempts",
      "image_media",
    ]) {
      const column = table === "ads" ? "id" : "ad_id";
      for (const operation of ["INSERT", "UPDATE"])
        this.db.exec(
          `CREATE TRIGGER IF NOT EXISTS organic_privacy_${table}_${operation} BEFORE ${operation} ON ${table} WHEN EXISTS(SELECT 1 FROM organic_analysis_suppression s WHERE s.workspace=NEW.brand_id AND s.ad_id=NEW.${column}) BEGIN SELECT RAISE(IGNORE); END`,
        );
    }
    this.video.recoverInterruptedJobs();
  }
  async step(
    pool: pg.Pool,
    a: Record<string, any>,
    post: Record<string, any>,
    storage: AdMediaStorage,
  ) {
    const adId = organicAnalysisId(a.id, post.post_id),
      data = post.data,
      hash = organicHash([post.media_hash, data.caption, post.format]),
      complete = async (result: any) => {
        const fields = result.fields || {},
          value = (key: string) =>
            typeof fields[key]?.value === "string" &&
            fields[key].value !== "unknown"
              ? fields[key].value
              : null;
        const analysis = {
          fields,
          hook: value("hook_type") || value("hook"),
          angle: value("angle"),
          format: value("format"),
          id: result.id,
          model: result.model,
          promptVersion: result.promptVersion,
          modelVersion: result.modelVersion,
          profile:result.profile||null,
          createdAt: result.createdAt,
          cost: result.accounting
            ? {
                estimatedGbp: result.accounting.estimatedCostGbp ?? null,
                heldGbp: result.accounting.reservedCostGbp ?? null,
                basis: result.accounting.costBasis,
              }
            : null,
        };
        if(analysis.profile){const input=await profileVocabularyInput(pool,organicProfileInput(a,{...post,analysis},readBrand(this.main,a.workspace_id)));analysis.profile={...analysis.profile,inputHash:input.inputHash,nativeVersion:input.nativeVersion};}
        const saved = await pool.query(
          "UPDATE organic_posts SET analysis=$4,analysis_status='complete',analysis_hash=$5,profile_version=CASE WHEN $6 THEN $7 ELSE profile_version END WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
          [
            a.workspace_id,
            "TikTok",
            post.post_id,
            JSON.stringify(analysis),
            hash,
            Boolean(analysis.profile),PROFILE_VERSION,
          ],
        );
        if (!saved.rowCount) {
          this.forget(a.workspace_id, [adId]);
          return true;
        }
        if(analysis.profile)await saveProfile(pool,analysis.profile);
        if (analysis.angle)
          await pool.query(
            "INSERT INTO organic_topics(workspace_id,platform,post_id,theme,basis) VALUES($1,'TikTok',$2,$3,'Modelled') ON CONFLICT(workspace_id,platform,post_id,theme) DO UPDATE SET basis='Modelled'",
            [a.workspace_id, post.post_id, analysis.angle],
          );
        await refreshOrganicSignals(pool, a.workspace_id);
        return true;
      };
    if (post.analysis_attempt) {
      const result = this.images
        .history(a.workspace_id, adId)
        .find((r) => r.id === post.analysis_attempt);
      if (result) return complete(result);
      const job = this.video.job(a.workspace_id, post.analysis_attempt);
      if (job?.status === "complete") {
        const result = this.video
          .history(a.workspace_id, adId)
          .find((r) => r.id === job.analysisId);
        if (result) return complete(result);
      }
      if (job && !["error", "interrupted"].includes(job.status)) return true;
      await pool.query(
        "UPDATE organic_posts SET analysis_status='paused' WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
        [a.workspace_id, "TikTok", post.post_id],
      );
      return true;
    }
    if (post.analysis_status === "starting") {
      await pool.query(
        "UPDATE organic_posts SET analysis_status='paused' WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
        [a.workspace_id, "TikTok", post.post_id],
      );
      return true;
    }
    if (
      (await budgetStatus(pool)).find((b) => b.cost_type === "inference")
        ?.paused !== false
    )
      return false;
    const brand = readBrand(this.main, a.workspace_id);
    if (!brand || brand.mode === "demo")
      throw new Error("Choose a real workspace.");
    this.db
      .prepare(
        "INSERT INTO brands VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .run(brand.id, JSON.stringify(brand));
    const ad: Ad = {
      id: adId,
      brandId: brand.id,
      brand: a.name,
      platform: "TikTok",
      category: brand.category,
      title: data.caption || "",
      copy: data.caption || "",
      angle: "Not analysed",
      audience: "Not inferred",
      format: post.format === "video" ? "Video" : "Static image",
      source: "public",
      sourceUrl: data.url,
      publishedAt: data.publishedAt,
      image: "",
      color: brand.color,
      active: false,
      owned: false,
      impressions: 0,
      engagements: 0,
      spend: null,
      revenue: null,
      conversions: null,
    };
    this.db
      .prepare(
        "INSERT INTO ads VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .run(
        adId,
        brand.id,
        "public",
        "TikTok",
        ad.publishedAt,
        JSON.stringify(ad),
      );
    await registerTikTokMedia(this.db, brand.id, adId, post.media, storage);
    await pool.query(
      "UPDATE organic_posts SET analysis_status='starting',analysis_hash=$4,analysis_inputs=$5 WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
      [
        a.workspace_id,
        "TikTok",
        post.post_id,
        hash,
        JSON.stringify({
          version: "organic-input-v1",
          post: {
            id: post.post_id,
            platform: post.platform,
            author: post.author,
            url: post.url,
            publishedAt: data.publishedAt,
            caption: data.caption,
            hashtags: data.hashtags,
            sound: data.sound,
            format: post.format,
            duration: data.duration,
          },
          brand: {
            key: a.brand_key,
            name: a.name,
            domain: a.domain,
            categories: brand.primaryCategories || [],
          },
          media: post.media,
          mediaHash: post.media_hash,
          inputHash: hash,
        }),
      ],
    );
    if (post.format === "video") {
      const job = this.video.enqueue({
        brandId: brand.id,
        adId,
        provider: "gemini",
        processingMode: "static-high-fps-hook",
        force: false,
        profiling:await profileVocabularyInput(pool,organicProfileInput(a,post,brand)),
      });
      await pool.query(
        "UPDATE organic_posts SET analysis_status='running',analysis_attempt=$4 WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
        [a.workspace_id, "TikTok", post.post_id, job.id],
      );
    } else {
      const media = this.db
        .prepare(
          "SELECT id FROM image_media WHERE brand_id=? AND ad_id=? ORDER BY rowid DESC LIMIT 1",
        )
        .get(brand.id, adId);
      if (!media) throw new Error("The stored post image is not ready.");
      const attempt = randomUUID();
      await pool.query(
        "UPDATE organic_posts SET analysis_attempt=$4 WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
        [a.workspace_id, "TikTok", post.post_id, attempt],
      );
      await complete(
        await this.images.analyse(brand.id, adId, String(media.id), attempt,{profiling:await profileVocabularyInput(pool,organicProfileInput(a,post,brand))}),
      );
    }
    return true;
  }
  forget(workspace: string, ids: string[]) {
    const tx = this.db;
    tx.exec("BEGIN");
    try {
      for (const id of ids) {
        tx.prepare(
          "INSERT OR IGNORE INTO organic_analysis_suppression VALUES(?,?)",
        ).run(workspace, id);
        for (const table of [
          "video_jobs",
          "video_analysis_runs",
          "video_media",
          "image_analysis_runs",
          "image_analysis_attempts",
          "image_media",
        ])
          tx.prepare(`DELETE FROM ${table} WHERE brand_id=? AND ad_id=?`).run(
            workspace,
            id,
          );
        tx.prepare("DELETE FROM ads WHERE brand_id=? AND id=?").run(
          workspace,
          id,
        );
      }
      tx.exec("COMMIT");
    } catch (e) {
      tx.exec("ROLLBACK");
      throw e;
    }
  }
}
