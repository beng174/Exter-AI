# Automatic and manual competitor recovery

## Purpose and big picture
Restore competitor research for existing empty workspaces, including ION8. New
brands and old brands without competitors must receive website research and
independent UK discovery. Manual brand/domain entry must work without a previous
suggestion. Keep every screen scoped to the selected brand and its configured set.
The owner's follow-up also requires WR-01..05: bounded broker acknowledgements,
automatic recovery, small profiling schemas, adaptive index chunks, retirement of
obsolete demo queues, and safe actionable AI rejection messages. Fix these before
depending on the background pipeline for competitor research.

## Progress
- [x] 2026-12-01 UTC: inspect base, onboarding, brand UI and existing source queues.
- [x] Confirm missing empty-workspace recovery and suggestion-only mutation.
- [x] Confirm Brand research renders the global brand list in its context strip.
- [x] Document CR-01..07 before implementation.
- [x] Fix broker bounds/diagnostics and resume only known acknowledgement failures.
- [x] Simplify profile transport schemas; preserve strict local vocabularies/costs.
- [x] Add adaptive committed index chunks and supporting metadata indexes.
- [x] Retire obsolete demo jobs/routes; show safe real AI rejection diagnostics.
- [x] Build resilient sources, top-five ranking and monthly suggestions.
- [x] Build manual add/edit/confirm/remove and automatic pipeline handoff.
- [x] Add competitor management/status UI and workspace isolation guards.
- [x] Hide legacy fixed-demo collection controls for real workspaces.
- [x] Run fixture/unit/infrastructure/browser checks and verify final-head CI.
- [x] Open PR #49 against exter-test-drive; record post-deploy recovery/report limits.

## Surprises and discoveries
Origin exter-test-drive is still 11b3121. The requested organic/profiling/territory
pipelines are in open #46..48. This branch builds on #48 (fa24458), keeps that
dependency explicit, and targets exter-test-drive. No prerequisite PR is merged.
The current onboarding can stop entirely on one source failure. Old brands with
no onboarding run are invisible to the scheduler. Brand research's global strip
explains the foreign brand card even when the research endpoint itself is scoped.

## Decision log
2026-12-01: use the existing leased onboarding worker, provider request gates,
paid-run accounting and organic/profile queues. Do not add a parallel collector.
Independent source failures must remain visible without blocking other sources.
Exact-name plus saved-domain proof is required for automatic identity confirmation;
explicit manual identifiers win. Do not pad five competitors with weak candidates.

## Outcomes and retrospective
Implementation and all four checks complete: 711 unit and 189 infrastructure tests pass. PR #49 final-head CI is green at 5e88ab2. No production access, provider token or deployment is
available in this task. The deployment recovery must enqueue ION8 automatically;
actual competitors cannot be reported as found until that run is observed.

## Context and orientation
server/onboarding owns website research, candidate ranking and durable setup.
Meta and TikTok official clients already have pacing/date/cursor safeguards.
server/organic and server/decision use the web broker for persistent disk access.
Configured competitor identities determine every workspace's SQL/read scope.

## Plan of work
Write CR requirements, then add source-isolated discovery and durable recovery.
Add a real manual API and identity reconciliation, followed by one shared manager
on Competitors and onboarding. Add bounded per-platform counts/status. Remove the
legacy panel from real UI and test foreign-brand exclusion at read and UI layers.

## Concrete steps
Use npm run check, npm test, npm run build, npm run secrets:check and the disposable
Postgres TEST_DATABASE_URL for test:infrastructure. Use fixture-only headless
browser checks at 1440/390. No live API calls in tests. Target exter-test-drive.

## Validation and acceptance
Retailers/resellers/self are excluded. A no-competitor workspace has an Add form,
not an error. Manual identifiers win; ambiguous identities need one click. Website
failure has a reason/Retry but does not stop other sources. Sources/ranking carry
links and confidence. Added competitors queue existing guarded pipelines. Every
read excludes unrelated brands and records. Both owned live gates remain open.

## Idempotence and recovery
Use additive schema, immutable paid starts and resumable source cursors. Deploy
recovery queues once for empty workspaces, including paused legacy setups without
replaying uncertain paid starts. Removed competitors stay suppressed. No stored
ad/media/analysis is deleted. Post-deploy results remain pending until observed.

## Interfaces and dependencies
Reuse Brand.competitorProfiles, onboarding runs/steps, shared ranking, Meta/TikTok
watchlists, organic account plans and background creative index. No new secret,
dependency, provider cap, Working Score formula or kernel task.
