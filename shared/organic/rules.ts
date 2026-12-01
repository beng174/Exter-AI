import type {
  Disclosure,
  OrganicCandidate,
  OrganicPlan,
  OrganicPost,
} from "./types.js";
export const ORGANIC_VERSION = "organic-v1";
export const ORGANIC_REGISTER_COVERAGE =
  "The partnership register covers EEA creators. UK posts come from public feeds.";
const record = (v: unknown): Record<string, any> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, any>)
    : {};
export function organicHandle(value: unknown) {
  if (typeof value !== "string") return null;
  const handle = value.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9._]{2,24}$/.test(handle) &&
    !handle.startsWith(".") &&
    !handle.endsWith(".")
    ? handle
    : null;
}
export function organicUrl(value: unknown) {
  try {
    const u = new URL(String(value));
    if (
      u.protocol !== "https:" ||
      !["www.tiktok.com", "tiktok.com"].includes(u.hostname) ||
      u.username ||
      u.password ||
      u.port
    )
      return null;
    const m = u.pathname.match(
      /^\/@([a-zA-Z0-9._]{2,24})\/(video|photo)\/(\d{1,30})\/?$/,
    );
    return m && organicHandle(m[1])
      ? {
          id: m[3],
          author: organicHandle(m[1])!,
          url: `https://www.tiktok.com/@${organicHandle(m[1])}/${m[2]}/${m[3]}`,
        }
      : null;
  } catch {
    return null;
  }
}
export function domainName(value: unknown) {
  try {
    const u = new URL(
      String(value).includes("://")
        ? String(value)
        : "https://" + String(value),
    );
    return u.protocol === "https:" && !u.username && !u.password && !u.port
      ? u.hostname.toLowerCase().replace(/^www\./, "")
      : null;
  } catch {
    return null;
  }
}
export function domainMatches(link: unknown, domain: string) {
  const host = domainName(link),
    own = domainName(domain);
  return Boolean(host && own && (host === own || host.endsWith("." + own)));
}
export function handleCandidates(
  links: string[],
  domain: string,
  source: OrganicCandidate["source"],
  sourceUrl: string,
  websiteTrusted = false,
  platform = "TikTok",
): OrganicCandidate[] {
  const found = new Map<string, OrganicCandidate>();
  for (const link of links) {
    try {
      const u = new URL(link);
      if (
        !(platform==="Instagram"?["www.instagram.com","instagram.com"]:["www.tiktok.com", "tiktok.com"]).includes(u.hostname) ||
        u.protocol !== "https:"
      )
        continue;
      const handle = organicHandle(u.pathname.match(platform==="Instagram"?/^\/([^/]+)\/?$/:/^\/@([^/]+)\/?$/)?.[1]);
      if (!handle) continue;
      const domainMatch = websiteTrusted && domainMatches(sourceUrl, domain);
      found.set(handle, {
        handle,
        source,
        sourceUrl,
        domainMatch,
        reason: domainMatch
          ? "Linked from the brand website."
          : "Confirm this public account.",
      });
    } catch {}
  }
  return [...found.values()].slice(0, 3);
}
export function profileCandidate(
  handle: unknown,
  bioLink: unknown,
  name: unknown,
  brandName: string,
  domain: string,
  platform="TikTok",
): OrganicCandidate | null {
  const h = organicHandle(handle);
  if (!h) return null;
  const exact =
    String(name || "")
      .trim()
      .toLocaleLowerCase() === brandName.trim().toLocaleLowerCase();
  return {
    handle: h,
    source: "profile",
    sourceUrl: platform==="Instagram"?`https://www.instagram.com/${h}/`:`https://www.tiktok.com/@${h}`,
    domainMatch: exact && domainMatches(bioLink, domain),
    reason:
      exact && domainMatches(bioLink, domain)
        ? "Name and website match."
        : "Confirm this public account.",
  };
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrase = (text: string, name: string) =>
  Boolean(name.trim()) &&
  new RegExp(
    `(^|[^\\p{L}\\p{N}_])${escape(name.trim()).replace(/\s+/g, "\\s+")}($|[^\\p{L}\\p{N}_])`,
    "iu",
  ).test(text);
export function referencesBrand(
  post: Pick<
    OrganicPost,
    "author" | "caption" | "hashtags" | "mentions" | "brandNames"
  >,
  brand: { name: string; handle: string | null; hashtags: string[] },
) {
  const found: string[] = [];
  if (brand.handle && post.author === brand.handle)
    found.push("Official account");
  if (
    brand.handle &&
    (post.mentions.includes(brand.handle) ||
      phrase(post.caption || "", "@" + brand.handle))
  )
    found.push("Brand mention");
  if (post.hashtags.some((tag) => brand.hashtags.includes(tag.toLowerCase())))
    found.push("Brand hashtag");
  if (
    phrase(post.caption || "", brand.name) ||
    post.brandNames.some(
      (name) => name.toLowerCase() === brand.name.toLowerCase(),
    )
  )
    found.push("Brand name");
  return found;
}
export function disclosure(
  caption: string | null,
  label: string | null,
  authorIsBrand = false,
) {
  const text = (caption || "").toLowerCase(),
    flags: string[] = [];
  if (
    /paid partnership|branded content/i.test(label || "") ||
    /(?:^|\s)#(?:ad|advert|advertisement|sponsored)(?=\s|[.,!?:;]|$)/i.test(
      text,
    )
  )
    flags.push("paid");
  if (/(?:^|\s)#gifted(?=\s|[.,!?:;]|$)|\bgifted by\b/i.test(text))
    flags.push("gifted");
  if (
    /#affiliate\b|\b(?:earn|earns|earning) (?:a )?commission\b|\b(?:use|with|discount) (?:my |the )?code\s+[a-z0-9_-]{3,20}\b/i.test(
      text,
    )
  )
    flags.push("affiliate");
  const promotional = authorIsBrand && /promotional content/i.test(label || "");
  return { type: (flags[0] || "earned") as Disclosure, flags, promotional };
}
export function observedCount(value: unknown): number | null {
  if (typeof value === "string" && /^\d+(?:,\d{3})*$/.test(value))
    value = Number(value.replaceAll(",", ""));
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}
function clean(v: unknown, secrets: string[], max = 4000): string | null {
  if (typeof v !== "string") return null;
  let text = v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  for (const secret of secrets.filter(Boolean))
    text = text.split(secret).join("[redacted]");
  return (
    text
      .replace(/https?:\/\/[^\s<>"']+/g, (raw) => {
        try {
          const u = new URL(raw);
          return u.origin + u.pathname;
        } catch {
          return "[link removed]";
        }
      })
      .slice(0, max) || null
  );
}
export function normaliseOrganicPost(
  value: unknown,
  observedAt: string,
  secrets: string[] = [],
): {
  post: OrganicPost;
  media: { images: string[]; posters: string[]; videos: string[] };
} | null {
  const r = record(value),
    author = record(r.authorMeta || r.author),
    stats = record(r.stats),
    vm = record(r.videoMeta),
    music = record(r.musicMeta || r.music);
  if (
    r.isPrivate === true ||
    author.privateAccount === true ||
    author.isPrivate === true
  )
    return null;
  const identity = organicUrl(r.webVideoUrl || r.url);
  if (!identity || secrets.some((s) => s && identity.url.includes(s)))
    return null;
  if (
    r.id !== undefined &&
    /^\d+$/.test(String(r.id)) &&
    String(r.id) !== identity.id
  )
    return null;
  const named = organicHandle(
    author.uniqueId || author.unique_id || author.name,
  );
  if (named && named !== identity.author) return null;
  const published = new Date(
    r.createTimeISO ||
      r.publishedAt ||
      (typeof r.createTime === "number" ? r.createTime * 1000 : ""),
  );
  if (!Number.isFinite(published.getTime())) return null;
  const caption = clean(r.text || r.desc || r.caption, secrets),
    tags = Array.isArray(r.hashtags)
      ? r.hashtags.map((t) => (typeof t === "string" ? t : record(t).name))
      : [],
    mentions = Array.isArray(r.mentions)
      ? r.mentions.map((t) => (typeof t === "string" ? t : record(t).uniqueId))
      : [];
  const hashtags = [
    ...new Set(
      [...tags, ...(caption?.match(/#[\p{L}\p{N}_]+/gu) || [])]
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.replace(/^#/, "").toLowerCase())
        .filter((t) => /^[\p{L}\p{N}_]{1,80}$/u.test(t)),
    ),
  ].slice(0, 50);
  const mentioned = [
    ...new Set(
      [...mentions, ...(caption?.match(/@[a-zA-Z0-9._]+/g) || [])]
        .map(organicHandle)
        .filter((h): h is string => Boolean(h)),
    ),
  ].slice(0, 50);
  const urls = (values: unknown[]) =>
    [
      ...new Set(
        values.filter(
          (v): v is string =>
            typeof v === "string" &&
            v.length < 20000 &&
            v.startsWith("https://"),
        ),
      ),
    ].slice(0, 10);
  const images = urls(
    (Array.isArray(r.imagePost?.images) ? r.imagePost.images : []).map(
      (v: unknown) =>
        typeof v === "string"
          ? v
          : typeof record(v).imageURL === "string"
            ? record(v).imageURL
            : record(record(v).imageURL).urlList?.[0] ||
              record(record(v).image_url).url_list?.[0] ||
              record(v).url,
    ),
  );
  const videos = urls([
      vm.downloadAddr,
      vm.playAddr,
      r.videoDownloadUrl,
      r.videoUrl,
      ...(Array.isArray(r.mediaUrls) && !images.length ? r.mediaUrls : []),
    ]),
    posters = urls([vm.coverUrl, vm.originalCoverUrl, r.coverUrl]);
  const labelText = clean(r.commercialContentLabel || r.label, secrets, 100);
  const publishedLabel = /paid partnership|branded content/i.test(
    labelText || "",
  )
    ? "Paid partnership"
    : /promotional content/i.test(labelText || "")
      ? "Promotional content"
      : null;
  const info = disclosure(caption, publishedLabel);
  const n = (...v: unknown[]) =>
    v.map(observedCount).find((v) => v !== null) ?? null;
  return {
    post: {
      ...identity,
      platform: "TikTok",
      publishedAt: published.toISOString(),
      caption,
      hashtags,
      mentions: mentioned,
      sound: Object.keys(music).length
        ? {
            id: clean(String(music.musicId || music.id || ""), secrets, 100),
            name: clean(music.musicName || music.title, secrets, 300),
          }
        : null,
      views: n(r.playCount, r.videoViewCount, stats.playCount, stats.viewCount),
      likes: n(r.diggCount, r.likes, stats.diggCount, stats.likeCount),
      comments: n(r.commentCount, stats.commentCount),
      shares: n(r.shareCount, stats.shareCount),
      saves: n(r.collectCount, r.saveCount, stats.collectCount),
      duration:
        typeof vm.duration === "number" &&
        vm.duration > 0 &&
        vm.duration < 36000
          ? vm.duration
          : typeof r.duration === "number" &&
              r.duration > 0 &&
              r.duration < 36000
            ? r.duration
            : null,
      format:
        images.length > 1 || r.isSlideshow === true
          ? "carousel"
          : images.length
            ? "static_image"
            : videos.length || r.videoMeta
              ? "video"
              : null,
      observedAt,
      disclosure: info.type,
      disclosureFlags: info.flags,
      promotional: false,
      publishedLabel,
      brandNames: Array.isArray(r.brand_names)
        ? r.brand_names
            .map((v) => clean(v, secrets, 100))
            .filter((v): v is string => Boolean(v))
            .slice(0, 20)
        : [],
    },
    media: { images, posters, videos },
  };
}
export function interactions(
  p: Pick<OrganicPost, "likes" | "comments" | "shares"> & {platform?:string},
) {
  return p.likes === null || p.comments === null || p.platform!=="Instagram"&&p.shares === null
    ? null
    : p.likes + p.comments + (p.platform==="Instagram"?0:p.shares!);
}
export function organicRate(
  p: Pick<OrganicPost, "likes" | "comments" | "shares" | "views"> & {platform?:string},
) {
  const n = interactions(p);
  return n === null || p.views === null || p.views <= 0 ? null : n / p.views;
}

/** OR-06: median response against an eligible same-brand/format baseline. */
export function organicResponse(
  baseline: readonly OrganicPost[],
  matched: readonly OrganicPost[],
) {
  const eligible = (posts: readonly OrganicPost[]) => {
    const latest = new Map<string, OrganicPost>();
    for (const post of posts) {
      const key = post.platform + ":" + post.id,
        prior = latest.get(key);
      if (!prior || prior.observedAt <= post.observedAt) latest.set(key, post);
    }
    return [...latest.values()]
      .filter((p) => p.disclosure === "earned" && !p.promotional)
      .map(organicRate)
      .filter((n): n is number => n !== null);
  };
  const median = (values: number[]) => {
    const sorted = values.toSorted((a, b) => a - b),
      middle = Math.floor(sorted.length / 2);
    return sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const rates = eligible(baseline),
    matches = eligible(matched);
  if (rates.length < 10 || !matches.length || median(rates) <= 0) return null;
  return {
    value: median(matches) / median(rates),
    baseline: median(rates),
    sample: rates.length,
  };
}
export function organicSummary(input: OrganicPost[], from: string, to: string) {
  const selected = new Map<string, OrganicPost>();
  for (const post of input) {
    const key = post.platform + ":" + post.id,
      previous = selected.get(key);
    if (!previous || previous.observedAt <= post.observedAt)
      selected.set(key, post);
  }
  const posts = [...selected.values()],
    eligible = posts.filter((p) => organicRate(p) !== null);
  return {
    posts: new Set(posts.map((p) => p.platform + ":" + p.id)).size,
    views: posts.some((p) => p.views !== null)
      ? posts.reduce((n, p) => n + (p.views ?? 0), 0)
      : null,
    engagement: eligible.length && new Set(eligible.map(p=>p.platform)).size===1
      ? (eligible.reduce((n, p) => n + interactions(p)!, 0) /
          eligible.reduce((n, p) => n + p.views!, 0)) *
        100
      : null,
    sample: eligible.length,
    frequency:
      (posts.length /
        (Math.floor((Date.parse(to) - Date.parse(from)) / 86400000) + 1)) *
      7,
  };
}
export function organicPlan(
  env: Record<string, string | undefined>,
  queryCount: number,
  maxPosts = 100,
  maxSteps = 10,
  platform = "TikTok",
): OrganicPlan | null {
  const actor = (platform==="Instagram"?env.APIFY_INSTAGRAM_ACTOR_ID:env.APIFY_TIKTOK_ACTOR_ID)?.replace("/", "~"),
    reserveGbp = Number(env.APIFY_REQUEST_RESERVE_GBP),
    conversion = Number(env.EXTER_AD_MEDIA_GBP_PER_USD);
  return actor &&
    /^[a-zA-Z0-9_-]+(?:~[a-zA-Z0-9_-]+)?$/.test(actor) &&
    reserveGbp > 0 &&
    reserveGbp <= 10000 &&
    conversion > 0 &&
    conversion <= 2 &&
    reserveGbp / conversion >= 0.01 &&
    Number.isInteger(maxPosts) &&
    maxPosts > 0 &&
    maxPosts <= 200 &&
    Number.isInteger(maxSteps) &&
    maxSteps >= queryCount &&
    maxSteps <= 50
    ? {
        actor,
        reserveGbp,
        conversion,
        maxPosts,
        maxSteps,
        queryCount,
        maximumGbp: Math.round(reserveGbp * maxSteps * 1e6) / 1e6,
        version: ORGANIC_VERSION,
      }
    : null;
}

/** Instagram public post inputs. Counts stay null when the public source omits them. */
export function normaliseInstagramPost(value:unknown,observedAt:string,secrets:string[]=[]):ReturnType<typeof normaliseOrganicPost>{
 const r=record(value),owner=record(r.owner),author=organicHandle(r.ownerUsername||owner.username||r.username);if(!author||r.isPrivate===true||owner.isPrivate===true)return null;
 let u:URL;try{u=new URL(r.url||`https://www.instagram.com/p/${r.shortCode}/`);}catch{return null;}if(u.protocol!=='https:'||!['www.instagram.com','instagram.com'].includes(u.hostname)||u.username||u.password||u.port)return null;
 const code=u.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]{1,50})\/?$/);if(!code)return null;
 const date=new Date(r.timestamp||r.publishedAt||'');if(!Number.isFinite(date.getTime()))return null;
 const caption=clean(r.caption,secrets),urls=(v:unknown[])=>[...new Set(v.filter((s):s is string=>typeof s==='string'&&s.startsWith('https://')&&s.length<20000))].slice(0,10),children=Array.isArray(r.childPosts)?r.childPosts:[],videos=urls([r.videoUrl,...children.map((c:any)=>c.videoUrl)]),images=urls(children.length?children.filter((c:any)=>!c.videoUrl).map((c:any)=>c.displayUrl):videos.length?[]:[r.displayUrl]),posters=urls(videos.length?[r.displayUrl,...children.filter((c:any)=>c.videoUrl).map((c:any)=>c.displayUrl)]:[]),label=r.isSponsored===true?'Paid partnership':null,d=disclosure(caption,label);
 return {post:{id:code[2],author,url:`https://www.instagram.com/${code[1]}/${code[2]}/`,platform:'Instagram',publishedAt:date.toISOString(),caption,hashtags:[...new Set((caption?.match(/#[\p{L}\p{N}_]+/gu)||[]).map(t=>t.slice(1).toLowerCase()))].slice(0,50),mentions:[...new Set((caption?.match(/@[a-zA-Z0-9._]+/g)||[]).map(organicHandle).filter((s):s is string=>Boolean(s)))],sound:null,views:observedCount(r.videoViewCount??r.videoPlayCount??r.viewsCount),likes:observedCount(r.likesCount),comments:observedCount(r.commentsCount),shares:null,saves:null,duration:typeof r.videoDuration==='number'&&r.videoDuration>0?r.videoDuration:null,format:children.length>1||r.type==='Sidecar'?'carousel':videos.length||r.type==='Video'?'video':images.length?'static_image':null,observedAt,disclosure:d.type,disclosureFlags:d.flags,promotional:false,publishedLabel:label,brandNames:[]},media:{images,posters,videos}};
}
export function normalisePlatformPost(value:unknown,observedAt:string,secrets:string[]=[],platform='TikTok'){return platform==='Instagram'?normaliseInstagramPost(value,observedAt,secrets):normaliseOrganicPost(value,observedAt,secrets);}
