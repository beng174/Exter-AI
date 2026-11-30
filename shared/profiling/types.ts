import {
  ANGLE_VALUES,
  HOOK_TYPE_VALUES,
  OFFER_TYPE_VALUES,
  CLAIM_TYPE_VALUES,
  FORMAT_VALUES,
  AUDIO_TYPE_VALUES,
} from "../creative-taxonomy.js";
export const PROFILE_VERSION = "exter-profile-v1";
export const PROFILE_PROMPT_VERSION = "exter-profile-prompt-v1";
export const PROFILE_GROUPS = [
  { id: "A", label: "Audience" },
  { id: "B", label: "Psychology" },
  { id: "C", label: "Message" },
  { id: "D", label: "Execution" },
  { id: "E", label: "Delivery" },
] as const;
export const PROFILE_VOCABULARIES = {
  persona: [
    "Gift buyer",
    "Home enthusiast",
    "Parent",
    "Value seeker",
    "Professional",
    "Self-care buyer",
    "Outdoor enthusiast",
    "Creator",
    "Other",
  ],
  lifeStage: [
    "Student",
    "Early career",
    "Parent of young children",
    "Parent of teens",
    "Mid career",
    "Empty nester",
    "Retired",
    "Other",
  ],
  painPoint: [
    "Cost",
    "Time",
    "Convenience",
    "Quality",
    "Choice",
    "Confidence",
    "Comfort",
    "Waste",
    "Performance",
    "Other",
  ],
  emotionalDriver: [
    "Relief",
    "Belonging",
    "Pride",
    "Joy",
    "Security",
    "Trust",
    "Curiosity",
    "Nostalgia",
    "Urgency",
    "Other",
  ],
  awarenessStage: [
    "Unaware",
    "Problem aware",
    "Solution aware",
    "Product aware",
    "Most aware",
    "Other",
  ],
  storyStructure: [
    "Problem and solution",
    "Demonstration",
    "Testimonial",
    "Before and after",
    "Day in the life",
    "Founder story",
    "Comparison",
    "List",
    "Unboxing",
    "Offer first",
    "Other",
  ],
  setting: [
    "Home",
    "Kitchen",
    "Bathroom",
    "Studio",
    "Shop",
    "Outdoors",
    "Office",
    "Car",
    "Gym",
    "Mixed",
    "Other",
  ],
} as const;
type Group = (typeof PROFILE_GROUPS)[number]["id"];
type Kind = "text" | "number" | "texts" | "choice" | "choices" | "json";
const f = <K extends string>(
  key: K,
  label: string,
  group: Group,
  kind: Kind = "text",
  options: {
    vocab?: keyof typeof PROFILE_VOCABULARIES;
    native?: string;
    sourceOnly?: boolean;
    values?: readonly string[];
  } = {},
) => ({ key, label, group, kind, ...options });
export const PROFILE_FACTORS = [
  f("primaryPersona", "Primary persona", "A", "choice", { vocab: "persona" }),
  f("secondaryPersona", "Secondary persona", "A", "choices", {
    vocab: "persona",
  }),
  f("ageBand", "Age band", "A"),
  f("genderSkew", "Gender skew", "A"),
  f("lifeStage", "Life stage", "A", "choice", { vocab: "lifeStage" }),
  f("role", "Role", "A"),
  f("priceTier", "Price tier", "A"),
  f("locationCulture", "Location and culture", "A"),
  f("interests", "Interests", "A", "texts"),
  f("lifestyleValues", "Lifestyle and values", "A", "texts"),
  f("identitySubculture", "Identity and subculture", "A"),
  f("mainPainPoint", "Main pain point", "B", "choice", { vocab: "painPoint" }),
  f("secondaryPainPoints", "Secondary pain points", "B", "choices", {
    vocab: "painPoint",
  }),
  f("desiredOutcome", "Desired outcome", "B"),
  f("jobToBeDone", "Job to be done", "B"),
  f("emotionalDriver", "Emotional driver", "B", "choice", {
    vocab: "emotionalDriver",
  }),
  f("objectionAddressed", "Objection addressed", "B"),
  f("buyingOccasion", "Buying occasion", "B"),
  f("awarenessStage", "Awareness stage", "B", "choice", {
    vocab: "awarenessStage",
  }),
  f("marketSophistication", "Market sophistication", "B"),
  f("theme", "Theme", "C"),
  f("angle", "Angle", "C", "text", { native: "angle", values: ANGLE_VALUES }),
  f("hookType", "Hook type", "C", "text", {
    native: "hook_type",
    values: HOOK_TYPE_VALUES,
  }),
  f("hookText", "Hook text, first 2 seconds", "C"),
  f("mainClaim", "Main claim", "C", "text", { native: "keyClaims.0" }),
  f("claimType", "Claim type", "C", "texts", {
    native: "keyClaims.0.claim_type",
    values: CLAIM_TYPE_VALUES,
  }),
  f("proofType", "Proof type", "C"),
  f("offerType", "Offer type", "C", "text", {
    native: "offer_type",
    values: OFFER_TYPE_VALUES,
  }),
  f("offerDepth", "Offer depth", "C"),
  f("callToAction", "Call to action", "C", "text", { native: "cta" }),
  f("tone", "Tone", "C"),
  f("storyStructure", "Story structure", "C", "choice", {
    vocab: "storyStructure",
  }),
  f("format", "Format", "D", "text", {
    sourceOnly: true,
    values: ["video", "static_image", "carousel", "catalogue"],
  }),
  f("length", "Length", "D", "number", { sourceOnly: true }),
  f("whoOnScreen", "Who is on screen", "D", "json", {
    native: "creatorEvidence",
  }),
  f("onScreenAgeGender", "Their age and gender", "D", "json"),
  f("setting", "Setting", "D", "choice", { vocab: "setting" }),
  f("productionStyle", "Production style", "D", "text", {
    native: "format",
    values: FORMAT_VALUES,
  }),
  f("pacing", "Pacing", "D"),
  f("audio", "Audio", "D", "text", {
    native: "audio_type",
    values: AUDIO_TYPE_VALUES,
  }),
  f("captionsOnScreenText", "Captions and on-screen text", "D", "texts", {
    native: "onScreenText",
  }),
  f("productFirstAppearance", "Product first appearance", "D", "number"),
  f("languageAccent", "Language and accent", "D"),
  f("publishedAgeGenderReach", "Published age and gender reach", "E", "json", {
    sourceOnly: true,
  }),
  f("targetingChosen", "Targeting chosen", "E", "json", { sourceOnly: true }),
  f("placements", "Placements", "E", "texts", { sourceOnly: true }),
  f("datesSeason", "Dates and season", "E", "json", { sourceOnly: true }),
] as const;
export type ProfileFactorKey = (typeof PROFILE_FACTORS)[number]["key"];
export type ProfileBasis = "Observed" | "Estimated";
export interface ControlledChoice {
  choice: string;
  other: string | null;
}
export type ProfileValue =
  | string
  | number
  | boolean
  | ControlledChoice
  | unknown[]
  | Record<string, unknown>
  | null;
export interface ProfileEvidence {
  kind: "timestamp" | "quote" | "source";
  source: string;
  quote?: string;
  startSeconds?: number;
  endSeconds?: number;
  url?: string;
  imageIndex?: number;
}
export interface ProfileFactor {
  value: ProfileValue;
  evidence: ProfileEvidence[];
  confidence: number | null;
  basis: ProfileBasis;
  reason?: string;
  mapping?: string;
}
export interface ProfileInput {
  entity: {
    kind: "ad" | "organic_post" | "creator";
    workspaceId: string;
    id: string;
    brandKey: string;
    platform: string;
  };
  sourceUrl: string | null;
  copy: string;
  duration: number | null;
  format: string | null;
  imageCount: number;
  mediaHash: string | null;
  inputHash: string;
  nativeFields: Record<string, any>;
  nativeAnalysisId: string | null;
  nativeVersion: string | null;
  source: {
    reach?: unknown;
    targeting?: unknown;
    placements?: string[];
    dates?: unknown;
  };
  context?: Record<string, unknown>;
}
export interface CreativeProfile {
  version: typeof PROFILE_VERSION;
  promptVersion: typeof PROFILE_PROMPT_VERSION;
  entity: ProfileInput["entity"];
  inputHash: string;
  mediaHash: string | null;
  createdAt: string;
  model: string | null;
  modelVersion: string | null;
  settingsHash: string | null;
  format: string;
  nativeAnalysisId: string | null;
  nativeVersion: string | null;
  factors: Record<ProfileFactorKey, ProfileFactor>;
  fixture: boolean;
  tier?: "text" | "full";
  painVocabulary?: {id:string;category:string;main:string|null;secondary:string[]};
}
