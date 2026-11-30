import type { CreativeProfile, ProfileFactorKey } from '../profiling/types.js';
export interface PainTerm {key:string;label:string;definition:string;terms:string[];sources:{quote:string;url:string|null}[]}
export interface PainVocabulary {id:string;category:string;version:number;status:'draft'|'approved';terms:PainTerm[];approvedAt:string|null}
export interface DecisionRecord {
 id:string;kind:'ad'|'organic_post'|'review';brandKey:string;brandName:string;platform:string;category:string;format:string|null;
 sourceUrl:string|null;title:string;author:string|null;date:string|null;profile:CreativeProfile|null;
 painKeys:string[];vocabularyId:string|null;territoryKey:string|null;workingLabel:string|null;views:number|null;engagement:number|null;
}
export interface TerritoryEvidence {id:string;kind:DecisionRecord['kind'];title:string;url:string|null;basis:'Observed'|'Estimated'}
export type PatternAction='Test now'|'Scale'|'Fix'|'Reduce'|'Watch';
export interface TerritoryRow {
 key:string;name:string;definition:string;category:string;platform:string;format:string|null;persona:string;pain:string;theme:string;
 ads:number;posts:number;scored:number;winners:number;winRate:number|null;averageViews:number|null;averageEngagement:number|null;
 brandShares:{brandKey:string;name:string;ads:number;assessedAds:number;totalAds:number;adShare:number|null;posts:number;assessedPosts:number;totalPosts:number;postShare:number|null}[];
 creatorShare:number|null;reviewQuotes:TerritoryEvidence[];examples:TerritoryEvidence[];gap:number|null;action:PatternAction;reason:string;explanation:string|null;
}
export const TEXT_PROFILE_KEYS:readonly ProfileFactorKey[]=['primaryPersona','secondaryPersona','ageBand','genderSkew','lifeStage','role','priceTier','locationCulture','interests','lifestyleValues','identitySubculture','mainPainPoint','secondaryPainPoints','desiredOutcome','jobToBeDone','emotionalDriver','objectionAddressed','buyingOccasion','awarenessStage','marketSophistication','theme','angle','mainClaim','claimType','proofType','offerType','offerDepth','callToAction','tone'];
export const countLabel=(n:number,noun:string)=>`${n.toLocaleString('en-GB')} ${noun}${n===1?'':'s'}`;
