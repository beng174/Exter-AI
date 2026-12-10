# Clean presentation for the brand demo

## Purpose and big picture
Build the owner's 10 December 2026 presentation revision on feat/clean-ui from exter-test-drive. A seven-item sidebar and one page template organise existing facts without changing collection, APIs, formulas, budgets or provider code. The separate TikTok branch can consume the same template.

## Progress
- [x] 2026-12-10 UTC: Read AGENTS.md, product/UI/reference rules and the attached TikTok integration context. Created isolated branch from 3c43964.
- [x] 2026-12-10 UTC: Built the shared template, seven-item sidebar and Settings hub; published docs/CLEAN-PAGE-TEMPLATE.md.
- [x] 2026-12-10 UTC: Rebuilt all seven requested views and the temporary TikTok header.
- [x] 2026-12-10 UTC: Passed 42 browser cases, interactions and Settings navigation. Screenshots and audit are in output/playwright/clean-ui/.
- [x] 2026-12-10 UTC: All four checks pass. Pushed feat/clean-ui and opened https://github.com/beng174/Exter-AI/pull/51 against exter-test-drive; CI status is tracked on that PR.

- [x] 2026-12-10 UTC: Repaired integration fixture clock drift; all 27 affected tests pass against disposable Postgres. Final CI status is tracked on PR #51.

## Surprises and discoveries
The base has two competing header systems, twenty visible navigation destinations and implicit secondary-section drawers. Existing data responses already support the required views. No server change is necessary. The uploaded TikTok brief belongs to another branch and is integration context only.

## Decision log
2026-12-10: The owner's explicit latest template supersedes older reference header, navigation and findings layouts. Preserve honesty, basis labels, sample isolation, unknown values, logos and comparison cohorts. Unknown previous-period changes remain unavailable. Keep existing routes accessible through Settings or contextual links. TikTok uses the existing organic view until its feature branch supplies the page; publish the shared template interface.

## Outcomes and retrospective
All 721 unit tests pass; check, build and secrets:check pass. All 42 browser cases pass with blocked external requests and API writes. No server, shared calculation, dependency or provider configuration changed. Unknown prior-period deltas remain unavailable. The incoming TikTok branch must pass its content through the shared PageHeader/PageTemplate contract. No production access or live provider verification is claimed.

## Context and orientation
src/App.tsx owns routing and the shell. src/navigation.ts owns route readiness and aliases. Existing bounded API reads feed research/ResearchWorkspace, creatives/CreativeBrowserPage, workspace/ActionWorkspace and decision/TerritoriesPage. src/components/ui owns reusable presentation. Existing Recharts and Lucide are the sole chart/icon dependencies.

## Plan of work
1. Add a shared clean page template and controls, update tokens and navigation, and consolidate Settings without changing endpoint calls.
2. Adapt each requested page using its existing read model; preserve actions through drawers or Settings.
3. Add presentation/navigation tests and fixture browser verification, screenshots and a reviewable PR.

## Concrete steps
From /workspace/Exter-clean, reuse installed dependencies, then run npm run check, npm test, npm run build and npm run secrets:check. Start a local fixture server using tests/fixtures, run Playwright with external requests blocked, and write screenshots under docs/qa/clean-ui/. Do not call live providers. Push feat/clean-ui and target exter-test-drive.

## Validation and acceptance
Each rebuilt page has one H1/header, 3 or 4 KPI tiles, a primary visual and aligned white cards. Verify 1440, 1280, 768 and 390 pixels, keyboard drawers, URL filters/back navigation and empty states. Check that no server files, shared calculations, dependencies or provider settings changed. Record actual results here before completion.

## Idempotence and recovery
Only presentation files and documentation change. Existing stored data and migrations remain untouched. Revert the presentation commit to roll back. Browser fixtures are isolated from production and may be restarted safely.

## Interfaces and dependencies
CleanPage/PageTemplate consumes React nodes, metric values and existing URL filter controls; it must not fetch or mutate collection data. Settings hosts existing diagnostics and controls. The upcoming view=tiktok imports the same component and passes its own bounded data; server/organic, server/tiktok and server/tiktok-live remain untouched. No new dependencies or live gates.

CI run 48637883526 passed unit/build/scene/visual jobs but found four expired-profile integration fixtures. Their relative post/growth cadence now stays recent with the disposable database clock. The monthly boundary is derived from the saved refresh deadline. All 27 affected tests pass locally; every assertion and all production rules are preserved.
