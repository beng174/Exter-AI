// OR-01..07: disposable Postgres and fictional public/source fixtures only.
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "../server/infrastructure/database.js";
import {
  ensureOrganicAccounts,
  saveOrganicPost,
  refreshOrganicSignals,
} from "../server/organic/store.js";
import {
  enqueueOrganic,
  stepOrganic,
  scheduleOrganic,
} from "../server/organic/jobs.js";
import { organicQuote, readOrganic } from "../server/organic/read.js";
import { forgetOrganic } from "../server/organic/privacy.js";
import { normaliseOrganicPost } from "../shared/organic/rules.js";
import { ApifyCreatorProvider } from "../server/creators/apify.js";
import { TikTokCommercialConnector } from "../server/connectors/tiktok-commercial.js";
import { openDatabase } from "../server/db.js";
import { attachOrganic, attachOrganicStep } from "../server/organic/api.js";
import express from "express";
import { basicAuth } from "../server/auth.js";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  AdMediaStorage,
  mediaDiskMeasurement,
} from "../server/ad-media/storage.js";
import { retainOrganicMedia } from "../server/organic/media.js";
import {
  OrganicAnalysis,
  organicAnalysisId,
} from "../server/organic/analysis.js";
import { VideoAnalysisService } from "../server/video/service.js";
import { ImageAnalysisService } from "../server/image/service.js";
import { organicResponse } from "../shared/organic/rules.js";
const now = new Date("2026-11-29T12:00:00Z"),
  env = {
    APIFY_TIKTOK_ACTOR_ID: "fixture/tiktok-posts",
    APIFY_TOKEN: "fixture-secret-provider",
    APIFY_REQUEST_RESERVE_GBP: ".5",
    EXTER_AD_MEDIA_GBP_PER_USD: "1",
    TIKTOK_CLIENT_KEY: "fixture-key",
    TIKTOK_CLIENT_SECRET: "fixture-client-secret",
  };
const raw = (
  id = "701",
  author = "northwick",
  text = "Northwick leakproof bottles",
  extra: Record<string, unknown> = {},
) => ({
  id,
  webVideoUrl: `https://www.tiktok.com/@${author}/video/${id}`,
  authorMeta: {
    name: author,
    nickName: author === "northwick" ? "Northwick" : "River Lane",
  },
  createTimeISO: "2026-11-26T12:00:00Z",
  text,
  playCount: 1000,
  diggCount: 30,
  commentCount: 5,
  shareCount: 5,
  videoMeta: {
    duration: 12,
    downloadAddr: "https://video.tiktokcdn.com/file.mp4?token=NEVER-STORE",
  },
  ...extra,
});
async function fixture(
  fn: (
    p: pg.Pool,
    a: any,
    db: ReturnType<typeof openDatabase>,
  ) => Promise<void>,
) {
  assert(process.env.TEST_DATABASE_URL);
  const name = "organic_" + randomUUID().replaceAll("-", ""),
    admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await admin.query(`CREATE SCHEMA ${name}`);
  const p = new pg.Pool({
      connectionString: process.env.TEST_DATABASE_URL,
      options: `-c search_path=${name},public`,
      max: 8,
    }),
    db = openDatabase(":memory:", false);
  try {
    await migrate(p);
    await migrate(p);
    await p.query("UPDATE budget_settings SET monthly_budget_gbp=20");
    db.prepare("INSERT INTO brands VALUES(?,?)").run(
      "workspace",
      JSON.stringify({
        id: "workspace",
        name: "Northwick",
        domain: "northwick.example",
        mode: "imported",
        category: "wellness",
        primaryCategories: ["water bottles"],
        color: "#0C1F96",
      }),
    );
    await ensureOrganicAccounts(p, "workspace", [
      { key: "workspace", name: "Northwick", domain: "northwick.example" },
      { key: "competitor", name: "Brookmere", domain: "brookmere.example" },
    ]);
    const a = (
      await p.query(
        "SELECT * FROM organic_accounts WHERE brand_key='workspace'",
      )
    ).rows[0];
    await p.query(
      "UPDATE organic_accounts SET handle='northwick',status='confirmed',confirmed_by='manual' WHERE id=$1",
      [a.id],
    );
    a.handle = "northwick";
    await fn(p, a, db);
  } finally {
    db.close();
    await p.end();
    await admin.query(`DROP SCHEMA ${name} CASCADE`);
    await admin.end();
  }
}
function source(
  p: pg.Pool,
  items: unknown[],
  options: { pending?: boolean; failStart?: boolean } = {},
) {
  let starts = 0,
    reads = 0,
    aborts = 0;
  const datasets = new Map<string, unknown[]>(),
    status = new Map<string, string>();
  const provider = new ApifyCreatorProvider({
    env,
    pool: p,
    maxPolls: 1,
    pollIntervalMs: 0,
    now: () => now,
    sleep: async () => {},
    fetch: async (target, init) => {
      const u = new URL(String(target));
      if (init?.method === "POST" && u.pathname.includes("/acts/")) {
        starts++;
        assert.equal(u.searchParams.get("timeout"), "900");
        assert(Number(u.searchParams.get("maxTotalChargeUsd")) <= 0.5);
        if (options.failStart)
          throw new Error("private provider response fixture-secret-provider");
        const id = "fixtureOrganicRun" + String(starts).padStart(3, "0"),
          dataset = "fixtureOrganicData" + String(starts).padStart(3, "0");
        datasets.set(dataset, items);
        status.set(id, options.pending ? "RUNNING" : "SUCCEEDED");
        return Response.json({
          data: {
            id,
            defaultDatasetId: dataset,
            status: status.get(id),
            usageTotalUsd: options.pending ? undefined : 0.01,
          },
        });
      }
      const id = u.pathname.split("/")[3];
      if (u.pathname.endsWith("/abort")) {
        aborts++;
        status.set(id, "ABORTED");
        return Response.json({
          data: {
            id,
            status: "ABORTED",
            defaultDatasetId: "fixtureOrganicData" + id.slice(-3),
            usageTotalUsd: 0.01,
          },
        });
      }
      if (u.pathname.includes("/actor-runs/"))
        return Response.json({
          data: {
            id,
            status: status.get(id),
            defaultDatasetId: "fixtureOrganicData" + id.slice(-3),
            usageTotalUsd: status.get(id) === "RUNNING" ? undefined : 0.01,
          },
        });
      if (u.pathname.endsWith("/items")) {
        reads++;
        const offset = Number(u.searchParams.get("offset")),
          limit = Number(u.searchParams.get("limit"));
        return Response.json(
          (datasets.get(id) || []).slice(offset, offset + limit),
        );
      }
      return Response.json({ data: { itemCount: items.length } });
    },
  });
  return { provider, counts: () => ({ starts, reads, aborts }) };
}
async function approve(p: pg.Pool, a: any) {
  const q = organicQuote(a, env)!;
  await p.query(
    "UPDATE organic_accounts SET enabled=true,approved_plan=$2 WHERE id=$1",
    [a.id, JSON.stringify(q.plan)],
  );
  return q;
}
async function tick(p: pg.Pool, id: string, options: any = {}) {
  const owner = randomUUID();
  await p.query(
    "UPDATE organic_jobs SET status='running',lease_owner=$2,lease_until=now()+interval '6 minutes' WHERE id=$1",
    [id, owner],
  );
  try {
    return await stepOrganic(p, id, owner, {
      env,
      now: () => now,
      storage: { retain: async () => ({ assets: [], error: "no_media" }) },
      ...options,
    });
  } finally {
    await p.query(
      "UPDATE organic_jobs SET lease_owner=NULL,lease_until=NULL WHERE id=$1",
      [id],
    );
  }
}

test("OR-02/03 durable public collection dedupes posts, rejects unrelated rows, retains snapshots and settles actual cost", async () =>
  fixture(async (p, a) => {
    await approve(p, a);
    const id = await enqueueOrganic(p, a.id, "collect", { now }),
      s = source(p, [
        raw(),
        raw("702", "rivercreator", "I like @northwick #ad"),
        raw("703", "genericcreator", "Reusable bottle ideas #bottles"),
      ]);
    for (let i = 0; i < 35; i++) {
      await tick(p, id, { provider: s.provider });
      if (
        (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [id]))
          .rows[0].status === "complete"
      )
        break;
    }
    const view = await readOrganic(p, "workspace", {}, env, now);
    assert.equal(view.total, 2);
    const input = (
      await p.query(
        "SELECT analysis_inputs,profile_version FROM organic_posts WHERE post_id='701'",
      )
    ).rows[0];
    assert.equal(
      input.analysis_inputs.post.caption,
      "Northwick leakproof bottles",
    );
    assert.equal(input.profile_version, null);
    assert.equal(view.summary.views, 2000);
    assert.equal(view.creators.length, 1);
    assert.equal(view.creators[0].type, "paid");
    assert.equal(s.counts().starts, 2);
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      2,
    );
    const ledger = (
      await p.query(
        "SELECT status,cost_gbp::float8 amount,initial_reserved_gbp::float8 held FROM cost_ledger ORDER BY id",
      )
    ).rows;
    assert.equal(ledger.length, 2);
    assert(
      ledger.every(
        (l) => l.status === "settled" && l.amount === 0.01 && l.held === 0.5,
      ),
    );
    const stored = JSON.stringify(
      (
        await p.query(
          "SELECT row_to_json(p) FROM organic_posts p UNION ALL SELECT row_to_json(j) FROM organic_jobs j",
        )
      ).rows,
    );
    assert(!stored.includes("NEVER-STORE"));
    assert(!stored.includes(env.APIFY_TOKEN));
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM public_ads")).rows[0].n,
      0,
    );
    const post = normaliseOrganicPost(raw(), now.toISOString())!.post;
    await saveOrganicPost(p, a, {
      ...post,
      observedAt: "2026-11-29T13:00:00Z",
    });
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      2,
    );
    await saveOrganicPost(p, a, {
      ...post,
      views: 900,
      observedAt: "2026-11-29T14:00:00Z",
    });
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      3,
    );
    assert.equal(
      (await readOrganic(p, "workspace", {}, env, now)).summary.views,
      1900,
    );
  }));
test("OR-02 budget, approval and uncertain-start fences never start another paid run", async () =>
  fixture(async (p, a) => {
    await assert.rejects(
      enqueueOrganic(p, a.id, "collect", { now }),
      /approve/,
    );
    await approve(p, a);
    const id = await enqueueOrganic(p, a.id, "collect", { now }),
      s = source(p, [raw()]);
    await p.query(
      "UPDATE budget_settings SET monthly_budget_gbp=0 WHERE cost_type='data_providers'",
    );
    await tick(p, id, { provider: s.provider });
    assert.equal(s.counts().starts, 0);
    assert.equal(
      (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [id]))
        .rows[0].status,
      "paused",
    );
    await p.query(
      "UPDATE budget_settings SET monthly_budget_gbp=20 WHERE cost_type='data_providers'",
    );
    await p.query("UPDATE organic_jobs SET status='queued' WHERE id=$1", [id]);
    const failing = source(p, [raw()], { failStart: true });
    await tick(p, id, { provider: failing.provider });
    assert.equal(failing.counts().starts, 1);
    assert.equal(
      (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [id]))
        .rows[0].status,
      "uncertain",
    );
    // A direct stale claim cannot bypass the durable paid-start checkpoint.
    await tick(p, id, { provider: failing.provider });
    assert.equal(failing.counts().starts, 1);
    assert.equal(
      (await p.query("SELECT status FROM cost_ledger")).rows[0].status,
      "reserved",
    );
  }));
test("OR-02 stop aborts the paid run, keeps partial posts, reconciles and starts no later source", async () =>
  fixture(async (p, a) => {
    await approve(p, a);
    const id = await enqueueOrganic(p, a.id, "collect", { now }),
      s = source(p, [raw(), raw("702", "rivercreator", "@northwick #gifted")], {
        pending: true,
      });
    await tick(p, id, { provider: s.provider });
    await p.query("UPDATE organic_jobs SET stop_requested=true WHERE id=$1", [
      id,
    ]);
    for (let i = 0; i < 12; i++) {
      await tick(p, id, { provider: s.provider });
      if (
        (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [id]))
          .rows[0].status === "cancelled"
      )
        break;
    }
    assert.equal(s.counts().starts, 1);
    assert(s.counts().aborts >= 1);
    assert.equal((await readOrganic(p, "workspace", {}, env, now)).total, 2);
    assert.equal(
      (await p.query("SELECT status FROM cost_ledger")).rows[0].status,
      "settled",
    );
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_jobs")).rows[0].n,
      1,
    );
  }));
test("OR-01/02 free domain discovery confirms only matches and 03:00 London schedules once", async () =>
  fixture(async (p, a) => {
    await p.query(
      "UPDATE organic_accounts SET handle=NULL,confirmed_by=NULL WHERE id=$1",
      [a.id],
    );
    const id = await enqueueOrganic(p, a.id, "discover", { now });
    await tick(p, id, {
      discover: async () => [
        {
          handle: "northwick",
          domainMatch: true,
          source: "website",
          sourceUrl: "https://northwick.example",
          reason: "Website match",
        },
      ],
    });
    assert.equal(
      (
        await p.query("SELECT confirmed_by FROM organic_accounts WHERE id=$1", [
          a.id,
        ])
      ).rows[0].confirmed_by,
      "domain",
    );
    await approve(p, a);
    await scheduleOrganic(p, env, new Date("2026-11-29T02:30:00Z"));
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_schedule_slots"))
        .rows[0].n,
      0,
    );
    await scheduleOrganic(p, env, new Date("2026-11-29T03:00:00Z"));
    await scheduleOrganic(p, env, new Date("2026-11-29T03:01:00Z"));
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_schedule_slots"))
        .rows[0].n,
      1,
    );
  }));
test("OR-03 official partnership queries use EEA coverage, exact URLs and completed dates; refusals stay explicit", async () =>
  fixture(async (p, a) => {
    let calls = 0;
    const connector = new TikTokCommercialConnector({
      env,
      now: () => now.getTime(),
      fetch: async (target, init) => {
        const u = new URL(String(target));
        if (u.pathname.includes("oauth"))
          return Response.json({
            access_token: "fixture-token",
            expires_in: 3600,
          });
        calls++;
        const b = JSON.parse(String(init?.body));
        assert.equal(b.filters.creator_country_code, "ALL");
        assert.deepEqual(b.filters.creator_usernames, ["rivercreator"]);
        assert.equal(b.filters.content_published_date_range.max, "20261128");
        return Response.json({
          data: {
            commercial_contents: [
              {
                id: "commercial1",
                create_date: "20261126",
                creator: { username: "rivercreator" },
                brand_names: ["Northwick"],
                label: "Paid partnership",
                videos: [
                  { url: "https://www.tiktok.com/@rivercreator/video/704" },
                ],
              },
            ],
            has_more: false,
          },
        });
      },
    });
    const id = await enqueueOrganic(p, a.id, "disclosures", { now });
    await p.query(
      'UPDATE organic_jobs SET config=config||\'{"handles":["rivercreator"]}\' WHERE id=$1',
      [id],
    );
    await tick(p, id, { connector });
    const view = await readOrganic(p, "workspace", {}, env, now);
    assert.equal(calls, 1);
    assert.equal(view.posts[0].disclosure, "paid");
    assert.equal(view.posts[0].views, null);
    assert(view.coverage.includes("EEA"));
    assert(view.coverage.includes("UK"));
  }));
test("OR-06 ten eligible brand posts and confirmed matching concepts feed only the same-platform organic score", async () =>
  fixture(async (p, a) => {
    for (let i = 0; i < 11; i++) {
      const post = normaliseOrganicPost(
        raw(String(800 + i), "northwick", "Northwick bottle", {
          diggCount: 20 + i,
        }),
        now.toISOString(),
      )!.post;
      await saveOrganicPost(p, a, post);
    }
    await p.query(
      `INSERT INTO web_creative_index(workspace_id,brand_key,platform,native_id,source_type,source_version,data) VALUES('workspace','workspace','TikTok','900','legacy','1','{"adFormat":"video","productCategories":["water bottles"]}');`,
    );
    await p.query(
      `INSERT INTO organic_ad_links VALUES($1,'workspace','workspace','TikTok','800','900','confirmed_concept',now())`,
      [a.id],
    );
    await refreshOrganicSignals(p, "workspace");
    let rows = (await p.query("SELECT * FROM organic_ad_signals")).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].baseline_sample, 11);
    assert(Number(rows[0].value) > 0);
    await p.query(
      "UPDATE organic_post_brands SET disclosure='paid' WHERE post_id='800'",
    );
    await refreshOrganicSignals(p, "workspace");
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_ad_signals")).rows[0]
        .n,
      0,
    );
  }));
test("OR-07 deletion removes post references and observations, keeps unrelated ads/costs, and blocks reimport", async () =>
  fixture(async (p, a) => {
    const post = normaliseOrganicPost(raw(), now.toISOString())!.post;
    await saveOrganicPost(p, a, post);
    await p.query(
      "INSERT INTO public_ads(platform,native_id) VALUES('TikTok','701')",
    );
    await forgetOrganic(p, "workspace", "author", "northwick");
    assert.equal((await readOrganic(p, "workspace", {}, env, now)).total, 0);
    assert.equal(await saveOrganicPost(p, a, post), false);
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      0,
    );
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM public_ads")).rows[0].n,
      1,
    );
  }));
test("OR-01/02 scoped HTTP actions require auth, cost review and real workspace; reads make no provider calls", async () =>
  fixture(async (p, a, db) => {
    let calls = 0;
    const app = express();
    attachOrganicStep(
      app,
      db,
      () => p,
      { ...env, EXTER_AD_MEDIA_BROKER_TOKEN: "fixture-worker-only-".repeat(3) },
      {
        discover: async () => {
          calls++;
          return [];
        },
      },
    );
    app.use(
      basicAuth({
        EXTER_ADMIN_USER: "fixture",
        EXTER_ADMIN_PASSWORD: "fixture-only",
      }),
    );
    app.use(express.json());
    attachOrganic(app, db, () => p, env);
    const server = createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      headers = {
        Authorization:
          "Basic " + Buffer.from("fixture:fixture-only").toString("base64"),
        "Content-Type": "application/json",
        Origin: base,
      };
    try {
      assert.equal(
        (await fetch(base + "/api/organic?workspaceId=workspace")).status,
        401,
      );
      let r = await fetch(base + "/api/organic?workspaceId=workspace", {
        headers,
      });
      assert.equal(r.status, 200);
      assert.equal(calls, 0);
      r = await fetch(base + "/api/organic/collect", {
        method: "POST",
        headers,
        body: JSON.stringify({
          workspaceId: "workspace",
          accountId: a.id,
          quoteHash: "wrong",
        }),
      });
      assert.equal(r.status, 409);
      assert.equal(
        (await p.query("SELECT count(*)::int n FROM organic_jobs")).rows[0].n,
        0,
      );
      r = await fetch(base + "/api/organic/quote", {
        method: "POST",
        headers,
        body: JSON.stringify({ workspaceId: "workspace", accountId: a.id }),
      });
      const quote = await r.json();
      assert.equal(quote.plan.maximumGbp, 5);
      r = await fetch(base + "/api/organic/collect", {
        method: "POST",
        headers,
        body: JSON.stringify({
          workspaceId: "workspace",
          accountId: a.id,
          quoteHash: quote.hash,
        }),
      });
      assert.equal(r.status, 200);
      assert.equal(calls, 0);
      r = await fetch(base + "/api/organic?workspaceId=workspace&demo=1", {
        headers,
      });
      assert.equal(r.status, 404);
      r = await fetch(base + "/api/organic/collect", {
        method: "POST",
        headers: { ...headers, Origin: "https://foreign.example" },
        body: JSON.stringify({ workspaceId: "workspace", accountId: a.id }),
      });
      assert.equal(r.status, 403);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  }));

test("OR-01 revisions reject stale imports and quotes without deleting earlier history", async () =>
  fixture(async (p, a) => {
    const post = normaliseOrganicPost(raw(), now.toISOString())!.post;
    await saveOrganicPost(p, a, post);
    await approve(p, a);
    const old = await enqueueOrganic(p, a.id, "collect", { now });
    await p.query(
      "UPDATE organic_accounts SET handle='northwickuk',revision=revision+1,enabled=false,approved_plan=NULL,last_successful_check=NULL WHERE id=$1",
      [a.id],
    );
    assert.equal(await saveOrganicPost(p, a, post), false);
    await tick(p, old);
    assert.equal(
      (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [old]))
        .rows[0].status,
      "cancelled",
    );
    assert.equal((await readOrganic(p, "workspace", {}, env, now)).total, 0);
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      1,
    );
    await assert.rejects(
      enqueueOrganic(p, a.id, "collect", { expectedRevision: a.revision }),
      /changed/,
    );
    const updated = (
      await p.query("SELECT * FROM organic_accounts WHERE id=$1", [a.id])
    ).rows[0];
    const newPost = normaliseOrganicPost(
      raw("702", "northwickuk"),
      now.toISOString(),
    )!.post;
    await saveOrganicPost(p, updated, newPost);
    assert.equal(
      (await readOrganic(p, "workspace", {}, env, now)).posts[0].kind,
      "brand",
    );
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_observations"))
        .rows[0].n,
      2,
    );
    await approve(p, updated);
    const run = await enqueueOrganic(p, a.id, "collect", { now });
    assert.equal(
      (await p.query("SELECT config FROM organic_jobs WHERE id=$1", [run]))
        .rows[0].config.from,
      "2026-08-31",
    );
  }));

test("OR-03/05 multi-brand references count once in workspace totals and trend drilldowns", async () =>
  fixture(async (p, a) => {
    const b = (
      await p.query(
        "SELECT * FROM organic_accounts WHERE brand_key='competitor'",
      )
    ).rows[0];
    b.handle = "brookmere";
    await p.query(
      "UPDATE organic_accounts SET handle='brookmere' WHERE id=$1",
      [b.id],
    );
    const post = normaliseOrganicPost(
      raw("705", "rivercreator", "Northwick and Brookmere #bottlerefill"),
      now.toISOString(),
    )!.post;
    await saveOrganicPost(p, a, post);
    await saveOrganicPost(p, b, post);
    const view = await readOrganic(
      p,
      "workspace",
      { account: "all" },
      env,
      now,
    );
    assert.equal(view.total, 1);
    assert.equal(view.summary.views, 1000);
    assert.equal(view.trends[0].accounts, 1);
    assert.equal(view.trends[0].posts, 1);
    const drill = await readOrganic(
      p,
      "workspace",
      {
        account: "all",
        kind: "creator",
        theme: view.trends[0].theme,
        week: view.trends[0].week,
      },
      env,
      now,
    );
    assert.equal(drill.total, view.trends[0].posts);
    const ownPromo = normaliseOrganicPost(
      raw("706", "northwick", "Northwick bottle", {
        commercialContentLabel: "Promotional content",
      }),
      now.toISOString(),
    )!.post;
    await saveOrganicPost(p, a, ownPromo);
    assert.equal(
      (await readOrganic(p, "workspace", { type: "promotional" }, env, now))
        .total,
      1,
    );
    assert.equal(
      (await readOrganic(p, "workspace", { type: "earned" }, env, now)).total,
      1,
    );
    await forgetOrganic(p, "workspace", "account", a.id);
    assert.equal(
      (await readOrganic(p, "workspace", { account: b.id }, env, now)).total,
      1,
      "Removing one reference preserves another brand’s post.",
    );
    assert.equal(
      (
        await p.query(
          "SELECT count(*)::int n FROM organic_posts WHERE post_id='706'",
        )
      ).rows[0].n,
      0,
    );
  }));

test("OR-01 paid identity candidates require exact profile name plus domain and settle the reviewed hold", async () =>
  fixture(async (p, a) => {
    await p.query("UPDATE organic_accounts SET handle=NULL WHERE id=$1", [
      a.id,
    ]);
    const q = organicQuote({ ...a, handle: null }, env, true, 20, 1)!;
    const id = await enqueueOrganic(p, a.id, "discover", {
        now,
        identityPaid: true,
        plan: q.plan,
      }),
      s = source(p, [
        raw("711", "northwickfan", "", {
          authorMeta: {
            name: "northwickfan",
            nickName: "Northwick fan",
            bioLink: { link: "https://northwick.example" },
          },
        }),
        raw("712", "northwickofficial", "", {
          authorMeta: {
            name: "northwickofficial",
            nickName: "Northwick",
            bioLink: { link: "https://northwick.example" },
          },
        }),
      ]);
    for (let i = 0; i < 7; i++) await tick(p, id, { provider: s.provider });
    const saved = (
      await p.query("SELECT * FROM organic_accounts WHERE id=$1", [a.id])
    ).rows[0];
    assert.equal(saved.handle, "northwickofficial");
    assert.equal(saved.confirmed_by, "domain");
    assert.equal(saved.enabled, false);
    assert.equal((await readOrganic(p, "workspace", {}, env, now)).total, 0);
    assert.equal(s.counts().starts, 1);
    assert.equal(
      (await p.query("SELECT status FROM cost_ledger")).rows[0].status,
      "settled",
    );
  }));

test("OR-02/04 media is retained locally once, generates a poster and never saves signed source URLs", async () =>
  fixture(async (p, a) => {
    const root = await mkdtemp(join(tmpdir(), "organic-media-"));
    try {
      const path = join(root, "fixture.mp4");
      assert.equal(
        spawnSync("ffmpeg", [
          "-v",
          "error",
          "-f",
          "lavfi",
          "-i",
          "color=c=blue:s=360x480:r=1",
          "-t",
          "1",
          "-c:v",
          "libx264",
          "-threads",
          "1",
          "-pix_fmt",
          "yuv420p",
          "-y",
          path,
        ]).status,
        0,
      );
      const bytes = await readFile(path);
      let calls = 0;
      const storage = new AdMediaStorage({
        root,
        disk: async () => mediaDiskMeasurement(10 * 1024 ** 3, 9 * 1024 ** 3),
        videos: {
          allowedHosts: ["*.tiktokcdn.com"],
          resolve: async () => [{ address: "8.8.8.8", family: 4 }],
          fetch: async () => {
            calls++;
            return new Response(bytes, {
              headers: { "content-type": "video/mp4" },
            });
          },
        },
      });
      const normal = normaliseOrganicPost(raw(), now.toISOString())!;
      await saveOrganicPost(p, a, normal.post);
      await retainOrganicMedia(p, a, normal, storage);
      const saved = (await p.query("SELECT * FROM organic_posts")).rows[0];
      assert.equal(saved.media_status, "ready");
      assert(saved.media.some((m: any) => m.role === "video"));
      assert(saved.media.some((m: any) => m.role === "poster"));
      assert(!JSON.stringify(saved).includes("NEVER-STORE"));
      for (const asset of saved.media)
        assert(await storage.store.load(asset.ref));
      await retainOrganicMedia(p, a, normal, storage);
      assert.equal(calls, 1);
      const image = normaliseOrganicPost(
        raw("702", "northwick", "Northwick", {
          videoMeta: null,
          imagePost: { images: ["https://image.tiktokcdn.com/image.png"] },
        }),
        now.toISOString(),
      )!;
      await saveOrganicPost(p, a, image.post);
      let retries = 0;
      const failed: any = {
        retain: async () => {
          retries++;
          return { assets: [], error: "expired" };
        },
      };
      for (let i = 0; i < 5; i++) await retainOrganicMedia(p, a, image, failed);
      assert.equal(retries, 3);
      const before = source(p, []);
      const run = await enqueueOrganic(p, a.id, "media", { now });
      await tick(p, run, { provider: before.provider, storage });
      assert.equal(
        before.counts().starts,
        0,
        "Saved-dataset media retries never start paid scraping.",
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }));

test("OR-04 native analysis recovery stays outside the ad index and deletion fences late writes", async () =>
  fixture(async (p, a, main) => {
    const isolated = openDatabase(":memory:", false),
      video = new VideoAnalysisService(isolated, {
        analyserFactory: () => assert.fail("No live analysis in fixtures."),
      }),
      images = new ImageAnalysisService(isolated),
      analysis = new OrganicAnalysis(main, { video, images });
    try {
      const id = organicAnalysisId(a.id, "701"),
        brand = main
          .prepare("SELECT data FROM brands WHERE id=?")
          .get("workspace")!;
      isolated
        .prepare("INSERT INTO brands VALUES(?,?)")
        .run("workspace", String(brand.data));
      isolated
        .prepare("INSERT INTO ads VALUES(?,?,?,?,?,?)")
        .run(
          id,
          "workspace",
          "public",
          "TikTok",
          now.toISOString(),
          JSON.stringify({ id, brandId: "workspace", source: "public" }),
        );
      const fields = {
        hook_type: {
          value: "demo",
          confidence: 0.9,
          timestamps: [{ startSeconds: 0, endSeconds: 1 }],
        },
        angle: { value: "problem-solution", confidence: 0.9 },
      };
      isolated.prepare("INSERT INTO video_analysis_runs VALUES(?,?,?,?,?)").run(
        "analysis1",
        "workspace",
        id,
        now.toISOString(),
        JSON.stringify({
          id: "analysis1",
          fields,
          model: "fixture-model",
          promptVersion: "fixture-prompt",
          createdAt: now.toISOString(),
        }),
      );
      isolated.prepare("INSERT INTO video_jobs VALUES(?,?,?,?,?,?,?)").run(
        "job1",
        "workspace",
        id,
        "gemini",
        "complete",
        now.toISOString(),
        JSON.stringify({
          id: "job1",
          status: "complete",
          analysisId: "analysis1",
        }),
      );
      await saveOrganicPost(
        p,
        a,
        normaliseOrganicPost(raw(), now.toISOString())!.post,
      );
      await p.query(
        "UPDATE organic_posts SET analysis_attempt='job1',analysis_status='running' WHERE post_id='701'",
      );
      const post = (await p.query("SELECT * FROM organic_posts")).rows[0];
      await analysis.step(p, a, post, new AdMediaStorage());
      const saved = (
        await p.query("SELECT analysis_status,analysis FROM organic_posts")
      ).rows[0];
      assert.equal(saved.analysis_status, "complete");
      assert.equal(saved.analysis.hook, "demo");
      assert.equal(saved.analysis.angle, "problem-solution");
      assert.equal(main.prepare("SELECT count(*) n FROM ads").get()!.n, 0);
      await forgetOrganic(p, "workspace", "post", "701");
      analysis.forget("workspace", [id]);
      isolated
        .prepare("INSERT INTO ads VALUES(?,?,?,?,?,?)")
        .run(id, "workspace", "public", "TikTok", now.toISOString(), "{}");
      isolated
        .prepare("INSERT INTO video_jobs VALUES(?,?,?,?,?,?,?)")
        .run(
          "late",
          "workspace",
          id,
          "gemini",
          "error",
          now.toISOString(),
          "{}",
        );
      assert.equal(isolated.prepare("SELECT count(*) n FROM ads").get()!.n, 0);
      assert.equal(
        isolated.prepare("SELECT count(*) n FROM video_jobs").get()!.n,
        0,
      );
    } finally {
      isolated.close();
    }
  }));

test("OR-05 bounded reads aggregate 20,000 posts without loading them into the web process", async () =>
  fixture(async (p, a) => {
    await p.query(
      `INSERT INTO organic_posts(workspace_id,platform,post_id,author,published_at,url,data,content_hash,views,likes,comments,shares,format) SELECT 'workspace','TikTok',i::text,'northwick','2026-11-26T12:00:00Z','https://www.tiktok.com/@northwick/video/'||i,jsonb_build_object('id',i::text,'author','northwick','caption','Northwick bottle','publishedAt','2026-11-26T12:00:00Z'),'fixture',i,10,2,1,'video' FROM generate_series(10000,29999)i`,
    );
    await p.query(
      "INSERT INTO organic_post_brands(account_id,workspace_id,platform,post_id,kind,matched_by,disclosure,account_revision) SELECT $1,workspace_id,platform,post_id,'brand','[\"Official account\"]','earned',$2 FROM organic_posts",
      [a.id, a.revision],
    );
    const heap = process.memoryUsage().heapUsed,
      started = performance.now(),
      view = await readOrganic(p, "workspace", { limit: "48" }, env, now);
    assert.equal(view.total, 20000);
    assert.equal(view.posts.length, 48);
    assert.equal(view.summary.views, 399990000);
    assert(performance.now() - started < 2000);
    assert(process.memoryUsage().heapUsed - heap < 32 * 1024 ** 2);
  }));

test("OR-01 bounded website discovery falls back to the saved Page and never confirms another domain", async () =>
  fixture(async (p, a) => {
    const { discoverOrganicAccount } = await import(
      "../server/organic/discovery.js"
    );
    let calls = 0;
    const options = {
      env: { ...env, META_ACCESS_TOKEN: "fixture-meta-token" },
      resolve: async () => [{ address: "8.8.8.8", family: 4 }],
      fetch: async (target: any) => {
        calls++;
        const u = new URL(String(target));
        if (u.hostname === "graph.facebook.com")
          return Response.json({
            website: "https://northwick.example",
            about: "https://www.tiktok.com/@northwickuk",
          });
        return new Response(
          '<footer><a href="https://www.tiktok.com/@northwick">TikTok</a></footer>',
          { headers: { "content-type": "text/html" } },
        );
      },
    };
    const candidates = await discoverOrganicAccount(p, a, options);
    assert.equal(candidates[0].handle, "northwick");
    assert.equal(candidates[0].domainMatch, true);
    assert.equal(calls, 1);
    await p.query(
      "INSERT INTO watchlists(id,workspace_id,brand_key,page_ids,countries) VALUES('meta-own','workspace','workspace','[\"12001\"]','[\"GB\"]')",
    );
    const fallback = await discoverOrganicAccount(p, a, {
      ...options,
      fetch: async (target, init) => {
        if (new URL(String(target)).hostname !== "graph.facebook.com")
          throw new Error("Website timeout fixture");
        assert.equal(
          new Headers(init?.headers).get("Authorization"),
          "Bearer fixture-meta-token",
        );
        return Response.json({
          website: "https://northwick.example",
          about: "https://www.tiktok.com/@northwickuk",
        });
      },
    });
    assert.equal(fallback[0].domainMatch, true);
    assert.equal(fallback[0].handle, "northwickuk");
    await p.query("UPDATE meta_request_gate SET next_request_at=now()");
    const ambiguous = await discoverOrganicAccount(p, a, {
      ...options,
      fetch: async (target) =>
        new URL(String(target)).hostname === "graph.facebook.com"
          ? Response.json({
              website: "https://unrelated.example",
              about: "https://www.tiktok.com/@notnorthwick",
            })
          : new Response("<p>No account link</p>", {
              headers: { "content-type": "text/html" },
            }),
    });
    assert.equal(ambiguous[0].domainMatch, false);
  }));

test("OR-06 SQL organic percentiles keep existing weights and show matched-post provenance", async () =>
  fixture(async (p, a, db) => {
    const { browserCreative } = await import("./fixtures/creative-browser.js"),
      { readCreativePage } = await import(
        "../server/infrastructure/creative-pages.js"
      ),
      { workingScore, percentile } = await import("../shared/working-score.js");
    const baseline = [];
    for (let i = 0; i < 10; i++) {
      const post = normaliseOrganicPost(
        raw(String(800 + i), "northwick", "Northwick", {
          diggCount: 20 + i,
          commentCount: 0,
          shareCount: 0,
        }),
        now.toISOString(),
      )!.post;
      baseline.push(post);
      await saveOrganicPost(p, a, post);
      const creative = browserCreative({
        adId: "public:TikTok:" + String(900 + i),
        nativeId: String(900 + i),
        brandId: "workspace",
        brandName: "Northwick",
        platform: "TikTok",
        adFormat: "video",
        productCategories: ["water bottles"],
        publicEvidence: true,
        owned: false,
        workspaceBrand: true,
        daysRunning: 10 + i,
        deliveryStatus: i < 3 ? "inactive" : "active",
        deliveryStartAt: "2026-10-01T00:00:00Z",
        deliveryStopAt: i < 3 ? "2026-10-20T00:00:00Z" : null,
        observedAt: now.toISOString(),
        firstObservedAt: "2026-10-01T00:00:00Z",
        thumbnailUrl: "/fixture-preview.jpg",
      });
      await p.query(
        "INSERT INTO web_creative_index(workspace_id,brand_key,platform,native_id,source_type,source_version,data) VALUES('workspace','workspace','TikTok',$1,'legacy','fixture',$2)",
        [
          String(900 + i),
          JSON.stringify({ ...creative, versionsHashKey: "a".repeat(64) }),
        ],
      );
      await p.query(
        "INSERT INTO organic_ad_links(account_id,workspace_id,brand_key,platform,post_id,ad_id,basis) VALUES($1,'workspace','workspace','TikTok',$2,$3,'confirmed_concept')",
        [a.id, String(800 + i), String(900 + i)],
      );
    }
    await refreshOrganicSignals(p, "workspace");
    const signals = (
      await p.query("SELECT * FROM organic_ad_signals ORDER BY ad_id")
    ).rows;
    const pure = organicResponse(baseline, [baseline[0]])!;
    assert(Math.abs(Number(signals[0].value) - pure.value) < 1e-10);
    assert.equal(signals[0].baseline_sample, pure.sample);
    const brand = JSON.parse(
      String(
        db.prepare("SELECT data FROM brands WHERE id=?").get("workspace")!.data,
      ),
    );
    const page = await readCreativePage(
      p,
      brand,
      [],
      {
        screen: "winners",
        platform: "TikTok",
        previews: "all",
        sort: "working",
      },
      // Read after the calculation, even when this fixed source fixture ages.
      new Date(Math.max(now.getTime(),Date.now()) + 60000),
    );
    assert.equal(page.rows.length, 10);
    for (const row of page.rows) {
      const i = Number(row.nativeId) - 900,
        o = percentile(
          Number(signals[i].value),
          signals.map((s) => Number(s.value)),
        ),
        expected = workingScore(
          {
            survival: percentile(
              10 + i,
              Array.from({ length: 10 }, (_, j) => 10 + j),
            ),
            scaling: 50,
            velocity: null,
            organic: o,
          },
          {
            days: 10 + i,
            active: i >= 3,
            history: 59,
            sample: 10,
            duplicates: 10,
          },
        );
      assert.equal(row.workingScore?.score, expected?.score);
      assert.equal(Number(row.workingScore?.coverage), 0.75);
      assert.equal(row.workingScore?.organicEvidence?.sample, 10);
      assert.equal(
        row.workingScore?.organicEvidence?.posts[0].basis,
        "confirmed_concept",
      );
    }
  }));

test("OR-06 automatic concepts need the complete same-format media, never only a shared carousel slide", async () =>
  fixture(async (p, a) => {
    const post = normaliseOrganicPost(
      raw("801", "northwick", "Northwick", {
        imagePost: {
          images: [
            "https://image.tiktokcdn.com/a.jpg",
            "https://image.tiktokcdn.com/b.jpg",
          ],
        },
        videoMeta: null,
      }),
      now.toISOString(),
    )!.post;
    await saveOrganicPost(p, a, post);
    const asset = (sha: string, index: number) => ({
        role: "image",
        index,
        ref: { sha256: sha.repeat(64) },
      }),
      images = [asset("a", 0), asset("b", 1)];
    await p.query(
      "UPDATE organic_posts SET media=$1,media_hash='fixture-complete-carousel',media_status='ready'",
      [JSON.stringify(images)],
    );
    await p.query(
      "INSERT INTO watchlists(id,workspace_id,brand_key,page_ids,countries,platform) VALUES('tt-media','workspace','workspace','[\"12001\"]','[\"GB\"]','TikTok')",
    );
    await p.query(
      "INSERT INTO ad_media_runs(id,watchlist_id,workspace_id,brand_key,revision,page_id,window_from,window_to,phase,cap,status) VALUES('retained','tt-media','workspace','workspace',1,'12001','2026-09-01','2026-11-28','missing',2,'complete')",
    );
    await p.query(
      "INSERT INTO ad_media_creatives(id,run_id,workspace_id,brand_key,native_id,page_id,format,assets,platform) VALUES('same','retained','workspace','workspace','901','12001','carousel',$1,'TikTok'),('different','retained','workspace','workspace','902','12001','carousel',$2,'TikTok')",
      [JSON.stringify(images), JSON.stringify([asset("a", 0), asset("c", 1)])],
    );
    await refreshOrganicSignals(p, "workspace");
    const links = (await p.query("SELECT ad_id,basis FROM organic_ad_links"))
      .rows;
    assert.deepEqual(links, [{ ad_id: "901", basis: "same_media" }]);
  }));

test("OR-01/07 changing or deleting an account aborts its existing paid run and reconciles without importing stale posts", async () =>
  fixture(async (p, a) => {
    await approve(p, a);
    const id = await enqueueOrganic(p, a.id, "collect", { now }),
      s = source(p, [raw()], { pending: true });
    await tick(p, id, { provider: s.provider });
    await p.query(
      "UPDATE organic_accounts SET handle='anotherhandle',revision=revision+1 WHERE id=$1",
      [a.id],
    );
    await tick(p, id, { provider: s.provider });
    assert.equal(s.counts().starts, 1);
    assert.equal(s.counts().aborts, 1);
    assert.equal(
      (await p.query("SELECT status FROM organic_jobs WHERE id=$1", [id]))
        .rows[0].status,
      "cancelled",
    );
    assert.equal(
      (await p.query("SELECT status FROM cost_ledger")).rows[0].status,
      "settled",
    );
    assert.equal(
      (await p.query("SELECT count(*)::int n FROM organic_posts")).rows[0].n,
      0,
    );
  }));
