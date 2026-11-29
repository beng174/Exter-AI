import {
  PROFILE_FACTORS,
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  type ProfileInput,
  type CreativeProfile,
  type ProfileFactorKey,
} from "../profiling/types.js";

/** Fictional fixture, reachable only through the existing explicit sample workspace. */
export function sampleCreativeProfile(
  workspaceId: string,
  id: string,
): CreativeProfile {
  const input: ProfileInput = {
    entity: {
      workspaceId,
      id,
      kind: "ad",
      brandKey: workspaceId,
      platform: "Meta",
    },
    sourceUrl: null,
    copy: "Give a quiet evening. A candle made for slow moments.",
    duration: 24,
    format: "video",
    imageCount: 0,
    mediaHash: "a".repeat(64),
    inputHash: "b".repeat(64),
    nativeFields: {},
    nativeAnalysisId: null,
    nativeVersion: "sample-native",
    source: {
      placements: ["Facebook", "Instagram"],
      dates: { firstShown: "2026-10-01" },
    },
    context: { brand: "Northwick Candle Co." },
  };
  const values: Record<string, unknown> = {
    primaryPersona: { choice: "Gift buyer", other: null },
    secondaryPersona: [{ choice: "Home enthusiast", other: null }],
    ageBand: "Adults",
    genderSkew: "Not specified",
    lifeStage: { choice: "Other", other: "People buying a thoughtful gift" },
    role: "Gift buyer",
    priceTier: "Mid range",
    locationCulture: "United Kingdom",
    interests: ["Home fragrance", "Gifting"],
    lifestyleValues: ["Quiet evenings"],
    identitySubculture: null,
    mainPainPoint: { choice: "Choice", other: null },
    secondaryPainPoints: [{ choice: "Time", other: null }],
    desiredOutcome: "Give a thoughtful gift",
    jobToBeDone: "Find a simple gift",
    emotionalDriver: { choice: "Joy", other: null },
    objectionAddressed: "Choosing the right scent",
    buyingOccasion: "Birthday",
    awarenessStage: { choice: "Product aware", other: null },
    marketSophistication: "Familiar category",
    theme: "Thoughtful gifting",
    hookText: "Give a quiet evening.",
    proofType: "Product demonstration",
    offerDepth: "No discount shown",
    tone: "Warm",
    storyStructure: { choice: "Demonstration", other: null },
    onScreenAgeGender: null,
    setting: { choice: "Home", other: null },
    pacing: "Slow",
    productFirstAppearance: 1,
    languageAccent: "English",
  };
  const extra = Object.fromEntries(
    PROFILE_FACTORS.filter(
      (d) => !d.native && !d.sourceOnly && values[d.key] != null,
    ).map((d) => [
      d.key,
      {
        value: values[d.key],
        basis: "Estimated",
        confidence: 0.8,
        evidence: [
          {
            kind: "timestamp",
            source: "Sample video",
            startSeconds: d.key === "productFirstAppearance" ? 1 : 0,
            endSeconds: d.key === "productFirstAppearance" ? 1.5 : 1.8,
          },
        ],
      },
    ]),
  );
  const factors = {} as CreativeProfile["factors"];
  for (const d of PROFILE_FACTORS)
    factors[d.key] = {
      value: null,
      evidence: [],
      confidence: null,
      basis: "Estimated",
      reason: "Not assessed in this sample.",
    };
  for (const [key, value] of Object.entries(extra))
    factors[key as ProfileFactorKey] = value as any;
  const facts: Record<string, unknown> = {
    format: "video",
    length: 24,
    placements: ["Facebook", "Instagram"],
    datesSeason: { firstShown: "2026-10-01" },
  };
  for (const [key, value] of Object.entries(facts))
    factors[key as ProfileFactorKey] = {
      value,
      evidence: [{ kind: "source", source: "Sample source" }],
      confidence: 1,
      basis: "Observed",
    } as any;
  return {
    version: PROFILE_VERSION,
    promptVersion: PROFILE_PROMPT_VERSION,
    entity: input.entity,
    inputHash: input.inputHash,
    mediaHash: input.mediaHash,
    createdAt: "2026-11-01T09:00:00.000Z",
    model: "Sample analysis",
    modelVersion: null,
    settingsHash: "sample",
    format: "video",
    nativeAnalysisId: null,
    nativeVersion: "sample-native",
    factors: factors as CreativeProfile["factors"],
    fixture: true,
  };
}
