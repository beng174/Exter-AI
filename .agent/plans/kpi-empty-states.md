# KPI empty-state follow-up

## Purpose and big picture
Apply the owner's UI-only follow-up on fix/kpi-empty-states, from exter-test-drive at fec3a93. Missing KPI values use a muted en dash and No data yet. Basis moves to a tooltip; inapplicable metrics disappear. Research loading ends within ten seconds without changing requests, caches or server data.

## Progress
- [x] 2026-12-10 UTC: Read AGENTS.md and the product/UI/reference rules; created the requested branch.
- [x] 2026-12-10 UTC: Update shared tiles, score applicability and bounded loading/empty presentation.
- [x] 2026-12-10 UTC: Verify 723 unit tests, six before/after screenshot pairs, ten-second loading/late-response browser cases, typecheck, build and secrets check.
- [ ] Publish PR.

## Surprises and discoveries
The page waits for all context reads, so a pending auxiliary response can keep its loading message indefinitely. A presentation timer can end that message while preserving a late response.

## Decision log
The requested en dash is an explicit exception to the general no-long-dashes copy rule. The former three-tile minimum yields to hiding inapplicable tiles; zero remains a real value. No server, shared formulas, read/cache or API changes.

## Outcomes and retrospective
723 tests pass. Typecheck, build and secrets checks pass. Twelve screenshots plus loading deadlines/late responses passed in Playwright. Fixtures do not establish live verification.

## Context and orientation
PageTemplate.tsx owns KPI presentation. ResearchWorkspace and OrganicPage own loading and empty views. CreativeVisual supplies score eligibility. Competitor management is Settings > Brand and watchlist, at #competitor-setup.

## Plan of work
Change only presentation components/styles. Add a ten-second loading component, preserve late content and reset it on a new screen/filter scope. Capture Overview, TikTok and Competitors at 1440 and 390px using empty, fictional API fixtures.

## Concrete steps
Run npm run check, npm test, npm run build and npm run secrets:check. Serve built assets locally and use headless Playwright with external requests blocked. Push fix/kpi-empty-states; open a PR against exter-test-drive.

## Validation and acceptance
Check null/unknown, zero, actual comparisons, hidden metrics and tooltip basis. Browser checks pending reads, late content, reset/navigation, empty recovery links and overflow. Record screenshots under output/playwright/kpi-empty-states/.

## Idempotence and recovery
Only UI and tests/docs change. No stored records or provider actions. Revert the presentation commit to roll back; fixtures are isolated.

## Interfaces and dependencies
Add optional PageKpi.applicable, default true. The loading component owns only a timer and local display state. Existing endpoints and data hooks stay unchanged; no dependencies or environment changes.
