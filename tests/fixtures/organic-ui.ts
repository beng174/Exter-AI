/** Fictional browser responses only. Not imported by the production app. */
import {
  normaliseOrganicPost,
  organicSummary,
  organicRate,
  organicPlan,
} from "../../shared/organic/rules.js";
import type { OrganicView } from "../../shared/organic/types.js";
const at = "2026-11-29T09:00:00Z",
  plan = organicPlan(
    {
      APIFY_TIKTOK_ACTOR_ID: "fixture/tiktok-posts",
      APIFY_REQUEST_RESERVE_GBP: ".5",
      EXTER_AD_MEDIA_GBP_PER_USD: "1",
    },
    3,
  )!;
const accounts = [
  {
    id: "organic-own",
    brandKey: "fixture-meta",
    name: "Fixture Candle House",
    domain: "fixture-candle.example",
    platform: "TikTok" as const,
    handle: "fixturecandle",
    status: "connected",
    confirmedBy: "domain",
    enabled: true,
    candidates: [],
    hashtags: ["fixturecandle"],
    lastCheck: at,
    posts: 6,
    error: null,
    revision: 1,
    plan,
  },
  {
    id: "organic-rival",
    brandKey: "name:fixture hearth",
    name: "Fixture Hearth",
    domain: "fixture-hearth.example",
    platform: "TikTok" as const,
    handle: null,
    status: "needs_review",
    confirmedBy: null,
    enabled: false,
    candidates: [
      {
        handle: "fixturehearth",
        source: "profile" as const,
        sourceUrl: "https://www.tiktok.com/@fixturehearth",
        domainMatch: false,
        reason: "Confirm this public account.",
      },
    ],
    hashtags: [],
    lastCheck: null,
    posts: 0,
    error: null,
    revision: 1,
    plan: null,
  },
];
const captions = [
  "A quiet evening starts here. Our candle routine for winter. #fixturecandle #eveningroutine",
  "Gift wrapping, made simple. Three ideas for a thoughtful present. @fixturecandle #gifted #giftwrapping",
  "A warm welcome home. Watch the wick glow. @fixturecandle #ad #eveningroutine",
  "A fragrance shelf I keep coming back to. Use code RIVER10. @fixturecandle #shelfstyling",
  "Choose a little calm. A fresh batch from our candle workshop. #fixturecandle",
  "Our favourite winter scents. Which one would you choose? #fixturecandle",
];
const posts = captions.map((text, i) => {
  const author = [0, 4, 5].includes(i) ? "fixturecandle" : "riverwillow";
  const base = normaliseOrganicPost(
    {
      id: String(701 + i),
      webVideoUrl: `https://www.tiktok.com/@${author}/video/${701 + i}`,
      authorMeta: { name: author },
      createTimeISO: `2026-11-${String(28 - i).padStart(2, "0")}T12:00:00Z`,
      text,
      playCount: 14200 - i * 1750,
      diggCount: 850 - i * 80,
      commentCount: 34 - i * 3,
      shareCount: 70 - i * 7,
      collectCount: i === 5 ? undefined : 120 - i * 8,
      videoMeta: {
        duration: 12 + i * 4,
        downloadAddr: "https://video.tiktokcdn.com/fixture.mp4",
      },
      musicMeta: {
        musicId: "100",
        musicName: i % 2 ? "Quiet room" : "Winter morning",
      },
    },
    at,
  )!.post;
  return {
    ...base,
    accountId: "organic-own",
    brandKey: "fixture-meta",
    brandName: "Fixture Candle House",
    kind: author === "fixturecandle" ? "brand" : "creator",
    mediaStatus: i === 5 ? "expired" : "ready",
    thumbnail:
      i === 5
        ? null
        : `/api/organic/media/fixture-meta/${base.id}/${"1".repeat(64)}`,
    video:
      i === 0
        ? `/api/organic/media/fixture-meta/${base.id}/${"2".repeat(64)}`
        : null,
    hook: i % 2 ? "demo" : "problem",
    analysis:
      i === 5
        ? null
        : {
            hook: i % 2 ? "demo" : "problem",
            angle: "gifting",
            fields: {
              hook_type: { value: "demo", confidence: 0.9 },
              hook: { value: "A candle lighting at dusk", confidence: 0.9 },
              angle: { value: "gifting", confidence: 0.9 },
              keyClaims: [{ value: "Made in small batches", confidence: 0.8 }],
              onScreenText: [
                { value: "A quiet evening starts here", confidence: 0.9 },
              ],
            },
            cost: { estimatedGbp: 0.004, heldGbp: 0, basis: "token_estimate" },
          },
    matchedBy: [
      author === "fixturecandle" ? "Official account" : "Brand mention",
    ],
  };
});
const groups: OrganicView["groups"] = [];
for (const [dimension, key] of [
  ["Format", "format"],
  ["Hook", "hook"],
  ["Sound", "sound"],
  ["Disclosure", "disclosure"],
] as const) {
  const names = [
    ...new Set(
      posts.map((p) => (key === "sound" ? p.sound!.name! : String(p[key]))),
    ),
  ];
  for (const name of names) {
    const selected = posts.filter(
        (p) => (key === "sound" ? p.sound?.name : p[key]) === name,
      ),
      summary = organicSummary(selected, "2026-08-31", "2026-11-28");
    groups.push({
      dimension,
      name,
      posts: selected.length,
      views: summary.views,
      engagement: summary.engagement,
      sample: summary.sample,
    });
  }
}
const summary = organicSummary(posts, "2026-08-31", "2026-11-28");
const data: OrganicView = {
  accounts,
  selected: "organic-own",
  configured: true,
  quote: { hash: "fixture-cost", plan },
  posts,
  total: 6,
  offset: 0,
  limit: 24,
  summary: {
    posts: summary.posts,
    views: summary.views,
    viewSample: 6,
    engagement: summary.engagement,
    engagementSample: summary.sample,
    frequency: summary.frequency,
    lastCheck: at,
  },
  groups,
  creators: ["gifted", "paid", "affiliate"].map((type) => ({
    handle: "riverwillow",
    type: type as any,
    posts: 1,
    views: posts.find((p) => p.disclosure === type)!.views,
    first: "2026-11-25",
    last: "2026-11-27",
  })),
  trends: [
    {
      theme: "eveningroutine",
      basis: "Observed",
      week: "2026-11-23",
      accounts: 1,
      posts: 1,
      views: 10700,
    },
    {
      theme: "gifting",
      basis: "Modelled",
      week: "2026-11-23",
      accounts: 1,
      posts: 3,
      views: 32100,
    },
  ],
  runs: [
    {
      id: "organic-run",
      accountId: "organic-own",
      status: "running",
      kind: "collect",
      posts: 6,
      startedAt: at,
      error: null,
      held: 0.5,
      cost: 0.035,
      providerRuns: [
        { id: "fixtureOrganicRun001", status: "RUNNING", found: 6 },
      ],
    },
  ],
  from: "2026-08-31",
  to: "2026-11-28",
  coverage:
    "The partnership register covers EEA creators. UK posts come from public feeds.",
  sample: false,
};
process.stdout.write(
  JSON.stringify({
    data,
    quote: {
      hash: "fixture-cost",
      plan,
      remainingGbp: 14.5,
      analysisReserveGbp: 0.05,
      analysisRemainingGbp: 8,
    },
    creators: data.creators.map((r) => ({
      ...r,
      brands: [{ id: "organic-own", name: "Fixture Candle House" }],
    })),
  }),
);
