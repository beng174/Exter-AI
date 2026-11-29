import test from "node:test";
import assert from "node:assert/strict";
import {
  PROFILE_FACTORS,
  PROFILE_GROUPS,
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  factorSchema,
  profileSchema,
  profileSourceUrl,
} from "../shared/profiling/schema.js";
import {
  buildCreativeProfile,
  mappedProfileFactors,
  remainingProfileKeys,
  profileGate,
  clientProfile,
  profileVersionKey,
  type ProfileLabel,
} from "../shared/profiling/rules.js";
import {
  profileResponseSchema,
  profilePrompt,
  splitProfileOutput,
} from "../server/profiling/extension.js";
import { profileInput, profileFactor, hash } from "./fixtures/profile.js";
const at = "2026-11-29T12:00:00Z";
test("PF-01 one schema has exactly 47 factors in five groups for ad, post and creator entities", () => {
  assert.equal(PROFILE_FACTORS.length, 47);
  assert.deepEqual(
    PROFILE_GROUPS.map(
      (g) => PROFILE_FACTORS.filter((f) => f.group === g.id).length,
    ),
    [11, 9, 12, 11, 4],
  );
  assert.equal(new Set(PROFILE_FACTORS.map((f) => f.key)).size, 47);
  for (const kind of ["ad", "organic_post", "creator"] as const) {
    const p = buildCreativeProfile(
      profileInput({ entity: { ...profileInput().entity, kind } }),
      {},
      { at, model: "fixture-model" },
    );
    assert(profileSchema.safeParse(p).success);
    assert.equal(Object.keys(p.factors).length, 47);
  }
});
test("PF-01 Other needs text and null differs from zero, false and an unsupported category", () => {
  assert(
    factorSchema("primaryPersona").safeParse(
      profileFactor("primaryPersona", {
        choice: "Other",
        other: "Refill shopper",
      }),
    ).success,
  );
  assert(
    !factorSchema("primaryPersona").safeParse(
      profileFactor("primaryPersona", { choice: "Other", other: null }),
    ).success,
  );
  assert(
    !factorSchema("primaryPersona").safeParse(
      profileFactor("primaryPersona", { choice: "Not a choice", other: null }),
    ).success,
  );
  assert(
    !factorSchema("primaryPersona").safeParse(
      profileFactor("primaryPersona", { choice: "Parent", other: "extra" }),
    ).success,
  );
  assert(
    factorSchema("productFirstAppearance").safeParse(
      profileFactor("productFirstAppearance", 0),
    ).success,
  );
});
test("PF-02 native taxonomy and source facts map without duplication or accepting model fact overrides", () => {
  const input = profileInput(),
    before = JSON.stringify(input),
    mapped = mappedProfileFactors(input);
  assert.equal(mapped.angle.value, "gifting");
  assert.equal(mapped.productionStyle.value, "studio");
  assert.equal(mapped.format.value, "video");
  assert.equal(mapped.angle.basis, "Estimated");
  assert.equal(mapped.format.basis, "Observed");
  assert.equal(mapped.claimType.mapping, "native:keyClaims.0.claim_type");
  const keys = remainingProfileKeys(input);
  assert(!keys.includes("angle"));
  assert(!keys.includes("publishedAgeGenderReach"));
  const p = buildCreativeProfile(
    input,
    {
      angle: profileFactor("angle", "problem-solution"),
      format: profileFactor("format", "carousel"),
      primaryPersona: {
        ...profileFactor("primaryPersona", {
          choice: "Gift buyer",
          other: null,
        }),
        basis: "Observed",
      },
    },
    { at, model: "fixture-model" },
  );
  assert.equal(p.factors.angle.value, "gifting");
  assert.equal(p.factors.format.value, "video");
  assert.equal(p.factors.primaryPersona.basis, "Estimated");
  assert.equal(JSON.stringify(input), before);
  assert(profileSourceUrl(input.sourceUrl)?.endsWith("?id=701"));
  assert.equal(
    mappedProfileFactors({
      ...input,
      source: { reach: { type: "unavailable", value: null } },
    }).publishedAgeGenderReach.value,
    null,
  );
});
test("PF-03 evidence cannot invent a quote, URL, first-two-second hook or appearance-based age/gender", () => {
  const input = profileInput();
  const p = buildCreativeProfile(
    input,
    {
      primaryPersona: {
        ...profileFactor("primaryPersona", {
          choice: "Gift buyer",
          other: null,
        }),
        evidence: [{ kind: "quote", source: "copy", quote: "Invented quote" }],
      },
      hookText: {
        ...profileFactor("hookText", "A gift"),
        evidence: [
          {
            kind: "timestamp",
            source: "Video",
            startSeconds: 2,
            endSeconds: 4,
          },
        ],
      },
      productFirstAppearance: {
        ...profileFactor("productFirstAppearance", 99),
        evidence: [
          {
            kind: "timestamp",
            source: "Video",
            startSeconds: 98,
            endSeconds: 99,
          },
        ],
      },
      onScreenAgeGender: {
        ...profileFactor("onScreenAgeGender", "A woman aged 30"),
        evidence: [
          {
            kind: "timestamp",
            source: "Video",
            startSeconds: 1,
            endSeconds: 2,
          },
        ],
      },
      theme: {
        ...profileFactor("theme", "A quiet evening"),
        evidence: [
          {
            kind: "source",
            source: "Other site",
            url: "https://unrelated.example/",
          },
        ],
      },
    },
    { at, model: "fixture-model" },
  );
  for (const key of [
    "primaryPersona",
    "hookText",
    "productFirstAppearance",
    "onScreenAgeGender",
    "theme",
  ] as const)
    assert.equal(p.factors[key].value, null, key);
});
test("PF-03 optional native extension leaves ordinary prompts/schema alone and never requests mapped taxonomy twice", () => {
  const base = {
    type: "object",
    properties: { angle: { type: "string" } },
    required: ["angle"],
  };
  assert.equal(profileResponseSchema(base, undefined), base);
  assert.equal(profilePrompt(undefined), "");
  const extended = profileResponseSchema(base, profileInput()) as any;
  assert(extended.required.includes("profile_factors"));
  assert(
    !Object.hasOwn(extended.properties.profile_factors.properties, "angle"),
  );
  assert(
    !JSON.stringify(extended.properties.profile_factors).includes("$schema"),
  );
  assert(profilePrompt(profileInput()).includes("Never infer a person"));
  assert.deepEqual(
    splitProfileOutput({ angle: "gifting", profile_factors: {} }, true).native,
    { angle: "gifting" },
  );
});
test("PF-05/06 only independent, real, matching-version/format blind labels admit Estimated factors", () => {
  const p = buildCreativeProfile(
      profileInput(),
      {
        primaryPersona: profileFactor("primaryPersona", {
          choice: "Gift buyer",
          other: null,
        }),
      },
      { at, model: "fixture-model", settingsHash: "settings" },
    ),
    version = profileVersionKey(p);
  const labels: ProfileLabel[] = Array.from({ length: 200 }, (_, i) => ({
    id: String(i),
    factor: "primaryPersona",
    expected: { choice: "Gift buyer", other: null },
    actual: i < 180 ? { choice: "Gift buyer", other: null } : null,
    inputHash: hash("input" + i),
    mediaHash: hash("media" + i),
    version,
    format: "video",
    blind: true,
    fixture: false,
  }));
  const gate = profileGate(labels, "primaryPersona", version, "video", at);
  assert.equal(gate.score, 0.9);
  assert.equal(gate.status, "Live");
  assert.equal(
    profileGate(labels.slice(1), "primaryPersona", version, "video", at).status,
    "Not enough data",
  );
  assert.equal(
    profileGate(
      labels.map((l) => ({ ...l, fixture: true })),
      "primaryPersona",
      version,
      "video",
      at,
    ).sample,
    0,
  );
  assert.equal(
    profileGate(
      labels.map((l) => ({ ...l, blind: false })),
      "primaryPersona",
      version,
      "video",
      at,
    ).sample,
    0,
  );
  assert.equal(
    profileGate(
      labels.map((l) => ({ ...l, mediaHash: hash("same") })),
      "primaryPersona",
      version,
      "video",
      at,
    ).sample,
    1,
  );
  assert.equal(clientProfile(p, []).factors.primaryPersona.value, null);
  assert.notEqual(clientProfile(p, [gate]).factors.primaryPersona.value, null);
  assert.equal(
    clientProfile(p, [{ ...gate, format: "static_image" }]).factors
      .primaryPersona.value,
    null,
  );
  assert.equal(
    clientProfile({ ...p, fixture: true }, [gate]).factors.format.value,
    null,
  );
  assert.equal(clientProfile(p, []).factors.format.value, "video");
  const disagreement = [
    ...labels,
    {
      ...labels[0],
      id: "disputed",
      expected: { choice: "Parent", other: null },
    },
    { ...labels[0], id: "third" },
  ];
  assert.equal(
    profileGate(disagreement, "primaryPersona", version, "video", at).sample,
    199,
  );
});

import { sampleCreativeProfile } from "../shared/sample/profile.js";
test("PF-01/06 the read-only sample uses the same valid 47-factor contract and cannot release client fields", () => {
  const sample = sampleCreativeProfile("sample-northwick", "sample-ad-001");
  assert(profileSchema.safeParse(sample).success);
  assert.equal(Object.keys(sample.factors).length, 47);
  assert(sample.fixture);
  assert.equal(clientProfile(sample, []).factors.primaryPersona.value, null);
});
