import {useEffect,useState} from 'react';
import {DataTable,SectionCard,StatusChip} from '../ui';
import {ukDate} from '../../../shared/creative-presentation';
import {decisionAction} from './ProfileControls';
const display=(a:any)=>!a?'Not supplied':a.value!==null?a.value.toLocaleString('en-GB'):a.min!==null&&a.max!==null?`${a.min.toLocaleString('en-GB')} to ${a.max.toLocaleString('en-GB')}`:'Not supplied';
export function CreatorCommerce({workspaceId,sample=false}:{workspaceId:string;sample?:boolean}){
 const [state,setState]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{if(sample){setState({records:[],runs:[],quote:{configured:false,maximumGbp:null}});return;}const c=new AbortController(),timer=setTimeout(()=>setRevision(r=>r+1),15000);fetch('/api/decision/commerce?'+new URLSearchParams({workspaceId}),{signal:c.signal}).then(async r=>{const v=await r.json();if(!r.ok)throw new Error(v.error);setState(v);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>{c.abort();clearTimeout(timer);};},[workspaceId,sample,revision]);
 return <SectionCard title="Creator commerce" help="Shop outcomes, all-brand marketplace figures and public estimates stay separate.">
 {error&&<p role="alert">{error}</p>}
 <div className="decision-actions"><p>{state?.quote.configured?`Public lookup ceiling: £${state.quote.maximumGbp.toFixed(2)}. Up to 500 creator records.`:'Configure a compatible public commerce source to collect estimates.'}</p><button className="button secondary" disabled={sample||busy||!state?.quote.configured} onClick={async()=>{setBusy(true);setError('');try{await decisionAction('/commerce',{workspaceId,hash:state.quote.hash});setRevision(r=>r+1);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Approve public commerce lookup</button></div>
 <DataTable caption="Creator commerce sources" basis="Estimated" showBasis={false} rows={state?.records||[]} rowKey={(r:any)=>[r.handle,r.sourceType,r.from,r.to,r.currency].join(':')} columns={[
 {key:'creator',label:'Creator',always:true,value:(r:any)=>r.handle,render:(r:any)=><a href={r.sourceUrl} target="_blank" rel="noreferrer">@{r.handle}</a>},
 {key:'source',label:'Source',always:true,value:(r:any)=>r.label},
 {key:'gmv',label:'GMV',align:'number',value:(r:any)=>r.gmv.value??r.gmv.min,render:(r:any)=><span title={r.definition}>{display(r.gmv)} {r.currency}</span>},
 {key:'items',label:'Items sold',align:'number',value:(r:any)=>r.items.value??r.items.min,render:(r:any)=>display(r.items)},
 {key:'date',label:'Dates',value:(r:any)=>`${ukDate(r.from)} to ${ukDate(r.to)}`},
 {key:'checked',label:'Last check',value:(r:any)=>ukDate(r.checkedAt)}]}/>
 {state?.records.length>0&&<details><summary>Show products, shops and content split</summary>{state.records.map((r:any)=><article key={r.handle+r.sourceType+r.from}><h3>@{r.handle}</h3><p>{r.definition}</p><p>Video: {display(r.videoGmv)} · LIVE: {display(r.liveGmv)} · Showcase: {display(r.showcaseGmv)} {r.currency}</p><ul>{r.products.map((p:any)=><li key={p.id}><a href={p.url}>{p.name}</a> · {display(p.gmv)} {r.currency} · {display(p.items)} items</li>)}{r.shops.map((s:any)=><li key={s.id}><a href={s.url}>{s.name}</a></li>)}</ul></article>)}</details>}
 {state?.runs.length>0&&<details><summary>Show commerce searches and costs</summary><DataTable caption="Commerce searches" basis="Observed" showBasis={false} rows={state.runs} rowKey={(r:any)=>r.id} columns={[{key:'status',label:'Status',value:(r:any)=>r.status,render:(r:any)=><StatusChip status={r.status}/>},{key:'found',label:'Found',align:'number',value:(r:any)=>r.found},{key:'saved',label:'Saved',align:'number',value:(r:any)=>r.offset_rows},{key:'cost',label:'Actual cost',align:'number',value:(r:any)=>r.cost_status==='settled'?r.actual_gbp:null,render:(r:any)=>`£${r.actual_gbp.toFixed(2)}`},{key:'reason',label:'Reason',value:(r:any)=>r.error},{key:'run',label:'Source run',value:(r:any)=>r.actor_run_id,render:(r:any)=><a href={'https://console.apify.com/actors/runs/'+encodeURIComponent(r.actor_run_id)}>Open run</a>}]}/></details>}
 </SectionCard>;
}
