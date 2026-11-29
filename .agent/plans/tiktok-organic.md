# Organic TikTok tracking

## Purpose and big picture
Implement OR-01 to OR-07 in PRODUCT-SPEC: domain-backed brand identities, public
posts and creator references, budgeted daily jobs, retained media, existing
47-factor analysis, Organic research and genuine organic Working Score inputs.
Instagram is reserved in interfaces but no Instagram collection is enabled.

## Progress
- [x] 2026-11-29 UTC: read current target 11b3121, repository rules and source contracts.
- [x] 2026-11-29 UTC: document OR-01 to OR-07 before product code.
- [ ] Implement pure public-post rules, additive schema and guarded durable sources.
- [ ] Wire collection, media, analysis, creators, scores and bounded read models.
- [ ] Build Organic/account controls using Exter shared components; capture fixtures.
- [ ] Run all four checks, infrastructure fixtures and final-commit CI; open PR.

## Surprises and discoveries
The official commercial-content endpoint covers EEA creators and explicitly
excludes UK creators. Its rows contain disclosures and post links, not metrics or
video downloads. Query known creator handles; join exact post URLs to public
scrapes. Keep this coverage distinct. The current client already supports TikTok
actors but its generic public collector exposes only Instagram inputs; extend
that server-side client without changing existing creator discovery behaviour.

## Decision log
2026-11-29: public posts only, matching the user's final privacy phrase. Use
likes+comments+shares per view, saves separately, and no missing-as-zero values.
Top analysis is 20 brand and 20 creator posts per tracked brand. Enable a stored
bounded plan only after its cost quote is accepted. Concepts require exact media
or explicit confirmation; speculative similarity never affects Working Score.
Use Organic as a new Research view with existing Exter layouts; no supplied new
reference exists. No models, plans, budgets or existing collection flags change.

## Outcomes and retrospective
Documentation prepared; implementation and fixture verification pending. No live
provider or production-data operations form part of this development task.

## Context and orientation
server/creators/apify.ts supplies auth, paid holds, retries and final accounting.
server/connectors/tiktok-commercial.ts supplies approved client-token transport.
server/tiktok/analysis.ts registers stored media with existing analysers.
The worker uses guarded per-type supervision and an authenticated web broker;
web pages read bounded SQL, never collect or index inline. Shared navigation
uses query parameters and browser history. Sample mode is read-only.

## Plan of work
Add shared/organic rules and SQL tables. Extend source adapters for bounded
TikTok actor runs and official disclosures. Implement scoped identity/cost APIs,
worker/scheduler/broker and retained-post analysis. Add Organic read models and
UI, link creators without bypassing Results rules, and fill only eligible O scores.
Test ambiguity, budget, identity, UK coverage, cursor, privacy, media, score and UI.

## Concrete steps
Use feat/tiktok-organic from exter-test-drive. Use pinned dependencies, a disposable
TEST_DATABASE_URL and fixture provider responses. Run npm run check, npm test,
npm run build, npm run secrets:check and npm run test:infrastructure. Use existing
browser fixtures for 1280/1440/1920/390 checks. Keep tokens out of outputs.

## Validation and acceptance
Official domain confirmation needs proof; manual choices remain explicit.
Public posts retain dates, null metrics, disclosure and author evidence. Every
paid start has a hold and durable identity; uncertain starts never replay.
Jobs survive retries/restarts, remain within approved cap and show actual costs.
Only exact-reference creator posts remain. Organic rates, cohorts and score
weighting have pure/SQL fixture agreement. Reads stay bounded and sample-isolated.
New screen shares existing components and alignment; document reference differences.

## Idempotence and recovery
Additive migrations preserve existing tables. Change-only snapshots retain prior
states. Jobs bind actor/account revisions and approved windows; cursor/checkpoint
updates are committed per step. Stop keeps partial results and reconciles usage.
Suppression fences reimport. Reverting code stops the new worker path without
removing existing ads, media, outcomes or ledger rows.

## Interfaces and dependencies
Use APIFY_TIKTOK_ACTOR_ID with existing Render token, exchange-rate ceiling and
request reserve. No new dependency or model. Official disclosure requests share
TikTok pacing and completed-UTC date bounds. Existing media broker is required
because workers cannot read web disk. Provider access and owner cost approval
are release prerequisites, not claims established by fixtures.
