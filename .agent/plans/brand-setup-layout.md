# Brand setup layout repair

## Purpose and big picture
Repair the UI on fix/brand-setup-layout, from exter-test-drive fec3a93. Setup, brand profile, public sources and competitor management each span the page. No server, API contracts, data reads, saved records or calculations change.

## Progress
- [x] 2026-12-10 UTC: Read AGENTS.md, product/UI/reference instructions and inspected the nested layouts.
- [x] 2026-12-10 UTC: Replace setup cards with vertical steps; move costs and secondary research into details.
- [x] 2026-12-10 UTC: Validate three fixture states at 1440 and 390; twelve screenshots plus expanded cost screenshots and negative geometry guard checks pass.
- [x] 2026-12-10 UTC: npm test (723 passed), typecheck and build pass.
- [x] 2026-12-10 UTC: All 42 general screen/width/state browser cases pass with the global text guard.
- [x] 2026-12-10 UTC: Staged secrets check passes; review commit includes the requested screenshots and audit. PR publication follows this commit.

## Surprises and discoveries
Old step subgrids and research columns survived the template migration. Settings also rendered competitor management twice. This base routes Brand research into Settings. The screenshot harness replays its real rendered setup children in the Overview and Competitors grid hosts, without adding route content or new API reads. Nested source facts remain under a disclosure. The new global text guard also found colliding creator chart axis labels; increasing the handle-axis tick gap fixes that UI-only issue.

## Decision log
2026-12-10: Use full-width SectionCards, not narrower nested cards. Numeric counts and chips remain compact; prose containers have at least 280px at desktop. Geometry checks measure text layout containers and actual text fragments, excluding decorative icons and screen-reader-only text. This avoids treating a short word's glyph width as its container width.

## Outcomes and retrospective
All twelve state/page/width cases and expanded costs pass. The guard rejects 85px prose and colliding cost labels. 723 tests pass; typecheck and build pass. Fixture results are not live verification.

## Context and orientation
OnboardingProgress owns existing progress reads/actions. BrandScreen composes profile, sources and competitor management. The same CSS and grid host apply on Overview and Competitors. SectionCard gains an optional basisLegend flag, default unchanged elsewhere.

## Plan of work
Stack the four sections, preserve existing actions and counts, add API-shaped setup states, then check text geometry and screenshots at desktop/mobile.

## Concrete steps
Run npm run check, npm test, npm run build, npm run secrets:check. Build fictional fixtures; serve static assets and intercept APIs in Playwright. Push only UI/test/document changes to fix/brand-setup-layout and open against exter-test-drive.

## Validation and acceptance
Three setup states: in progress with an attention reason, complete, no competitors. Twelve screen/width/state screenshots plus cost disclosure checks. No horizontal overflow, overlapping text or narrow prose containers.

## Idempotence and recovery
UI-only revert restores the old presentation. Existing actions retain their endpoints and guards; no migration or new environment variables.

## Interfaces and dependencies
Optional SectionCard.basisLegend and OnboardingProgress.includeCompetitors only affect composition. No new dependencies. Fixture interception prevents provider calls.
