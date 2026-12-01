# Visual-first content redesign

## Purpose and big picture
Give every section a finding, one visual, at most three key numbers and View ads.
Move secondary detail into a shared side panel. Cover every page requested by the
owner without changing collection, formulae, budgets or validation gates.

## Progress
- [x] 2026-12-01 UTC: read references and existing UI/read models.
- [x] Capture before renders, build shared visuals and convert the ten page types.
- [ ] Verify interactions, missing values, all four checks and final-head CI.
- [x] Attach before/after at 1440/390 for every requested page.

## Surprises and discoveries
Some territories have no released win rate. Keep them selectable, but do not
invent zeroes for a bubble chart. Production summaries remain SQL-bounded.

## Decision log
The latest request supersedes old exact section contents, while reference colours,
card shapes, headers and spacing stay. Recharts is the single chart library.

## Outcomes and retrospective
Twenty viewport captures and eight interaction checks pass with no page errors or external requests. Screenshots use fictional fixtures, not live verification. Full final checks and CI are recorded in the PR.

## Context and orientation
ResearchWorkspace owns Home/research/Winners. Creative detail has real and sample
paths. Decision pages own Territories/Portfolio; ActionWorkspace owns Briefs/data.

## Plan of work
Shared charts/panels first; research pages, detail, decision pages, briefs/sources.
Use current APIs and links. Capture both widths before and after and inspect them.

## Concrete steps
npm run check; npm test; npm run build; npm run secrets:check. Existing fixture
servers and browser runner, all external browser requests blocked. No live calls.

## Validation and acceptance
No main-page paragraphs in redesigned sections. Keyboard-accessible chart choices,
Escape/focus-safe panels, no mobile overflow, UK numbers and source/basis labels.

## Idempotence and recovery
Presentation-only change; reverting restores old views without changing records.

## Interfaces and dependencies
Separate PR against exter-test-drive after competitor/worker repair, with #46..48
explicit. Recharts plus existing UI/Lucide components; no new provider or schema.
