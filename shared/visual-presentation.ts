/** Presentation only. Never turn missing measurements into plotted zeroes. */
export const visualNumber=(value:number|null|undefined,suffix='')=>value==null||!Number.isFinite(value)?'Not assessed':new Intl.NumberFormat('en-GB',{maximumFractionDigits:1}).format(value)+suffix;
export const measuredNumber=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
export function measuredBars<T extends {you?:number|null;competitors?:number|null;category?:number|null}>(rows:readonly T[]){return rows.filter(r=>[r.you,r.competitors,r.category].some(measuredNumber));}
export function overviewShares(description:string){const read=(pattern:RegExp)=>{const match=description.match(pattern);return match?Number(match[1]):null;};return {you:read(/\byou (\d+(?:\.\d+)?)%/i),category:read(/\bcompetitors (\d+(?:\.\d+)?)%/i)};}

export function priorityShares(stats:readonly {k:string;v:string;d:string}[]){const result=overviewShares(stats.map(s=>s.d).join(' '));for(const s of stats){const value=/^\d+(?:\.\d+)?%$/.test(s.v)?parseFloat(s.v):null;if(value!==null&&/^your usage$/i.test(s.k))result.you=value;if(value!==null&&/^competitor usage$/i.test(s.k))result.category=value;const match=s.d.match(/\bmarket (\d+(?:\.\d+)?)%/i);if(match)result.category=Number(match[1]);}return result;}
export function winnerLabelCounts(labels:readonly string[],values:readonly (string|null|undefined)[]){const known=values.filter((v):v is string=>Boolean(v));return Object.fromEntries(labels.map(label=>[label,known.length?known.filter(v=>v===label).length:null]));}
