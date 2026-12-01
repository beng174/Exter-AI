import type pg from "pg";
import { AdMediaStorage } from "../ad-media/storage.js";
import type { normaliseOrganicPost } from "../../shared/organic/rules.js";
import { organicHash } from "./store.js";
export async function retainOrganicMedia(
  pool: pg.Pool,
  a: Record<string, any>,
  normal: NonNullable<ReturnType<typeof normaliseOrganicPost>>,
  storage: AdMediaStorage,
) {
  const c = await pool.connect();
  let locked = false;
  try {
    const post = (
      await c.query(
        "SELECT p.media,p.media_status,p.media_attempts FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id WHERE b.account_id=$1 AND b.account_revision=$3 AND p.post_id=$2 AND p.platform=$4",
        [a.id, normal.post.id, a.revision,a.platform],
      )
    ).rows[0];
    if (!post || post.media_status === "ready" || post.media_attempts >= 3)
      return true;
    locked = (
      await c.query(
        "SELECT pg_try_advisory_lock(hashtext('ad-media-disk-step')) locked",
      )
    ).rows[0].locked;
    if (!locked) return false;
    const media = await storage.retain(
      a.workspace_id,
      {
        adId: normal.post.id,
        pageId: a.handle,
        format:
          normal.post.format === "static_image"
            ? "image"
            : normal.post.format === "carousel"
              ? "carousel"
              : "video",
        ...normal.media,
      },
      true,
    );
    const assets = new Map<string, (typeof media.assets)[number]>();
    for (const asset of [...post.media, ...media.assets])
      assets.set(asset.role + ":" + asset.index, asset);
    const retained = [...assets.values()];
    const images = retained
      .filter((v) => v.role === "image")
      .toSorted((a, b) => a.index - b.index);
    const ready =
      normal.post.format === "video"
        ? retained.some((v) => v.role === "video")
        : images.length > 0 && images.length >= normal.media.images.length;
    const identity = ready
      ? normal.post.format === "carousel"
        ? organicHash(["carousel", images.map((v) => v.ref.sha256)])
        : retained.find((v) => v.role === "video" || v.role === "image")?.ref
            .sha256 || null
      : null;
    await c.query(
      "UPDATE organic_posts SET media=$4,media_status=$5,media_hash=$6,media_attempts=media_attempts+1 WHERE workspace_id=$1 AND platform=$2 AND post_id=$3",
      [
        a.workspace_id,
        a.platform,
        normal.post.id,
        JSON.stringify(retained),
        ready ? "ready" : media.error || "no_media",
        identity,
      ],
    );
    await c.query(
      "UPDATE organic_posts SET analysis_inputs=COALESCE(analysis_inputs,'{}'::jsonb)||jsonb_build_object('media',media,'mediaHash',media_hash) WHERE workspace_id=$1 AND platform='TikTok' AND post_id=$2",
      [a.workspace_id, normal.post.id],
    );
    return true;
  } finally {
    if (locked)
      await c
        .query("SELECT pg_advisory_unlock(hashtext('ad-media-disk-step'))")
        .catch(() => {});
    c.release();
  }
}
