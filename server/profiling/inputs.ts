import {readBrandResearch} from '../brand-research.js';
import { createHash } from "node:crypto";
import type pg from "pg";
import type { DatabaseSync } from "node:sqlite";
import { readBrand } from "../db.js";
import { workspaceAd } from "../demo/reconcile.js";
import { configuredCreativeCompetitors } from "../demo/creative-competitors.js";
import { type MediaAsset } from "../ad-media/storage.js";
import type { BrowserCreative } from "../../shared/creative-browser.js";
import type {
  ProfileInput,
  CreativeProfile,
} from "../../shared/profiling/schema.js";
import {
  PROFILE_PROMPT_VERSION,
  profileSourceUrl,
} from "../../shared/profiling/schema.js";
import { resolveInferenceSettings } from "../../shared/inference-config.js";
export const profileHash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export interface ProfileSource {
  input: ProfileInput;
  assets: MediaAsset[];
  nativeProfile: CreativeProfile | null;
  brand: any;
  organicAccount?: string;
  enabled: boolean;
  nativePending?: boolean;
  nativeBlocked?: string | null;
  legacy?: {
    brandId: string;
    adId: string;
    videoMediaId?: string;
    imageMediaId?: string;
  };
}
const configured = (db: DatabaseSync, w: string) => {
  const b = readBrand(db, w);
  if (!b || b.mode === "demo") return null;
  return {
    brand: b,
    keys: [
      w,
      ...configuredCreativeCompetitors(db, b).map((c) => c.brandId || c.key),
    ],
  };
};
function finish(
  input: Omit<ProfileInput, "inputHash">,
  env: Record<string, string | undefined> = process.env,
): ProfileInput {
  const hash = profileHash({
    kind: input.entity.kind,
    brand: input.entity.brandKey,
    platform: input.entity.platform,
    copy: input.copy,
    media: input.mediaHash,
    format: input.format,
    duration: input.duration,
    native: input.nativeFields,
    nativeVersion: input.nativeVersion,
    context: input.context,
    prompt: PROFILE_PROMPT_VERSION,
    model: env.GEMINI_VIDEO_MODEL || "existing-default",
    settings: resolveInferenceSettings({}),
  });
  return {
    ...input,
    sourceUrl: profileSourceUrl(input.sourceUrl),
    inputHash: hash,
  };
}
export function organicProfileInput(
  account: any,
  post: any,
  brand: any,
  env: Record<string, string | undefined> = process.env,
): ProfileInput {
  const native = post.analysis,
    media = post.media || [],
    video = media.find((m: MediaAsset) => m.role === "video");
  return finish(
    {
      entity: {
        kind: "organic_post",
        workspaceId: account.workspace_id,
        id: post.post_id,
        brandKey: account.brand_key,
        platform: post.platform,
      },
      sourceUrl: post.url,
      copy: post.data.caption || "",
      duration: video?.durationSeconds || post.data.duration || null,
      format: post.format,
      imageCount: media.filter((m: MediaAsset) => m.role === "image").length,
      mediaHash: post.media_hash || null,
      nativeFields: native?.fields || {},
      nativeAnalysisId: native?.id || null,
      nativeVersion: native?.id
        ? profileHash([
            native.model,
            native.promptVersion,
            native.modelVersion || null,
          ])
        : null,
      source: { dates: { published: post.data.publishedAt } },
      context: {
        brand: account.name,
        domain: account.domain,
        categories: brand.primaryCategories || [],
        author: post.author,
      },
    },
    env,
  );
}
export async function profileVocabularyInput(pool:Pick<pg.Pool,"query">,input:ProfileInput):Promise<ProfileInput>{
  const category=Array.isArray(input.context?.categories)?String(input.context.categories[0]):"";
  const vocabulary=(await pool.query("SELECT id,category,version,terms FROM decision_pain_vocabularies WHERE workspace_id=$1 AND category=$2 AND status='approved' ORDER BY version DESC LIMIT 1",[input.entity.workspaceId,category])).rows[0];
  if(!vocabulary)return input;
  return {...input,context:{...input.context,approvedPain:vocabulary},inputHash:profileHash([input.inputHash,vocabulary.id])};
}
export async function profileSource(
  pool: pg.Pool,
  db: DatabaseSync,
  w: string,
  kind: "ad" | "organic_post",
  id: string,
  env: Record<string, string | undefined> = process.env,
  brandKey?:string,
  platform?:string,
): Promise<ProfileSource | null> {
  const scope = configured(db, w);
  if (!scope) return null;
  if (kind === "organic_post") {
    const p = (
      await pool.query(
        `SELECT p.*,row_to_json(a) account FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id JOIN organic_accounts a ON a.id=b.account_id AND a.revision=b.account_revision WHERE p.workspace_id=$1 AND p.post_id=$2 AND a.deleted_at IS NULL AND a.brand_key=ANY($3::text[]) AND ($4::text IS NULL OR a.brand_key=$4) AND ($5::text IS NULL OR p.platform=$5) ORDER BY a.brand_key LIMIT 1`,
        [w, id, scope.keys,brandKey||null,platform||null],
      )
    ).rows[0];
    if (!p) return null;
    return {
      input: await profileVocabularyInput(pool,organicProfileInput(p.account, p, scope.brand, env)),
      assets: p.media,
      nativeProfile: p.analysis?.profile || null,
      brand: scope.brand,
      organicAccount: p.account.id,
      enabled: p.account.enabled,
      nativeBlocked:
        p.analysis_status === "paused"
          ? "The earlier analysis needs review before another paid run."
          : null,
      nativePending: ["queued", "running", "starting"].includes(
        p.analysis_status,
      ),
    };
  }
  const rows = (
    await pool.query(
      `SELECT i.* FROM web_creative_index i WHERE i.workspace_id=$1 AND i.brand_key=ANY($3::text[]) AND (i.data->>'adId'=$2 OR i.native_id=$2) AND ($4::text IS NULL OR i.brand_key=$4) AND ($5::text IS NULL OR i.platform=$5) AND (i.source_type='legacy' OR EXISTS(SELECT 1 FROM watchlists w WHERE w.id=i.watchlist_id AND w.workspace_id=i.workspace_id AND w.brand_key=i.brand_key AND w.platform=i.platform AND w.revision=i.revision AND w.page_ids @> to_jsonb(ARRAY[i.page_id]))) ORDER BY CASE i.source_type WHEN 'official' THEN 0 ELSE 1 END LIMIT 4`,
      [w, id, scope.keys,brandKey||null,platform||null],
    )
  ).rows;
  if (!rows.length) return null;
  const first = rows[0],
    legacy = rows.find((r) => r.source_type === "legacy"),
    row = {
      ...first.data,
      ...legacy?.data,
      publicReach: first.data.publicReach || legacy?.data.publicReach,
      publicDetails: first.data.publicDetails || legacy?.data.publicDetails,
    } as BrowserCreative;
  const saved = (
    await pool.query(
      `WITH recent AS MATERIALIZED(SELECT c.assets,c.format,c.created_at FROM ad_media_creatives c WHERE c.workspace_id=$1 AND c.brand_key=$2 AND c.platform=$3 AND c.native_id=$4 AND EXISTS(SELECT 1 FROM watchlists w WHERE w.workspace_id=c.workspace_id AND w.brand_key=c.brand_key AND w.platform=c.platform AND w.page_ids @> to_jsonb(ARRAY[c.page_id])) ORDER BY c.created_at DESC LIMIT 100), files AS(SELECT DISTINCT ON(x->>'role',x->>'index')x FROM recent r CROSS JOIN LATERAL jsonb_array_elements(r.assets)x ORDER BY x->>'role',x->>'index',r.created_at DESC) SELECT COALESCE(jsonb_agg(x),'[]') assets,(SELECT format FROM recent WHERE format IS NOT NULL LIMIT 1) format FROM files`,
      [
        w,
        first.brand_key,
        ["Facebook", "Instagram"].includes(first.platform)
          ? "Meta"
          : first.platform,
        first.native_id,
      ],
    )
  ).rows[0];
  let assets: MediaAsset[] = saved.assets,
    format =
      row.adFormat ||
      (
        {
          image: "static_image",
          video: "video",
          carousel: "carousel",
          catalogue: "catalogue",
        } as any
      )[saved.format] ||
      null;
  if (format === "catalogue")
    assets = assets.filter(
      (a) =>
        a.role !== "image" ||
        a.index ===
          Math.min(
            ...assets.filter((v) => v.role === "image").map((v) => v.index),
          ),
    );
  const local =
    workspaceAd(db, w, row.analysisAdId || row.adId) ||
    workspaceAd(db, row.brandId, row.nativeId);
  const imageRow = local
    ? db
        .prepare(
          "SELECT data FROM image_analysis_runs WHERE brand_id=? AND ad_id=? ORDER BY created_at DESC LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const native = (local?.videoAnalysis ||
      (imageRow ? JSON.parse(String(imageRow.data)) : null)) as any,
    fields = native?.fields || row.analysis?.fields || {};
  const localMedia = local
    ? db
        .prepare(
          "SELECT data FROM video_media WHERE brand_id=? AND ad_id=? ORDER BY rowid DESC LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const localImage = local
    ? db
        .prepare(
          "SELECT data FROM image_media WHERE brand_id=? AND ad_id=? ORDER BY rowid DESC LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const localHash = localMedia
    ? JSON.parse(String(localMedia.data)).sha256
    : localImage
      ? JSON.parse(String(localImage.data)).sha256
      : null;
  const video = assets.find((a) => a.role === "video"),
    images = assets
      .filter((a) => a.role === "image")
      .sort((a, b) => a.index - b.index),
    mediaHash =
      video?.sourceSha256 ||
      video?.ref.sha256 ||
      (images.length
        ? profileHash(images.map((a) => a.ref.sha256))
        : native?.mediaSha256 || localHash || assets.find(a=>a.role==="poster")?.ref.sha256 || null);
  const input = await profileVocabularyInput(pool,finish(
    {
      entity: {
        kind: "ad",
        workspaceId: w,
        id: row.adId,
        brandKey: first.brand_key,
        platform: first.platform,
      },
      sourceUrl: row.sourceUrl,
      copy: row.copy || row.catalogueProduct?.description || "",
      duration: video?.durationSeconds || row.durationSeconds || null,
      format,
      imageCount:
        format === "carousel"
          ? Math.max(images.length, row.imageCount || 0)
          : images.length || row.imageCount || 0,
      mediaHash,
      nativeFields: fields as any,
      nativeAnalysisId: native?.id || row.analysis?.id || null,
      nativeVersion: native
        ? profileHash([
            native.promptVersion,
            native.model,
            native.modelVersion,
            native.analysisConfigSha256,
          ])
        : row.analysis?.id
          ? profileHash([row.analysis.promptVersion])
          : null,
      source: {
        reach: row.publicReach?.demographics,
        targeting: row.publicDetails && {
          ages: row.publicDetails.targetAges,
          genders: row.publicDetails.targetGenders,
          locations: row.publicDetails.targetLocations,
        },
        placements: row.publicDetails?.platforms || row.placements,
        dates: row.deliveryStartAt
          ? { firstShown: row.deliveryStartAt, lastShown: row.deliveryStopAt }
          : null,
      },
      context: {
        brand: row.brandName,
        categories:
          row.productCategories || scope.brand.primaryCategories || [],
        catalogue: format === "catalogue",
        linkHeadlines:(row.headlines||[]).slice(0,5),
        landingPageTitles:(readBrandResearch(db,first.brand_key)?.sources||[]).filter(s=>{try{return (row.landingPaths||[]).includes(new URL(s.url).pathname);}catch{return false;}}).slice(0,3).map(s=>({title:s.title,url:profileSourceUrl(s.url)})),
      },
    },
    env,
  ));
  const pending = local
    ? db
        .prepare(
          "SELECT id FROM video_jobs WHERE brand_id=? AND ad_id=? AND json_extract(data,'$.status') IN ('queued','downloading','analysing') LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const pendingImage = local
    ? db
        .prepare(
          "SELECT id FROM image_analysis_attempts WHERE brand_id=? AND ad_id=? AND json_extract(data,'$.status')='analysing' LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const priorVideo = local
    ? db
        .prepare(
          "SELECT status FROM video_jobs WHERE brand_id=? AND ad_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const priorImage = local
    ? db
        .prepare(
          "SELECT json_extract(data,'$.status') status,json_extract(data,'$.accounting.reservedCostGbp') held,json_extract(data,'$.accounting.costBasis') basis FROM image_analysis_attempts WHERE brand_id=? AND ad_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
        )
        .get(local.brandId, local.id)
    : null;
  const tikTokJob =
    first.platform === "TikTok"
      ? (
          await pool.query(
            "SELECT status FROM tiktok_analysis_jobs WHERE workspace_id=$1 AND native_id=$2 AND status IN ('queued','running','starting','paused') ORDER BY updated_at DESC LIMIT 1",
            [w, first.native_id],
          )
        ).rows[0]
      : null;
  const blocked =
    ["error", "interrupted"].includes(String(priorVideo?.status)) ||
    (priorImage?.status === "failed" &&
      (Number(priorImage.held) > 0 ||
        !priorImage.basis ||
        ["unavailable", "reservation_estimate"].includes(
          String(priorImage.basis),
        ))) ||
    tikTokJob?.status === "paused";
  return {
    nativeBlocked: blocked
      ? "The earlier analysis needs review before another paid run."
      : null,
    nativePending: Boolean(
      pending || pendingImage || (tikTokJob && tikTokJob.status !== "paused"),
    ),
    input,
    assets,
    nativeProfile: native?.profile || null,
    brand: scope.brand,
    enabled: true,
    ...(local
      ? {
          legacy: {
            brandId: local.brandId,
            adId: local.id,
            videoMediaId: local.videoMediaId,
            imageMediaId: native?.mediaId,
          },
        }
      : {}),
  };
}
