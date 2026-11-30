import { z } from "zod";
export * from "./types.js";
import {
  PROFILE_FACTORS,
  PROFILE_VOCABULARIES,
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  type ProfileFactorKey,
  type ProfileFactor,
  type CreativeProfile,
} from "./types.js";
const text = z.string().trim().min(1).max(1000);
const safeUrl = z
  .string()
  .url()
  .max(2000)
  .refine((value) => {
    try {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.port &&
        (!u.search ||
          (["www.facebook.com", "facebook.com"].includes(u.hostname) &&
            u.pathname === "/ads/library/" &&
            [...u.searchParams.keys()].length === 1 &&
            /^\d{1,30}$/.test(u.searchParams.get("id") || ""))) &&
        !u.hash
      );
    } catch {
      return false;
    }
  });
export const evidenceSchema = z
  .object({
    kind: z.enum(["timestamp", "quote", "source"]),
    source: text,
    quote: z.string().min(1).max(1000).optional(),
    startSeconds: z.number().finite().nonnegative().max(86400).optional(),
    endSeconds: z.number().finite().nonnegative().max(86400).optional(),
    url: safeUrl.optional(),
    imageIndex: z.number().int().min(1).max(10).optional(),
  })
  .strict()
  .superRefine((v, c) => {
    if (
      v.kind === "timestamp" &&
      (v.startSeconds === undefined ||
        v.endSeconds === undefined ||
        v.endSeconds < v.startSeconds)
    )
      c.addIssue({ code: "custom", message: "Choose a valid video interval." });
    if (v.kind === "quote" && !v.quote)
      c.addIssue({ code: "custom", message: "Quote the supporting words." });
  });
function choices(def: (typeof PROFILE_FACTORS)[number]) {
  const values = def.vocab ? PROFILE_VOCABULARIES[def.vocab] : [];
  return z
    .object({
      choice: z
        .string()
        .refine((v) => (values as readonly string[]).includes(v)),
      other: z.string().trim().min(1).max(300).nullable(),
    })
    .strict()
    .superRefine((v, c) => {
      if (v.choice === "Other" ? !v.other : v.other !== null)
        c.addIssue({
          code: "custom",
          message: "Other needs its description; named choices do not.",
        });
    });
}
export function factorValueSchema(key: ProfileFactorKey): z.ZodType {
  const def = PROFILE_FACTORS.find((f) => f.key === key)!;
  let value: z.ZodType = text;
  if (def.kind === "number")
    value = z.number().finite().nonnegative().max(86400);
  else if (def.kind === "texts")
    value = z
      .array(
        def.values ? z.string().refine((v) => def.values!.includes(v)) : text,
      )
      .min(1)
      .max(50);
  else if (def.kind === "choice") value = choices(def);
  else if (def.kind === "choices") value = z.array(choices(def)).min(1).max(5);
  else if (def.kind === "json")
    value = z
      .union([
        text,
        z.boolean(),
        z.record(z.string(), z.unknown()),
        z.array(z.unknown()),
      ])
      .refine((v) => JSON.stringify(v).length <= 64000);
  else if (def.values)
    value = z.string().refine((v) => def.values!.includes(v));
  return value.nullable();
}
export function factorSchema(key: ProfileFactorKey) {
  return z
    .object({
      value: factorValueSchema(key),
      evidence: z.array(evidenceSchema).max(5),
      confidence: z.number().finite().min(0).max(1).nullable(),
      basis: z.enum(["Observed", "Estimated"]),
      reason: z.string().max(500).optional(),
      mapping: z.string().max(200).optional(),
    })
    .strict()
    .superRefine((v, c) => {
      if (v.value !== null && (!v.evidence.length || v.confidence === null))
        c.addIssue({
          code: "custom",
          message: "Assessed fields need evidence and confidence.",
        });
      if (v.value === null && (v.confidence !== null || v.evidence.length))
        c.addIssue({
          code: "custom",
          message: "Unassessed fields have no confidence or evidence.",
        });
    });
}
export const profileSchema = z
  .object({
    version: z.literal(PROFILE_VERSION),
    promptVersion: z.literal(PROFILE_PROMPT_VERSION),
    entity: z
      .object({
        kind: z.enum(["ad", "organic_post", "creator"]),
        workspaceId: text,
        id: text,
        brandKey: text,
        platform: text,
      })
      .strict(),
    inputHash: z.string().regex(/^[a-f0-9]{64}$/),
    mediaHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
    createdAt: z.string().datetime({ offset: true }),
    model: text.nullable(),
    modelVersion: text.nullable(),
    settingsHash: text.nullable(),
    format: text,
    nativeAnalysisId: text.nullable(),
    nativeVersion: text.nullable(),
    factors: z
      .object(
        Object.fromEntries(
          PROFILE_FACTORS.map((f) => [f.key, factorSchema(f.key)]),
        ),
      )
      .strict(),
    fixture: z.boolean(),
    tier: z.enum(["text","full"]).optional(),
    painVocabulary: z.object({id:z.string().max(200),category:z.string().max(200),main:z.string().max(100).nullable(),secondary:z.array(z.string().max(100)).max(5)}).strict().optional(),
  })
  .strict() as unknown as z.ZodType<CreativeProfile>;
export const missingFactor = (
  reason = "The saved content does not support this field.",
): ProfileFactor => ({
  value: null,
  evidence: [],
  confidence: null,
  basis: "Estimated",
  reason,
});
export function profileSourceUrl(raw: string | null) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return null;
    const adId =
      ["facebook.com", "www.facebook.com"].includes(u.hostname) &&
      u.pathname === "/ads/library/" &&
      /^\d{1,30}$/.test(u.searchParams.get("id") || "")
        ? u.searchParams.get("id")
        : null;
    u.search = "";
    if (adId) u.searchParams.set("id", adId);
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}
