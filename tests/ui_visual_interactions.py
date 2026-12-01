"""Visual-first local fixture interaction audit. No provider requests."""
from pathlib import Path
import json,os,shutil
from playwright.sync_api import sync_playwright,expect
base=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3125');out=Path('docs/review/visual-first');out.mkdir(parents=True,exist_ok=True);errors=[];external=[];checks=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':1000},locale='en-GB');page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  if r.request.url.startswith(base):r.continue_()
  else:external.append(r.request.url);r.abort()
 page.route('**/*',route)
 def go(view):
  page.goto(base+'/?demo=1&brandId=sample-northwick&view='+view,wait_until='domcontentloaded');page.locator('main .vf-section').first.wait_for()
 def close():
  page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
 go('winners');page.get_by_role('button',name='Table',exact=True).click();expect(page.locator('main table')).to_be_visible();page.get_by_role('button',name='Grid',exact=True).click();target=page.locator('.vf-winner .vf-thumb').first;target.click();expect(page.get_by_role('dialog')).to_be_visible();expect(page.get_by_role('dialog')).to_contain_text('Working Score');page.get_by_role('dialog').screenshot(path=str(out/'panel-Winner-1440.png'));close();expect(target).to_be_focused();checks.append('Winners grid/table, score panel, Escape and restored focus')
 go('patterns');page.locator('.vf-chart-options button').first.click();expect(page.get_by_role('dialog')).to_be_visible();close();page.get_by_role('button',name='Angle',exact=True).click();expect(page.get_by_role('button',name='Angle',exact=True)).to_have_attribute('aria-pressed','true');checks.append('Pattern details and dimension switch')
 go('territories');page.locator('.vf-chart-options button').first.focus();page.keyboard.press('Enter');expect(page.get_by_role('dialog')).to_be_visible();expect(page.get_by_role('dialog')).to_contain_text('Why');assert page.get_by_role('dialog').locator('ul').last.locator('li').count()<=3;page.get_by_role('dialog').screenshot(path=str(out/'panel-Territory-1440.png'));close();checks.append('Keyboard territory selection, sources and bounded why')
 go('audience');page.locator('.vf-chart-options button').first.click();expect(page.get_by_role('dialog').locator('blockquote')).to_be_visible();close();checks.append('Customer quote panel')
 go('creators');page.get_by_role('button',name='@ama.home',exact=True).first.click();expect(page.get_by_role('dialog')).to_be_visible();close();checks.append('Creator portfolio panel')
 go('briefs');page.locator('.vf-brief-list button').nth(1).click();expect(page.locator('.vf-brief-list button').nth(1)).to_have_attribute('aria-pressed','true');checks.append('Brief selection')
 go('data');page.get_by_role('button',name='Details',exact=True).first.click();expect(page.get_by_role('dialog')).to_be_visible();expect(page.get_by_role('dialog')).to_contain_text('Source health');page.get_by_role('dialog').screenshot(path=str(out/'panel-Sources-1440.png'));close();checks.append('Source diagnostics and setup preserved')
 go('creative&id=sample-ad-001');page.get_by_role('button',name='View details',exact=True).click();expect(page.get_by_role('dialog')).to_contain_text('Ad copy');expect(page.get_by_role('dialog')).to_contain_text('Creative score');close();page.locator('.vf-scene-strip button').nth(1).click();expect(page.locator('.vf-scene-strip button').nth(1)).to_have_attribute('aria-pressed','true');checks.append('Creative details and scene selection')
 assert not errors,errors
 assert not external,external
 browser.close()
(out/'interactions.json').write_text(json.dumps({'checks':checks,'pageErrors':errors,'externalRequests':external,'source':'Fictional sample API fixtures'},indent=2))
