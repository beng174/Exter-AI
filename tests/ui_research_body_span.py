"""CSS regression replay: actual BrandScreen DOM in both shared route hosts. No provider calls."""
from pathlib import Path
from urllib.parse import urlparse
import json,os,shutil
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3136');PHASE=os.environ.get('PHASE','after')
F=json.loads(Path('/tmp/research-body-span-fixture.json').read_text());OUT=Path('output/playwright/research-body-span');OUT.mkdir(parents=True,exist_ok=True)
errors=[];audit=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 page=browser.new_page(locale='en-GB',timezone_id='Europe/London');page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  path=urlparse(r.request.url).path
  if not r.request.url.startswith(BASE):r.abort();return
  if not path.startswith('/api/'):r.continue_();return
  assert r.request.method=='GET',path
  if path=='/api/brands':data=[F['brand']]
  elif path=='/api/brand-identities':data=F['identities']
  elif path.endswith('/onboarding'):data=F['onboarding']
  elif path.endswith('/competitors'):data=F['competitors']
  elif path.endswith('/creatives'):data=F['library']
  elif path=='/api/brand-research':data=F['research']
  elif path=='/api/public/meta/watchlists':data=F['watchlists']
  elif path=='/api/connections':data={'connections':[]}
  elif path=='/api/infrastructure/status':data={'database':'connected','meta':{'status':'off'},'tiktok':{'status':'off'}}
  elif path=='/api/budgets':data={'budgets':[]}
  elif path=='/api/decision/findings':data={'findings':[]}
  elif path.startswith('/api/brand-logos'):r.fulfill(status=404,json={'error':'Fixture monograms.'});return
  else:data={}
  r.fulfill(json=data)
 page.route('**/*',route)
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1000})
  page.goto(BASE+'/?view=brands&brandId=fixture-bottles',wait_until='domcontentloaded');page.get_by_role('heading',name='Brand setup',exact=True).wait_for();page.wait_for_timeout(300)
  # React's real BrandScreen markup is the same fixture for both grid hosts. No route code is changed.
  fragment=page.locator('.clean-research-body').inner_html()
  for view in ['brands','competitors']:
   if view=='competitors':
    page.goto(BASE+'/?view=competitors&brandId=fixture-bottles',wait_until='domcontentloaded');page.locator('.clean-research-body').wait_for();page.wait_for_timeout(300)
    page.locator('.clean-research-body').evaluate('(el,html)=>{el.innerHTML=html}',fragment)
   page.evaluate('document.fonts.ready')
   sizes=page.locator('.clean-research-body').evaluate('(el)=>[...el.children].filter(e=>e.getBoundingClientRect().height>0).map(e=>({class:e.className,width:e.getBoundingClientRect().width}))')
   overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth')
   audit.append({'view':view,'width':width,'children':sizes,'overflow':overflow})
   if PHASE=='after' and width==1440:assert all(e['width']>=900 for e in sizes),(view,sizes)
   if PHASE=='after':assert not overflow,(view,width)
   page.screenshot(path=str(OUT/f'{PHASE}-{view}-{width}.png'),full_page=True)
 # Test the real cascade in an Overview host: selector specificity must preserve 7/5 spans.
 if PHASE=='after':
  page.set_viewport_size({'width':1440,'height':1000})
  page.locator('.research-workspace').evaluate("el=>{el.dataset.view='overview';el.querySelector('.clean-research-body').innerHTML='<section class=ui-section-card>First</section><section class=ui-section-card>Second</section><section class=ui-section-card>Third</section>'}")
  columns=page.locator('.clean-research-body>.ui-section-card').evaluate_all('els=>els.map(e=>getComputedStyle(e).gridColumn)')
  assert columns==['1 / -1','span 7','span 5'],columns
 assert not errors,errors
 browser.close()
(OUT/f'{PHASE}-audit.json').write_text(json.dumps({'screens':audit,'errors':errors,'fixture':'Actual React BrandScreen DOM replayed in brands and competitors grid hosts; fictional website research and setup in progress. Overview specificity checked in browser.'},indent=2))
print(PHASE+': research body widths and screenshots passed')
