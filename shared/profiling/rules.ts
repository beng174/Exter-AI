import {TEXT_PROFILE_KEYS} from "../decision/types.js";
import { agreement } from "../accuracy.js";
import {
  PROFILE_FACTORS,
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  missingFactor,
  factorSchema,
  profileSchema,
  profileSourceUrl,
  type ProfileInput,
  type ProfileFactor,
  type ProfileFactorKey,
  type CreativeProfile,
  type ProfileEvidence,
} from "./schema.js";
const present = (v: unknown) =>
  v !== null &&
  v !== undefined &&
  v !== "unknown" &&
  v !== "unsure" &&
  v !== "" &&
  !(typeof v === "string" && /\{\{[^{}]{1,200}\}\}/.test(v)) &&
  (!Array.isArray(v) || v.length > 0) &&
  (!(typeof v === "object" && !Array.isArray(v)) ||
    Object.values(v).some(present));
const jsonClone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export function sourceEvidence(
  input: ProfileInput,
  source: string,
): ProfileEvidence[] {
  const url = profileSourceUrl(input.sourceUrl);
  return [{ kind: "source", source, ...(url ? { url } : {}) }];
}
function nativeEvidence(
  item: any,
  input: ProfileInput,
  path: string,
): ProfileEvidence[] {
  const timestamps = Array.isArray(item?.timestamps)
    ? item.timestamps
        .filter(
          (t: any) =>
            Number.isFinite(t.startSeconds) &&
            Number.isFinite(t.endSeconds) &&
            t.startSeconds >= 0 &&
            t.endSeconds >= t.startSeconds &&
            input.duration !== null &&
            t.endSeconds <= input.duration,
        )
        .slice(0, 3)
        .map((t: any) => ({
          kind: "timestamp" as const,
          source: "Retained video",
          startSeconds: t.startSeconds,
          endSeconds: t.endSeconds,
        }))
    : [];
  const images = Array.isArray(item?.imageIndices)
    ? item.imageIndices
        .filter(
          (n: unknown) =>
            Number.isInteger(n) &&
            Number(n) >= 1 &&
            Number(n) <= input.imageCount,
        )
        .slice(0, 3)
        .map((n: number) => ({
          kind: "source" as const,
          source: `Slide ${n}`,
          imageIndex: n,
        }))
    : [];
  return timestamps.length
    ? timestamps
    : images.length
      ? images
      : sourceEvidence(
          input,
          input.nativeAnalysisId
            ? "Saved creative analysis"
            : "Supplied public copy",
        );
}
function assessed(
  value: unknown,
  evidence: ProfileEvidence[],
  confidence: unknown,
  basis: "Observed" | "Estimated",
  mapping: string,
): ProfileFactor {
  return present(value) &&
    typeof confidence === "number" &&
    Number.isFinite(confidence) &&
    confidence >= 0 &&
    confidence <= 1
    ? { value: jsonClone(value) as any, evidence, confidence, basis, mapping }
    : missingFactor();
}
/** Canonical native fields are mapped once; the extension only requests remaining keys. */
export function mappedProfileFactors(
  input: ProfileInput,
): Record<ProfileFactorKey, ProfileFactor> {
  const factors = Object.fromEntries(
      PROFILE_FACTORS.map((def) => [def.key, missingFactor()]),
    ) as Record<ProfileFactorKey, ProfileFactor>,
    fields = input.nativeFields;
  for (const def of PROFILE_FACTORS) {
    if (!def.native) continue;
    const parts = def.native.split(".");
    let item: any = fields;
    for (const part of parts) item = item?.[part];
    if (def.key === "claimType") {
      const claim = fields.keyClaims?.[0];
      factors[def.key] = assessed(
        item,
        nativeEvidence(claim, input, def.native),
        claim?.confidence,
        "Estimated",
        "native:" + def.native,
      );
    } else if (def.key === "captionsOnScreenText") {
      const values = (Array.isArray(item) ? item : []).filter((x: any) =>
        present(x.value),
      );
      if (values.length)
        factors[def.key] = assessed(
          values.map((x: any) => x.value),
          values
            .flatMap((x: any) => nativeEvidence(x, input, def.native!))
            .slice(0, 5),
          Math.min(...values.map((x: any) => x.confidence)),
          "Estimated",
          "native:" + def.native,
        );
    } else if (def.key === "whoOnScreen") {
      const credits = (Array.isArray(item) ? item : []).filter(
        (x: any) => typeof x.value === "string" && x.value.length < 1000,
      );
      if (credits.length)
        factors[def.key] = assessed(
          {
            credit: credits.map((x: any) => x.value),
            onScreenIdentity: "Not identified",
          },
          credits
            .flatMap((x: any) => nativeEvidence(x, input, def.native!))
            .slice(0, 5),
          Math.min(...credits.map((x: any) => x.confidence)),
          "Estimated",
          "native:creatorEvidence",
        );
      else if (input.nativeFields.personTalkingToCamera?.value === true) {
        const person = input.nativeFields.personTalkingToCamera;
        factors[def.key] = assessed(
          {
            role: "Person speaking to camera",
            onScreenIdentity: "Not identified",
          },
          nativeEvidence(person, input, "personTalkingToCamera"),
          person.confidence,
          "Estimated",
          "native:personTalkingToCamera",
        );
      }
    } else
      factors[def.key] = assessed(
        item?.value,
        nativeEvidence(item, input, def.native),
        item?.confidence,
        "Estimated",
        "native:" + def.native,
      );
  }
  const fact = (
    key: ProfileFactorKey,
    value: unknown,
    label: string,
    basis: "Observed" | "Estimated" = "Observed",
  ) => {
    factors[key] = assessed(
      value,
      sourceEvidence(input, label),
      1,
      basis,
      "source:" + key,
    );
  };
  fact("format", input.format, "Retained media format");
  fact(
    "length",
    input.duration && input.duration > 0 ? input.duration : null,
    "Retained media duration",
  );
  const reach = input.source.reach as any;
  fact(
    "publishedAgeGenderReach",
    reach && typeof reach === "object" && "value" in reach
      ? reach.value
      : reach,
    "Published age and gender reach",
    reach?.type === "estimated" ? "Estimated" : "Observed",
  );
  fact("targetingChosen", input.source.targeting, "Advertiser targeting");
  fact("placements", input.source.placements, "Published placements");
  fact("datesSeason", input.source.dates, "Published dates");
  for (const def of PROFILE_FACTORS)
    if (!factorSchema(def.key).safeParse(factors[def.key]).success)
      factors[def.key] = missingFactor();
  return factors;
}
export function remainingProfileKeys(input: ProfileInput) {
  const mapped = mappedProfileFactors(input);
  return PROFILE_FACTORS.filter(
    (def) => !def.sourceOnly && !def.native && mapped[def.key].value === null,
  ).map((def) => def.key);
}
function textSources(input: ProfileInput) {
  const out = [input.copy,...(Array.isArray(input.context?.linkHeadlines)?input.context.linkHeadlines.filter((s:any)=>typeof s==="string"):[]),...(Array.isArray(input.context?.landingPageTitles)?input.context.landingPageTitles.map((r:any)=>r.title).filter((s:any)=>typeof s==="string"):[])];
  const walk = (v: any) => {
    if (v && typeof v === "object") {
      if (typeof v.value === "string") out.push(v.value);
      if (typeof v.text === "string") out.push(v.text);
      for (const [k, x] of Object.entries(v))
        if (k !== "value" && k !== "text" && typeof x === "object")
          Array.isArray(x) ? x.forEach(walk) : walk(x);
    }
  };
  walk(input.nativeFields);
  walk(input.context);
  return out.join("\n").replace(/\s+/g, " ").toLowerCase();
}
export function buildCreativeProfile(
  input: ProfileInput,
  raw: unknown,
  meta: {
    at: string;
    model: string | null;
    modelVersion?: string | null;
    settingsHash?: string | null;
    fixture?: boolean;
    tier?: "text" | "full";
  },
): CreativeProfile {
  const factors = mappedProfileFactors(input),
    allowed = new Set(meta.tier === "text" ? TEXT_PROFILE_KEYS.filter(k => factors[k].value === null) : remainingProfileKeys(input)),
    rows =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : {},
    sources = textSources(input);
  for (const key of allowed) {
    const parsed = factorSchema(key).safeParse(rows[key]);
    if (!parsed.success) continue;
    const row = parsed.data as ProfileFactor;
    if (
      row.value === null ||
      /\{\{[^{}]{1,200}\}\}/.test(JSON.stringify(row.value))
    )
      continue;
    // Model output can never promote a judgement into a published source fact.
    row.basis = "Estimated";
    delete row.mapping;
    let valid = true;
    if(meta.tier==='text'&&!row.evidence.every(e=>Boolean(e.quote)||(e.kind==='source'&&e.imageIndex===1&&e.source===input.context?.frameSource&&Boolean(input.context?.frameSource))||(e.kind==='timestamp'&&e.startSeconds===0&&e.endSeconds===0&&input.context?.frameSource==='First video frame at 0:00')))valid=false;
    for (const e of row.evidence) {
      if (
        e.kind === "timestamp" &&
        (input.duration === null || e.endSeconds! > input.duration)
      )
        valid = false;
      if (e.imageIndex && e.imageIndex > input.imageCount) valid = false;
      if (
        e.quote &&
        !sources.includes(e.quote.replace(/\s+/g, " ").toLowerCase())
      )
        valid = false;
      if (e.url && e.url !== profileSourceUrl(input.sourceUrl)) valid = false;
    }
    if (
      key === "hookText" &&
      !row.evidence.some(
        (e) =>
          e.kind === "timestamp" && e.startSeconds! >= 0 && e.endSeconds! <= 2,
      )
    )
      valid = false;
    if (
      key === "productFirstAppearance" &&
      (input.duration === null ||
        typeof row.value !== "number" ||
        row.value > input.duration ||
        !row.evidence.some(
          (e) =>
            e.kind === "timestamp" &&
            e.startSeconds! <= Number(row.value) &&
            e.endSeconds! >= Number(row.value),
        ))
    )
      valid = false;
    if (
      key === "onScreenAgeGender" &&
      !row.evidence.some(
        (e) =>
          e.quote &&
          /\b(?:i am|i'm|i identify as|years? old|aged \d{1,3})\b/i.test(
            e.quote,
          ),
      )
    )
      valid = false;
    if (key === "identitySubculture" && !row.evidence.some((e) => e.quote))
      valid = false;
    if (valid) factors[key] = row;
  }
  const result: CreativeProfile = {
    version: PROFILE_VERSION,
    promptVersion: PROFILE_PROMPT_VERSION,
    entity: input.entity,
    inputHash: input.inputHash,
    mediaHash: input.mediaHash,
    createdAt: meta.at,
    model: meta.model,
    modelVersion: meta.modelVersion ?? null,
    settingsHash: meta.settingsHash ?? null,
    format: input.format || "unknown",
    nativeAnalysisId: input.nativeAnalysisId,
    nativeVersion: input.nativeVersion,
    factors,
    fixture: meta.fixture === true,
    ...(meta.tier?{tier:meta.tier}:{}),
  };
  const approved=input.context?.approvedPain as {id:string;category:string;terms:{key:string;label:string}[]}|undefined;
  if(approved){
    const match=(v:any)=>approved.terms.find(t=>t.label.toLowerCase()===String(v?.choice==="Other"?v.other:v?.choice).toLowerCase());
    const main=match(result.factors.mainPainPoint.value),secondary=(Array.isArray(result.factors.secondaryPainPoints.value)?result.factors.secondaryPainPoints.value:[]).map(match).filter(Boolean);
    result.painVocabulary={id:approved.id,category:approved.category,main:main?.key||null,secondary:[...new Set(secondary.map(t=>t!.key))]};
    if(!main)result.factors.mainPainPoint=missingFactor("No approved pain point matches the saved content.");
    if(!secondary.length)result.factors.secondaryPainPoints=missingFactor("No approved secondary pain point matches the saved content.");
  }
  profileSchema.parse(result);
  return result;
}
export interface ProfileLabel {
  id: string;
  factor: ProfileFactorKey;
  expected: unknown;
  actual: unknown;
  inputHash: string;
  mediaHash: string | null;
  version: string;
  format: string;
  blind: boolean;
  fixture: boolean;
  disputed?: boolean;
}
export interface ProfileGate {
  factor: ProfileFactorKey;
  version: string;
  format: string;
  sample: number;
  matched: number;
  excluded: number;
  score: number | null;
  status: "Live" | "In validation" | "Not enough data";
  checkedAt: string;
  fixture: boolean;
}
export function profileGate(
  labels: ProfileLabel[],
  factor: ProfileFactorKey,
  version: string,
  format: string,
  at: string,
): ProfileGate {
  const eligible = labels.filter(
      (l) =>
        l.factor === factor && l.version === version && l.format === format,
    ),
    chosen = new Map<string, ProfileLabel>(),
    disputed = new Set<string>();
  let excluded = 0;
  for (const label of eligible) {
    if (label.disputed && label.mediaHash) {
      chosen.delete(label.mediaHash);
      disputed.add(label.mediaHash);
      excluded++;
      continue;
    }
    if (
      label.fixture ||
      !label.blind ||
      label.disputed ||
      !label.mediaHash ||
      disputed.has(label.mediaHash) ||
      !factorValueValid(factor, label.expected)
    ) {
      excluded++;
      continue;
    }
    const prior = chosen.get(label.mediaHash!);
    if (
      prior &&
      JSON.stringify(prior.expected) !== JSON.stringify(label.expected)
    ) {
      chosen.delete(label.mediaHash!);
      disputed.add(label.mediaHash!);
      excluded++;
      continue;
    }
    chosen.set(label.mediaHash!, label);
  }
  const pairs = [...chosen.values()],
    checked = agreement(
      pairs.map((l) => l.expected),
      pairs.map((l) => l.actual),
    );
  return {
    factor,
    version,
    format,
    sample: checked.total,
    matched: checked.matched,
    excluded,
    score: checked.score,
    status:
      checked.total < 200
        ? "Not enough data"
        : checked.score! >= 0.9
          ? "Live"
          : "In validation",
    checkedAt: at,
    fixture: false,
  };
}
function factorValueValid(factor: ProfileFactorKey, value: unknown) {
  return (
    value !== null && factorSchema(factor).shape.value.safeParse(value).success
  );
}
/** Only server-measured matching-version gates admit Estimated values to clients. */
export function clientProfile(
  profile: CreativeProfile,
  gates: ProfileGate[],
): CreativeProfile {
  const copy = jsonClone(profile);
  for (const def of PROFILE_FACTORS) {
    const field = copy.factors[def.key],
      gate = gates.find(
        (g) =>
          g.factor === def.key &&
          g.version === profileVersionKey(profile) &&
          g.format === profile.format,
      );
    if (
      profile.fixture ||
      (field.basis === "Estimated" &&
        !(
          gate?.status === "Live" &&
          !gate.fixture &&
          gate.sample >= 200 &&
          gate.score! >= 0.9
        ))
    )
      copy.factors[def.key] = missingFactor(
        "This field is still being checked.",
      );
  }
  return copy;
}
export function profileVersionKey(
  profile: Pick<
    CreativeProfile,
    | "version"
    | "promptVersion"
    | "model"
    | "modelVersion"
    | "settingsHash"
    | "nativeVersion"
    | "painVocabulary"
  >,
) {
  return JSON.stringify([
    profile.version,
    profile.promptVersion,
    profile.model,
    profile.modelVersion,
    profile.settingsHash,
    profile.nativeVersion,
    ...(profile.painVocabulary?[profile.painVocabulary.id]:[]),
  ]);
}
export { profileValueText } from "./format.js";
