"""OR-01..07 UI fixtures: all source, media and model requests remain local."""
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import io,json,subprocess,shutil
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3146';OUT=Path('output/playwright/organic');OUT.mkdir(parents=True,exist_ok=True)
F=json.loads(subprocess.check_output(['node','--import','tsx','tests/fixtures/meta-ui.ts']))
O=json.loads(subprocess.check_output(['node','--import','tsx','tests/fixtures/organic-ui.ts']))
C=json.loads(subprocess.check_output(['node','--import','tsx','tests/fixtures/creator-performance-ui.ts']))
errors=[];external=[];actions=[];reads=[];checks=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=browser.new_page(locale='en-GB',timezone_id='Europe/London');page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  req=r.request;u=urlparse(req.url);path=u.path;q=parse_qs(u.query)
  if not req.url.startswith(BASE):external.append(req.url);r.abort();return
  if not path.startswith('/api/'):r.continue_();return
  if path.startswith('/api/brand-logos/'):r.fulfill(status=404);return
  if path.startswith('/api/organic/media/'):
   i=int(path.split('/')[5])-701;img=Image.new('RGB',(400,500),['#a5b7ab','#cab8a2','#b8b6cb','#bcc3ca','#c8b4ac','#c8c8c8'][i]);d=ImageDraw.Draw(img);d.rounded_rectangle((140,170,260,330),radius=12,fill='#f6ecd8');d.text((160,245),'CANDLE',fill='#27344a');b=io.BytesIO();img.save(b,format='PNG');r.fulfill(body=b.getvalue(),content_type='image/png');return
  if path.startswith('/api/organic'):reads.append(path)
  if req.method not in ['GET','HEAD']:
   assert path.startswith('/api/organic/'),path;actions.append(path);body=req.post_data_json
   if path.endswith('quote'):r.fulfill(json=O['quote']);return
   if path.endswith('stop'):O['data']['runs'][0]['status']='stopping'
   r.fulfill(json={'saved':True,'queued':True,'jobId':'fixture-job'});return
  if path in ['/api/brands','/api/brand-identities']:value=F['brands']
  elif path.endswith('/creatives'):value=F['library']
  elif path.endswith('/creative-competitors'):value={'competitors':F['library']['competitors']}
  elif path=='/api/organic':
   value=json.loads(json.dumps(O['data']))
   if q.get('kind')==['creator']:value['posts']=[p for p in value['posts'] if p['kind']=='creator'];value['total']=len(value['posts'])
  elif path=='/api/organic/authors':value={'creators':O['creators']}
  elif path=='/api/creator-discovery':value=C['snapshot']
  elif path=='/api/creator-performance':value=C['performance']
  elif path=='/api/public/tiktok':value={'configured':True,'status':'connected','lastSuccessfulCheck':'2026-11-29T09:00:00Z','message':'Public requests completed.','watchlists':[]}
  elif path=='/api/public/meta/watchlists':value=F['watchlists']
  elif path=='/api/infrastructure/status':value={'database':'connected','tiktok':{'configured':True,'status':'configured'}}
  elif path=='/api/owned/accounts':value={'accounts':[],'liveDispatchEnabled':False}
  elif path in ['/api/budgets','/api/infrastructure/jobs']:value={'budgets':[]}
  elif path=='/api/connections':value={'connections':[]}
  elif path.endswith('/onboarding') or path=='/api/brand-research':value=None
  elif path=='/api/reports':value=[]
  elif path=='/api/creator-research':value={'results':[],'shortlist':[],'fits':[]}
  elif path.endswith('/demo'):value={'opportunities':[]}
  else:r.fulfill(status=404,json={'error':'No fixture for '+path});return
  r.fulfill(json=value)
 page.route('**/*',route)
 for width in [1280,1440,1920,390]:
  page.set_viewport_size({'width':width,'height':1100});page.goto(BASE+'/?brandId='+F['brand']['id']+'&view=organic',wait_until='networkidle')
  expect(page.get_by_role('heading',name='Organic',exact=True)).to_be_visible();expect(page.locator('.organic-post-card')).to_have_count(6);assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),width
  expect(page.get_by_role('heading',name='Organic vs paid',exact=True)).to_be_visible();expect(page.get_by_role('heading',name='Creator trends in your category',exact=True)).to_be_visible()
  for selector in ['.ui-table-number']:
   assert page.locator(selector).evaluate_all("els=>els.every(e=>getComputedStyle(e).textAlign==='right')"),width
  checks.append({'width':width,'noOverflow':True,'cards':6})
  if width in [1440,390]:page.screenshot(path=str(OUT/f'Organic-{width}.png'),full_page=True)
 assert not actions,'Reads must never dispatch providers.'
 page.set_viewport_size({'width':1440,'height':1100});page.get_by_label('Posts',exact=True).select_option('creator');expect(page.locator('.organic-post-card')).to_have_count(3);assert 'kind=creator' in page.url;page.go_back(wait_until='networkidle');expect(page.locator('.organic-post-card')).to_have_count(6)
 page.get_by_role('button',name='Show post details',exact=True).first.click();expect(page.get_by_text('A quiet evening starts here. Our candle routine for winter. #fixturecandle #eveningroutine',exact=True)).to_be_visible();page.get_by_text('Creative analysis',exact=True).first.click();expect(page.get_by_role('heading',name='Claims',exact=True)).to_be_visible()
 page.get_by_role('button',name='Review collection cost',exact=True).first.click();expect(page.get_by_role('region',name='Collection estimate for Fixture Candle House')).to_contain_text('£5.00 maximum');assert actions==['/api/organic/quote'];page.get_by_role('button',name='Approve cost and track daily').click();assert actions[-1]=='/api/organic/collect'
 page.get_by_role('button',name='Stop collection').click();expect(page.get_by_role('table',name='Public-post collection runs')).to_contain_text('Stopping');assert actions[-1]=='/api/organic/stop'
 for name,view in [('DataSources','data'),('Creators','creators')]:
  page.goto(BASE+'/?brandId='+F['brand']['id']+'&view='+view,wait_until='networkidle');assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),name
  expect(page.get_by_role('heading',name='Organic TikTok' if name=='DataSources' else 'Creators talking about your brands',exact=True)).to_be_visible();page.screenshot(path=str(OUT/f'{name}-1440.png'),full_page=True)
 # The new page must not even read the organic API in the sample workspace.
 before=len(reads);page.goto(BASE+'/?brandId='+F['brand']['id']+'&view=organic&demo=1',wait_until='networkidle');expect(page.get_by_text('Sample organic tracking is unavailable. Collection is disabled.',exact=True)).to_be_visible();assert len(reads)==before
 assert not errors and not external,(errors,external);browser.close()
for name in ['DataSources','Creators']:
 app=Image.open(OUT/f'{name}-1440.png').convert('RGB');ref=Image.open('design/reference/png/'+name+'.png').convert('RGB');canvas=Image.new('RGB',(2880,max(app.height,ref.height)+40),'#f7f8fa');canvas.paste(app,(0,40));canvas.paste(ref,(1440,40));d=ImageDraw.Draw(canvas);d.text((16,12),'APP: FICTIONAL ORGANIC FIXTURES',fill='black');d.text((1460,12),'APPROVED EXTER REFERENCE',fill='black');canvas.save(OUT/f'{name}-comparison.png')
(OUT/'audit.json').write_text(json.dumps({'checks':checks,'actions':actions,'pageErrors':errors,'externalRequests':external,'providerCalls':0,'note':'Fixtures, not live verification. Organic has no approved reference; shared Creatives/Creators components are reused.'},indent=2)+'\n')
