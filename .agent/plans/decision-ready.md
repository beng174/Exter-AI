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
- [ ] Finish coverage inventory, resumption and full-tier quote/reuse checks.
- [x] Implement territory denominators/proof, semantic aliases, filters, detail/creator chips and first UI.
- [ ] Finish multi-platform privacy/media tests and all-category default checks.
- [ ] Implement disabled official shop adapter, public-commerce source contract, portfolio strategy and exports.
- [ ] Implement scoped read-only MCP, credentials/consent and connection docs.
- [ ] Capture before/after audit; standardise all fifteen pages and responsive UI.
- [ ] Run four checks, infrastructure/browser fixtures, open PR and verify CI.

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
Foundations are implemented. Thirteen new pure fixtures, 61 targeted existing UI/security/media fixtures, and the first 23 combined new/organic SQL fixtures pass. Production/provider calls have not been performed. Final four checks, expanded isolation/recovery/large-library tests and final screenshots remain.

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
