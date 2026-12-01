import { createHash } from "node:crypto";
import type {
  ProfileInput,
  ProfileFactorKey,
  ProfileFactor,
} from "../../shared/profiling/schema.js";
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function profileInput(patch: Partial<ProfileInput> = {}): ProfileInput {
  return {
    entity: {
      kind: "ad",
      workspaceId: "workspace",
      id: "public:Meta:701",
      brandKey: "workspace",
      platform: "Meta",
    },
    copy: "A gift for a quiet evening. Made in small batches. Shop now.",
    sourceUrl: "https://www.facebook.com/ads/library/?id=701",
    duration: 12,
    format: "video",
    imageCount: 0,
    mediaHash: hash("media"),
    inputHash: hash("input"),
    nativeFields: {
      hook_type: {
        value: "demo",
        confidence: 0.9,
        timestamps: [{ startSeconds: 0, endSeconds: 2 }],
      },
      angle: {
        value: "gifting",
        confidence: 0.8,
        timestamps: [{ startSeconds: 0, endSeconds: 3 }],
      },
      format: {
        value: "studio",
        confidence: 0.9,
        timestamps: [{ startSeconds: 0, endSeconds: 12 }],
      },
      offer_type: {
        value: "none",
        confidence: 0.7,
        timestamps: [{ startSeconds: 0, endSeconds: 12 }],
      },
      cta: {
        value: "Shop now",
        confidence: 0.9,
        timestamps: [{ startSeconds: 9, endSeconds: 12 }],
      },
      keyClaims: [
        {
          value: "Made in small batches",
          claim_type: ["provenance"],
          confidence: 0.9,
          timestamps: [{ startSeconds: 3, endSeconds: 5 }],
        },
      ],
      audio_type: {
        value: "voiceover",
        confidence: 0.8,
        timestamps: [{ startSeconds: 0, endSeconds: 12 }],
      },
      onScreenText: [
        {
          value: "Shop now",
          confidence: 0.9,
          timestamps: [{ startSeconds: 9, endSeconds: 12 }],
        },
      ],
      creatorEvidence: [],
    },
    nativeAnalysisId: "native1",
    nativeVersion: "native-v2",
    source: {
      reach: {
        type: "observed",
        value: [{ country: "GB", age: "25-34", gender: "female", reach: 500 }],
      },
      targeting: { ages: ["25-44"], genders: ["Women"] },
      placements: ["Facebook", "Instagram"],
      dates: { firstShown: "2026-11-01", lastShown: null },
    },
    context: { brand: "Northwick", category: "candles" },
    ...patch,
  };
}
export const profileFactor = (
  key: ProfileFactorKey,
  value: unknown,
): ProfileFactor => ({
  value: value as any,
  basis: "Estimated",
  confidence: 0.8,
  evidence: [
    { kind: "quote", source: "Ad copy", quote: "A gift for a quiet evening." },
  ],
});
