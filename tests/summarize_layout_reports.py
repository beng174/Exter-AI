"""Require the complete route/state/width matrix, not merely zero errors in a subset."""
import json,os
from pathlib import Path
from ui_clean_browser import ROUTES
root=Path(os.environ.get('LAYOUT_OUTPUT_DIR','output/playwright/no-overlaps'));cases=[];errors=[];reports=[]
for width in [1440,1280,1024,768,390]:
 path=root/f'after-report-{width}.json'
 if not path.exists():errors.append({'missingReport':width});continue
 report=json.loads(path.read_text());reports.append(report)
 if report.get('guardSelfChecks')!=9:errors.append({'missingDetectorChecks':width})
 cases+=report['cases'];errors+=report['violations']+report['runtimeErrors']+report['unexpectedRequests']
expected={(state,width,route) for state in ['full','empty','setup','long'] for width in [1440,1280,1024,768,390] for route in ROUTES}
seen={(c['state'],c['width'],c['route']) for c in cases if c['opened']=='page'}
missing=sorted(expected-seen)
missing_overlays=[]
for state,width,route in sorted(expected & seen):
 opened=[c['opened'] for c in cases if (c['state'],c['width'],c['route'])==(state,width,route)]
 required=['brand dialog','help dialog']+(['navigation drawer'] if width<960 else [])
 if route=='Creators':required+=['action: Find creators']
 if route=='Reports' and state!='empty':required+=['action: Open report']
 if route=='Creative detail' and state!='empty':required+=['action: View details','inside: Correct a tag','field editor:']
 if route=='Settings data' and state!='empty':required+=['inside: Edit watchlist','inside: Review and approve']
 if route=='Territories' and state!='empty':required+=['territory expanded']
 for key in required:
  if not any(item.startswith(key) for item in opened):missing_overlays.append({'state':state,'width':width,'route':route,'overlay':key})
errors+=missing_overlays
summary={'expectedPages':len(expected),'auditedPages':len(seen),'openedViews':len(cases)-len(seen),'violations':len(errors),'missingPages':missing,'missingOverlays':missing_overlays,'reportCount':len(reports),'stateCount':4,'widthCount':5,'routes':list(ROUTES),'commit':os.environ.get('GITHUB_SHA'),'fixture':'Fictional API replay. No production or provider verification.'}
root.mkdir(parents=True,exist_ok=True);(root/'summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if errors or missing:raise SystemExit(1)
