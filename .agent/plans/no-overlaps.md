# Layout safety audit

## Purpose and big picture
On fix/no-overlaps from exter-test-drive, prevent overlapping, squeezed and overflowing UI. Keep server code, data shapes, API calls, formulas and providers unchanged. Add a fixture-only browser gate in CI covering all routes and reachable overlays, four workspace states and five widths.

## Progress
- [x] 2026-12-10 UTC: Read AGENTS.md, product/UI/reference instructions and the browser guidance. The base includes the ffmpeg CI repair and full-width research-body fix, but not the previous setup presentation PR.
- [x] Build complete fixture/reachable overlay manifest and geometry detector; capture baseline.
- [x] Repair shared layouts and onboarding step cards; all 580 base pages pass locally. CI enforces the full expanded-view matrix.
- [x] Run local checks, publish screenshots and PR #57 against exter-test-drive; its CI checks and attached receipts are the final acceptance gate.

## Surprises and discoveries
The first complete populated desktop pass exercised over 700 page/disclosure/dialog states per width. It exposed mobile table rows retaining a fixed desktop height, sticky Basis cells covering neighbouring values, narrow metric grids and comparison headers, and drawers losing their inherited page styles. Long brand names also require taller chart rows. These are presentation fixes only.

The original browser script only covered seven main screens, two states and partial widths. Settings and setup actions are missing, so the retry button can overlap cost rows undetected.

## Decision log
2026-12-10: Audit actual React screens, native disclosure states and opened dialogs. No cloned markup or fabricated passing rows. Empty states cannot open absent record details; record these as unavailable with the route still audited. Measure visible text fragments and control boxes, and the layout container that constrains text, rather than decorative initials or individual word glyph widths. Deliberate scroll regions must be explicitly marked and labelled in UI markup.

## Outcomes and retrospective
726 unit tests, typecheck/build, secrets check, actionlint and four summary-gate tests passed. Setup (47 opened views at 1440/390), critical laptop views (79), and empty/long phone forms (126) passed with zero layout/runtime/request violations. After the base merge, 728 unit tests pass. The final full-matrix receipt is maintained in PR #57 and its CI artifacts. Fixture layout verification cannot guarantee unknown future data or live provider behaviour; CI enforces the checked contract and matrix.

## Context and orientation
src/clean.css is the final shell stylesheet. OnboardingProgress renders old subgrid step cards. tests/ui_clean_browser.py will own fixture interception, routes, actions, geometry, negative checks and reports. Fixture data lives in tests/fixtures, not the database.

## Plan of work
Build the fixture matrix and fail on text/control intersections, card overflow, page overflow, narrow prose and clipped or excessively wrapped buttons. Repair component layout causes, including four/two/one onboarding columns and collapsed costs. Open every reachable drawer/dialog/disclosure and check each state. Preserve empty-state actions.

## Concrete steps
Run npm run check, npm test, npm run build, npm run secrets:check. Run Python Playwright against local dist with all APIs intercepted and external calls blocked. Wire the same command into CI with pinned Playwright. Save JSON and offending-element screenshots in output/playwright/no-overlaps; attach before/after Competitors setup screenshots at 1440/390.

## Validation and acceptance
Four states: full, empty, setup requiring attention/action, and long names/text. Widths: 1440,1280,1024,768,390. A manifest records routes, tabs, overlays, assertions, counts and applicability. The four states and 29 routes produce 580 base-page checks across the five widths. Nine detector examples and four aggregation tests prevent silent or incomplete passes. Negative geometry fixtures prove the gate catches each failure class. A passing run must have zero violations and no unexpected API routes or page errors.

## Idempotence and recovery
UI/test/CI changes only; no migrations, writes or live collection. Static replay is repeatable. Revert the UI commit to restore the previous presentation.

## Interfaces and dependencies
Keep existing endpoints, response contracts and data logic. Use the existing Python browser pattern and React components. Add only the CI test harness dependency, pinned; app dependencies stay unchanged. No production credentials needed.

## Base update
PRs #54 and #56 landed during verification. Merge the new base without changing its server, database, import or collection code. Preserve TikTok LIVE UI and cover its channel links and rows with fixtures. The new per-step cost-grid requirement supersedes the previous central cost table; update the prior layout tests to verify the new presentation.

## Final receipt location
PR https://github.com/beng174/Exter-AI/pull/57 holds the current CI status and final matrix summary. Generated reports live in CI artifacts, so attaching the final receipt does not change the code that was verified. Local nested phone checks cover 385 opened states without violations, including every editable profile field, watchlist dialog and vocabulary review.
