export type OnboardingStatus="queued"|"running"|"needs_review"|"paused"|"complete"|"failed"|"uncertain";
export type StepStatus="queued"|"running"|"complete"|"paused"|"needs_review"|"failed"|"uncertain";
export interface WebsitePage {url:string;title:string;text:string;links:string[];socialLinks:string[];prices:{value:number;currency:string}[];checkedAt:string;productBrands?:string[]}
export interface BrandUnderstanding {
 categories:string[];keywords:string[];audience:string;ukPresence:"yes"|"no"|"uncertain";ukReasons:string[];
 claims:{text:string;quote:string;source:number}[];
 businessType:"own_brand"|"retailer"|"marketplace"|"reseller"|"unknown";ownRange:boolean;
 matchedCategories:string[];suggestions:{name:string;domain:string}[];
}
export interface DiscoveredPage {
 pageId:string;name:string;website:string|null;username:string|null;ukAds:number;domainAds:number;
 domain:string|null;reach:number|null;examples:{id:string;copy:string;caption:string|null}[];
}
export interface IdentityMatch extends DiscoveredPage {confidence:number;highConfidence:boolean;reasons:string[]}
export interface CompetitorChoice {
 key:string;name:string;domain:string;pageIds:string[];confidence:number;reasons:string[];ukAds:number;reach:number|null;
 categories:string[];keywordOverlap?:number;priceRange:{min:number;max:number;currency:string;products:number}|null;
 state:"automatic"|"needs_review"|"suggested"|"removed"|"confirmed";source:"ads"|"suggestion"|"manual"|"tiktok"|"organic"|"co_mention";
 brandKey?:string;rankingScore?:number;audienceOverlap?:number;examples?:CompetitorExample[];
 tiktokAdvertiserIds?:string[];tiktokHandle?:string;instagramHandle?:string;
 identityCandidates?:CompetitorIdentityCandidate[];manualFields?:string[];
 setupErrors?:Record<string,string>;
}
export interface OnboardingStepView {key:string;label:string;status:StepStatus;detail:string;count:number|null;estimatedGbp:number|null;reservedGbp:number|null;actualGbp:number|null;costBasis:"estimated"|"observed"|null;checkedAt:string|null}
export interface OnboardingView {
 id:string;workspaceId:string;kind:"initial"|"monthly";status:OnboardingStatus;error:string|null;steps:OnboardingStepView[];
 pages:IdentityMatch[];confirmedPages:IdentityMatch[];manualPages?:string[];competitors:CompetitorChoice[];
 understanding:BrandUnderstanding|null;priceRange:CompetitorChoice["priceRange"];sources:{url:string;title:string}[];
 totals:{ads:number;images:number;tagged:number;mediaPercent:number|null;taggedPercent:number|null};
 needsReview:number;nextReviewAt:string|null;updatedAt:string;
}

export interface CompetitorExample {platform:"Meta"|"TikTok"|"Instagram"|"Website";url:string;title:string}
export interface CompetitorIdentityCandidate {platform:"Meta"|"TikTok ads"|"TikTok organic"|"Instagram";id:string;name:string;domain:string|null;confirmed:boolean;confidence:number;reasons:string[];examples:CompetitorExample[]}
export interface CompetitorPlatformStatus {platform:"Meta"|"TikTok ads"|"TikTok organic"|"Instagram";status:"Connected"|"Collecting"|"No activity found"|"Needs one click";reason:string;ads:number;posts:number;href:string}
export interface CompetitorView extends CompetitorChoice {platforms:CompetitorPlatformStatus[];identityPending:boolean}
export interface CompetitorWorkspace {workspaceId:string;competitors:CompetitorView[];suggestions:CompetitorChoice[];discovery:{id:string;status:string;error:string|null}|null}
