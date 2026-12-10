import { evaluateCreator, nextCreatorRefresh, type CreatorBrief, type DiscoveryProfile, type DiscoveryCreator } from "../../shared/creator-discovery.js";
export const creatorBrief: CreatorBrief = { category: "candles", keywords: ["home fragrance", "evening routine"], hashtags: ["candlefixture"], competitors: ["fictional_shop"], country: "GB", minFollowers: 1000, maxFollowers: 100000, seeds: ["fixture_seed"], exclusions: ["excluded_fixture"], styles: ["Tutorial", "Lifestyle"], target: 40 };
export function creatorProfile(overrides: Partial<DiscoveryProfile> = {}): DiscoveryProfile {
  return { screening:{version:1,category:"Digital creator",personalAccount:false,linkKind:"blog",businessAddress:false,openingHours:false,shopOwner:false,observedAt:"2026-11-10T00:00:00.000Z"},growth:{from:"2026-10-10T00:00:00.000Z",to:"2026-11-10T00:00:00.000Z",previousFollowers:9500,followers:10000}, handle: "fixture_creator", name: "Harper Rowan", bio: "I am a UK based lifestyle creator. Candles and home fragrance tutorials.", website: "https://fixture-example.co.uk/blog", businessEmail: null, private: false, accountKind: "creator", related: [], appearsInAds: [],
    posts: Array.from({ length: 12 }, (_, i) => ({ id: String(1000 + i), url: `https://www.instagram.com/p/fixture${i}/`, altText:"A person talking to camera",caption: i === 0 ? "#ad @fictional_shop candles home fragrance evening routine tutorial" : "Candles, home fragrance and evening routine tutorial. My favourite colour.", at: new Date(Date.UTC(2026, 10, 10 - i * 2)).toISOString(), likes: 200 + i * 10, comments: 10, thumbnail: null, location: i < 2 ? "London" : undefined })),
    followers: 10000, mediaCount: 230, verification: "Verified", verificationReason: "Numbers checked through the official API.", checkedAt: "2026-11-10T00:00:00.000Z", discoveredAt: "2026-11-10T00:00:00.000Z", audit: { observedAt:"2026-11-10T00:00:00.000Z",postIds:["1000","1001","1002"],sampledPosts: 3, comments: 20, repeatedFraction: .1, genericFraction:.1,emojiFraction:.1 }, ...overrides };
}
export function creatorRow(overrides: Partial<DiscoveryProfile> = {}, brief = creatorBrief, version = "fixture-brief"): DiscoveryCreator { const profile = creatorProfile(overrides); return { profile, evaluation: evaluateCreator(profile, brief, [creatorProfile({ handle: "fixture_seed" })]), saved: false, briefVersion: version, nextRefreshAt: nextCreatorRefresh(profile.checkedAt!) }; }

/** Integration suites use a real database clock; keep their recorded cadence recent. */
export function currentCreatorProfile(overrides: Partial<DiscoveryProfile> = {}): DiscoveryProfile {
  const profile=creatorProfile(),at=new Date();at.setUTCHours(0,0,0,0);at.setUTCDate(at.getUTCDate()-1);
  const delta=at.getTime()-Date.parse(profile.checkedAt!);
  const shift=(value:string)=>new Date(Date.parse(value)+delta).toISOString();
  return {...profile,
    checkedAt:shift(profile.checkedAt!),discoveredAt:shift(profile.discoveredAt),
    posts:profile.posts.map(post=>({...post,at:post.at?shift(post.at):post.at})),
    screening:profile.screening?{...profile.screening,observedAt:shift(profile.screening.observedAt)}:profile.screening,
    growth:profile.growth?{...profile.growth,from:shift(profile.growth.from),to:shift(profile.growth.to)}:profile.growth,
    audit:profile.audit?{...profile.audit,observedAt:profile.audit.observedAt?shift(profile.audit.observedAt):undefined}:profile.audit,
    ...overrides};
}
