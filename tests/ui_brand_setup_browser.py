"""Three brand setup states through real components, no network providers."""
from pathlib import Path
from urllib.parse import urlparse
from ui_clean_browser import assert_text_layout
import os,json,shutil
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3137');F=json.loads(Path('/tmp/brand-setup-layout-fixtures.json').read_text());OUT=Path('output/playwright/brand-setup-layout');OUT.mkdir(parents=True,exist_ok=True)
errors=[];audit=[];state='in-progress'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=browser.new_page(locale='en-GB',timezone_id='Europe/London');page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  path=urlparse(r.request.url).path;f=F[state]
  if not r.request.url.startswith(BASE):r.abort();return
  if not path.startswith('/api/'):r.continue_();return
  assert r.request.method=='GET',path
  if path=='/api/brands':data=[f['brand']]
  elif path=='/api/brand-identities':data=f['identities']
  elif path.endswith('/onboarding'):data=f['onboarding']
  elif path.endswith('/competitors'):data=f['competitors']
  elif path.endswith('/creatives'):data=f['library']
  elif path=='/api/brand-research':data=f['research']
  elif path=='/api/public/meta/watchlists':data=f['watchlists']
  elif path=='/api/connections':data={'connections':[]}
  elif path=='/api/infrastructure/status':data={'database':'connected','meta':{'status':'off'},'tiktok':{'status':'off'}}
  elif path=='/api/budgets':data={'budgets':[]}
  elif path=='/api/decision/findings':data={'findings':[]}
  elif path.startswith('/api/brand-logos'):r.fulfill(status=404,json={'error':'Fixture monograms.'});return
  else:data={}
  r.fulfill(json=data)
 page.route('**/*',route)
 for state in F:
  for width in [1440,390]:
   page.set_viewport_size({'width':width,'height':1000})
   page.goto(BASE+'/?view=brands&brandId=fixture-bottles',wait_until='domcontentloaded');page.get_by_role('heading',name='Brand setup',exact=True).wait_for();page.wait_for_timeout(300)
   fragment=page.locator('.brand-setup-layout').evaluate('el=>el.outerHTML')
   for view in ['competitors','overview']:
    page.goto(BASE+'/?view='+view+'&brandId=fixture-bottles',wait_until='domcontentloaded');page.locator('.clean-research-body').wait_for();page.wait_for_timeout(300)
    page.locator('.clean-research-body').evaluate('(el,html)=>{el.innerHTML=html}',fragment);page.evaluate('document.fonts.ready')
    layout=page.locator('.brand-setup-layout');assert layout.count()==1
    widths=layout.evaluate('el=>[...el.children].map(e=>e.getBoundingClientRect().width)')
    if width==1440:assert all(w>=900 for w in widths),widths
    assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),(state,view,width)
    geometry=assert_text_layout(page,'.brand-setup-layout')
    assert not layout.locator('.ui-basis-legend:visible').count()
    assert layout.get_by_role('heading',name='Brand profile',exact=True).count()==1
    assert layout.get_by_role('heading',name='What the public sources say',exact=True).count()==1
    if state=='in-progress':assert layout.get_by_text('Confirm which Page belongs to this brand.',exact=True).is_visible();assert layout.locator('.onboarding-checklist [data-status="Needs attention"]').count()==1
    if state=='complete':assert not layout.locator('.onboarding-checklist [data-status]:not([data-status=Complete])').count()
    if state=='no-competitors':assert layout.get_by_role('heading',name='No competitors yet',exact=True).is_visible();assert layout.get_by_role('heading',name='Add competitor',exact=True).is_visible()
    costs=layout.locator('.onboarding-cost-details');assert costs.get_attribute('open') is None
    page.screenshot(path=str(OUT/f'{state}-{view}-{width}.png'),full_page=True)
    costs.locator('summary').click();geometry=assert_text_layout(page,'.brand-setup-layout')
    cols=costs.locator('thead th').all_inner_texts();assert cols==['Estimate','Held','Cost so far']
    assert costs.locator('td').first.evaluate('el=>getComputedStyle(el).textAlign')=='right'
    if state=='in-progress' and view=='competitors':page.screenshot(path=str(OUT/f'costs-open-{width}.png'),full_page=True)
    audit.append({'state':state,'view':view,'width':width,'sectionWidths':widths,'geometry':geometry})
 # Prove that the geometry guard fails on the original narrow-track and collision classes.
 for html,expected in [('<main><p style="width:85px">Brand setup progress</p></main>','below 120px'),('<main style="position:relative;width:600px"><p style="position:absolute;left:0;top:0;width:300px">Estimate amount</p><p style="position:absolute;left:0;top:0;width:300px">Held amount</p></main>','overlapping text')]:
  page.set_viewport_size({'width':1440,'height':1000});page.set_content(html)
  try:assert_text_layout(page)
  except AssertionError as error:assert expected in str(error),str(error)
  else:raise AssertionError('Geometry guard accepted '+expected)
 assert not errors,errors
 browser.close()
(OUT/'audit.json').write_text(json.dumps({'screens':audit,'errors':errors,'guardSelfChecks':['85px prose rejected','overlapping cost labels rejected'],'fixture':'Actual React BrandScreen markup replayed in both research route hosts with fictional setup states. No live verification or provider calls.'},indent=2));print('Twelve state/page/width screenshots and expanded costs passed')
