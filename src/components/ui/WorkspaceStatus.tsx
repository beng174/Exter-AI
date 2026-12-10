import {useEffect,useState} from 'react';
import {workspaceRead} from '../../lib/workspace-read';
export function WorkspaceStatus({workspace,sample=false}:{workspace:string;sample?:boolean}) {
  const [status,setStatus]=useState('Collecting');
  useEffect(()=>{if(sample){setStatus('Up to date');return;}let active=true;const leases=new Set<{release:()=>void}>();
    const check=async()=>{const read=workspaceRead<{connections:{status:string}[]}>(`/api/connections?${new URLSearchParams({brandId:workspace})}`);leases.add(read);try{const result=await read.promise;if(active){const states=result.connections.map(c=>c.status);setStatus(states.some(s=>['failed','error','paused','not_configured','disconnected'].includes(s))?'Needs attention':states.some(s=>['queued','running','syncing','collecting'].includes(s))?'Collecting':states.length&&states.every(s=>['connected','complete','succeeded'].includes(s))?'Up to date':'Needs attention');}}catch{if(active)setStatus('Needs attention');}finally{read.release();leases.delete(read);}};
    void check();const timer=window.setInterval(check,60000);return()=>{active=false;window.clearInterval(timer);leases.forEach(l=>l.release());};
  },[workspace,sample]);
  return <a className="clean-status" data-status={status} href={`/?view=settings&section=data&brandId=${encodeURIComponent(workspace)}${sample?'&demo=1':''}`}><i/>{status}</a>;
}
