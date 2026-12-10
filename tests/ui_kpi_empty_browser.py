"""Empty-workspace and loading-deadline QA. Fictional replay; no provider calls."""
from pathlib import Path
from urllib.parse import urlparse
import os,json,shutil
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3135');PHASE=os.environ.get('PHASE','after')
FIXTURE=json.loads(Path('/tmp/kpi-empty-fixture.json').read_text());OUT=Path('output/playwright/kpi-empty-states');OUT.mkdir(parents=True,exist_ok=True)
errors=[];external=[];audit=[];held=[];stall=None
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 def wire(page):
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   path=urlparse(r.request.url).path
   if not r.request.url.startswith(BASE):external.append(r.request.url);r.abort();return
   if not path.startswith('/api/'):r.continue_();return
   assert r.request.method=='GET',path
   if stall=='library' and path.endswith('/creatives') or stall=='context' and path=='/api/brand-research' or stall=='organic' and path=='/api/organic':held.append(r);return
   if path in ['/api/brands','/api/brand-identities']:data=FIXTURE['brands']
   elif path.endswith('/creatives'):data=FIXTURE['library']
   elif path=='/api/organic':data=FIXTURE['organic']
   elif path=='/api/brand-research':data=None
   elif path=='/api/decision/findings':data={'findings':[]}
   elif path=='/api/connections':data={'connections':[]}
   elif path=='/api/infrastructure/status':data={'database':'connected','meta':{'status':'off'},'tiktok':{'status':'off'}}
   elif path=='/api/budgets':data={'budgets':[]}
   elif path=='/api/public/meta/watchlists':data=[]
   elif path.startswith('/api/brand-logos/'):r.fulfill(status=404,json={'error':'Fixture monograms.'});return
   else:data={}
   r.fulfill(json=data)
  page.route('**/*',route)
 def open_page(view,width):
  page=browser.new_page(viewport={'width':width,'height':1000},locale='en-GB',timezone_id='Europe/London');wire(page)
  page.goto(BASE+'/?brandId=fixture-empty&view='+view,wait_until='domcontentloaded');page.locator('main h1').wait_for();page.wait_for_timeout(500);page.evaluate('document.fonts.ready')
  return page
 for width in [1440,390]:
  for title,view in [('Overview','overview'),('TikTok','tiktok'),('Competitors','competitors')]:
   page=open_page(view,width)
   overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth');assert not overflow,(title,width)
   if PHASE=='after':
    assert 'Previous period unavailable' not in page.locator('main').inner_text()
    assert not page.locator('main .clean-kpi-basis').count()
    for value in page.locator('.clean-kpi-value').all():assert value.inner_text()!='Unavailable'
    for value in page.locator('.clean-kpi-value[data-empty=true]').all():
     assert value.inner_text()=='–';assert value.evaluate('el=>getComputedStyle(el).color')=='rgb(107, 114, 128)'
     assert value.locator('..').get_by_text('No data yet',exact=True).count()==1
    link=page.get_by_role('link',name='Add competitors',exact=True);assert link.count()==1;assert 'section=brand' in link.get_attribute('href');assert '#competitor-setup' in link.get_attribute('href')
    info=page.locator('.clean-kpi-info').first;info.focus();assert info.get_by_role('tooltip').is_visible();page.locator('main h1').click()
   page.screenshot(path=str(OUT/f'{PHASE}-{title}-{width}.png'),full_page=True);audit.append({'page':title,'width':width,'overflow':overflow});page.close()
 if PHASE=='after':
  for kind,view in [('library','overview'),('context','competitors'),('organic','tiktok')]:
   stall=kind;held.clear();page=browser.new_page(viewport={'width':1440,'height':1000});page.clock.install();wire(page)
   page.goto(BASE+'/?brandId=fixture-empty&view='+view,wait_until='domcontentloaded');page.wait_for_timeout(250)
   page.locator('main [aria-busy=true]').wait_for();page.clock.fast_forward(9000);assert not page.locator('.research-empty-line').count()
   page.clock.fast_forward(1000);page.locator('.research-empty-line').wait_for();assert page.get_by_role('link',name='Add competitors',exact=True).count()==1
   for request in held:request.fulfill(json=FIXTURE['organic'] if kind=='organic' else None if kind=='context' else FIXTURE['populated'])
   stall=None;page.wait_for_timeout(250);assert not page.get_by_text('Your research is taking longer than expected.',exact=True).count()
   page.close()
 assert not errors,errors
 assert not external,external
 browser.close()
(OUT/f'{PHASE}-audit.json').write_text(json.dumps({'screens':audit,'pageErrors':errors,'externalRequests':external,'deadlines':'Library, auxiliary context and public-post reads settle to an action at 10 seconds and accept late content.' if PHASE=='after' else 'Baseline before the follow-up.','data':'Fictional no-data workspace; no live verification.'},indent=2))
print(PHASE+': six screenshots and browser checks passed')
