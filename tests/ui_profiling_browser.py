"""PF-04..06: isolated fictional browser responses, no provider/model/network calls."""
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import json,subprocess,shutil
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3147';OUT=Path('output/playwright/profiling');OUT.mkdir(parents=True,exist_ok=True)
F=json.loads(subprocess.check_output(['node','--import','tsx','tests/fixtures/meta-ui.ts']))
P=json.loads(subprocess.check_output(['node','--import','tsx','tests/fixtures/profile-ui.ts']))
A=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e','import {accuracyUiFixture} from "./tests/fixtures/accuracy-ui.ts";console.log(JSON.stringify(accuracyUiFixture()));']))
errors=[];external=[];actions=[];checks=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1100},locale='en-GB',timezone_id='Europe/London')
 page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  req=r.request;path=urlparse(req.url).path
  if not req.url.startswith(BASE):external.append(req.url);r.abort();return
  if not path.startswith('/api/'):r.continue_();return
  if req.method not in ['GET','HEAD']:
   actions.append(path);body=req.post_data_json
   if path=='/api/profiles/correct':
    assert body['factor']=='primaryPersona';P['profile']['factors']['primaryPersona']['value']=body['value'];P['corrected']=['primaryPersona'];r.fulfill(json={'saved':True});return
   if path=='/api/profiles/review':r.fulfill(json={'session':{'id':'blind-fixture','factor':body['factor']},'copy':'A candle for a quiet evening.','sourceUrl':None,'media':[]});return
   if path=='/api/profiles/review/submit':r.fulfill(json={'saved':True,'expected':body['value'],'actual':{'choice':'Gift buyer','other':None}});return
   raise AssertionError('Unexpected write '+path)
  if path in ['/api/brands','/api/brand-identities']:value=F['brands']
  elif path.endswith('/creatives'):value=F['library']
  elif path.endswith('/creative-competitors'):value={'competitors':F['library']['competitors']}
  elif path=='/api/profiles':value=P
  elif path=='/api/accuracy':value=A['accuracy'] if 'accuracy' in A else A['fixture'].get('accuracy',{})
  elif path=='/api/public/meta/watchlists':value=F['watchlists']
  elif path=='/api/owned/accounts':value={'accounts':[],'liveDispatchEnabled':False}
  elif path=='/api/public/tiktok':value={'configured':False,'status':'not_connected','watchlists':[]}
  elif path in ['/api/budgets','/api/infrastructure/jobs']:value={'budgets':[]}
  elif path=='/api/infrastructure/status':value={'database':'connected'}
  elif path=='/api/connections':value={'connections':[]}
  elif path=='/api/creator-discovery':value={'runs':[],'results':[],'needsReview':[],'rejected':[],'segments':[]}
  elif path=='/api/creator-performance':value={'accounts':[],'cohorts':[],'models':[]}
  elif path=='/api/reports':value=[]
  elif path.endswith('/demo'):value={'opportunities':[]}
  else:r.fulfill(status=404,json={'error':'No fixture for '+path});return
  r.fulfill(json=value)
 page.route('**/*',route)
 for width in [1280,1440,1920,390]:
  page.set_viewport_size({'width':width,'height':1100});page.goto(BASE+'/?brandId=fixture-meta&view=creative&id=fixture-ad-0',wait_until='networkidle')
  panel=page.get_by_role('region',name='Creative profile',exact=True);expect(panel).to_be_visible();expect(panel.get_by_text('A · Audience',exact=False)).to_be_visible();expect(panel.get_by_text('Gift buyer',exact=True).first).to_be_visible()
  assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),width
  for name in ['B · Psychology','C · Message','D · Execution','E · Delivery']:expect(panel.get_by_text(name,exact=False)).to_be_visible()
  checks.append({'width':width,'noOverflow':True,'groups':5})
  if width in [1440,390]:panel.screenshot(path=str(OUT/f'CreativeProfile-{width}.png'));page.screenshot(path=str(OUT/f'CreativeDetail-{width}.png'),full_page=True)
 assert actions==[]
 page.set_viewport_size({'width':1440,'height':1100});panel.get_by_role('button',name='Correct a tag').first.click();panel.get_by_label('Value',exact=True).select_option('Other');expect(panel.get_by_label('Describe Other')).to_be_visible();panel.get_by_label('Describe Other').fill('Refill buyer');panel.get_by_role('button',name='Save correction').click();expect(panel.get_by_text('Other: Refill buyer',exact=True)).to_be_visible();assert actions==['/api/profiles/correct']
 page.goto(BASE+'/?brandId=fixture-meta&view=accuracy',wait_until='networkidle');review=page.get_by_role('region',name='Creative profile checks',exact=True);expect(review).to_be_visible();review.get_by_role('button',name='Review unseen creative').click();expect(review.get_by_text('A candle for a quiet evening.',exact=True)).to_be_visible();assert "Your label:" not in review.inner_text();review.get_by_label('Value',exact=True).select_option('Gift buyer');review.get_by_role('button',name='Save independent label').click();expect(review.get_by_text("Your label: Gift buyer. Exter's answer: Gift buyer.",exact=True)).to_be_visible();page.screenshot(path=str(OUT/'Accuracy-1440.png'),full_page=True)
 assert actions==['/api/profiles/correct','/api/profiles/review','/api/profiles/review/submit']
 assert not external and not errors,(external,errors)
 browser.close()
app=Image.open(OUT/'CreativeDetail-1440.png').convert('RGB');ref=Image.open('design/reference/png/CreativeDetail.png').convert('RGB');c=Image.new('RGB',(2880,max(app.height,ref.height)+40),'#f7f8fa');c.paste(app,(0,40));c.paste(ref,(1440,40));d=ImageDraw.Draw(c);d.text((16,12),'APP: FICTIONAL PROFILE FIXTURE',fill='black');d.text((1460,12),'APPROVED EXTER REFERENCE',fill='black');c.save(OUT/'CreativeDetail-comparison.png')
(OUT/'audit.json').write_text(json.dumps({'checks':checks,'actions':actions,'pageErrors':errors,'externalRequests':external,'providerCalls':0,'note':'New authorised profile section has no reference. Existing detail frame/components are reused. Fixtures are not live verification.'},indent=2)+'\n')
