# Decision-ready presentation audit

All images are local browser fixtures, not production verification. Screenshots
preserve the app's data labels. No provider or external request was allowed.

The populated workspace uses fictional sample brands and posts. The real-workspace
fixture replays bounded SQL responses from a fictional 20,000-ad workspace, with
many untagged ads and no retained media. It deliberately shows honest gaps. SQL
integration tests verify the underlying pagination, counts, filters and index jobs;
the screenshot replay does not replace those tests.

The before build is the prerequisite profile branch at `e8699fa` (the docs-first
commit `3d2174b` has the same product code). Territories did not exist; its old
route opened Home. After adds the authorised three findings, shared details
controls, section legends and responsive tables. Original screenshots are PNG;
comparison WebPs place the originals side by side with headings only.

## Screenshots

Each row has a complete 1440px before/after pair for both workspaces. Original
1440px PNGs and 1280px/390px after images are also linked. The four `*-audit.json`
files record viewport checks, page errors and attempted external calls.

| Screen | Sample before / after | Real-shaped fixture before / after | After at other widths | Reference |
| --- | --- | --- | --- | --- |
| Home | [Comparison](compare-Home-1440.webp) · [Before](before-Home-1440.png) · [After](after-Home-1440.png) | [Comparison](real-compare-Home-1440.webp) · [Before](real-before-Home-1440.png) · [After](real-after-Home-1440.png) | Sample [1280](after-Home-1280.png) / [390](after-Home-390.png); real fixture [1280](real-after-Home-1280.png) / [390](real-after-Home-390.png) | [PNG](../../../design/reference/png/Main.png) / [HTML](../../../design/reference/Main.html) |
| Brand research | [Comparison](compare-BrandResearch-1440.webp) · [Before](before-BrandResearch-1440.png) · [After](after-BrandResearch-1440.png) | [Comparison](real-compare-BrandResearch-1440.webp) · [Before](real-before-BrandResearch-1440.png) · [After](real-after-BrandResearch-1440.png) | Sample [1280](after-BrandResearch-1280.png) / [390](after-BrandResearch-390.png); real fixture [1280](real-after-BrandResearch-1280.png) / [390](real-after-BrandResearch-390.png) | [PNG](../../../design/reference/png/Brands.png) / [HTML](../../../design/reference/Brands.html) |
| Competitors | [Comparison](compare-Competitors-1440.webp) · [Before](before-Competitors-1440.png) · [After](after-Competitors-1440.png) | [Comparison](real-compare-Competitors-1440.webp) · [Before](real-before-Competitors-1440.png) · [After](real-after-Competitors-1440.png) | Sample [1280](after-Competitors-1280.png) / [390](after-Competitors-390.png); real fixture [1280](real-after-Competitors-1280.png) / [390](real-after-Competitors-390.png) | [PNG](../../../design/reference/png/Competitors.png) / [HTML](../../../design/reference/Competitors.html) |
| Creatives | [Comparison](compare-Creatives-1440.webp) · [Before](before-Creatives-1440.png) · [After](after-Creatives-1440.png) | [Comparison](real-compare-Creatives-1440.webp) · [Before](real-before-Creatives-1440.png) · [After](real-after-Creatives-1440.png) | Sample [1280](after-Creatives-1280.png) / [390](after-Creatives-390.png); real fixture [1280](real-after-Creatives-1280.png) / [390](real-after-Creatives-390.png) | [PNG](../../../design/reference/png/Creatives.png) / [HTML](../../../design/reference/Creatives.html) |
| Creative detail | [Comparison](compare-CreativeDetail-1440.webp) · [Before](before-CreativeDetail-1440.png) · [After](after-CreativeDetail-1440.png) | [Comparison](real-compare-CreativeDetail-1440.webp) · [Before](real-before-CreativeDetail-1440.png) · [After](real-after-CreativeDetail-1440.png) | Sample [1280](after-CreativeDetail-1280.png) / [390](after-CreativeDetail-390.png); real fixture [1280](real-after-CreativeDetail-1280.png) / [390](real-after-CreativeDetail-390.png) | [PNG](../../../design/reference/png/CreativeDetail.png) / [HTML](../../../design/reference/CreativeDetail.html) |
| Formats | [Comparison](compare-Formats-1440.webp) · [Before](before-Formats-1440.png) · [After](after-Formats-1440.png) | [Comparison](real-compare-Formats-1440.webp) · [Before](real-before-Formats-1440.png) · [After](real-after-Formats-1440.png) | Sample [1280](after-Formats-1280.png) / [390](after-Formats-390.png); real fixture [1280](real-after-Formats-1280.png) / [390](real-after-Formats-390.png) | [PNG](../../../design/reference/png/Formats.png) / [HTML](../../../design/reference/Formats.html) |
| Patterns | [Comparison](compare-Patterns-1440.webp) · [Before](before-Patterns-1440.png) · [After](after-Patterns-1440.png) | [Comparison](real-compare-Patterns-1440.webp) · [Before](real-before-Patterns-1440.png) · [After](real-after-Patterns-1440.png) | Sample [1280](after-Patterns-1280.png) / [390](after-Patterns-390.png); real fixture [1280](real-after-Patterns-1280.png) / [390](real-after-Patterns-390.png) | [PNG](../../../design/reference/png/Patterns.png) / [HTML](../../../design/reference/Patterns.html) |
| Territories | [Comparison](compare-Territories-1440.webp) · [Before](before-Territories-1440.png) · [After](after-Territories-1440.png) | [Comparison](real-compare-Territories-1440.webp) · [Before](real-before-Territories-1440.png) · [After](real-after-Territories-1440.png) | Sample [1280](after-Territories-1280.png) / [390](after-Territories-390.png); real fixture [1280](real-after-Territories-1280.png) / [390](real-after-Territories-390.png) | [PNG](../../../design/reference/png/Patterns.png) / [HTML](../../../design/reference/Patterns.html) |
| Audience & voice | [Comparison](compare-Audience-1440.webp) · [Before](before-Audience-1440.png) · [After](after-Audience-1440.png) | [Comparison](real-compare-Audience-1440.webp) · [Before](real-before-Audience-1440.png) · [After](real-after-Audience-1440.png) | Sample [1280](after-Audience-1280.png) / [390](after-Audience-390.png); real fixture [1280](real-after-Audience-1280.png) / [390](real-after-Audience-390.png) | [PNG](../../../design/reference/png/Audience.png) / [HTML](../../../design/reference/Audience.html) |
| Winners | [Comparison](compare-Winners-1440.webp) · [Before](before-Winners-1440.png) · [After](after-Winners-1440.png) | [Comparison](real-compare-Winners-1440.webp) · [Before](real-before-Winners-1440.png) · [After](real-after-Winners-1440.png) | Sample [1280](after-Winners-1280.png) / [390](after-Winners-390.png); real fixture [1280](real-after-Winners-1280.png) / [390](real-after-Winners-390.png) | [PNG](../../../design/reference/png/Winners.png) / [HTML](../../../design/reference/Winners.html) |
| Opportunities & briefs | [Comparison](compare-Briefs-1440.webp) · [Before](before-Briefs-1440.png) · [After](after-Briefs-1440.png) | [Comparison](real-compare-Briefs-1440.webp) · [Before](real-before-Briefs-1440.png) · [After](real-after-Briefs-1440.png) | Sample [1280](after-Briefs-1280.png) / [390](after-Briefs-390.png); real fixture [1280](real-after-Briefs-1280.png) / [390](real-after-Briefs-390.png) | [PNG](../../../design/reference/png/Briefs.png) / [HTML](../../../design/reference/Briefs.html) |
| Creators | [Comparison](compare-Creators-1440.webp) · [Before](before-Creators-1440.png) · [After](after-Creators-1440.png) | [Comparison](real-compare-Creators-1440.webp) · [Before](real-before-Creators-1440.png) · [After](real-after-Creators-1440.png) | Sample [1280](after-Creators-1280.png) / [390](after-Creators-390.png); real fixture [1280](real-after-Creators-1280.png) / [390](real-after-Creators-390.png) | [PNG](../../../design/reference/png/Creators.png) / [HTML](../../../design/reference/Creators.html) |
| Scores | [Comparison](compare-Scores-1440.webp) · [Before](before-Scores-1440.png) · [After](after-Scores-1440.png) | [Comparison](real-compare-Scores-1440.webp) · [Before](real-before-Scores-1440.png) · [After](real-after-Scores-1440.png) | Sample [1280](after-Scores-1280.png) / [390](after-Scores-390.png); real fixture [1280](real-after-Scores-1280.png) / [390](real-after-Scores-390.png) | [PNG](../../../design/reference/png/Scores.png) / [HTML](../../../design/reference/Scores.html) |
| Reports | [Comparison](compare-Reports-1440.webp) · [Before](before-Reports-1440.png) · [After](after-Reports-1440.png) | [Comparison](real-compare-Reports-1440.webp) · [Before](real-before-Reports-1440.png) · [After](real-after-Reports-1440.png) | Sample [1280](after-Reports-1280.png) / [390](after-Reports-390.png); real fixture [1280](real-after-Reports-1280.png) / [390](real-after-Reports-390.png) | [PNG](../../../design/reference/png/Reports.png) / [HTML](../../../design/reference/Reports.html) |
| Data sources | [Comparison](compare-DataSources-1440.webp) · [Before](before-DataSources-1440.png) · [After](after-DataSources-1440.png) | [Comparison](real-compare-DataSources-1440.webp) · [Before](real-before-DataSources-1440.png) · [After](real-after-DataSources-1440.png) | Sample [1280](after-DataSources-1280.png) / [390](after-DataSources-390.png); real fixture [1280](real-after-DataSources-1280.png) / [390](real-after-DataSources-390.png) | [PNG](../../../design/reference/png/DataSources.png) / [HTML](../../../design/reference/DataSources.html) |

## Deliberate differences and limits

- The owner's new hierarchy adds three findings before detail. Secondary sections
  keep their reference frames and move their contents behind Show details. These
  changes are recorded in UI-SPEC and reference rule 9.
- Territories follows the existing Patterns table, filters and section components;
  there is no approved Territories reference image. Pain points are secondary.
- Wide tables retain six primary columns, including actions. Additional columns
  remain available through Show details. Numeric columns stay right-aligned;
  labels and actions retain their alignment at every audited width.
- Missing media uses the copy tile with one short status. Reasons are tooltips.
  All cards retain their poster proportions, so an uncollected image leaves more
  whitespace than a populated sample poster. No replacement ad image is invented.
- The real-shaped fixture has no authorised shop, approved pain vocabulary or
  completed 47-factor profiles. Those sections explain the gap. It cannot prove
  production permissions, current provider availability or real coverage.
- Official Shop remains disabled. Affiliate commission ingestion awaits the
  approved seller-order endpoint contract. Marketplace ranges remain ranges;
  public estimates are labelled, dated and separated by source and currency.
- Sample forecasts retain their validation gate. Fixtures release no prediction,
  creator-precision, profiling or own-account live gate.
- The old Territories screenshot shows Home because that route was absent.
- The before sample Reports page overflowed at 390px; the after audit confirms
  that overflow is fixed.
- Full-page tables can be long; rows and source records remain paginated. No
  record text was removed to make a screenshot shorter.

## Section inventory

“Real data” means stored source records or saved analysis, with their actual
Observed, Estimated or Modelled labels preserved. It does not claim these fixtures
are production data. “Compute now” means derived from those records using shared
pure calculations or bounded SQL. “Unavailable” means missing inputs, an
unconfigured source or a closed validation gate; it never becomes zero.

| Screen | Real data | Compute now | Unavailable / gated |
| --- | --- | --- | --- |
| All pages | Saved brand context and source links | Three headline findings, counts and current coverage | Missing inputs produce one line and an action |
| Home | Your account; saved priorities and top ads | What to work on; You against the market; Top working ads; What changed; Needs attention | Own-account metrics without a sync; unvalidated forecasts |
| Brand research | Brand facts; What the public sources say; Competitor set | Positioning signals; source coverage | Unanalysed website facts; Profiles, creators and limits explains missing inputs |
| Competitors | Saved ads, reach and identities | Scorecard; Creative mix by brand; What each competitor leans on | Uncollected brands; unsupported reach/analysis fields |
| Creatives | Source copy, media, tags, reach and dates | Filters, ordering, pagination and coverage | Missing previews use copy; unsupported metrics are hidden |
| Creative detail | Scenes; Source and running history; Performance; Viewer retention; What is said and shown; saved Creative profile; How Exter reads it | Creative score and coverage; In the market; narrative chips | Winner likelihood below its gate; missing owned metrics; unvalidated Estimated factors in client views |
| Formats | Source formats and linked ads | Format league table; How winning ads are built | Unanalysed hooks/angles and unresolved outcomes |
| Patterns | Saved tags, sources and Working labels | You against the category; shared action rule; What each action means | Fewer than 10 scored ads or unassessed comparison inputs |
| Territories | Approved category pains; profiles; linked ads/posts; review quotes; saved WHY narratives | Narrative territories; Pain points; assessed shares; winner rates; matched records | Unapproved vocabulary; incomplete profiles; unsupported outcome samples |
| Audience & voice | Customer voice; Words customers use; Who the ads reach | How each brand talks; counts and distributions | Missing published demographics, reviews or analysis |
| Winners | Stored reach, dates, media and owned results | Working Score ordering/coverage; Your account winners; longest-running fallback | Unsupported columns hidden; like-for-like gaps explained once |
| Opportunities & briefs | Saved brief, proof and selected creatives | Opportunity/action ranking; comparison sample; variants | Insufficient tagged ads; no invented performance results |
| Creators | Public profiles/posts; Results; Needs review; Rejected; Segments; shop/marketplace/public-commerce records | Strict screening; fit; Sales Signal; Creator portfolio; GMV concentration; patterns; territory gaps and recommendations | Missing counts stay outside Results; no shop outcomes without authorisation; ranges cannot create exact concentration |
| Scores | Saved draft and Recent scores | Creative score breakdown, coverage and Provisional status | Predictive score until its validation gate |
| Reports | Weekly packs; saved full report; Client link | Source-linked report summaries and counts | Unvalidated predictions and Estimated profile factors excluded from client outputs |
| Data sources | Source health; Your ad accounts; Ad naming convention; Users and client access; Category tagging; Shop connections; Read-only assistant access; source run costs | Budgets and schedule; Creative analysis coverage, vocabulary and backfill quotes; public-commerce quote/cost reconciliation | Shop disabled; no configured public actor; closed live gates; unknown costs keep their holds |

## Reproduce

Build the app, start `tests/fixtures/m1-server.ts`, then run
`python tests/ui_decision_browser.py after`. The real-shaped fixture server
`tests/fixtures/decision-server.ts` consumes the JSON captured by the large SQL
fixture (`INDEX_FIXTURE_OUTPUT=/tmp/decision-real-pages.json`) and uses no production database or credentials.
Run it on port 3120 and set `PREVIEW_BASE=http://127.0.0.1:3120 REAL_FIXTURE=1` for
the browser audit. See the fixture files for their explicit local paths.

Every after audit asserts no horizontal page overflow, exactly three findings,
no missing-sample placeholder and no intersecting creative metric cells, at
1440px, 1280px and 390px. No external calls or browser page errors were recorded.
