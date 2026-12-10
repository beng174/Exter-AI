# Clean UI browser verification

Fictional API-shaped fixtures, not production verification. The replay contains six fictional brands, public ads with previews and a missing-preview case, source reach, profiles, territories, creators and saved reports. No production database, provider, model or paid action is used. External requests and API writes are blocked.

The final audit covers all seven rebuilt views at 1440, 1280, 768 and 390px, plus every empty view at 1440 and 390px (42 cases). Each has one shared header, three or four KPI tiles, seven sidebar destinations, no horizontal page overflow, no overlapping card metric cells and no text outside cards or the header/footer. It also checks URL filters/back, brand switching, expandable territory rows, Creative detail disclosure/drawer, the Settings hub and Manrope typography. See [audit results](after-audit.json).

| Page | Desktop, 1440px | Phone, 390px | Empty state | Before |
| --- | --- | --- | --- | --- |
| Overview | [Screenshot](after-Overview-1440.png) | [Screenshot](after-Overview-390.png) | [1440px](after-empty-Overview-1440.png), [390px](after-empty-Overview-390.png) | [1440px](before-Overview-1440.png), [390px](before-Overview-390.png) |
| Competitors | [Screenshot](after-Competitors-1440.png) | [Screenshot](after-Competitors-390.png) | [1440px](after-empty-Competitors-1440.png), [390px](after-empty-Competitors-390.png) | [1440px](before-Competitors-1440.png), [390px](before-Competitors-390.png) |
| Creatives | [Screenshot](after-Creatives-1440.png) | [Screenshot](after-Creatives-390.png) | [1440px](after-empty-Creatives-1440.png), [390px](after-empty-Creatives-390.png) | [1440px](before-Creatives-1440.png), [390px](before-Creatives-390.png) |
| CreativeDetail | [Screenshot](after-CreativeDetail-1440.png) | [Screenshot](after-CreativeDetail-390.png) | [1440px](after-empty-CreativeDetail-1440.png), [390px](after-empty-CreativeDetail-390.png) | [1440px](before-CreativeDetail-1440.png), [390px](before-CreativeDetail-390.png) |
| Creators | [Screenshot](after-Creators-1440.png) | [Screenshot](after-Creators-390.png) | [1440px](after-empty-Creators-1440.png), [390px](after-empty-Creators-390.png) | [1440px](before-Creators-1440.png), [390px](before-Creators-390.png) |
| Territories | [Screenshot](after-Territories-1440.png) | [Screenshot](after-Territories-390.png) | [1440px](after-empty-Territories-1440.png), [390px](after-empty-Territories-390.png) | [1440px](before-Territories-1440.png), [390px](before-Territories-390.png) |
| Reports | [Screenshot](after-Reports-1440.png) | [Screenshot](after-Reports-390.png) | [1440px](after-empty-Reports-1440.png), [390px](after-empty-Reports-390.png) | [1440px](before-Reports-1440.png), [390px](before-Reports-390.png) |

Reproduce from the repository root:

```bash
npm run build
node --import tsx tests/fixtures/clean-ui.ts
PREVIEW_PORT=3130 node --import tsx tests/fixtures/m1-server.ts
# In another terminal, using the installed Python Playwright and Chromium:
PREVIEW_BASE=http://127.0.0.1:3130 PHASE=after python3 tests/ui_clean_browser.py
```

Unknown previous-period changes and unreleased Working Scores remain unavailable. This presentation pass does not create metrics or change comparison rules. The existing build warns about bundle size; no dependency was added. The separate TikTok feature branch supplies its content using [the shared template contract](../../../docs/CLEAN-PAGE-TEMPLATE.md).
