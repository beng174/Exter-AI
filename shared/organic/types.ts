export type OrganicPlatform = "TikTok" | "Instagram";
export type Disclosure = "paid" | "gifted" | "affiliate" | "earned";
export interface OrganicPost {
  id: string;
  platform: OrganicPlatform;
  author: string;
  url: string;
  publishedAt: string;
  caption: string | null;
  hashtags: string[];
  mentions: string[];
  sound: { id: string | null; name: string | null } | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  duration: number | null;
  format: "video" | "carousel" | "static_image" | null;
  observedAt: string;
  disclosure: Disclosure;
  disclosureFlags: string[];
  promotional: boolean;
  publishedLabel?: string | null;
  brandNames: string[];
}
export interface OrganicCandidate {
  handle: string;
  source: "website" | "page" | "profile";
  sourceUrl: string;
  domainMatch: boolean;
  reason: string;
}
export interface OrganicAccount {
  id: string;
  brandKey: string;
  name: string;
  domain: string;
  platform: OrganicPlatform;
  handle: string | null;
  status: string;
  confirmedBy: string | null;
  enabled: boolean;
  candidates: OrganicCandidate[];
  hashtags: string[];
  lastCheck: string | null;
  posts: number;
  error: string | null;
  revision: number;
  plan?: OrganicPlan | null;
  latestRun?: {
    status: string;
    kind: string;
    error: string | null;
    posts: number;
    at: string;
  } | null;
}
export interface OrganicPlan {
  actor: string;
  reserveGbp: number;
  conversion: number;
  maxPosts: number;
  maxSteps: number;
  queryCount: number;
  maximumGbp: number;
  version: string;
}
export interface OrganicView {
  accounts: OrganicAccount[];
  selected: string | null;
  configured: boolean;
  quote?: { hash: string; plan: OrganicPlan } | null;
  posts: (OrganicPost & {
    accountId: string;
    brandKey: string;
    brandName: string;
    kind: string;
    mediaStatus: string;
    thumbnail: string | null;
    video: string | null;
    hook: string | null;
    analysis: Record<string, unknown> | null;
    matchedBy: string[];
  })[];
  total: number;
  offset: number;
  limit: number;
  summary: {
    posts: number;
    views: number | null;
    viewSample: number;
    engagement: number | null;
    engagementSample: number;
    frequency: number;
    lastCheck: string | null;
  };
  groups: {
    dimension: string;
    name: string;
    posts: number;
    views: number | null;
    engagement: number | null;
    sample: number;
  }[];
  creators: {
    handle: string;
    type: Disclosure;
    posts: number;
    views: number | null;
    first: string;
    last: string;
  }[];
  trends: {
    theme: string;
    basis: string;
    week: string;
    accounts: number;
    posts: number;
    views: number | null;
  }[];
  runs: {
    id: string;
    accountId: string;
    status: string;
    kind: string;
    posts: number;
    startedAt: string;
    error: string | null;
    held: number;
    cost: number | null;
    providerRuns: { id: string | null; status: string; found: number | null }[];
  }[];
  from: string;
  to: string;
  coverage: string;
  sample: boolean;
}
