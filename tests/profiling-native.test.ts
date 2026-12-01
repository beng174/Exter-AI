import { CREATIVE_BOOLEAN_TAGS } from "../shared/creative-taxonomy.js";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { ImageAnalysisService } from "../server/image/service.js";
import { GeminiImageAnalyser } from "../server/image/gemini.js";
import { openDatabase } from "../server/db.js";
import { IMAGE_PROMPT_VERSION } from "../shared/image-analysis.js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { profileInput, profileFactor, hash } from "./fixtures/profile.js";
import { profileVersionKey } from "../shared/profiling/rules.js";
const at = "2026-11-29T12:00:00Z",
  field = (value: string) => ({ value, confidence: 0.9, imageIndices: [1] });
const native = () => ({
  tags: Object.fromEntries(
    CREATIVE_BOOLEAN_TAGS.map((t) => [
      t,
      { value: false, confidence: 0.9, imageIndices: [1] },
    ]),
  ),
  format: field("static"),
  hook: field("A gift"),
  hook_type: field("offer-led"),
  headline: field("Give a quiet evening"),
  angle: field("gifting"),
  angle_explanation: field("A thoughtful gift"),
  keyClaims: [],
  onScreenText: [field("Shop now")],
  offer: field("None"),
  offer_type: field("none"),
  cta: field("Shop now"),
});
test("PF-03 native image generation uses one reserve, parses the extension and preserves original validation/accounting", async () => {
  const dir = await mkdtemp(join(tmpdir(), "profile-native-"));
  try {
    const path = join(dir, "image.png"),
      bytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU6sAAAAASUVORK5CYII=",
        "base64",
      );
    await writeFile(path, bytes);
    const media: any = {
      mediaId: hash("image"),
      sha256: hash("image-bytes"),
      kind: "image",
      brandId: "workspace",
      adId: "ad",
      storedAt: at,
      images: [
        {
          absolutePath: path,
          relativePath: "image.png",
          sha256: createHash("sha256").update(bytes).digest("hex"),
          bytes: bytes.length,
          mimeType: "image/png",
        },
      ],
    };
    let holds = 0,
      charged = 0,
      generations = 0;
    const provider = new GeminiImageAnalyser({
      apiKey: "fixture-profile-key",
      model: "gemini-fixture-flash",
      pricingModel: "gemini-fixture-flash-001",
      inputGbpPerMillion: 1,
      outputGbpPerMillion: 2,
      reserveCost: async () => {
        holds++;
        return { reservationId: "fixture-reserve", reservedGbp: 0.2 };
      },
      settleCost: async (_id, cost) => {
        charged += cost;
      },
      fetch: async (_url, init) => {
        if (init?.method !== "POST")
          return Response.json({
            name: "models/gemini-fixture-flash",
            version: "fixture-1",
          });
        generations++;
        const request = JSON.parse(String(init.body));
        assert(
          request.generationConfig.responseJsonSchema.properties
            .profile_factors,
        );
        assert(
          !request.generationConfig.responseJsonSchema.properties
            .profile_factors.properties.angle,
        );
        return Response.json({
          modelVersion: "gemini-fixture-flash-001",
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      ...native(),
                      profile_factors: {
                        theme: {
                          value: "Thoughtful gifting",
                          confidence: 0.8,
                          basis: "Estimated",
                          evidence: [
                            {
                              kind: "source",
                              source: "Creative image",
                              imageIndex: 1,
                            },
                          ],
                        },
                      },
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 100,
            candidatesTokenCount: 30,
            totalTokenCount: 130,
          },
        });
      },
    });
    const result = await provider.analyse({
      media,
      context: { brandName: "Northwick", adCopy: "Give a quiet evening." },
      profiling: profileInput({
        format: "static_image",
        duration: null,
        imageCount: 1,
      }),
    });
    assert.equal(result.fields.angle.value, "gifting");
    assert.equal(
      (result.profileFactors!.theme as any).value,
      "Thoughtful gifting",
    );
    assert.equal(holds, 1);
    assert.equal(generations, 1);
    assert.equal(charged, 0.00016);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("PF-03 image attempt identities include inputs and never replay a charge; taxonomy stays canonical", async () => {
  const db = openDatabase(":memory:", false);
  db.prepare("INSERT INTO brands VALUES(?,?)").run(
    "workspace",
    JSON.stringify({ id: "workspace", name: "Northwick" }),
  );
  db.prepare("INSERT INTO ads VALUES(?,?,?,?,?,?)").run(
    "ad",
    "workspace",
    "public",
    "Meta",
    at,
    JSON.stringify({
      id: "ad",
      brandId: "workspace",
      brand: "Northwick",
      source: "public",
      copy: "A gift for a quiet evening.",
    }),
  );
  let calls = 0;
  const media: any = {
      mediaId: hash("image"),
      sha256: hash("image-bytes"),
      kind: "image",
      brandId: "workspace",
      adId: "ad",
      storedAt: at,
      images: [],
    },
    usage: any = {
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      estimatedCostGbp: 0.01,
      costBasis: "token_estimate",
      reservedCostGbp: 0,
    };
  const service = new ImageAnalysisService(db, {
    mediaStore: { store: async () => media, load: async () => media },
    analyserFactory: () => ({
      model: "fixture-native",
      analyse: async (input) => {
        calls++;
        assert(input.profiling);
        return {
          model: "fixture-native",
          modelVersion: "model-1",
          promptVersion: IMAGE_PROMPT_VERSION,
          fields: native() as any,
          profileFactors: {
            primaryPersona: profileFactor("primaryPersona", {
              choice: "Gift buyer",
              other: null,
            }),
          },
          accounting: usage,
        };
      },
    }),
  });
  try {
    await service.storeMedia(
      "workspace",
      "ad",
      ["https://fixture.invalid/image.png"],
      "image",
    );
    const input = profileInput({
      format: "static_image",
      duration: null,
      imageCount: 1,
    });
    const p = await service.analyse(
      "workspace",
      "ad",
      media.mediaId,
      "profile-attempt",
      { profiling: input },
    );
    assert.equal(p.profile!.factors.angle.value, "gifting");
    assert.equal(Object.keys(p.profile!.factors).length, 47);
    assert.equal(p.accounting?.estimatedCostGbp, 0.01);
    await service.analyse("workspace", "ad", media.mediaId, "profile-attempt", {
      profiling: input,
    });
    assert.equal(calls, 1);
    await assert.rejects(
      () =>
        service.analyse("workspace", "ad", media.mediaId, "profile-attempt", {
          profiling: { ...input, inputHash: hash("changed") },
        }),
      /different profile inputs/,
    );
    assert.equal(calls, 1);
    const other = await service.analyse(
      "workspace",
      "ad",
      media.mediaId,
      "second-profile-attempt",
      { profiling: { ...input, inputHash: hash("changed") } },
    );
    assert.equal(other.profile!.settingsHash, p.profile!.settingsHash);
    assert.equal(
      profileVersionKey(other.profile!),
      profileVersionKey(p.profile!),
    );
    assert.equal(service.history("workspace", "ad").length, 2);
  } finally {
    db.close();
  }
});
