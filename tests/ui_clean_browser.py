"""Complete fixture-only layout contract. Run after build; serves dist itself by default.
Prose constraints use the nearest layout container; decorative glyphs and compact
numeric/chip cells are checked for clipping/intersections inside their own card.
Each reachable overlay/disclosure is audited in its own painted layer.
"""
from pathlib import Path
from datetime import datetime,timezone
from urllib.parse import urlparse,parse_qs
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import argparse,base64,functools,json,os,re,shutil,subprocess,threading,time
ROOT=Path(__file__).resolve().parents[1];OUT=Path(os.environ.get('LAYOUT_OUTPUT_DIR',str(ROOT/'output/playwright/no-overlaps')))
ROUTES={
 'Overview':'overview','Winners grid':'winners&previews=all','Winners table':'winners&previews=all&layout=table','Opportunities':'briefs',
 'TikTok all':'tiktok','TikTok official':'tiktok&kind=brand','TikTok creators':'tiktok&kind=creator','TikTok paid':'tiktok&type=paid','TikTok LIVE':'tiktok#tiktok-live','TikTok ads':'creatives&platform=TikTok',
 'Competitors':'competitors','Patterns':'patterns','Formats':'formats','Customer voice':'audience','Creatives grid':'creatives','Creatives table':'creatives&layout=table',
 'Creative detail':'creative&id=fixture-ad-001','Creators':'creators','Territories':'territories','Reports':'reports','Scores':'scores','Ask':'ask',
 **{'Settings '+section:'settings&section='+section for section in ['data','brand','tests','accuracy','labelling','research']},'Brand research alias':'brands',
}
# Explicit presentation actions only. Paid/run/delete/save/confirm actions are never clicked.
OPEN_ACTION=re.compile(r'^(View details|Details|Show details|View proof|View creator|View brief|Open report|Show post details|Find creators|Edit watchlist|Edit categories|Change logo|Edit advertiser|Show more|Correct a tag|Review and approve|Add account|Add owned account|Add filter|Create segment|New segment|Start review|Show all fields)(\b|$)',re.I)

def main():
 from playwright.sync_api import sync_playwright
 ap=argparse.ArgumentParser();ap.add_argument('--states',default='long,setup,full,empty');ap.add_argument('--widths',default='1440,1280,1024,768,390');ap.add_argument('--routes',default='');ap.add_argument('--phase',default='after',choices=['before','after']);ap.add_argument('--no-overlays',action='store_true');args=ap.parse_args()
 if args.routes and set(args.routes.split(','))-set(ROUTES):ap.error('Unknown route in --routes')
 OUT.mkdir(parents=True,exist_ok=True);widths=list(map(int,args.widths.split(',')));states=args.states.split(',');routes={k:v for k,v in ROUTES.items() if not args.routes or k in args.routes.split(',')}
 fixture=Path(os.environ.get('LAYOUT_FIXTURE','/tmp/no-overlaps-fixtures.json'))
 if not fixture.exists():subprocess.run(['node','--import','tsx','tests/fixtures/no-overlaps.ts',str(fixture)],cwd=ROOT,check=True)
 fixtures=json.loads(fixture.read_text());geometry=(ROOT/'tests/layout_geometry.js').read_text();cases=[];violations=[];runtime=[];unexpected=[];external=[];applicability=[];state='full';counter=0;disclosed=set()
 report_path=OUT/(args.phase+'-report-'+('-'.join(map(str,widths)))+'.json')
 class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
 server=None;base=os.environ.get('PREVIEW_BASE')
 if not base:
  server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=os.environ.get('LAYOUT_DIST',str(ROOT/'dist'))));threading.Thread(target=server.serve_forever,daemon=True).start();base='http://127.0.0.1:'+str(server.server_port)
 def persist():
  report_path.write_text(json.dumps({'phase':args.phase,'widths':widths,'states':states,'routeManifest':routes,'guardSelfChecks':9,'expectedPages':len(states)*len(widths)*len(routes),'auditedPages':sum(c['opened']=='page' for c in cases),'caseCount':len(cases),'violationCount':len(violations)+len(runtime)+len(unexpected),'violations':violations,'runtimeErrors':runtime,'unexpectedRequests':unexpected,'externalRequests':external,'applicability':applicability,'cases':cases,'fixture':'Fictional API-shaped records; no provider calls or database access.','contract':'Text fragments and button boxes; nested pairs allowed. Prose container >=120px at >=1024px. Compact numeric/chip glyphs use their containing card. Explicit labelled data-layout-scroll regions allow internal scroll.'},indent=2))
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
  page=browser.new_page(locale='en-GB',timezone_id='Europe/London',reduced_motion='reduce');page.clock.set_fixed_time(datetime(2026,12,10,9,tzinfo=timezone.utc));page.on('pageerror',lambda e:runtime.append({'state':state,'url':page.url,'error':str(e)}));page.set_default_timeout(4000)
  def intercept(r):
   nonlocal state
   url=urlparse(r.request.url);path=url.path;f=fixtures[state];q=parse_qs(url.query)
   if not r.request.url.startswith(base):
    if r.request.url.startswith(('data:','blob:')):r.continue_();return
    external.append(r.request.url);r.abort();return
   if not path.startswith('/api/'):
    if path.startswith('/fixture-'):r.fulfill(status=404);return
    r.continue_();return
   if path.startswith('/api/brand-logos') or path.endswith('/page-picture'):r.fulfill(status=404,json={'error':'Fixture monograms.'});return
   if '/media/' in path or path.startswith('/api/video/'):
    if path.endswith('.mp4') or '/video/' in path:r.fulfill(status=404);return
    r.fulfill(status=200,content_type='image/png',body=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1cAAAAASUVORK5CYII='));return
   if path=='/api/labelling/sessions' and r.request.method=='POST':
    ad=f['api']['/api/labelling/queue']['items'][0];r.fulfill(json={'ad':ad,'session':{'id':'fixture-review-session','brandId':'fixture-northwick','adId':ad['id'],'labeller':'Fixture reviewer','startedAt':'2026-12-10T09:00:00Z','mediaSha256':None,'mediaId':None,'guideVersion':'fixture','schemaVersion':'fixture'}});return
   if path=='/api/public/meta/page-candidates':r.fulfill(json={'id':'fixture-page-lookup','complete':True,'limited':False,'candidates':[],'pages':[],'checkedAt':'2026-12-10T09:00:00Z'});return
   if r.request.method!='GET':unexpected.append({'method':r.request.method,'path':path});r.fulfill(status=400,json={'error':'No writes in layout audit.'});return
   if path in ['/api/brands','/api/brand-identities']:data=f['brands']
   elif path.endswith('/creatives'):data=f['library']
   elif path.endswith('/onboarding'):data=f['onboarding']
   elif path.endswith('/competitors'):data=f['competitors']
   elif path.endswith('/demo'):data=f['briefs']
   elif path=='/api/brand-research':data=f['research']
   elif path=='/api/decision':data=f['decision']
   elif path=='/api/decision/portfolio':data=f['portfolio']
   elif path=='/api/decision/findings':data={'findings':[]}
   elif path=='/api/decision/chips':data={'territories':[],'creators':[]}
   elif path=='/api/organic/authors':data={'creators':f['organicCreators'],'authors':f['organicCreators']}
   elif path=='/api/profiles':data={'profile':f['profile']}
   elif path=='/api/reports':data=f['reports']
   elif path=='/api/organic':
    posts=[post for post in f['organic']['posts'] if (not q.get('kind') or post['kind']==q['kind'][0]) and (not q.get('type') or post['disclosure']==q['type'][0])]
    data={**f['organic'],'posts':posts,'total':len(posts)}
   elif path=='/api/organic/creators':data={'creators':f['organicCreators']}
   elif path=='/api/organic/quote':data=f['organicQuote']
   elif path=='/api/accuracy':data=f['accuracy']
   elif path=='/api/creator-performance/creator':data=f['creatorDetail']
   elif path=='/api/creator-research':data=f['creatorResearch']
   elif path=='/api/creator-discovery':data=f['discovery']
   elif path=='/api/infrastructure/status':data=f['infrastructure']
   elif path in f['api']:data=f['api'][path]
   else:unexpected.append({'path':path,'state':state});r.fulfill(status=500,json={'error':'Missing layout fixture for '+path});return
   r.fulfill(json=data)
  page.context.route('**/*',intercept)
  def settle():
   page.wait_for_timeout(120);page.evaluate('document.fonts.ready');page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');page.evaluate("if(!document.getElementById('layout-motion')){const s=document.createElement('style');s.id='layout-motion';s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';document.head.append(s)}")
  def audit(label,scope=None):
   nonlocal counter
   settle();counter+=1
   if scope is None:
    dialogs=page.locator('dialog[open],[role=dialog]:visible');scope=f'[data-layout-active="{counter}"]' if dialogs.count() else 'main'
    if dialogs.count():dialogs.last.evaluate('(el,key)=>el.setAttribute("data-layout-active",key)',str(counter))
   result=page.evaluate(geometry,scope);case={'state':state,'width':width,'route':name,'view':view,'url':page.url,'opened':label,'scope':scope,'elements':result['elements'],'textFragments':result['textFragments'],'controls':result['controls'],'violations':len(result['issues']),'scrollRegions':len(result['deliberateScrollRegions'])};cases.append(case)
   for index,issue in enumerate(result['issues']):
    issue.update({k:case[k] for k in ['state','width','route','view','opened']});issue['screenshots']=[]
    if args.phase=='after' and os.environ.get('LAYOUT_CAPTURE','1')!='0':
     for ei,element in enumerate(issue['elements']):
      target=page.locator(element['selector']);filename=f'{args.phase}-{width}-{counter}-{index}-{ei}.png'
      try:target.screenshot(path=str(OUT/filename),timeout=1500);issue['screenshots'].append(filename)
      except Exception:
       page.screenshot(path=str(OUT/filename),full_page=True);issue['screenshots'].append(filename)
    violations.append(issue)
   if args.phase=='before' or name=='Competitors' and state=='setup' and width in [1440,390] and label=='page':
    page.screenshot(path=str(OUT/f'{args.phase}-{name.replace(' ','-')}-setup-{width}.png'),full_page=True)
    setup_card=page.locator('main .onboarding-progress').first
    if state=='setup' and label=='page' and setup_card.count():setup_card.screenshot(path=str(OUT/f'{args.phase}-setup-card-{width}.png'))
   persist()
  def disclosures(prefix):
   # Open each actual disclosure once, then audit the combined expanded state.
   seen=disclosed
   visited=0
   for _ in range(500):
    active=page.locator('dialog[open],[role=dialog]:visible');host=active.last if active.count() else page.locator('main');closed=host.locator('details:not([open])>summary:visible');target=None
    choices=closed.evaluate_all("els=>els.map(el=>{if(!el.dataset.layoutNode)el.dataset.layoutNode=crypto.randomUUID();return el.dataset.layoutNode})")
    for key in choices:
     if key not in seen:target=page.locator('[data-layout-node="'+key+'"]');seen.add(key);visited+=1;break
    if target is None:break
    label=target.inner_text().strip();key='d'+str(counter)+'-'+str(len(seen));target.evaluate('(el,key)=>el.dataset.layoutDisclosure=key',key);page.locator('[data-layout-disclosure="'+key+'"]').click();settle()
    popup=page.locator('.reference-date-panel:visible')
    if popup.count():audit(prefix+': '+label,'.reference-date-panel' if popup.evaluate("el=>['absolute','fixed'].includes(getComputedStyle(el).position)") else None);page.locator('[data-layout-disclosure="'+key+'"]').click()
    else:audit(prefix+': '+label)
   if visited>=500:runtime.append({'state':state,'route':name,'error':'Disclosure traversal exceeded its bound.'})
   return visited
  def nested_actions(depth=0):
   if depth>3:raise AssertionError('Nested dialog depth exceeded')
   dialogs=page.locator('dialog[open],[role=dialog]:visible')
   if not dialogs.count():return
   marker=dialogs.last.evaluate("el=>{if(!el.dataset.layoutPane)el.dataset.layoutPane=crypto.randomUUID();return el.dataset.layoutPane}")
   host=page.locator('[data-layout-pane="'+marker+'"]');seen=set()
   for _ in range(160):
    if not host.count() or not host.is_visible():return
    choices=host.locator('button:visible:not(:disabled)').evaluate_all("els=>els.map(el=>{if(!el.dataset.layoutNested)el.dataset.layoutNested=crypto.randomUUID();return {id:el.dataset.layoutNested,text:el.innerText.trim(),expanded:el.getAttribute('aria-expanded')}})")
    choice=next((item for item in choices if OPEN_ACTION.search(item['text']) and item['id'] not in seen and item['expanded']!='true'),None)
    if choice is None:return
    seen.add(choice['id']);page.locator('[data-layout-nested="'+choice['id']+'"]').click();audit('inside: '+choice['text']);disclosures('inside '+choice['text'])
    if choice['text']=='Correct a tag':
     picker=host.get_by_label('Field to correct',exact=True)
     if picker.count():
      options=picker.locator('option').evaluate_all('els=>els.map(el=>({value:el.value,label:el.textContent}))')
      for option in options:picker.select_option(option['value']);audit('field editor: '+option['label'])
    active=page.locator('dialog[open],[role=dialog]:visible')
    if active.count() and active.last.get_attribute('data-layout-pane')!=marker:nested_actions(depth+1);page.keyboard.press('Escape');settle()
   raise AssertionError('Nested action traversal exceeded its bound')
  def panels():
   # Unique button/control templates, not only a single happy-path drawer.
   seen=set()
   for _ in range(240):
    buttons=page.locator('main button:visible:not(:disabled)');choice=None
    choices=buttons.evaluate_all("els=>els.map(el=>{if(!el.dataset.layoutAction)el.dataset.layoutAction=crypto.randomUUID();return {id:el.dataset.layoutAction,text:el.innerText.trim(),label:el.getAttribute('aria-label'),row:(el.closest('tr,article')?.innerText||'').slice(0,120),expanded:el.getAttribute('aria-expanded'),detail:el.matches('.vf-thumb,.vf-card>.text-button,.vf-chart-options button,.vf-timeline button,.portfolio-creator button')}})")
    for item in choices:
     key=(item['text'],item['label'],item['row'])
     if (OPEN_ACTION.search(item['text']) or item['detail']) and key not in seen and item['expanded']!='true':choice=page.locator('[data-layout-action="'+item['id']+'"]');seen.add(key);break
    if choice is None:break
    text=choice.inner_text().strip();original_url=page.url
    try:
     choice.click();settle();audit('action: '+text);disclosures(text);nested_actions()
     if text=='Find creators':
      for tab in page.locator('dialog[open] .creator-dispositions button').all():tab.click();audit('creator list: '+tab.inner_text());disclosures('creator list '+tab.inner_text());nested_actions()
      picker=page.locator('dialog[open] select').filter(has=page.locator('option[value=table]')).first
      if picker.count():picker.select_option('table');audit('creator results table');disclosures('creator table')
    except Exception as e:runtime.append({'state':state,'route':name,'action':text,'error':str(e)})
    if page.locator('dialog[open],[role=dialog]:visible').count():page.keyboard.press('Escape');settle()
    if page.url!=original_url:
     page.goto(original_url,wait_until='domcontentloaded');settle()
    # Inline forms are intentionally left open; the combined state is checked too.
   if len(seen)>=240:runtime.append({'state':state,'route':name,'error':'Panel traversal exceeded its bound.'})
   return len(seen)
  try:
   # Negative fixtures make the detector itself a regression test.
   for html,kind in [('<div data-layout-scroll="x" style="width:180px;overflow:visible"><p style="width:240px">Not a scroll container</p></div>','content-overflow'),('<h2 style="width:85px">Brand setup</h2>','narrow-text'),('<article style="width:180px"><p style="width:240px">Overflow</p></article>','content-overflow'),('<button style="width:120px">'+'Long words '*20+'</button>','button-lines'),('<p style="width:85px">Brand setup</p>','narrow-text'),('<div style="width:2000px">Wide</div>','page-overflow'),('<button style="width:120px;height:20px;white-space:nowrap">'+'Long button '*20+'</button>','button-clipped'),('<div style="position:relative"><p style="position:absolute;top:0;left:0">Estimate</p><button style="position:absolute;top:0;left:0">Retry</button></div>','intersection')]:
    page.set_viewport_size({'width':1440,'height':1000});page.set_content('<main>'+html+'</main>');result=page.evaluate(geometry,'main');assert any(i['kind']==kind for i in result['issues']),kind
   page.set_content('<main><input type="text" style="width:120px" value="Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text Long editable text "><button><span>Nested label</span></button><div data-layout-scroll="x" role="region" aria-label="Intended table scroll" style="width:180px;overflow:auto"><p style="width:300px">Wide table content</p></div></main>');assert not page.evaluate(geometry,'main')['issues']
   for state in states:
    for width in widths:
     page.set_viewport_size({'width':width,'height':1000})
     for name,view in routes.items():
      before=len(runtime);case_start=len(cases)
      try:
       page.goto(base+'/?brandId=fixture-northwick&view='+view,wait_until='domcontentloaded');settle();page.locator('main h1').first.wait_for();audit('page')
       setup=page.locator('main .onboarding-progress').first
       if setup.count() and name in ['Overview','Competitors']:
        assert setup.locator('.onboarding-checklist>li').count()==len(fixtures[state]['onboarding']['steps'])
        assert setup.locator('.onboarding-cost-details[open]').count()==0
        expected_columns=4 if width==1440 else 2 if width==768 else 1 if width==390 else None
        if expected_columns:assert setup.locator('.onboarding-checklist').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length")==expected_columns, 'Setup grid column count'
       if not args.no_overlays:
        disclosures('disclosure')
        if name=='Settings labelling':
         labeller=page.get_by_label('Labeller name',exact=True)
         if labeller.count():labeller.fill('Fixture reviewer')
        if name=='Overview' and width>=960:audit('sidebar','.ui-sidebar')
        if name=='Winners table':
         table=page.get_by_role('button',name='Table',exact=True)
         if table.count():table.click();audit('winners table')
        if name=='Territories':
         row=page.locator('.clean-territory-table button[aria-expanded]').first
         if row.count():row.click();audit('territory expanded')
         else:applicability.append({'state':state,'route':name,'width':width,'overlay':'territory','reason':'No territory rows in this fixture.'})
        panels()
        if name=='Creators':
         for text in ['Results','Needs review','Rejected']:
          tab=page.locator('.creator-dispositions button').filter(has_text=text).first
          if tab.count():tab.click();audit('creators '+text)
        switch=page.get_by_role('button',name='Switch brand',exact=True)
        if switch.count():switch.click();audit('brand dialog');page.keyboard.press('Escape');settle()
        if width<960:
         menu=page.get_by_role('button',name='Toggle navigation',exact=True)
         if menu.count():menu.click();audit('navigation drawer','.ui-sidebar')
        helper=page.get_by_role('button',name='Help',exact=True)
        if helper.count() and helper.is_visible():helper.click();audit('help dialog');page.keyboard.press('Escape');settle()
        if width<960:page.keyboard.press('Escape');settle()
        opened=[c['opened'] for c in cases[case_start:]]
        required=['brand dialog','help dialog']
        if name=='Creators':required+=['action: Find creators']
        if name=='Settings labelling' and fixtures[state]['api']['/api/labelling/queue']['items']:required+=['action: Start review']
        if name=='Creative detail' and fixtures[state]['library']['creatives']:required+=['action: View details']
        if name.startswith('TikTok') and fixtures[state]['organic']['posts'] and page.locator('.organic-post-card').count():required+=['action: Show post details']
        if name=='Reports' and fixtures[state]['reports']:required+=['action: Open report']
        if name=='Territories' and fixtures[state]['decision']['territories']:required+=['territory expanded']
        if name in ['Settings brand','Brand research alias']:required+=['action: Edit watchlist']
        assert all(any(item.startswith(req) for item in opened) for req in required), 'Missing required overlay: '+str([req for req in required if not any(item.startswith(req) for item in opened)])
      except Exception as e:runtime.append({'state':state,'route':name,'width':width,'error':str(e)})
      persist();print(f'{state}/{width}/{name}: {len(cases)} checks, {len(violations)} layout violations, {len(runtime)} runtime errors',flush=True)
   persist()
  except Exception as error:
   runtime.append({'state':state,'error':str(error)});persist();raise
  finally:
   browser.close()
   if server:server.shutdown()
 print(f'{len(cases)} checks; {len(violations)} layout violations; {len(runtime)} runtime errors; {len(unexpected)} unexpected requests. Report: {report_path}')
 if args.phase=='after' and (violations or runtime or unexpected):raise SystemExit(1)
if __name__=='__main__':main()
