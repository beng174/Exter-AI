import test from "node:test";
import assert from "node:assert/strict";
import {
  handleCandidates,
  profileCandidate,
  normaliseOrganicPost,
  referencesBrand,
  disclosure,
  organicRate,
  organicSummary,
  organicPlan,
  organicUrl,
  domainMatches,
  organicResponse,
} from "../shared/organic/rules.js";
import { organicLookups, organicWindow } from "../server/organic/jobs.js";
import { resolveNavigation, navigation } from "../src/navigation.js";
const now = "2026-11-29T12:00:00Z",
  raw = (patch: Record<string, unknown> = {}) => ({
    id: "701",
    webVideoUrl:
      "https://www.tiktok.com/@rivercreator/video/701?tracking=discard",
    authorMeta: { name: "rivercreator", nickName: "River Lane" },
    createTimeISO: "2026-11-10T11:00:00Z",
    text: "My Northwick bottles #northwickbottles @northwick",
    playCount: 1000,
    diggCount: 50,
    commentCount: 10,
    shareCount: 5,
    videoMeta: {
      duration: 12.9,
      downloadAddr: "https://video.tiktokcdn.com/temporary.mp4?token=PRIVATE",
      coverUrl: "https://image.ibyteimg.com/cover.jpg?secret=PRIVATE",
    },
    musicMeta: { musicId: "100", musicName: "Quiet day" },
    ...patch,
  });
const brand = {
  name: "Northwick",
  handle: "northwick",
  hashtags: ["northwickbottles"],
};
test("OR-01 automatic confirmation requires an exact website domain or exact name and bio link", () => {
  assert.equal(
    handleCandidates(
      ["https://www.tiktok.com/@northwick"],
      "northwick.example",
      "website",
      "https://www.northwick.example/",
      true,
    )[0].domainMatch,
    true,
  );
  assert.equal(
    handleCandidates(
      ["https://www.tiktok.com/@northwick"],
      "northwick.example",
      "page",
      "https://www.facebook.com/123",
      false,
    )[0].domainMatch,
    false,
  );
  assert.equal(
    profileCandidate(
      "northwick",
      "https://northwick.example/shop",
      "Northwick",
      "Northwick",
      "northwick.example",
    )?.domainMatch,
    true,
  );
  assert.equal(
    profileCandidate(
      "northwick",
      "https://northwick.example.evil.test",
      "Northwick",
      "Northwick",
      "northwick.example",
    )?.domainMatch,
    false,
  );
  assert.equal(
    profileCandidate(
      "northwick",
      "https://northwick.example",
      "Northwick fan",
      "Northwick",
      "northwick.example",
    )?.domainMatch,
    false,
  );
  assert.equal(
    domainMatches("https://northwick.example@evil.test/", "northwick.example"),
    false,
  );
  assert.equal(organicUrl("https://evil.test/@northwick/video/1"), null);
});

test("OR-05/06 latest observations, earned baselines and unmatched samples never invent a score", () => {
  const post = normaliseOrganicPost(raw(), now)!.post;
  const baseline = Array.from({ length: 10 }, (_, i) => ({
    ...post,
    id: String(800 + i),
    disclosure: "earned" as const,
    likes: 10 + i,
    comments: 0,
    shares: 0,
    views: 1000,
  }));
  assert.equal(organicResponse(baseline.slice(0, 9), [post]), null);
  assert.equal(organicResponse(baseline, []), null);
  assert.equal(
    organicResponse(baseline, [{ ...post, disclosure: "paid" }]),
    null,
  );
  assert.equal(
    organicResponse(baseline, [{ ...post, promotional: true }]),
    null,
  );
  const result = organicResponse(baseline, [post])!;
  assert.equal(result.sample, 10);
  assert(Math.abs(result.baseline - 0.0145) < 1e-12);
  assert(Math.abs(result.value - 0.065 / 0.0145) < 1e-12);
  assert.equal(
    organicResponse(
      baseline.map((p) => ({ ...p, likes: 0 })),
      [post],
    ),
    null,
  );
  const updated = { ...post, views: 2000, observedAt: "2026-11-29T13:00:00Z" };
  assert.equal(
    organicSummary([post, updated], "2026-11-01", "2026-11-29").posts,
    1,
  );
  assert.equal(
    organicSummary([updated, post], "2026-11-01", "2026-11-29").views,
    2000,
  );
});
test("OR-02 normalisation keeps exact counts, missing saves, public dates and ephemeral media separately", () => {
  const row = normaliseOrganicPost(raw(), now)!;
  assert.equal(row.post.views, 1000);
  assert.equal(row.post.saves, null);
  assert.equal(row.post.duration, 12.9);
  assert.equal(row.post.sound?.name, "Quiet day");
  assert.equal(row.post.author, "rivercreator");
  assert.equal(row.post.url, "https://www.tiktok.com/@rivercreator/video/701");
  assert(!JSON.stringify(row.post).includes("PRIVATE"));
  assert(row.media.videos[0].includes("PRIVATE"));
  assert.equal(
    normaliseOrganicPost(raw({ playCount: "1.2K" }), now)?.post.views,
    null,
  );
  assert.equal(
    normaliseOrganicPost(raw({ playCount: 0, collectCount: 0 }), now)?.post
      .saves,
    0,
  );
  assert.equal(normaliseOrganicPost(raw({ isPrivate: true }), now), null);
  assert.equal(normaliseOrganicPost(raw({ id: "702" }), now), null);
  assert.equal(
    normaliseOrganicPost(raw({ authorMeta: { name: "another" } }), now),
    null,
  );
  const photo = normaliseOrganicPost(
    raw({
      webVideoUrl: "https://www.tiktok.com/@rivercreator/photo/701",
      videoMeta: null,
      isSlideshow: true,
      imagePost: {
        images: [
          { imageURL: { urlList: ["https://image.tiktokcdn.com/a.jpg"] } },
          { imageURL: { urlList: ["https://image.tiktokcdn.com/b.jpg"] } },
        ],
      },
    }),
    now,
  )!;
  assert.equal(photo.post.format, "carousel");
  assert.equal(photo.media.images.length, 2);
});
test("OR-03 only clear brand references survive, never category or substring matches", () => {
  const post = normaliseOrganicPost(raw(), now)!.post;
  assert.deepEqual(referencesBrand(post, brand), [
    "Brand mention",
    "Brand hashtag",
    "Brand name",
  ]);
  assert.deepEqual(
    referencesBrand(
      {
        ...post,
        caption: "A reusable water bottle #bottles",
        hashtags: ["bottles"],
        mentions: [],
      },
      brand,
    ),
    [],
  );
  assert.deepEqual(
    referencesBrand(
      {
        ...post,
        caption: "Northwickshire has nice bottles",
        hashtags: [],
        mentions: [],
      },
      brand,
    ),
    [],
  );
  assert.deepEqual(
    referencesBrand(
      {
        ...post,
        caption: null,
        hashtags: [],
        mentions: [],
        brandNames: ["Northwick"],
      },
      brand,
    ),
    ["Brand name"],
  );
});
test("OR-03 disclosures preserve all flags with explicit precedence and brand self-promotion", () => {
  assert.deepEqual(disclosure("#gifted #ad use code RIVER10", null), {
    type: "paid",
    flags: ["paid", "gifted", "affiliate"],
    promotional: false,
  });
  assert.equal(disclosure("An ordinary day", "Paid partnership").type, "paid");
  assert.equal(disclosure("#gifted", null).type, "gifted");
  assert.equal(disclosure("use my code RIVER10", null).type, "affiliate");
  assert.equal(disclosure("I am glad", null).type, "earned");
  assert.equal(disclosure("#adventure", null).type, "earned");
  assert.equal(disclosure(null, "Promotional content", true).promotional, true);
  assert.equal(disclosure(null, "Promotional content", true).type, "earned");
});
test("OR-05 aggregate engagement uses the same observed numerator and excludes incomplete denominators", () => {
  const a = normaliseOrganicPost(raw(), now)!.post,
    b = {
      ...a,
      id: "702",
      views: 100,
      likes: 10,
      comments: 0,
      shares: 0,
      saves: 999,
    },
    missing = { ...a, id: "703", views: 90000, shares: null };
  assert.equal(organicRate(a), 0.065);
  assert.equal(organicRate({ ...a, views: 0 }), null);
  assert.equal(organicRate(missing), null);
  const result = organicSummary([a, b, missing], "2026-11-01", "2026-11-14");
  assert.equal(result.engagement, (75 / 1100) * 100);
  assert.equal(result.sample, 2);
  assert.equal(result.frequency, 1.5);
  assert.equal(result.views, 91100);
});
test("OR-02 paid plan caps, completed dates and own-profile inputs are explicit", () => {
  const env = {
    APIFY_TIKTOK_ACTOR_ID: "fixture/tiktok-posts",
    APIFY_REQUEST_RESERVE_GBP: ".5",
    EXTER_AD_MEDIA_GBP_PER_USD: "1",
  };
  assert.equal(organicPlan(env, 2)?.maximumGbp, 5);
  assert.equal(
    organicPlan({ ...env, APIFY_REQUEST_RESERVE_GBP: "0" }, 2),
    null,
  );
  assert.equal(organicPlan(env, 2, 201), null);
  assert.equal(organicPlan(env, 11), null);
  const date = organicWindow(new Date("2026-11-29T00:30:00Z"));
  assert.equal(date.to, "2026-11-28");
  assert.equal((Date.parse(date.to) - Date.parse(date.from)) / 864e5, 89);
  const lookups = organicLookups(
    { handle: "northwick", name: "Northwick", hashtags: ["northwickbottles"] },
    date.from,
    date.to,
    100,
  );
  assert.equal(lookups.length, 3);
  assert.deepEqual(lookups[0].input.profiles, ["northwick"]);
  assert.deepEqual(lookups[0].input.profileScrapeSections, ["videos"]);
  assert.equal(lookups[0].input.shouldDownloadVideos, false);
  assert.equal(
    resolveNavigation("/?view=organic&brandId=workspace&author=river").id,
    "organic",
  );
  assert(navigation.find((n) => n.id === "organic")?.ready);
});
