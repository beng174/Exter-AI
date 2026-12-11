// Imports public TikTok data into a workspace's existing Organic TikTok accounts:
// brand, competitor and creator posts, plus TikTok LIVE sessions the brands announced.
// It reuses the paid collection's normaliser, store and media retention, so posts
// appear on the TikTok page exactly as collected posts do. Public data only: captions,
// handles, aggregate counters, covers. No personal contact details.
//
// Usage (exter-ai Shell, where DATABASE_URL and the media disk are available):
//   node --import tsx scripts/import-tiktok-snapshot.ts --workspace <brandId> \
//     --file scripts/slick-gorilla-tiktok-2026-12-10.json \
//     [--export brands.json] [--export creators.json] [--dry-run] [--no-media] [--videos]
// --file    snapshot: brand handles, saved posts and announced LIVE sessions (required)
// --export  raw dataset export from the configured public TikTok profile/hashtag source (repeatable)
// --videos  also store playable videos (slower; covers only by default)
import { readFile } from "node:fs/promises";
import pg from "pg";
import { normaliseOrganicPost, organicHandle } from "../shared/organic/rules.js";
import { saveOrganicPost, refreshOrganicSignals, ensureOrganicAccounts } from "../server/organic/store.js";
import { retainOrganicMedia } from "../server/organic/media.js";
import { AdMediaStorage } from "../server/ad-media/storage.js";
import { TIKTOK_MEDIA_HOSTS } from "../server/tiktok/api.js";
import { saveLiveSessions, type LiveSessionInput } from "../server/tiktok/lives.js";

interface SnapshotBrand { name: string; domain: string; handle: string; nick: string; workspace?: boolean; hashtags?: string[] }
interface SnapshotPost {
  author: string; id: string; kind?: "video" | "photo"; nick?: string; createTime?: number; duration?: number;
  views?: number; likes?: number; comments?: number; shares?: number; saves?: number;
  caption?: string; mentions?: string[]; creatorFor?: string;
  /** Rounded public view count as shown on the profile grid, used only if the post page cannot be read. */
  viewsText?: string;
}
interface Snapshot { version: string; observedAt: string; brands: SnapshotBrand[]; posts: SnapshotPost[]; lives?: LiveSessionInput[] }

const args = process.argv.slice(2);
let workspace = "", file = "", dryRun = false, media = true, videos = false;
const exportFiles: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--workspace") workspace = args[++i] || "";
  else if (a === "--file") file = args[++i] || "";
  else if (a === "--export") exportFiles.push(args[++i] || "");
  else if (a === "--dry-run") dryRun = true;
  else if (a === "--no-media") media = false;
  else if (a === "--videos") videos = true;
  else throw new Error(`Unknown option: ${a}`);
}
if (!workspace || !file) throw new Error("Usage: --workspace <brandId> --file <snapshot.json> [--export dataset.json] [--dry-run] [--no-media] [--videos]");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");

const snapshot = JSON.parse(await readFile(file, "utf8")) as Snapshot;
if (snapshot.version !== "exter-tiktok-snapshot-v1") throw new Error("Unsupported snapshot version.");
const domainKey = (d: string) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });

/** Fresh cover URLs: the public embed page lists each account's recent videos with signed covers. */
async function freshCovers(handle: string): Promise<Map<string, string>> {
  const covers = new Map<string, string>();
  try {
    const r = await fetch(`https://www.tiktok.com/embed/@${encodeURIComponent(handle)}`, { signal: AbortSignal.timeout(20000), headers: { "user-agent": UA } });
    const m = (await r.text()).match(/<script id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return covers;
    const walk = (o: unknown, depth = 0): unknown[] | null => {
      if (!o || typeof o !== "object" || depth > 8) return null;
      const rec = o as Record<string, unknown>;
      if (Array.isArray(rec.videoList)) return rec.videoList as unknown[];
      for (const v of Object.values(rec)) { const found = walk(v, depth + 1); if (found) return found; }
      return null;
    };
    for (const v of walk(JSON.parse(m[1])) || []) {
      const rec = v as Record<string, unknown>;
      if (typeof rec.id === "string" && typeof rec.coverUrl === "string" && rec.coverUrl.startsWith("https://")) covers.set(rec.id, rec.coverUrl);
    }
  } catch { /* covers are optional; posts still import */ }
  return covers;
}


const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
/** "12.5K" -> 12500, "1.1M" -> 1100000. Returns undefined when the text is not a count. */
function shownCount(text: string | undefined) {
  const m = /^([\d.]+)([KM]?)$/i.exec((text || "").trim());
  if (!m) return undefined;
  return Math.round(Number(m[1]) * (m[2].toUpperCase() === "M" ? 1e6 : m[2].toUpperCase() === "K" ? 1e3 : 1));
}
/** TikTok post ids carry their publish time in the top 32 bits. */
const idTime = (id: string) => Number(BigInt(id) >> 32n);
/** Reads one public post page for exact counters, caption and cover. Undefined if the page cannot be read. */
async function postDetail(author: string, kind: "video" | "photo", id: string): Promise<Record<string, any> | undefined> {
  try {
    const r = await fetch(`https://www.tiktok.com/@${encodeURIComponent(author)}/${kind}/${id}`, { signal: AbortSignal.timeout(20000), headers: { "user-agent": UA, "accept-language": "en-GB,en;q=0.9" } });
    const m = (await r.text()).match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    const it = m && JSON.parse(m[1])?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    if (!it || String(it.id) !== id) return undefined;
    const s = it.statsV2 || it.stats || {};
    const extra: any[] = Array.isArray(it.textExtra) ? it.textExtra : [];
    const images = Array.isArray(it.imagePost?.images) ? it.imagePost.images.slice(0, 3) : [];
    return {
      id, webVideoUrl: `https://www.tiktok.com/@${author}/${kind}/${id}`,
      text: it.desc || "", createTime: Number(it.createTime) || idTime(id),
      authorMeta: { name: author, nickName: it.author?.nickname },
      playCount: Number(s.playCount), diggCount: Number(s.diggCount), commentCount: Number(s.commentCount),
      shareCount: Number(s.shareCount), collectCount: Number(s.collectCount),
      videoMeta: { duration: it.video?.duration, coverUrl: it.video?.cover || it.imagePost?.cover?.imageURL?.urlList?.[0] },
      ...(images.length ? { imagePost: { images } } : {}),
      musicMeta: { musicName: it.music?.title },
      mentions: extra.map((x) => x.userUniqueId).filter(Boolean),
      hashtags: extra.map((x) => x.hashtagName).filter(Boolean),
    };
  } catch { return undefined; }
}

try {
  // The workspace's own brand only gets an account once a saved page exists. Create it if missing.
  const own = snapshot.brands.find((b) => b.workspace);
  if (own && !dryRun) await ensureOrganicAccounts(pool, workspace, [{ key: workspace, name: own.name, domain: own.domain }], ["TikTok"]);
  const accounts = (await pool.query(
    "SELECT * FROM organic_accounts WHERE workspace_id=$1 AND platform='TikTok' AND deleted_at IS NULL",
    [workspace],
  )).rows;
  if (!accounts.length) throw new Error("No TikTok organic accounts exist for this workspace. Open Data sources > Organic accounts once, then rerun.");

  // Match snapshot brands to accounts by domain, then name. Save the confirmed handle.
  const byHandle = new Map<string, Record<string, any>>();
  let workspaceHandle: string | null = null;
  for (const b of snapshot.brands) {
    const handle = organicHandle(b.handle);
    if (!handle) { console.log(`Skipped ${b.name}: invalid handle.`); continue; }
    const account = accounts.find((a) => domainKey(a.domain) === domainKey(b.domain))
      || accounts.find((a) => a.name.toLowerCase() === b.name.toLowerCase())
      || (b.workspace ? accounts.find((a) => a.brand_key === workspace) : undefined);
    if (!account) { console.log(`Not found in this workspace: ${b.name} (${b.domain}). Add it as a competitor first.`); continue; }
    if (account.handle && account.handle !== handle)
      console.log(`${b.name}: account already confirmed as @${account.handle}; posts by @${handle} are attached to it.`);
    if (!account.handle && !dryRun) {
      await pool.query(
        "UPDATE organic_accounts SET handle=$2,status='confirmed',confirmed_by='manual',error=NULL WHERE id=$1 AND handle IS NULL",
        [account.id, handle],
      );
      account.handle = handle;
    }
    // Brand hashtags let creator posts that only use the hashtag count as references.
    byHandle.set(handle, { ...account, handle: account.handle || handle, hashtags: [...new Set([...(account.hashtags || []), ...(b.hashtags || [])])] });
    if (b.workspace) workspaceHandle = handle;
    console.log(`${b.name} -> @${handle} (account ${account.id})`);
  }

  // One list of raw items in the public source's shape: saved snapshot posts first, then any exports.
  const items: { raw: Record<string, any>; creatorFor?: string }[] = [];
  let read = 0, fallback = 0;
  for (const p of snapshot.posts) {
    const kind = p.kind === "photo" ? "photo" : "video";
    let raw: Record<string, any> | undefined;
    if (p.views === undefined) {
      // Light entry: read the public post page for exact numbers; fall back to the grid count.
      raw = await postDetail(p.author, kind, p.id);
      if (raw) read++;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (raw) raw.mentions = [...new Set([...(raw.mentions || []), ...(p.mentions || [])])];
    else {
      if (p.views === undefined) fallback++;
      raw = {
        id: p.id,
        webVideoUrl: `https://www.tiktok.com/@${p.author}/${kind}/${p.id}`,
        text: p.caption || "",
        createTime: p.createTime ?? idTime(p.id),
        authorMeta: { name: p.author, nickName: p.nick },
        playCount: p.views ?? shownCount(p.viewsText),
        diggCount: p.likes, commentCount: p.comments, shareCount: p.shares, collectCount: p.saves,
        videoMeta: { duration: p.duration },
        mentions: p.mentions || [],
      };
    }
    items.push({ raw, creatorFor: p.creatorFor });
  }
  console.log(`Read ${read} post pages for exact numbers; ${fallback} use the rounded profile count only.`);
  for (const path of exportFiles) {
    const rows = JSON.parse(await readFile(path, "utf8"));
    if (!Array.isArray(rows)) throw new Error(`${path} is not a dataset export (expected a JSON array).`);
    for (const raw of rows) if (raw && typeof raw === "object") items.push({ raw });
    console.log(`Read ${rows.length} rows from ${path}`);
  }

  const storage = new AdMediaStorage({ images: { allowedHosts: TIKTOK_MEDIA_HOSTS }, videos: { allowedHosts: TIKTOK_MEDIA_HOSTS } });
  const coverCache = new Map<string, Map<string, string>>();
  const seen = new Set<string>();
  let saved = 0, skipped = 0, withMedia = 0;
  // Later rows (fresh exports) win over the saved snapshot for the same post.
  for (const { raw, creatorFor } of items.reverse()) {
    const author = organicHandle(raw.authorMeta?.name || raw.authorMeta?.uniqueId || raw.author?.uniqueId);
    const id = String(raw.id || "");
    if (id && seen.has(id)) continue;
    if (!author || !id) { skipped++; continue; }
    seen.add(id);
    const owner = byHandle.get(author) || byHandle.get(organicHandle(creatorFor) || workspaceHandle || "");
    if (!owner) { skipped++; continue; }
    if (media && !raw.videoMeta?.coverUrl) {
      if (!coverCache.has(author)) coverCache.set(author, await freshCovers(author));
      const cover = coverCache.get(author)?.get(id);
      if (cover) raw.videoMeta = { ...(raw.videoMeta || {}), coverUrl: cover };
    }
    const normal = normaliseOrganicPost(raw, snapshot.observedAt);
    if (!normal) { skipped++; console.log(`Rejected by normaliser: ${author}/${id}`); continue; }
    if (dryRun) { saved++; continue; }
    const ok = await saveOrganicPost(pool, owner, normal.post);
    if (!ok) { skipped++; continue; }
    saved++;
    if (media && (normal.media.posters.length || normal.media.images.length || (videos && normal.media.videos.length))) {
      const chosen = videos ? normal : { ...normal, media: { ...normal.media, videos: [] } };
      try { await retainOrganicMedia(pool, owner, chosen, storage); withMedia++; }
      catch (e) { console.log(`Media not stored for ${author}/${id}: ${(e as Error).message}`); }
    }
  }
  if (!dryRun) await refreshOrganicSignals(pool, workspace);
  console.log(`${dryRun ? "Dry run: would save" : "Saved"} ${saved} posts, ${withMedia} with media, ${skipped} skipped.`);

  const lives = (snapshot.lives || []).filter((l) => byHandle.has(l.handle));
  if (lives.length && !dryRun) console.log(`Saved ${await saveLiveSessions(pool, workspace, lives)} TikTok LIVE sessions.`);
  else if (lives.length) console.log(`Dry run: would save ${lives.length} TikTok LIVE sessions.`);
} finally {
  await pool.end();
}
