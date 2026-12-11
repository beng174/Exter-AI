(rootSelector) => {
 const root=document.querySelector(rootSelector)||document.body,issues=[],texts=[],controls=[],seenNarrow=new Set();
 const styles=new Map(),rects=new Map(),clips=new Map();
 const style=el=>{if(!styles.has(el))styles.set(el,getComputedStyle(el));return styles.get(el);};
 const rect=el=>{if(!rects.has(el))rects.set(el,el.getBoundingClientRect());return rects.get(el);};
 const path=el=>{if(el.id)return '#'+CSS.escape(el.id);const parts=[];for(let p=el;p&&p!==document.documentElement;p=p.parentElement){let s=p.tagName.toLowerCase();if(p.parentElement)s+=':nth-child('+([...p.parentElement.children].indexOf(p)+1)+')';parts.unshift(s);}return parts.join('>');};
 const clipped=el=>{if(clips.has(el))return clips.get(el);const r=rect(el);let l=r.left,t=r.top,right=r.right,b=r.bottom;for(let p=el.parentElement;p&&root.contains(p);p=p.parentElement){const st=style(p),pr=rect(p);if(['hidden','clip','auto','scroll'].includes(st.overflowX)){l=Math.max(l,pr.left);right=Math.min(right,pr.right);}if(['hidden','clip','auto','scroll'].includes(st.overflowY)){t=Math.max(t,pr.top);b=Math.min(b,pr.bottom);}}const result={l,t,right,b};clips.set(el,result);return result;};
 const visible=el=>!style(el).clipPath.includes('50%')&&el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&clipped(el).right-clipped(el).l>1&&clipped(el).b-clipped(el).t>1&&!el.closest('script,style,option,.sr-only,[aria-hidden=true]')&&(!el.closest('dialog')||el.closest('dialog').open)&&(!el.closest('details:not([open])')||el.closest('summary'));
 const info=el=>({selector:path(el),text:(el.innerText||el.textContent||'').trim().slice(0,300),bounds:(()=>{const r=rect(el);return {x:r.x,y:r.y+scrollY,width:r.width,height:r.height};})()});
 const add=(kind,elements,detail)=>issues.push({kind,elements:elements.map(info),detail:{...detail,wideChildren:kind==='content-overflow'?[...elements[0].querySelectorAll('*')].filter(e=>rect(e).width>elements[0].clientWidth+1).slice(0,8).map(e=>({className:e.className,width:rect(e).width,display:style(e).display,columns:style(e).gridTemplateColumns,minWidth:style(e).minWidth})):undefined}});
 const deliberate=el=>{if(el instanceof HTMLInputElement&&['text','search','url','email','password','number','date','time'].includes(el.type))return el;const region=el.closest('[data-layout-scroll*=x]');return region&&['auto','scroll'].includes(style(region).overflowX)?region:null;};
 if(document.documentElement.scrollWidth>innerWidth+1)add('page-overflow',[document.documentElement],{content:document.documentElement.scrollWidth,viewport:innerWidth});
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 while(walk.nextNode()){
  const node=walk.currentNode,el=node.parentElement;if(!node.textContent.trim()||!el||!visible(el))continue;
  const range=document.createRange();range.selectNodeContents(node);
  for(const r of range.getClientRects()){
   let l=r.left,t=r.top,b=r.bottom,right=r.right;
   for(let p=el;p&&root.contains(p);p=p.parentElement){const st=style(p),pr=rect(p);if(['hidden','clip','auto','scroll'].includes(st.overflowX)){l=Math.max(l,pr.left);right=Math.min(right,pr.right);}if(['hidden','clip','auto','scroll'].includes(st.overflowY)){t=Math.max(t,pr.top);b=Math.min(b,pr.bottom);}}
   if(right-l>1&&b-t>1)texts.push({el,l,t,right,b});
  }
  let box=el.closest('p,h1,h2,h3,h4,h5,h6,li,dd,dt,label,th,td,header,footer,article,section')||el.closest('.brand-name')||el;
  if(el.closest('[data-layout-compact],.ui-table-number,.ui-table-chip,.ui-table-basis,.score-points'))box=el.closest('article,section')||root;
  while(box!==root&&['inline','inline-flex','contents'].includes(style(box).display))box=box.parentElement;
  if(innerWidth>=1024&&!el.closest('button,a,summary,svg,.brand-mark,.clean-status,.clean-kpi-info')&&!seenNarrow.has(box)){
   seenNarrow.add(box);const width=rect(box).width;if(width>0&&width<120-1)add('narrow-text',[box],{width,minimum:120});
  }
 }
 for(const el of root.querySelectorAll('*')){
  if(!(el instanceof HTMLElement)||!visible(el)||!el.clientWidth||['inline','contents'].includes(style(el).display))continue;
  if(el.scrollWidth>el.clientWidth+1&&!deliberate(el))add('content-overflow',[el],{scrollWidth:el.scrollWidth,clientWidth:el.clientWidth});
 }
 for(const el of root.querySelectorAll('button,a.button,summary,input[type=button],input[type=submit]')){
  if(!visible(el))continue;const r=rect(el);controls.push({el,...clipped(el)});
  const content=texts.filter(v=>el.contains(v.el)).sort((a,b)=>a.t-b.t),lines=[];for(const text of content){const same=lines.find(line=>Math.min(line.b,text.b)-Math.max(line.t,text.t)>Math.min(line.b-line.t,text.b-text.t)*.5);if(same){same.t=Math.min(same.t,text.t);same.b=Math.max(same.b,text.b);}else lines.push({t:text.t,b:text.b});}
  if(lines.length>2)add('button-lines',[el],{lines:lines.length});
  const raw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let textClipped=false;
  while(raw.nextNode()){const n=raw.currentNode;if(!n.textContent.trim()||!visible(n.parentElement))continue;const range=document.createRange();range.selectNodeContents(n);for(const rr of range.getClientRects())if(rr.left<r.left-1||rr.right>r.right+1||rr.top<r.top-1||rr.bottom>r.bottom+1)textClipped=true;}
  if(textClipped||el.scrollWidth>el.clientWidth+1)add('button-clipped',[el],{});
 }
 const boxes=[...texts,...controls].sort((a,b)=>a.t-b.t);const pairs=new Set();
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length&&boxes[j].t<boxes[i].b-1;j++){
  const a=boxes[i],b=boxes[j];if(a.el===b.el||a.el.contains(b.el)||b.el.contains(a.el))continue;
  if(Math.min(a.right,b.right)-Math.max(a.l,b.l)<=1||Math.min(a.b,b.b)-Math.max(a.t,b.t)<=1)continue;
  const key=[path(a.el),path(b.el)].sort().join('|');if(pairs.has(key))continue;pairs.add(key);add('intersection',[a.el,b.el],{});
 }
 return {issues,elements:root.querySelectorAll('*').length,textFragments:texts.length,controls:controls.length,deliberateScrollRegions:[...root.querySelectorAll('[data-layout-scroll]')].map(info)};
}
