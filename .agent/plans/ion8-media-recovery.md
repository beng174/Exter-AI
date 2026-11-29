# ION8 preview recovery

## Purpose and big picture
Populate the real ION8 workspace through existing guarded collection, media and
analysis jobs. Repair the confirmed authentication rejection that blocks previews.
Do not bypass unresolved paid starts, change budgets without approval, or invent data.

## Progress
- [x] 2026-11-28 21:30 UTC: read live health with owner-supplied app access.
- [x] 2026-11-28 21:33 UTC: retry collection and discovery; correct website-backed categories.
- [x] 2026-11-28 21:36 UTC: implement narrow 401 start recovery with preserved holds/history.
- [x] 2026-11-28 21:44 UTC: all four checks and 667 unit tests pass; eight focused database/API recovery fixtures pass.
- [x] 2026-11-28 21:45 UTC: full infrastructure suite passes (137 tests, no skips).
- [x] 2026-11-28 21:45 UTC: PR 45 opened against exter-test-drive. Final-commit CI is tracked at https://github.com/beng174/Exter-AI/pull/45.
- [ ] Deploy the reviewed fix, restore provider access and verify retained previews live.

## Surprises and discoveries
ION8 has 345 official Meta ads indexed, including published reach and demographics,
but no retained images or videos. Its 18 November media start received HTTP 401.
The catch marked it uncertain; subsequent Collect missing media calls reported
success without resuming it. A 28 November Meta retry confirmed code 10/subcode
2332002, requiring provider authorisation. TikTok discovery completed but its three
candidates lack a domain match, so none may be auto-confirmed. Inference is paused
at its existing threshold; owner approval to change that budget remains pending.

## Decision log
2026-11-28: HTTP 401 on the start operation establishes rejected dispatch. Release
that hold and pause for configuration. For older runs require the existing numeric
worker diagnostic, no provider run/dataset/results and an expired lease. Explicit
Collect missing media resumes those checkpoints. Other uncertain starts retain
holds. Recovery never calls providers or changes budget settings. Preserve every
ledger row and original hold; keep its ID in the run's controlled input metadata.

## Outcomes and retrospective
The narrow recovery and HTTP action fixtures pass, alongside all four checks.
All 137 infrastructure fixtures pass. Final-commit CI is recorded on PR 45.
Live previews are not yet fixed. Source
credentials, budget approval and deployment remain external blockers.

## Context and orientation
server/ad-media/jobs.ts owns dispatch and paid-start fencing. rejected-starts.ts
handles transactional releases. api.ts exposes the existing authenticated collect
action. tests/ad-media.integration.ts uses disposable Postgres schemas and provider
fixtures. Research pages continue reading the background index only.

## Plan of work
Classify only confirmed 401 starts, recover historical diagnostics during explicit
retry, and return a clear conflict for genuinely uncertain starts. Verify fresh and
historical rejection, idempotence, leases, scope, HTTP action and preserved history.

## Concrete steps
Use the branch fix/ion8-media-recovery from target 2cc7661. Run npm run check,
npm test, npm run build, npm run secrets:check and npm run test:infrastructure with
a disposable TEST_DATABASE_URL. Keep app credentials only in process memory.

## Validation and acceptance
A known 401 releases its own reserve, keeps requests/history, and waits for retry.
An authorised retry queues the existing checkpoint and clears its worker pause.
Network/429/5xx ambiguity keeps its reserve and reports that review is needed.
Fixtures do not establish successful live provider access or clear accuracy gates.

## Idempotence and recovery
Lock the run, recheck historical diagnostics and lease, then lock the provider
budget and release the matching reservation in one transaction. Repeated/concurrent
recovery must release once. Rolling back code leaves data intact; unknown starts
continue to fail closed. No schema migration or new environment setting is needed.

## Interfaces and dependencies
Keep actor, build, per-run cap, scheduling, token handling, disk checks, model
pipeline and background index unchanged. Use the existing collect API and budget
ledger. Owner must restore provider access and approve any budget increase.
