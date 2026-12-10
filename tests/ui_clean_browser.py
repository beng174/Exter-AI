"""Presentation QA with fictional API-shaped fixtures; blocks every external request."""
from pathlib import Path
from urllib.parse import urlparse
import os,json,shutil
from playwright.sync_api import sync_playwright
def assert_text_layout(page, scope='main'):
 """Check text fragments for collisions and layout containers for narrow tracks.
 Decorative icons and compact numeric/chip/inline controls are not prose containers;
 their rendered text still participates in overlap checks.
 """
 issues=page.locator(scope).evaluate("""root=>{
  const fragments=[],narrow=[],seen=new Set(),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){
   const node=walk.currentNode,el=node.parentElement,text=node.textContent.trim();
   if(!text||!el||el.closest('script,style,option,.sr-only,[aria-hidden=true]')||!el.checkVisibility())continue;
   if(el.closest('details:not([open])')&&!el.closest('summary'))continue;
   const range=document.createRange();range.selectNodeContents(node);
   for(const r of range.getClientRects()){
    let left=r.left,right=r.right,top=r.top,bottom=r.bottom;
    for(let ancestor=el;ancestor&&root.contains(ancestor);ancestor=ancestor.parentElement){
     const style=getComputedStyle(ancestor),box=ancestor.getBoundingClientRect();
     if(['hidden','clip','auto','scroll'].includes(style.overflowX)){left=Math.max(left,box.left);right=Math.min(right,box.right);}
     if(['hidden','clip','auto','scroll'].includes(style.overflowY)){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom);}
    }
    if(right>left&&bottom>top)fragments.push({el,text:text.slice(0,70),x:left,y:top,w:right-left,h:bottom-top});
   }
   let block=el.closest('.brand-name')||el.closest('p,li,article,section,dd,dt,label,header,footer,td,th')||el;
   while(block!==root&&['inline','inline-flex','contents'].includes(getComputedStyle(block).display))block=block.parentElement;
   const compact=el.closest('.ui-status-chip,.onboarding-count,.brand-mark,.brand-basis-info,.ui-data-label,.basis-dot,button,a,th,td,.clean-kpi-value,.clean-kpi-info,.clean-kpi-change,.clean-status,.clean-platform,.clean-brand-switch,.reference-date,.clean-subtitle');
   if(innerWidth>=1200&&!compact&&!seen.has(block)){
    seen.add(block);const r=block.getBoundingClientRect();
    if(r.width<120)narrow.push({text,width:r.width,tag:block.tagName,class:block.className});
   }
  }
  const overlaps=[];
  for(let i=0;i<fragments.length;i++)for(let j=i+1;j<fragments.length;j++){
   const a=fragments[i],b=fragments[j];
   if(a.el===b.el||a.el.contains(b.el)||b.el.contains(a.el))continue;
   const x=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),y=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
   if(x>2&&y>3)overlaps.push([a.text,b.text]);
  }
  return {narrow,overlaps};
 }""")
 assert not issues['narrow'],('text container below 120px',issues['narrow'])
 assert not issues['overlaps'],('overlapping text',issues['overlaps'])
 return issues

def main():
 ROOT=Path('output/playwright/clean-ui');ROOT.mkdir(parents=True,exist_ok=True)
 FIXTURE=json.loads(Path('/tmp/clean-ui-fixture.json').read_text())
 BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3130');PHASE=os.environ.get('PHASE','after')
 SCREENS={'Overview':'overview','Competitors':'competitors','Creatives':'creatives','CreativeDetail':'creative&id=fixture-ad-001','Creators':'creators','Territories':'territories','Reports':'reports'}
 errors=[];external=[];audit=[]
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  page=browser.new_page(locale='en-GB',timezone_id='Europe/London');page.on('pageerror',lambda e:errors.append(str(e)+' '+str(e.stack)[:250]))
  empty=False
  def route(r):
   path=urlparse(r.request.url).path
   if not r.request.url.startswith(BASE):
    if r.request.url.startswith('data:'):r.continue_();return
    external.append(r.request.url);r.abort();return
   if not path.startswith('/api/'):r.continue_();return
   assert r.request.method=='GET',('Unexpected write in presentation QA',path)
   lib=json.loads(json.dumps(FIXTURE['library']));decision=json.loads(json.dumps(FIXTURE['decision']));portfolio=json.loads(json.dumps(FIXTURE['portfolio']))
   if empty:
    lib['creatives']=[];lib['competitors']=[];lib['sources']=[]
    decision['territories']=[];decision['pains']=[];decision['proof']=[];decision['coverage'].update(total=0,profiled=0)
    portfolio['creators']=[];portfolio['concentration']=None;portfolio['recommendations']=[]
   if path in ['/api/brands','/api/brand-identities']:data=FIXTURE['brands']
   elif path.endswith('/creatives'):data=lib
   elif path.endswith('/onboarding'):data=None
   elif path.endswith('/competitors'):data={'competitors':[],'suggestions':[]}
   elif path.endswith('/creative-competitors'):data={'competitors':lib['competitors']}
   elif path=='/api/decision/portfolio':data=portfolio
   elif path=='/api/decision':data=decision
   elif path=='/api/profiles':data={'profile':FIXTURE['profile']}
   elif path=='/api/decision/findings':data={'findings':[]}
   elif path=='/api/reports':data=[] if empty else FIXTURE['reports']
   elif path=='/api/brand-research':data=FIXTURE['research']
   elif path=='/api/owned/accounts':data={'accounts':[],'liveDispatchEnabled':False}
   elif path=='/api/connections':data={'connections':[{'status':'connected','platform':'Meta'}]}
   elif path=='/api/infrastructure/status':data={'database':'connected','meta':{'status':'connected'},'tiktok':{'status':'connected'}}
   elif path=='/api/budgets':data={'budgets':[]}
   elif path=='/api/public/meta/watchlists':data=[]
   elif path.startswith('/api/brand-logos'):r.fulfill(status=404,json={'error':'Fixture monograms only.'});return
   else:data={}
   r.fulfill(json=data)
  page.route('**/*',route)
  for is_empty in [False,True]:
   empty=is_empty
   for width in ([1440,1280,768,390] if PHASE=='after' and not empty else [1440,390]):
    page.set_viewport_size({'width':width,'height':1000})
    for name,view in SCREENS.items():
     page.goto(BASE+'/?brandId=fixture-northwick&view='+view,wait_until='domcontentloaded')

     try:page.locator('main h1').first.wait_for(timeout=10000)
     except Exception as error:raise AssertionError((name,width,empty,errors)) from error
     page.wait_for_timeout(550);page.evaluate('document.fonts.ready');page.evaluate("Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode().catch(()=>{});}))")
     overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth')
     headers=page.locator('main .clean-page-header:visible').count();kpis=page.locator('main .clean-kpis:visible>.clean-kpi').count()
     audit.append({'page':name,'width':width,'empty':empty,'horizontalOverflow':overflow,'headers':headers,'kpis':kpis})
     if width in [1440,390]:page.screenshot(path=str(ROOT/f'{PHASE}-{"empty-" if empty else ""}{name}-{width}.png'),full_page=True)
     if PHASE=='after':
      assert not overflow,(name,width,empty,'overflow')
      assert headers==1,(name,width,empty,'headers',headers)
      assert kpis in [3,4],(name,width,empty,'kpis',kpis)
      geometry=page.evaluate("""() => {
       const boxes=[...document.querySelectorAll('.ui-creative-card dl')].map(dl=>[...dl.children].map(e=>e.getBoundingClientRect()));
       const overlap=boxes.some(rows=>rows.some((a,i)=>rows.some((b,j)=>i!==j&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)));
       const outside=[];const main=document.querySelector('main'),walk=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
       while(walk.nextNode()){const node=walk.currentNode,el=node.parentElement;if(!node.textContent.trim()||!el||el.closest('script,style,option')||!el.checkVisibility())continue;
        if(!el.closest('.ui-page-header,.ui-section-card,.creative-filter-card,.ui-creative-card,.clean-media-card,.clean-collapse,.main-footer,.workspace-status-banner'))outside.push(node.textContent.trim().slice(0,60));}
       return {overlap,outside};
      }""")
      try:assert_text_layout(page)
      except AssertionError as error:raise AssertionError((name,width,empty,str(error))) from error
      assert not geometry['overlap'],(name,width,'overlapping metrics')
      assert not geometry['outside'],(name,width,'text outside cards',geometry['outside'])
      if name=='Competitors' and width==390 and not empty:assert page.locator('.clean-brand-comparison dd').first.evaluate('el=>getComputedStyle(el).textAlign')=='right'
      assert page.locator('.ui-sidebar nav a').count()==7
      if empty:assert page.locator('main .clean-empty').count()>0,(name,'missing empty state')
      assert not page.locator('main').get_by_text('Infrastructure operation failed',exact=False).count()
  if PHASE=='after':
   empty=False
   page.set_viewport_size({'width':1440,'height':1000})
   page.goto(BASE+'/?brandId=fixture-northwick&view=territories');page.wait_for_timeout(500)
   trigger=page.locator('.clean-territory-table button[aria-expanded]').first;trigger.click();assert trigger.get_attribute('aria-expanded')=='true';assert page.locator('.clean-territory-expanded').count()==1;trigger.click();assert page.locator('.clean-territory-expanded').count()==0
   page.goto(BASE+'/?brandId=fixture-northwick&view=creatives');page.wait_for_timeout(500)
   page.locator('.clean-header-controls select[aria-label="Platform"]').select_option('TikTok');assert 'platform=TikTok' in page.url
   page.go_back();page.wait_for_timeout(400);assert page.locator('.clean-header-controls select[aria-label="Platform"]').input_value()=='all'
   page.locator('button[aria-label="Switch brand"]').click();assert page.locator('[role=dialog][aria-label="Brand workspace"]').is_visible();page.keyboard.press('Escape');assert not page.locator('[role=dialog][aria-label="Brand workspace"]').count()
   page.goto(BASE+'/?brandId=fixture-northwick&view=creative&id=fixture-ad-001');page.wait_for_timeout(500)
   page.get_by_text('Audience, message and execution',exact=True).click();assert page.locator('.clean-collapse[open]').count()>0
   page.get_by_role('button',name='View details',exact=True).click();assert page.locator('dialog[open]').count()==1;page.keyboard.press('Escape');assert not page.locator('dialog[open]').count()
   page.goto(BASE+'/?brandId=fixture-northwick&view=settings&section=data');page.wait_for_timeout(600)
   assert page.get_by_role('heading',name='Settings',exact=True).count()==1
   assert page.locator('nav[aria-label="Settings sections"] a').count()==6
   assert page.locator('main .clean-page-header:visible').count()==1
   assert 'Manrope' in page.locator('main h1').evaluate('el=>getComputedStyle(el).fontFamily')
  assert not errors,errors
  assert not external,external
  browser.close()
 (ROOT/f'{PHASE}-audit.json').write_text(json.dumps({'screens':audit,'errors':errors,'externalRequests':external,'note':'Fictional API-shaped fixtures, no live verification.'},indent=2))
 print(f'{PHASE}: {len(audit)} screen/width/state checks passed')

if __name__=='__main__':main()
