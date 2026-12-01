"""Fictional sample workspace, blocked external requests, responsive screenshots."""
from pathlib import Path
import os,json,shutil,sys
from playwright.sync_api import sync_playwright
base=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3118');phase=sys.argv[1] if len(sys.argv)>1 else 'after';out=Path('docs/review/visual-first');out.mkdir(parents=True,exist_ok=True)
screens={'Home':'overview','Winners':'winners','CreativeDetail':'creative&id=sample-ad-001','Territories':'territories','Patterns':'patterns','Competitors':'competitors','CustomerVoice':'audience','Portfolio':'creators','Briefs':'briefs','DataSources':'data'}
errors=[];external=[];audit=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=browser.new_page(locale='en-GB',timezone_id='Europe/London');page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  if r.request.url.startswith(base):r.continue_()
  else:external.append(r.request.url);r.abort()
 page.route('**/*',route)
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1000})
  for name,view in screens.items():
   page.goto(base+'/?brandId=sample-northwick&demo=1&view='+view,wait_until='domcontentloaded');page.locator('main h1').wait_for();page.locator('main .ui-section-card').first.wait_for();page.evaluate('document.fonts.ready');page.wait_for_timeout(400)
   overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth');audit.append({'page':name,'width':width,'overflow':overflow});page.screenshot(path=str(out/f'{phase}-{name}-{width}.png'),full_page=True)
   if phase=='after':assert not overflow,(name,width)
 assert not errors,errors
 assert not external,external
 browser.close()
(out/f'{phase}-audit.json').write_text(json.dumps({'screens':audit,'pageErrors':errors,'externalCalls':external,'data':'Fictional sample fixtures; not live verification.'},indent=2))
