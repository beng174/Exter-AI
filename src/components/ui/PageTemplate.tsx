import {type ReactNode} from 'react';
import {hasValue} from './value';


export interface PageKpi {
  label:string;
  value:number|string|null|undefined;
  change?:string|null;
  basis?:'Observed'|'Estimated'|'Modelled';
  href?:string;
  note?:string;
  applicable?:boolean;
}
export const pendingKpis:readonly PageKpi[]=[
  {label:'Ads in this view',value:null},
  {label:'With previews',value:null},
  {label:'New this period',value:null},
];
export function KpiStrip({metrics=pendingKpis}:{metrics?:readonly PageKpi[]}) {
  if(metrics.length>4)throw new Error('A page supports at most four headline metrics.');
  const visible=metrics.filter(metric=>metric.applicable!==false);
  if(!visible.length)return null;
  return <div className="clean-kpis" data-count={visible.length} aria-label="Key metrics">{visible.map(metric=>{
    const missing=!hasValue(metric.value),basis=missing?'Unavailable':metric.basis;
    const hint=[basis?`Basis: ${basis}.`:null,metric.note].filter(Boolean).join(' ');
    return <article className="clean-kpi" key={metric.label}>
      <span className="clean-kpi-label">{metric.label}{hint&&<span className="clean-kpi-info" tabIndex={0} role="note" aria-label={hint}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3 2.5V14M12 17h.01"/></svg><span role="tooltip">{hint}</span>
      </span>}</span>
      <strong className="clean-kpi-value" data-empty={missing||undefined}>{missing?<span aria-hidden="true">{'\u2013'}</span>:metric.href?<a href={metric.href}>{formatKpi(metric.value)}</a>:formatKpi(metric.value)}</strong>
      {missing?<div className="clean-kpi-change">No data yet</div>:metric.change?.trim()?<div className="clean-kpi-change">{metric.change}</div>:null}
    </article>;
  })}</div>;
}
export function formatKpi(value:PageKpi['value']) {return !hasValue(value)?'\u2013':typeof value==='number'?value.toLocaleString('en-GB',{maximumFractionDigits:1}):value;}
/** Shared contract for every page, including the incoming TikTok view. Data is supplied by callers. */
export function PageTemplate({title,subtitle,controls,status,actions,metrics,primary,children,sample=false}:{title:string;subtitle?:ReactNode;controls?:ReactNode;status?:ReactNode;actions?:ReactNode;metrics?:readonly PageKpi[];primary?:ReactNode;children?:ReactNode;sample?:boolean}) {
  return <><header className="ui-page-header clean-page-header"><div className="clean-header-row"><div className="clean-heading"><div className="clean-title-row"><h1>{title}</h1>{sample&&<span className="reference-sample">Sample data</span>}</div><div className="clean-subtitle">{subtitle||'Explore your brand and its market.'}</div>{status}</div>{controls&&<div className="clean-header-controls">{controls}</div>}</div>{actions&&<div className="clean-page-actions">{actions}</div>}<KpiStrip metrics={metrics}/></header>{primary&&<div className="clean-primary">{primary}</div>}{children&&<div className="clean-section-grid">{children}</div>}</>;
}
export function CleanEmpty({sentence,action,label='Review data status',hint,disabled=false}:{sentence:string;action?:string|(()=>void);label?:string;hint?:string;disabled?:boolean}) {return <div className="clean-empty" title={hint}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 4-2 10v6h20v-6L20 4ZM2 14h5l2 3h6l2-3h5"/></svg><p>{sentence}</p>{typeof action==='function'?<button className="button primary" disabled={disabled} onClick={action}>{label}</button>:<a className="button primary" href={action||'/?view=settings&section=data'}>{label}</a>}</div>;}
