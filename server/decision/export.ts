import {once} from 'node:events';
import type {Request,Response} from 'express';
import type pg from 'pg';
import {readPortfolio,type DecisionScope} from './read.js';
import {csvCell} from '../../shared/decision/metrics.js';
/** Stream bounded pages; an export never holds the full portfolio in the web heap. */
export async function exportPortfolio(pool:pg.Pool,scope:DecisionScope,brief:boolean,req:Request,res:Response){
 let offset=0,page=await readPortfolio(pool,{...scope,offset}),closed=false;res.once('close',()=>{closed=true;});
 res.setHeader('Content-Disposition',`attachment; filename="creator-portfolio.${brief?'txt':'csv'}"`);res.type(brief?'text/plain':'text/csv');
 const write=async(text:string)=>{if(closed)return;if(!res.write(text))await Promise.race([once(res,'drain'),once(res,'close')]);};
 const line=(values:unknown[])=>values.map(csvCell).join(',')+'\r\n';
 if(brief)await write(['Creator portfolio',...page.notes,'Basis: '+page.basis,'Only the stated source, currency and dates are compared.','Recommendations are Estimated. Review them before making commitments.'].join('\n\n')+'\n\n');
 else await write(line(['Creator','Platform','GMV','GMV lower bound','GMV upper bound','Items sold','Currency','Source label','Basis','From','To','Public views','Engagement %','Posts','Territories','Claims','Formats','Source','Coverage']));
 while(!closed){
  for(const row of page.creators){if(closed)break;const r=row as any,names=row.territories.map(key=>page.territories?.find(t=>t.key===key)?.name||'Awaiting territory name'),source=r.commerce?.sourceUrl||r.source||page.source,label=page.commerceLabel||'GMV for this shop';
   if(brief)await write(`@${row.handle} (${row.platform})\n${row.gmv===null?'Exact GMV not supplied':row.gmv.toLocaleString('en-GB')+' '+page.currency+' '+label}. ${row.posts.toLocaleString('en-GB')} public posts.\n${names.length?'Territories: '+names.join('; ')+'.\n':''}Source: ${source}\n\n`);
   else await write(line([row.handle,row.platform,row.gmv,r.gmvRange?.min,r.gmvRange?.max,r.items?.value,page.currency,label,page.basis,r.commerce?.from||scope.from,r.commerce?.to||scope.to,row.views,row.engagement,row.posts,names.join('; '),row.claims.join('; '),row.formats.join('; '),source,page.notes.join(' ')]));
  }
  offset+=page.limit;if(offset>=page.total||!page.creators.length)break;page=await readPortfolio(pool,{...scope,offset});
 }
 if(brief&&!closed)await write(['Next actions',...page.recommendations.map(r=>`${r.action}: ${r.handle?'@'+r.handle:'Find a creator'}. ${r.reason}`)].join('\n')+'\n');
 if(!closed)res.end();
}
