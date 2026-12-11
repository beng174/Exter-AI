# Layout verification

The browser audit replays fictional API-shaped records against the actual React build. It never seeds a database or calls providers. The four states are populated, empty, setup needing attention, and long names/reasons (including 20,000-ad counts). The browser clock is fixed for repeatability.

Run `npm run build`, then `python3 tests/ui_clean_browser.py` and `python3 tests/summarize_layout_reports.py`. Install Python Playwright and its Chromium browser first. CI runs each width independently and uploads fresh reports, offending-element screenshots and a combined summary.

The manifest contains 29 routes at 1440, 1280, 1024, 768 and 390px: 580 base pages, plus opened drawers, dialogs, disclosures, screening lists, expanded territories and both table/grid views. Required overlays have coverage assertions. Nine detector self-checks include deliberately broken overlap, clipping, wrapping, narrow headings/text and overflow examples, plus allowed nested labels and real scroll containers. The summary rejects incomplete matrices, missing overlays and failed runs.

The 120px check measures constraining prose boxes, including headings. Compact badges, numeric glyphs, icons and link/control labels use their containing layout for that width check; their own painted boxes still undergo intersection and clipping checks. Explicitly labelled containers with actual scrolling, and native single-line text fields, allow internal text scrolling. Their outer boxes still must fit their cards. Modal backgrounds are not interactive; each opened layer is audited independently.

Before images use the start-of-task base build (561dcfc). The branch later incorporated the merged brand-setup and TikTok LIVE changes. That build did not render setup on Competitors, so its setup-card screenshots come from Brand research under Settings, where the same component was visible. After images show the repaired setup on Competitors. The additional setup-card crops are browser screenshots at the stated viewport sizes.

Final `after-report-<width>.json` files and `summary.json` are uploaded as fresh CI artifacts, with the summary attached to PR #57. Generated full reports are not committed. Intermediate diagnostic runs are not final verification.
