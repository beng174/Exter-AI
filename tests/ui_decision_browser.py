"""DR-08 local-only responsive audit; fixtures do not release live gates."""
from pathlib import Path
from urllib.parse import urlparse
import json,shutil,sys,os
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3118');REAL=os.environ.get('REAL_FIXTURE')=='1';OUT=Path('output/playwright/decision-ready');OUT.mkdir(parents=True,exist_ok=True)
phase=sys.argv[1] if len(sys.argv)>1 else 'after'
SCREENS={'Home':'overview','BrandResearch':'brands','Competitors':'competitors','Creatives':'creatives','CreativeDetail':'creative&id='+('public:Meta:1000001' if REAL else 'sample-ad-001'),'Formats':'formats','Patterns':'patterns','Territories':'territories','Audience':'audience','Winners':'winners','Briefs':'briefs','Creators':'creators','Scores':'scores','Reports':'reports','DataSources':'data'}
errors=[];external=[];audit=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 page=browser.new_page(locale='en-GB',timezone_id='Europe/London')
 page.on('pageerror',lambda e:errors.append(str(e)))
 def local(r):
  if not r.request.url.startswith(BASE):external.append(r.request.url);r.abort()
  else:r.continue_()
 page.route('**/*',local)
 for width in [1440,1280,390]:
  page.set_viewport_size({'width':width,'height':1100})
  for name,view in SCREENS.items():
   page.goto(BASE+'/?brandId='+('workspace' if REAL else 'sample-northwick&demo=1')+'&view='+view,wait_until='domcontentloaded')
   page.locator('main h1').wait_for()
   # Locator readiness is stable while profile/source checks poll in the background.
   page.locator('main .ui-section-card, main .ui-creative-card, main .ui-ad-preview').first.wait_for()
   if phase.endswith('after'):page.locator('main .decision-findings li').first.wait_for()
   page.evaluate('document.fonts.ready')
   overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth')
   audit.append({'screen':name,'width':width,'overflow':overflow,'title':page.locator('main h1').inner_text()})
   page.screenshot(path=str(OUT/f'{phase}-{name}-{width}.png'),full_page=True)
   if phase.endswith('after'):
    assert not overflow,(name,width)
    assert page.locator('main .decision-findings li').count()==3,(name,width,'missing findings')
    assert 'n = Unavailable' not in page.locator('main').inner_text()
    assert page.evaluate('''() => [...document.querySelectorAll('.ui-creative-card dl')].every(dl=>{const rows=[...dl.children].map(e=>e.getBoundingClientRect());return rows.every((a,i)=>rows.every((b,j)=>i===j||a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1));})'''),(name,width,'overlapping card metrics')
 assert not errors,errors
 assert not external,external
 browser.close()
(OUT/f'{phase}-audit.json').write_text(json.dumps({'viewports':audit,'pageErrors':errors,'externalCalls':external,'note':('Fictional 20,000-ad real API-shape replay. No provider calls.' if REAL else 'Fictional sample workspace. The pre-change Territories route falls back to Home.')},indent=2)+'\n')
