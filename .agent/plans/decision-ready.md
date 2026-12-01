# Decision-ready analysis, portfolios and read-only data access

## Purpose and big picture
Implement the 30 November owner request under DR-01..09, MX-01..03 and SP-01..04.
Reuse Organic #46 and Profiles #47, which are still open, as explicit dependencies.
Every collected item gets cheap text-first analysis, with selected full analysis;
approved category pains, territories and creator portfolios turn that into useful
strategy. Add per-user read-only MCP and a consistent presentation on all pages.

## Progress
- [x] 2026-11-30 UTC: reconnect fresh checkout and verify exter-test-drive 11b3121.
- [x] Reuse dependency head e8699fa; read product/UI/reference and creator guidance.
- [x] Write product, UI and reference revisions before new product code.
- [x] 2026-11-30 UTC: implement tiered inputs, quoted batch starts, approved vocabulary and per-field versioning; initial 13 pure fixtures and SQL batch recovery pass.
- [x] Finish coverage inventory, resumption and full-tier quote/reuse checks.
- [x] Implement territory denominators/proof, semantic aliases, filters, detail/creator chips and first UI.
- [x] Finish multi-platform privacy/media tests and all-category default checks.
- [x] Implement disabled official shop adapter, mapped public-commerce source, portfolio strategy and exports. Commission stays unavailable pending the approved endpoint contract.
- [x] Implement scoped read-only MCP, credentials/consent and connection docs.
- [x] Capture before/after audit; standardise all fifteen pages at 1440/1280/390px in sample and real-shaped fixtures.
- [x] Run all four checks (705 unit tests), full Postgres integration (182 tests), and 90 after-viewports; open PR #48 against exter-test-drive.
- [x] Attach all before/after screenshots, section inventory and external release limits. Final-head CI is tracked on PR #48 before handback.

## Surprises and discoveries
The fresh checkout was a placeholder. Both prerequisite PRs remain open; current
base is 11b3121. MCP SDK 1.32.2 already exists, but its legacy local monitor reads
SQLite and has no per-user remote authorisation. Keep it compatible and add the
scoped server. Existing category batching already uses Flash-Lite batch mode.
Shop Partner documentation is partly script-rendered. Analytics video v202605 and LIVE v202609 contracts, seller-only authorisation, numeric scope and the November 2026 30-day video-query cap are confirmed from official docs. The owner confirmed no Partner app or approved scopes. Official Shop stays off behind EXTER_TIKTOK_SHOP_ENABLED; use public-commerce estimates with a replaceable adapter, separate all-brand marketplace ranges and authorised shop outcomes. Official sample payloads are fixtures only. No live Shop calls or secrets are requested.

## Decision log
2026-11-30: extend the existing 47-factor contract, not a parallel taxonomy.
Keep unknown inputs/labels outside assessed denominators and show coverage.
Latest user authorises Instagram references, new text batch tier, territories,
portfolio and read-only MCP; it supersedes earlier deferrals and exact section
order only for the three-findings/secondary-detail hierarchy. An older organic test fixed its source time on 29 November but stamped derived signals with the real database clock. Its read time now follows the computation, keeping the score assertion unchanged. The media handoff fixture called a fixed 9 November ad “new”; on 30 November it legitimately outranked the stale older fixture by confirmed duration. Its new-ad start now uses the test day, preserving the older-first assertion and production formula. No score weights,
provider budgets, own-account gates or paused kernel tasks change.

## Outcomes and retrospective
Shared profiles, quoted background batches, approved pains, territories, portfolio
strategy, source-isolated public/official commerce and scoped MCP are implemented.
The final unit run passes 705 tests. Ninety after viewports pass across all fifteen
pages and both fixture workspaces; all 180 before/after PNGs and 30 comparisons are
in output/playwright/decision-ready. The sample Reports overflow at 390px and
no-media card metric overlap were reproduced and fixed. Official Shop stays off;
commission ingestion awaits the approved seller-order endpoint contract. No live
provider/production verification or prediction release has occurred. The full Postgres suite passes 182 tests. Final-head GitHub CI is tracked on
PR #48 before handback.

## Context and orientation
server/profiling owns versioned native profiles; server/organic owns bounded
public posts. server/public-categories is the existing cheap batch/accounting
pattern. web_creative_index is refreshed only in worker chunks. Creator discovery
has strict qualification and a separate public-evidence area. Existing MCP SDK
and shared UI components are present. Render worker cannot open the web disk.

## Plan of work
Commit docs first. Add shared contracts/calculations and additive SQL storage.
Build durable quoted backfills and automatic new-item processing; then source
linked territories/portfolios, secure read projections, and screens. Capture the
current app first. Add shared findings, legends, density and details controls.
Finish with fixture checks and full viewport audit. Keep each step reviewable.

## Concrete steps
Branch feat/decision-ready starts from exter-test-drive, then fast-forwards through
#47. Use npm ci, npm run check/test/build/secrets:check and a disposable Postgres
for test:infrastructure. Use headless browser fixtures with all requests local.
Artifacts go in output/playwright/decision-ready. Never use live secrets in tests.

## Validation and acceptance
47 fields still group 11/9/12/11/4; canonical tags map once. Tiered counts dedupe,
unknown work never replays and budget stops are durable. Approval freezes costs
and vocabularies. Every displayed number opens matching records. Shop outcomes
are authorised/Observed; public competitor signals never become sales. MCP reads
only allowed brands and emits no secret/raw provider data. All fifteen pages
have before/after and 1440/1280/390 checks; missing values stay missing.

## Idempotence and recovery
Only additive migrations and versioned projections. Commit bounded batches and
retain old profiles, paid analyses, source rows and costs. Backfill cursors and
provider identities survive restart. Deletion suppresses reimport and removes
new associations. Unknown paid starts pause. Revoke MCP grants immediately; shop
credentials live in an encrypted web vault, not database rows. Keep old views
working if new services are not configured.

## Interfaces and dependencies
No new UI framework. Reuse existing MCP SDK, native analysers, cheap batch client,
budget guard, broker and media store. External release needs approved shop scopes,
app credentials/callback and per-client authorisation, plus normal cost approvals.
Per-field/model client gates remain fail-closed. Fixtures are not live verification.

2026-11-30 verification checkpoint: 701 unit fixtures and 179 full infrastructure
fixtures passed. The added end-to-end OAuth fixture now uses node:http to set its
virtual Host reliably (undici rewrote it); it still requires the real origin guard,
consent preview, PKCE rejection and revocation. Two simultaneously launched SQL
suites briefly shared a global advisory-lock name despite separate schemas;
serial execution passed without changing the index guard. Patterns now calls the
same pure action function as Territories, with SQL winner-rate/sample aggregates.
Public commerce now has an explicit documented UK actor mapping, with analytics/
contacts off, USD preserved and all-brand/product/shop cohorts separated. Full
historical native analysis also requires the frozen reviewed input quote.

Final visual audit found a real narrow-card regression: the older auto-fit rule
collapsed two metric columns into one inside a two-row subgrid, so both metrics
overlapped. The metrics now declare their actual column count; browser assertions
check for intersecting metric cells at every requested width. Missing-media cards
keep the useful copy tile and one short status, with the reason in its tooltip.
Primary table actions remain visible when secondary columns collapse. Category
pain identifiers no longer appear in sample territory names.

2026-11-30 final source review: the public commerce adapter now advances its cursor
by raw dataset rows, separately from accepted creator rows. A notice cannot stop
later pages or cause a paid restart. Both pure and SQL fixtures cover it. Source
lists paginate beyond the first 100 results. Raw card fallback IDs are hover-only.
All screenshot/reference links resolve; the after audits record no page errors,
external calls, page overflow or intersecting card metrics. The before sample
Reports page's 390px overflow remains in its original evidence screenshot.

2026-11-30 final local verification: npm run check, npm test (705/705), npm run
build, npm run secrets:check and npm run test:infrastructure (182/182, disposable
Postgres 17) pass. Ninety after viewports (15 screens x 3 widths x 2 fixtures)
pass; 180 original PNGs and 30 before/after comparisons are attached. The large
library tests retain the 20,000-ad partial-index/timeout recovery and 50,000-ad
under-200-MB web heap gates. No test, model or provider call used live data.
The final commit's GitHub CI result is kept on PR #48. Build emits its existing
large-chunk warning; no dependency, budget cap or provider switch is changed.
