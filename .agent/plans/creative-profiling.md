# Shared creative profiling

## Purpose and big picture
Implement PF-01..07 after Organic PR #46: one 47-factor schema for ads, organic
posts and future creator profiles. Extend existing native analysis for selected
ads/posts, expose grouped evidence and correction, and fail closed on client
publication until independent accuracy gates pass. Creator aggregation, matching
and narratives are a later PR.

## Progress
- [x] 2026-11-29 UTC: read existing native analysis, shared taxonomy and accuracy gates.
- [x] 2026-11-29 UTC: write PRODUCT-SPEC and ACCURACY-SPEC before product code.
- [x] Implement the shared schema, canonical mapping and publication rules.
- [x] Add additive storage, correction/validation APIs and bounded worker selection.
- [x] Extend eligible native prompts, persistence and cache identity without model changes.
- [x] Build grouped profile/evidence/correction UI and fixture browser checks.
- [x] Run all four local checks, Postgres fixtures and browser checks.
- Publication and final CI evidence are recorded on the feature PR, after Organic #46.

## Surprises and discoveries
The owner confirmed no 47-factor schema exists yet. Native video/image output is
strictly validated, so the optional profile extension must be parsed separately
before the original validator. Existing format means production style; preserve
that meaning while source media format supplies the container field.

Model/configuration gate keys exclude per-ad input hashes: one configuration can be tested across independent media. Uncertain paid starts retain a separate dispatch fence even after a worker retry. Native analysis already in flight is awaited. A final billing review also found that paused native analyses must block another paid profile; a fixture now verifies that cross-queue guard. A single correction editor keeps the factor rows compact. Client metadata/formatting is separate from server runtime validation, avoiding an extra validator in the browser bundle. Existing unrelated bundle-size warnings remain.

## Decision log
2026-11-29: branch from the completed organic implementation; PR targets
exter-test-drive and depends on #46. Keep its feature commits separate. Existing
model-generated tags map to Estimated, official/media facts to Observed. Human
corrections are not blind accuracy tests. On-screen age/gender requires explicit
statements, never appearance. No creator matching/narrative work in this PR.

## Outcomes and retrospective
Implementation and browser checks complete. The expanded suite has 683 unit tests and 165 infrastructure tests; final results and CI are recorded on the PR. Profile/browser fixtures cover corrections, blind review, client filtering, source changes and privacy. No live provider calls.

## Context and orientation
shared/creative-taxonomy.ts and native fields are canonical. server/video and
server/image own paid inference/accounting. Organic persists original inputs and
a nullable profile_version in separate post tables. Creative indexing is a worker
job, never a page operation. Existing Accuracy shows measurements but does not
have a profile field registry. Reports must use the central publication rule.

## Plan of work
Define 47 factors and controlled choices; map native/source data, then add durable
profile records/jobs/corrections and per-field validation. Extend native prompts
only for eligible jobs. Wire details/organic UI, source evidence and correction.
Test model/source separation, cache/history, budget/restart safety, gates and UI.

## Concrete steps
Use feat/creative-profiling based on feat/tiktok-organic. Use fixtures, the existing
portable test Postgres, and the pinned node_modules. Run check/test/build/secrets
and relevant infrastructure tests. Browser artifacts belong in output/playwright/.

## Validation and acceptance
Exactly 47 factors grouped 11/9/12/11/4. Other requires text; null is not zero.
Canonical native fields are mapped, not asked twice. Source facts cannot be
replaced by model claims. Paid jobs are eligible, bounded, budgeted and durable;
unknown starts never replay. Field gates require independent real labels, exact
versions/formats and >=90% of >=200 labels. Clients receive no failed Estimated
factor. Correction is append-only and cannot self-validate. Samples are isolated.

## Idempotence and recovery
Additive Postgres/SQLite records preserve existing data. Keys include input/media,
schema/prompt/settings. Native paid attempts recover by recorded identity. A
paused or deleted job cannot write a late profile. Rollback leaves native analyses
and source history readable, with new profiling dispatch stopped.

## Interfaces and dependencies
No dependencies, models, budgets or Render plans change. Reuse worker supervision,
web media broker and native analysers. The same schema accepts ad, organic_post or
creator entities; only ad/organic enrichment is enabled here. Profile publication
is server-side and fail closed. Deploy in order after #46 and migrate once.
