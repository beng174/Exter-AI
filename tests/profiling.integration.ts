// PF-01..07: disposable database, fictional creatives, no source/model requests.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import express from "express";
import { createServer } from "node:http";
import { creativeFixture } from "./fixtures/creative-sql.js";
import { profileInput, profileFactor, hash } from "./fixtures/profile.js";
import { refreshCreativeIndex } from "../server/infrastructure/creative-index.js";
import { enqueueProfiles, workProfilesOnce } from "../server/profiling/jobs.js";
import { profileSource } from "../server/profiling/inputs.js";
import { ProfileAnalysis } from "../server/profiling/analysis.js";
import {
  saveProfile,
  readProfile,
  correctProfile,
  profileGates,
  beginProfileReview,
  submitProfileReview,
} from "../server/profiling/store.js";
import {
  buildCreativeProfile,
  profileVersionKey,
} from "../shared/profiling/rules.js";
import { PROFILE_VERSION } from "../shared/profiling/schema.js";
import { attachProfiles, attachProfileStep } from "../server/profiling/api.js";
import { ensureOrganicAccounts } from "../server/organic/store.js";
import { forgetOrganic } from "../server/organic/privacy.js";
const at = "2026-11-29T12:00:00.000Z";
async function indexed(p: any, db: any, b: any, g: any) {
  await refreshCreativeIndex(p, db, b, [], g);
}
const profile = (input = profileInput()) =>
  buildCreativeProfile(
    input,
    {
      primaryPersona: profileFactor("primaryPersona", {
        choice: "Gift buyer",
        other: null,
      }),
    },
    { at, model: "fixture-native", settingsHash: "same-settings" },
  );
test("PF-02 worker eligibility selects top 50 per brand/platform without returning payloads; queue is idempotent", async () =>
  creativeFixture(async (p, db, b, g) => {
    await indexed(p, db, b, g);
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    let jobs = (await p.query("SELECT * FROM creative_profile_jobs")).rows;
    assert.equal(jobs.length, 50);
    assert.equal(new Set(jobs.map((r) => r.native_id)).size, 50);
    assert(jobs.every((r) => r.input === null));
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    assert.equal(
      (await p.query("SELECT count(*)::integer n FROM creative_profile_jobs"))
        .rows[0].n,
      50,
    );
    const s = await profileSource(p, db, b.id, "ad", jobs[0].entity_id);
    assert(s);
    assert(s.input.copy.includes("quiet evening"));
    assert(!JSON.stringify(s).includes("beneficiary_payers"));
    assert(!JSON.stringify(s).includes("x".repeat(100)));
  }, 120));
test("PF-02 includes every Proven winner and Rising even beyond the top 50; separates platform ranks", async () =>
  creativeFixture(async (p, db, b, g) => {
    await indexed(p, db, b, g);
    await p.query(
      `UPDATE web_creative_index SET data=data||jsonb_build_object('workingScore',jsonb_build_object('score',80,'label','Proven winner')) WHERE native_id::integer<=1000060`,
    );
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    assert(
      (await p.query("SELECT count(*)::integer n FROM creative_profile_jobs"))
        .rows[0].n >= 60,
    );
  }, 100));
test("PF-04 append-only versions/corrections preserve machine output and official facts; client fails closed", async () =>
  creativeFixture(async (p) => {
    const input = profileInput(),
      original = profile(input),
      saved = await saveProfile(p, original);
    assert(saved.saved);
    await saveProfile(p, original);
    assert.equal(
      (await p.query("SELECT count(*)::integer n FROM creative_profiles"))
        .rows[0].n,
      1,
    );
    await correctProfile(p, "workspace", saved.id, "primaryPersona", {
      choice: "Parent",
      other: null,
    });
    assert.equal(
      (await p.query("SELECT data FROM creative_profiles")).rows[0].data.factors
        .primaryPersona.value.choice,
      "Gift buyer",
    );
    const current = await readProfile(p, input);
    assert.equal(
      (current!.profile.factors.primaryPersona.value as any).choice,
      "Parent",
    );
    assert.equal(
      (await readProfile(p, input, true))!.profile.factors.primaryPersona.value,
      null,
    );
    assert.equal(
      (await readProfile(p, input, true))!.profile.factors.format.value,
      "video",
    );
    await assert.rejects(
      () => correctProfile(p, "workspace", saved.id, "format", "carousel"),
      /Official facts/,
    );
    assert.equal(
      await readProfile(p, { ...input, inputHash: hash("changed") }),
      null,
    );
    const restated = await readProfile(p, {
      ...input,
      source: { ...input.source, dates: { firstShown: "2026-11-02" } },
    });
    assert.deepEqual(restated!.profile.factors.datesSeason.value, {
      firstShown: "2026-11-02",
    });
    const next = profile({ ...input, inputHash: hash("changed") });
    await saveProfile(p, next);
    assert.equal(
      (await p.query("SELECT count(*)::integer n FROM creative_profiles"))
        .rows[0].n,
      2,
    );
  }, 1));
test("PF-05 blind labels never include fixtures, repeat media or corrections; 180/200 opens only exact field/version/format", async () =>
  creativeFixture(async (p) => {
    const original = profile(),
      version = profileVersionKey(original),
      ids = [];
    for (let i = 0; i < 200; i++) {
      const input = profileInput({
          entity: { ...profileInput().entity, id: String(i) },
          inputHash: hash("i" + i),
          mediaHash: hash("m" + i),
        }),
        s = await saveProfile(p, profile(input)),
        session = randomUUID();
      ids.push(s.id);
      await p.query(
        "INSERT INTO creative_profile_review_sessions(id,workspace_id,profile_id,factor,reviewer) VALUES($1,$2,$3,$4,$5)",
        [session, "workspace", s.id, "primaryPersona", "reviewer"],
      );
      await submitProfileReview(p, "workspace", session, {
        choice: i < 180 ? "Gift buyer" : "Parent",
        other: null,
      });
    }
    const gates = await profileGates(p, "workspace", version, "video");
    assert.equal(gates[0].sample, 200);
    assert.equal(gates[0].score, 0.9);
    assert.equal(gates[0].status, "Live");
    assert.equal(
      (await profileGates(p, "workspace", version, "carousel")).length,
      0,
    );
    await p.query(
      "INSERT INTO creative_profile_exposures(workspace_id,profile_id,reviewer) SELECT workspace_id,id,'seen-reviewer' FROM creative_profiles",
    );
    assert.equal(
      await beginProfileReview(
        p,
        "workspace",
        "primaryPersona",
        "seen-reviewer",
      ),
      null,
    );
    const s = await saveProfile(p, {
      ...profile(
        profileInput({
          entity: { ...profileInput().entity, id: "fixture" },
          inputHash: hash("fixture"),
          mediaHash: hash("fixture"),
        }),
      ),
      fixture: true,
    });
    assert(s.saved);
    assert.equal(
      await beginProfileReview(p, "workspace", "primaryPersona", "reviewer"),
      null,
    );
  }, 1));
test("PF-03/04 missing media/key/budget make no paid calls; ambiguous paid starts never repeat", async () =>
  creativeFixture(async (p, db, b, g) => {
    await indexed(p, db, b, g);
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    const j = (
        await p.query(
          "UPDATE creative_profile_jobs SET lease_owner='fixture-owner',lease_until=now()+interval '10 minutes' WHERE id=(SELECT id FROM creative_profile_jobs LIMIT 1) RETURNING *",
        )
      ).rows[0],
      dir = await mkdtemp(join(tmpdir(), "profile-"));
    try {
      const service = new ProfileAnalysis(db, {
        path: join(dir, "analysis.db"),
      });
      await service.step(p, j, {});
      assert.equal(
        (
          await p.query(
            "SELECT status FROM creative_profile_jobs WHERE id=$1",
            [j.id],
          )
        ).rows[0].status,
        "waiting_media",
      );
      await service.step(p, { ...j, status: "starting" }, {});
      assert.equal(
        (
          await p.query(
            "SELECT status FROM creative_profile_jobs WHERE id=$1",
            [j.id],
          )
        ).rows[0].status,
        "paused",
      );
      service.db.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 1));
test("PF-04 broker rejects unauthenticated/unleased jobs, samples cannot queue or correct", async () =>
  creativeFixture(async (p, db, b, g) => {
    const app = express();
    attachProfileStep(app, db, () => p, {
      EXTER_AD_MEDIA_BROKER_TOKEN: "fixture-profile-broker-".repeat(3),
    });
    app.use(express.json());
    attachProfiles(app, db, () => p, {});
    const server = createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      const base = `http://127.0.0.1:${(server.address() as any).port}`,
        bad = await fetch(
          base + `/api/profiles/step/${randomUUID()}/${randomUUID()}`,
          { method: "POST" },
        );
      assert.equal(bad.status, 401);
      const sample = await fetch(base + "/api/profiles/queue?demo=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: b.id }),
      });
      assert.equal(sample.status, 409);
      const cross = await fetch(base + "/api/profiles/queue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://foreign.invalid",
        },
        body: JSON.stringify({ workspaceId: b.id }),
      });
      assert.equal(cross.status, 403);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    }
  }, 1));
test("PF-02/04 worker uses authenticated broker and always releases its lease on failure", async () =>
  creativeFixture(async (p, db, b, g) => {
    await indexed(p, db, b, g);
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    let calls = 0;
    await assert.rejects(() =>
      workProfilesOnce(p, {
        env: {
          EXTER_AD_MEDIA_BROKER_ORIGIN: "https://fixture.example",
          EXTER_AD_MEDIA_BROKER_TOKEN: "fixture-broker-token-".repeat(3),
        },
        fetch: async (_url, init) => {
          calls++;
          assert(init?.headers);
          return new Response(
            JSON.stringify({ diagnostic: { message: "Fixture step failed." } }),
            { status: 503 },
          );
        },
      }),
    );
    assert.equal(calls, 1);
    assert.equal(
      (
        await p.query(
          "SELECT count(*)::integer n FROM creative_profile_jobs WHERE lease_owner IS NOT NULL",
        )
      ).rows[0].n,
      0,
    );
  }, 1));

test("PF-02 top organic posts are capped by kind; waiting native analysis cannot trigger a second paid run; privacy removes profiles", async () =>
  creativeFixture(async (p, db, b, g) => {
    await ensureOrganicAccounts(p, b.id, [
      { key: b.id, name: b.name, domain: b.domain },
    ]);
    const a = (
      await p.query(
        "UPDATE organic_accounts SET enabled=true,handle='northwick',confirmed_by='manual' WHERE workspace_id=$1 RETURNING *",
        [b.id],
      )
    ).rows[0];
    await p.query(
      `INSERT INTO organic_posts(workspace_id,platform,post_id,author,published_at,url,data,content_hash,views,format,analysis_status) SELECT $1,'TikTok',(9000+n)::text,CASE WHEN n<=30 THEN 'northwick' ELSE 'riverlane' END,$2::timestamptz,'https://www.tiktok.com/@northwick/video/'||(9000+n)::text,jsonb_build_object('caption','A quiet evening.','publishedAt',$2::timestamptz),repeat('a',64),n*100,'video','queued' FROM generate_series(1,60)n`,
      [b.id, at],
    );
    await p.query(
      `INSERT INTO organic_post_brands(account_id,workspace_id,platform,post_id,kind,matched_by,disclosure) SELECT $1,$2,platform,post_id,CASE WHEN author='northwick' THEN 'brand' ELSE 'creator' END,'["handle"]','earned' FROM organic_posts`,
      [a.id, b.id],
    );
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    const jobs = (
      await p.query(
        "SELECT * FROM creative_profile_jobs WHERE entity_kind='organic_post'",
      )
    ).rows;
    assert.equal(jobs.length, 40);
    const j = (
        await p.query(
          "UPDATE creative_profile_jobs SET lease_owner='fixture-owner',lease_until=now()+interval '10 minutes' WHERE id=$1 RETURNING *",
          [jobs[0].id],
        )
      ).rows[0],
      s = await profileSource(p, db, b.id, "organic_post", j.entity_id);
    assert(s?.nativePending);
    const dir = await mkdtemp(join(tmpdir(), "profile-organic-"));
    try {
      const service = new ProfileAnalysis(db, {
        path: join(dir, "analysis.db"),
      });
      await service.step(p, j, {});
      assert.equal(
        (
          await p.query(
            "SELECT status,error FROM creative_profile_jobs WHERE id=$1",
            [j.id],
          )
        ).rows[0].error,
        "The current creative analysis is still running.",
      );
      await p.query(
        "UPDATE organic_posts SET analysis_status='paused' WHERE post_id=$1",
        [j.entity_id],
      );
      await service.step(p, j, { GEMINI_API_KEY: "fixture-key" });
      const blocked = (
        await p.query(
          "SELECT status,error,native_attempt,paid_dispatch_in_flight FROM creative_profile_jobs WHERE id=$1",
          [j.id],
        )
      ).rows[0];
      assert.equal(
        blocked.error,
        "The earlier analysis needs review before another paid run.",
      );
      assert.equal(blocked.native_attempt, null);
      assert.equal(blocked.paid_dispatch_in_flight, false);
      service.db.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    await saveProfile(p, profile(s!.input));
    await saveProfile(p, profile());
    await forgetOrganic(p, b.id, "post", j.entity_id);
    assert.equal(
      (
        await p.query(
          "SELECT count(*)::integer n FROM creative_profiles WHERE entity_kind='organic_post'",
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await p.query(
          "SELECT count(*)::integer n FROM creative_profiles WHERE entity_kind='ad'",
        )
      ).rows[0].n,
      1,
    );
    assert.equal((await saveProfile(p, profile(s!.input))).saved, false);
  }, 0));

test("PF-04/05 seeing an answer after starting a blind session invalidates it; uncertain paid starts cannot resume", async () =>
  creativeFixture(async (p, db, b, g) => {
    const saved = await saveProfile(p, profile()),
      session = await beginProfileReview(p, b.id, "primaryPersona", "owner");
    assert(session);
    await p.query(
      "INSERT INTO creative_profile_exposures(workspace_id,profile_id,reviewer) VALUES($1,$2,$3)",
      [b.id, saved.id, "owner"],
    );
    await assert.rejects(
      () =>
        submitProfileReview(p, b.id, session.id, {
          choice: "Gift buyer",
          other: null,
        }),
      /answer was viewed/,
    );
    assert.equal(
      (await p.query("SELECT count(*)::integer n FROM creative_profile_labels"))
        .rows[0].n,
      0,
    );
    await indexed(p, db, b, g);
    await enqueueProfiles(p, b.id, [b.id], b.name, new Date(at));
    const j = (
      await p.query(
        "UPDATE creative_profile_jobs SET paid_dispatch_in_flight=true,lease_owner='fixture-owner',lease_until=now()+interval '10 minutes' WHERE id=(SELECT id FROM creative_profile_jobs LIMIT 1) RETURNING *",
      )
    ).rows[0];
    const dir = await mkdtemp(join(tmpdir(), "profile-uncertain-"));
    try {
      const service = new ProfileAnalysis(db, {
        path: join(dir, "analysis.db"),
      });
      await service.step(p, { ...j, status: "queued" }, {});
      assert.equal(
        (
          await p.query(
            "SELECT status,error FROM creative_profile_jobs WHERE id=$1",
            [j.id],
          )
        ).rows[0].status,
        "paused",
      );
      service.db.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 1));

test("PF-04/06 actual profile routes scope the source, preserve corrections and gate client values server-side", async () =>
  creativeFixture(async (p, db, b, g) => {
    await indexed(p, db, b, g);
    const id = (
        await p.query("SELECT data->>'adId' id FROM web_creative_index LIMIT 1")
      ).rows[0].id,
      s = await profileSource(p, db, b.id, "ad", id);
    assert(s);
    const saved = await saveProfile(
      p,
      buildCreativeProfile(
        s.input,
        {
          primaryPersona: {
            value: { choice: "Gift buyer", other: null },
            evidence: [{ kind: "source", source: "Creative message" }],
            confidence: 0.8,
            basis: "Estimated",
          },
        },
        { at, model: "fixture-native" },
      ),
    );
    const app = express();
    app.use(express.json());
    attachProfiles(app, db, () => p, {});
    const server = createServer(app);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      const base = `http://127.0.0.1:${(server.address() as any).port}`,
        q = new URLSearchParams({ workspaceId: b.id, kind: "ad", id }),
        internal = await (await fetch(base + "/api/profiles?" + q)).json();
      assert.equal(
        internal.profile.factors.primaryPersona.value.choice,
        "Gift buyer",
      );
      const client = await (
        await fetch(base + "/api/profiles/client?" + q)
      ).json();
      assert.equal(client.profile.factors.primaryPersona.value, null);
      assert.equal(client.profile.factors.format.value, "video");
      const post = (path: string, body: any) =>
        fetch(base + "/api/profiles" + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspaceId: b.id, ...body }),
        });
      assert.equal(
        (
          await post("/correct", {
            profileId: saved.id,
            factor: "format",
            value: "carousel",
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await post("/correct", {
            profileId: saved.id,
            factor: "primaryPersona",
            value: { choice: "Parent", other: null },
          })
        ).status,
        200,
      );
      const current = await (await fetch(base + "/api/profiles?" + q)).json();
      assert.equal(
        current.profile.factors.primaryPersona.value.choice,
        "Parent",
      );
      assert.equal(
        (
          await p.query("SELECT data FROM creative_profiles WHERE id=$1", [
            saved.id,
          ])
        ).rows[0].data.factors.primaryPersona.value.choice,
        "Gift buyer",
      );
      assert.equal(
        (await (await post("/review", { factor: "primaryPersona" })).json())
          .session,
        null,
      );
      await p.query("DELETE FROM web_creative_index");
      assert.equal(
        (await (await fetch(base + "/api/profiles/client?" + q)).json())
          .profile,
        null,
      );
    } finally {
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    }
  }, 1));
