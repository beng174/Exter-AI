import {useEffect,useState} from 'react';

export const RESEARCH_LOADING_LIMIT_MS=10_000;
export function competitorManagerHref(workspace:string,sample=false) {
  return `/?view=settings&section=brand&brandId=${encodeURIComponent(workspace)}${sample?'&demo=1':''}#competitor-setup`;
}
export function ResearchEmpty({workspace,sample=false,sentence='No research is available yet.'}:{workspace:string;sample?:boolean;sentence?:string}) {
  return <div className="research-empty-line" role="status"><p>{sentence}</p><a className="button secondary" href={competitorManagerHref(workspace,sample)}>Add competitors</a></div>;
}
/** Bounds the loading presentation; pending reads can still deliver their content. */
export function ResearchLoading({workspace,sample=false,message='Loading your research…'}:{workspace:string;sample?:boolean;message?:string}) {
  const [expired,setExpired]=useState(false);
  useEffect(()=>{const timer=window.setTimeout(()=>setExpired(true),RESEARCH_LOADING_LIMIT_MS);return()=>window.clearTimeout(timer);},[]);
  return expired?<ResearchEmpty workspace={workspace} sample={sample} sentence="Your research is taking longer than expected."/>:<p role="status" aria-busy="true">{message}</p>;
}
