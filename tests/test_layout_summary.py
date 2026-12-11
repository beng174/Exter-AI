"""The matrix gate must reject incomplete or failed browser reports.
Synthetic receipts here only test the aggregator, never count as a browser run.
"""
import json,os,subprocess,tempfile,unittest
from pathlib import Path
from ui_clean_browser import ROUTES
class SummaryGate(unittest.TestCase):
 def run_gate(self,reports):
  with tempfile.TemporaryDirectory() as folder:
   for width,data in reports.items():Path(folder,f'after-report-{width}.json').write_text(json.dumps(data))
   result=subprocess.run(['python3','tests/summarize_layout_reports.py'],env={**os.environ,'LAYOUT_OUTPUT_DIR':folder},capture_output=True,text=True)
   return result.returncode,json.loads(Path(folder,'summary.json').read_text())
 def receipt(self,width,overlays=False):
  cases=[]
  for state in ['full','empty','setup','long']:
   for route in ROUTES:
    names=['page']
    if overlays:names+=['brand dialog','help dialog','navigation drawer','action: Find creators','action: Open report','action: View details','territory expanded','inside: Correct a tag','field editor:','inside: Edit watchlist','inside: Review and approve']
    cases += [dict(state=state,width=width,route=route,opened=name) for name in names]
  return dict(guardSelfChecks=9,cases=cases,violations=[],runtimeErrors=[],unexpectedRequests=[])
 def test_missing_widths_fail(self):
  code,data=self.run_gate({1440:self.receipt(1440,True)})
  self.assertNotEqual(code,0);self.assertTrue(data['missingPages'])
 def test_base_pages_without_opened_views_fail(self):
  code,data=self.run_gate({w:self.receipt(w) for w in [1440,1280,1024,768,390]})
  self.assertNotEqual(code,0);self.assertEqual(data['auditedPages'],len(ROUTES)*20);self.assertTrue(data['missingOverlays'])
 def test_real_failure_cannot_be_hidden_by_a_complete_matrix(self):
  reports={w:self.receipt(w,True) for w in [1440,1280,1024,768,390]}
  reports[390]['violations']=[{'kind':'intersection'}]
  code,data=self.run_gate(reports);self.assertNotEqual(code,0);self.assertEqual(data['violations'],1)
 def test_complete_receipts_are_accepted(self):
  code,data=self.run_gate({w:self.receipt(w,True) for w in [1440,1280,1024,768,390]})
  self.assertEqual(code,0);self.assertEqual(data['violations'],0)
if __name__=='__main__':unittest.main()
