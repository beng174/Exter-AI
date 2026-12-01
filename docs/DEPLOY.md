# Deploying Exter on Render

## Meta Ad Library activation

API access was confirmed by the owner on 4 Nov 2026 using Graph v26.0,
UK commercial ads and `ad_type=ALL`. Implementation fixtures are not live
verification. Live collection stays off until the switch is explicitly enabled.

1. Deploy the latest exter-test-drive commit to **exter-ai** and **exter-worker**.
   Keep the existing web disk and shared Postgres. Web and worker startup apply
   the additive migration; `npm run db:migrate` is also safe to repeat.
2. Put the approved `META_ACCESS_TOKEN` in **Render secrets on exter-ai and
   exter-worker**. The scheduler only enqueues and does **not** need this token.
   Do not put it in the browser, database, command arguments or logs. This public
   token is separate from the owned-account `EXTER_META_ACCESS_TOKEN`.
3. Leave `EXTER_META_LIBRARY_ENABLED` absent or `false` on **all three services**
   while checking setup. `META_API_VERSION` defaults to v26.0 on web and worker;
   remove an old v25.0 override or set the intended version explicitly.
4. In **Competitors > Edit watchlist**, or **Data sources > Meta Ad Library API > Edit watchlist**, save
   the numeric Meta Page ID for your brand and each competitor. Each brand gets
   its own durable watchlist. Keywords are separate category discovery and never
   assign ads to a brand. Legacy unassigned watchlists retain their history but
   must be assigned to brands before automatic collection.
5. Keep a non-zero **Data sources > Budgets and schedule** provider budget. The
   existing guard also applies to these zero-cost public requests.
6. When ready, set `EXTER_META_LIBRARY_ENABLED=true` on **exter-ai, exter-worker
   and exter-scheduler**, then redeploy/restart those services. Configure the
   existing scheduler cron as `0 2,3 * * *` UTC. The application admits one daily
   slot from 03:00 Europe/London, so BST and GMT both run at 3am UK time. These
   two invocations preserve the existing owned scheduler's daily idempotence.
7. At the next UK slot, each brand backfills the last 12 months. The date window,
   Page ID, countries and revision are saved with the run. Restarts resume the
   saved opaque cursor. Subsequent daily scans cover the rolling 12-month window
   to pick up both older ads and restated lifetime reach. Dispatch is serialised
   across workers, paced at least 20 seconds apart, and delayed further by Graph
   usage headers, Retry-After and bounded exponential retries. No media is
   downloaded through this API; existing browser-captured media stays attached.
8. Review the Meta Ad Library row's status and last successful check. Public
   reach is Observed; reach-based share of voice is an Estimated watchlist proxy,
   not weekly reach or impressions. No commercial spend or impressions are
   created. A revoked token or budget pause needs an explicit same-origin JSON
   `POST /api/public/meta/collect` with `watchlistId` to resume after correction.
   Saved pages and cursors are retained. Editing a Page ID supersedes active runs
   and starts a new backfill without deleting earlier observations.

Turn the switch off on all three services to stop new dispatch and scheduling.
Queued work and saved cursors remain. Before rolling back to an older worker
that does not understand the switch, stop that worker and scheduler and remove
META_ACCESS_TOKEN from the old worker. The flag alone cannot stop an old binary.
No owned-account live gates, model settings,
budgets or low-cost kernel switches are activated by this release.

### Find and confirm Page IDs

Once META_ACCESS_TOKEN is configured on **exter-ai**, open **Competitors > Edit
watchlist** or **Data sources > Meta Ad Library API > Edit watchlist**. Brands
without a confirmed watchlist Page ID are searched automatically by their saved
name, in GB with ad_type=ALL and ad_active_status=ALL. The web process performs
these lookups; no worker job or additional environment variable is required.
This explicit discovery action is allowed while the collection switch is false.
The source row's Off status, when shown, describes collection. The owner enabled
public collection in render.yaml at 84131ee; this follow-up preserves that setting.

Suggestions are grouped by Page ID and ordered by distinct ads whose link
captions match the saved website host (including its subdomains), then name
match, then distinct ad count. Lookalike domains and domains appearing only in
paths or text do not count. The editor shows the top three Pages, the searched
ad count, each Page's count, a profile picture and an example ad link. A missing
website stays Unavailable for the website comparison. Confirm writes only the
selected brand's Page ID through the existing watchlist transaction. Manual
entry and Save Page IDs remain available. Neither search nor confirmation starts
collection or enables its switch.

Searches and profile-picture requests share the collector's Postgres request
gate, usage cooldowns, Retry-After and provider budget guard. Allow at least 20
seconds between collection, Page-search and candidate-picture Graph requests
across web and worker; queued collection and
other searches can extend the wait. Up to ten pages (1,000 ads) are searched
initially. Search more ads explicitly adds another batch, up to 10,000 ads.
Counts describe ads actually searched, not a Page's entire historical library.

Suggestions and opaque cursors stay in a bounded 30-minute web-process cache;
they never enter watchlists, public_ads or ad_observations. Opening the editor
again reuses that cache. A web redeploy discards suggestions only, and the next
search safely starts again. Provider failures stay visible. Public Page pictures
use the existing bounded raster/DNS checks and local square media cache, with
monthly refresh and monogram fallback. Preview cache manifests use hashed Page
identities and never assign a logo or Page ID to a brand before confirmation.
Tokens, paging URLs and source error text are never stored or returned.

Sample mode never starts searches or picture retrieval. All implementation tests
use injected responses; fixture results are not live verification. No new Render
service, dependency, table, secret or deployment step is needed beyond PR #14's
web/worker deployment and the existing META_ACCESS_TOKEN on web.

## Low-cost kernel release

This release adds durable kernel jobs, a scoped authenticated artifact broker,
an opt-in media staging worker and `/api/kernel/status`. It does not enable the
new extraction pipeline or automatically enqueue a worker job. Deploy the latest `exter-test-drive` commit using
the existing service configuration. Keep the current persistent disk, credentials
and reference Gemini model setting. No new Render resources or model downloads
are required for this release; do not apply the blueprint just for this change.

TikTok remains `not_connected` while either `TIKTOK_CLIENT_KEY` or
`TIKTOK_CLIENT_SECRET` is absent. Meta remains `not_connected` without
`META_ACCESS_TOKEN`. Configured credentials are not evidence of API approval.
Enter future credentials only in secure Render environment settings. The
candidate pipeline stays `not_ready` until live artifact transport, worker
capacity and labelled-set evaluation pass the gates in
[the kernel plan](../research/KERNEL-REBUILD-PLAN.md).

### Optional K02 media staging setup

Keep `EXTER_KERNEL_WORKER_ENABLED` unset or `false` for a normal deployment.
The following setup is only for checking the new media transport on an existing
worker; it does not analyse a creative or make an inference reservation.

1. Use the same existing `DATABASE_URL` on web and worker. Startup applies the
   additive `kernel_jobs` and `kernel_dispatches` schema under the migration lock.
   Existing SQLite ads, media and paid analyses are preserved.
2. Create a dedicated random 64-character hexadecimal service token using a
   password manager. Enter it directly as `EXTER_ARTIFACT_BROKER_TOKEN` in secure
   Render settings on web and worker. Do not put the value in chat or logs.
3. On web, set `EXTER_ARTIFACT_BROKER_WORKSPACES` to the canonical workspace IDs
   permitted for transfer, separated by commas. Find the actual IDs through the
   authenticated `/api/brands` response; do not assume a display name is an ID.
4. On worker, set `EXTER_ARTIFACT_BROKER_ORIGIN=https://exter-ai.onrender.com`,
   `EXTER_KERNEL_CACHE_PATH=/tmp/exter-kernel-cache`, and
   `EXTER_KERNEL_WORKER_ENABLED=true`. The cache belongs to this worker, and is
   allowed to be ephemeral. No additional disk is required for this transport
   check. A later extraction job must retrieve/reverify media after cache loss.
5. Redeploy the affected existing services. Check `/api/kernel/status` while
   signed in. `configured` describes settings, not a successful worker transfer.
6. Submit a same-origin authenticated JSON `POST /api/kernel/jobs` with
   `workspaceId`, `adId`, and `kind` (`video`, `image`, or `carousel`). Optional
   `mediaId` selects an immutable retained version; `imageIndex` is a zero-based
   carousel slide. Each image/slide uses its own file hash. Only already retained,
   verified media is accepted. This endpoint cannot select a model or start inference.
7. Read `GET /api/kernel/jobs/{id}?workspaceId={workspaceId}`. Success is
   `complete` with result stage `media-ready`. Repeating the same request returns
   the same job. A worker restart or stale lease must not create another job.
   Scoped JSON `POST /api/kernel/jobs/{id}/cancel` cancels active work;
   `.../resume` only resumes paused work. `review_required` paid work never
   resumes through this endpoint.

The broker accepts its machine token only for exact artifact download routes,
and only for the configured workspace allowlist. It grants no access to ordinary
app pages, health, status, job mutation or admin settings. The browser continues
to use the existing Basic Auth. Transport references contain hashes and scope,
never file paths, source URLs or provider credentials. The original retained file
is streamed without running ffmpeg, a browser or a local model on the web service.

Meta collection now pauses on permission, missing-key and budget errors until an
explicit manual collect request. Scheduled jobs do not resume those pauses.
Transient failures stop after five failed attempts for the current page; a
successful committed page resets that allowance and preserves the saved cursor.

## Current deployment and the new blueprint

The existing Node service auto-deploys `exter-test-drive`. A Git push updates its code,
but does **not** automatically apply `render.yaml`, add PostgreSQL, attach a disk, or
create a worker. No Render dashboard credentials are needed by Codex.

The blueprint defines web, worker, daily cron scheduler and PostgreSQL 17. The
migration enables pgvector. The web disk is mounted at `/var/data` (10 GB), holding
SQLite, downloaded media and rolling database backups. Render free web instances
cannot attach persistent disks: adopting this blueprint requires paid web, worker
and PostgreSQL plans. Review current Render prices before applying it. Keep a
single web instance while legacy application data lives in SQLite; separate workers
use PostgreSQL only. The worker currently consumes Meta public collection jobs;
video inference and the Gemini smoke runner execute in the web process, which owns
the media disk. Interrupted paid work requires explicit review and is never replayed
by a status request. A PostgreSQL migration of the legacy application is a
separate remaining task; do not run two independent SQLite copies.

1. Preserve existing `.data/exter.db` and media before redeploying or changing paths.
   A free ephemeral instance may already have lost earlier files; do not assume a
   disk migration recovers them. Copy a consistent online SQLite backup to
   `/var/data/exter.db` and media into `/var/data/media` before switching paths.
2. Apply `render.yaml` through Render Blueprints, or make matching changes to the
   existing service. Avoid creating a second public service accidentally. If you
   retain the Node runtime instead of Docker, build with `npm ci && npm run build`
   and start with `npm start`; install Chromium, ffprobe and PostgreSQL 17 client
   tools too. The Docker image includes these tools and is recommended for media
   preparation. A code push alone cannot convert an existing Node service to Docker.
3. Supply the variables below in Render environment settings. Reuse the existing
   admin username/password. Set the Meta token on **both web and worker** when
   approved; leave it absent until then. The scheduler does not need it.
4. Run `npm run db:migrate`. Web, worker and scheduler also run this idempotently at
   startup, using a transaction-scoped migration lock.
5. Check the web page with Basic Auth. Check `/api/health`,
   `/api/infrastructure/status` and the Meta collection panel using the same browser
   login. Every route, including health, static assets and unknown paths, requires
   authentication. Do not configure an unauthenticated HTTP health check: use
   Render's default TCP check. HTTPS is supplied by Render.
6. Sign in and open **Budgets & tests**. Save your monthly GBP caps for `inference`
   and `data_providers`. Zero pauses that cost type, including the official Meta
   connector's zero-cost requests. The page shows usage, the 90% pause threshold,
   the next inference reservation and the reason for any pause. Settings apply
   immediately; no Render restart is needed to change a cap. Configure a conservative
   `GEMINI_REQUEST_RESERVE_GBP` and both token prices before requesting live inference.
7. Set a Google Cloud Billing alert separately. Exter cannot configure your billing
   dashboard or guarantee a provider-side spending cap.

## Variables and secret rotation

All credentials come from environment variables. `.env` is ignored; locally copy
`.env.example` to `.env`. npm dev/start/worker/scheduler load it without overriding
injected environment values. Never put values in source, reports, commands pasted
into chat, screenshots or URLs. If a credential has been shared in chat, rotate it
in the provider console and enter its replacement directly in host secret settings.

| Variable | Use |
| --- | --- |
| `EXTER_ADMIN_USER`, `EXTER_ADMIN_PASSWORD` | Both required in production; partial configuration also fails in development |
| `DATABASE_URL` | PostgreSQL, internal Render connection string; no TLS verification bypass |
| `GEMINI_API_KEY`, `GEMINI_VIDEO_MODEL` | Optional until live video analysis; model availability is checked by the existing adapter on each analysis |
| `GEMINI_REQUEST_RESERVE_GBP` | Conservative GBP hold before inference; explicit 5xx retries reuse the hold, while ambiguous timeout retries reserve separately |
| `GEMINI_INPUT_GBP_PER_MILLION_TOKENS`, `GEMINI_OUTPUT_GBP_PER_MILLION_TOKENS` | Positive prices for the selected model, converted to GBP per million tokens. Set from current provider pricing; no default exchange rate or price is invented |
| `GEMINI_VIDEO_CONCURRENCY` | Web inference and smoke-test concurrency, default `3`, integer `1`–`10` |
| `GEMINI_MAX_RETRIES` | Extra attempts after HTTP 500/503/429 or transport timeouts, default `2` (three attempts total), integer `0`–`5`; exponential backoff honours bounded Retry-After |
| `CHROMIUM_PATH` | `/usr/bin/chromium` in the Docker image; needed only to resolve missing public Valentte media |
| `META_ACCESS_TOKEN` | Approved Meta Ad Library access; never required merely to start the app |
| `META_API_VERSION` | Defaults to `v26.0`; optional override for public-library requests |
| `APIFY_TOKEN`, `YOUTUBE_API_KEY` | Reserved for later connectors; no implemented paid calls yet |
| `MEDIA_STORAGE_TYPE`, `MEDIA_STORAGE_PATH` | `disk`, `/var/data/media`; unsupported types are rejected |
| `EXTER_DB_PATH` | Legacy application SQLite path, `/var/data/exter.db` |
| `EXTER_BACKUPS_ENABLED`, `EXTER_BACKUP_PATH` | `true`, `/var/data/backups` (default path); disk required |

Rotate a secret in its provider, replace the environment value on every relevant
Render service, redeploy/restart those services, then verify a small authorised
request. Revoke the old credential. Do not print secret values to establish that
they loaded. Startup logs report presence only for the configured provider names.
`npm run secrets:check` scans tracked text files for common credential patterns;
CI also runs it. This is a useful check, not proof that every possible secret
format or historical commit is clean.

## Budget and cost semantics

Reservations are serialized per cost type in PostgreSQL. A request that would
exceed 90% of the monthly budget is blocked before network dispatch; usage at the
threshold pauses further jobs. Month boundaries use UTC. Concurrent workers share
one ledger. The UI shows paused budgets and collection failures. Setting a higher
budget resumes collection on its next persisted retry, or on a new run once failed
work has completed. Never clear the ledger to bypass the cap.

Gemini holds and token prices are **estimates**, not provider invoices. Reserve
before a logical inference request. Explicit HTTP 5xx/429 rejections reuse that
hold during bounded retries, and a final confirmed rejection releases it. A
transport timeout or unreadable response can be ambiguous: retain its hold and
reserve separately before another possible charge. File operations and cleanup
have no inference hold. Successful known usage settles its hold to the token-based
estimate; unknown usage or unconfirmed release/settlement stays conservatively
reserved. The ledger preserves the original hold separately from its current
amount and status. Existing historical unknown holds are not retroactively cleared.

Reports and the one-ad diagnostic show **outstanding reserved budget**, **token-based
estimated processing cost** and **actually billed by Google** separately. No Google
billing/invoice feed is connected, so billed amounts remain **Unavailable**; neither
holds nor token estimates are presented as observed charges. Current model prices
and the reserve remain owner configuration. Keep provider billing alerts as well.
Production paid inference still requires DATABASE_URL and an enabled budget.

## Hosted Gemini smoke test

The authenticated action is restricted to Render's runtime. Do not move
`GEMINI_API_KEY` into Codex, a local `.env`, a shell command, or the repository to
run this test. Keep the existing key in the **web service** environment. The Meta
collection worker and scheduler do not execute this smoke test and do not need it.

1. Deploy the current commit from `exter-test-drive`. For automatic public media
   capture, use the Docker image (Chromium and ffprobe included), the mounted
   `/var/data` disk, `EXTER_DB_PATH=/var/data/exter.db`, and
   `MEDIA_STORAGE_TYPE=disk`, `MEDIA_STORAGE_PATH=/var/data/media`.
2. Keep `DATABASE_URL` and both administrator variables on the web service. Add
   positive `GEMINI_REQUEST_RESERVE_GBP`, `GEMINI_INPUT_GBP_PER_MILLION_TOKENS` and
   `GEMINI_OUTPUT_GBP_PER_MILLION_TOKENS`. Check that `GEMINI_VIDEO_MODEL` names a
   model available to your Google project. Redeploy after environment changes.
   Model availability is verified before uploading each input; an unavailable model
   produces a recorded failure, never a fabricated result.
   The successful report requested `gemini-3.7-flash` but recorded served model
   `gemini-3.8-flash`. To use the served model directly, set
   `GEMINI_VIDEO_MODEL=gemini-3.8-flash`, verify that the existing input/output GBP
   rates apply to it, and set `GEMINI_PRICING_MODEL=gemini-3.8-flash`. Alternatively
   keep the requested alias and bind the rates to the actual served model, or add
   exact served-model entries in `GEMINI_MODEL_PRICING_GBP_JSON` (see
   [configuration](VIDEO-ANALYSIS.md)). No prices are guessed. If the served model
   has no matching prices, the report shows an unavailable token estimate and
   retains its conservative hold. Do not relabel earlier reports or clear their
   reservations without reconciling actual provider usage.
3. In **Budgets & tests**, keep your chosen inference cap. The same 90% budget
   guard applies to videos, still images and carousels. No new Render environment
   variables are needed for image analysis. Preparing public media makes no Gemini
   calls and uses no paid discovery provider.
4. Your existing retained videos are reused, even if their old CDN links have
   expired. **Run Gemini smoke test** is enabled when at least **10 verified
   creatives** are stored; you can run the existing 12-video sample immediately.
   The button shows the exact number of stored inputs that will be analysed.
   A carousel counts as one ad, with every supported slide supplied to Gemini.
5. To add more inputs, select the desired **video processing mode**, then click
   **Prepare Valentte creatives**. Preparation checks every candidate until 25
   creatives are retained or the candidate set is exhausted. It includes the eight
   explicitly static records as well as the previous 50 video/dynamic candidates.
   A blocked snapshot does not end preparation for the remaining ads. Per-ad rows
   preserve the actual format, source error code, HTTP status and attempt history.
   Images and carousels are valid creative types, not video failures. Unsupported
   or unavailable image sets are listed separately. A missing URL stays **Other**;
   it is not proof of expiration. HTTP 403 is blocked/forbidden and HTTP 410 is
   expired or removed.
6. Use **Refresh failed media links** to reopen each unresolved ad's own snapshot
   page and capture fresh URLs. This bypasses the source cache and keeps already
   retained media. Ordinary preparation also makes one fresh-snapshot retry after
   a failed URL. Browser login/challenges are recorded and never bypassed. Old
   reports remain available with their original evidence; new attempts retain the
   recent failure history instead of erasing it.
7. **Static** is the default, including after a page reload. Agentic is a preview
   feature used only when explicitly selected. Before another full batch, choose
   one retained creative in **Test one ad** and click the button. It runs exactly
   that creative, even when fewer than 10 are stored, and shows the full sanitised
   Gemini message, request stage, HTTP/provider status and details. No preparation
   or other creative is silently queued. Credentials and sensitive URL values are
   redacted before persistence/display. The same result has a downloadable report.
   To proceed with a batch, click **Run Gemini smoke test**. This uses
   the verified stored set and does not wait for further source downloads. The
   chosen video mode is passed to preparation, diagnostics and inference and shown
   on the run. Static uses stable GenerateContent with a retained file; only an
   explicit Agentic selection uses preview Interactions. Every generation attempt
   and retry checks that the uploaded file is ACTIVE. Static videos up to 60 seconds use 3 FPS throughout. Image/carousel rows
   show **Image input** or **Carousel image inputs**, with no invented video FPS.
   Images use Gemini's native image input for format, hook/headline, angle, claims,
   on-screen text, offer and CTA. Retained images/slides can be opened from the table.
   Choose **Default** or **Low** media resolution before a one-ad or batch run.
   Default omits Google's override; Low explicitly requests lower media resolution
   and requires Static. Run both settings on the same labelled set to compare.
   Temperature `0` and seed `42` are defaults; optional `GEMINI_GENERATION_SEED`
   changes the fixed seed. Seed support is recorded per result. No new secret or
   manual database migration is required. Resume requires the saved mode and
   resolution and preserves the run's seed.
8. Download **gemini-live-report.md**. It records actual sample size and counts by
   format, per-ad tokens/costs, source diagnostics and up to five complete saved
   outputs covering available input types. A 12-video or mixed-media sample is
   exploratory and does not establish the original 24-of-25-video acceptance gate.
   Missing cost or usage is disclosed rather than filled with zero. Compare
   estimated costs with provider billing separately.
   The new audit tables show requested/served/priced models, source/upload pixel
   dimensions, requested FPS, estimated scheduled frames, actual frames only when
   reported, taxonomy tags and audio/claim review fields. Confidence remains
   uncalibrated and is not used to filter new outputs. Historical outputs keep their
   original schema; start a new run to get the new fields.

Before upload, ffprobe checks retained video encoding. Compatible MP4/H.264/AAC
(or silent H.264) inputs pass through. Other supported videos are normalized with
ffmpeg to MP4/H.264/AAC, using a bounded two-thread transcode. Original bytes stay
unchanged; normalized derivatives are verified/cached under the persistent media
root. Jobs/results record source and upload hashes, sizes, codecs and mode. The
existing Docker image already includes both ffmpeg and ffprobe. No new environment
variables or manual migrations are needed; startup applies the additive ledger
migration automatically.

Image storage supports JPEG, PNG and WebP, one still image or 2–10 ordered image
carousel slides. Every slide must be exposed and retained: no partial carousel or
unordered dynamic-creative variants are silently treated as a complete carousel.
Limits are 8 MiB/40 megapixels per image, and 14 MiB for the complete inline image
set before inference. Oversized sets fail before a paid request, with no omitted
slides. Images live under the configured persistent media root; their SQLite
metadata and analysis tables are created automatically at startup.

Runs and reports remain in the web SQLite database on the persistent disk.
Refresh and download are read-only. If the budget pauses, increase the cap and
click **Resume pending items** with the same explicitly selected mode as that
saved run. An old Agentic run cannot resume under a Static selection; start a new
Static one-ad diagnostic instead of relabelling earlier paid results. After a restart, completed work remains intact;
resume continues work that had not started. An uncertain paid attempt stays
interrupted for review. Starting a new test is an explicit new paid run.

## Human labelling

Open **Labelling** in a workspace containing real source ads. Read
`research/LABELLING-GUIDE.md` first: it is a draft for Benjamin's review, not an
approved measurement protocol. The tool shows original copy and creative while
withholding model predictions and prior labels. Retain full videos before review.
Choose a labeller name, start a review, complete all seven dropdowns (each supports
Unsure), add notes and save. Time taken is server wall-clock time including pauses.
Human reviews are append-only and include source/media identity, schema and guide
versions. Download JSON or CSV from the tool. The new smoke-test image store retains
image bytes, while binding those retained images into human labelling and the
stratified 200-ad/50-ad holdout sampling protocol remain separate follow-up work.

Official Meta calls are recorded at £0 per request; they still require an enabled
data-provider budget. No APIFY or other paid discovery call is implemented yet.
A future connector must call the same reservation interface before dispatch.

## Collection and recovery

Use the Meta collection panel in a real workspace: supply numeric advertiser page
IDs and/or category searches, and country codes (`GB` by default). Saving without
a token succeeds and displays **Meta not connected**. With approved access,
collection is queued. Valentte's previously verified page ID is `172851066181411`.

`npm run scheduler` enqueues one daily run per enabled watchlist. `npm run worker`
consumes persisted PostgreSQL jobs. Each run freezes its watchlist configuration,
stores a cursor and query index, and commits each page with its observations in
one transaction. A killed worker's lease expires after two minutes; another worker
resumes from the committed cursor. Provider-supplied pagination URLs are never
followed or stored; only the cursor is used on the fixed official host. Usage at
80% postpones the next page; failures use persisted exponential retry delays.
Errors remain visible rather than appearing as a successful empty source.

Ads are unique by platform/native ID. History retains changed states within each
workspace, watchlist and revision. An unchanged scan advances last_confirmed_at
on its latest observation; changed states append a new ad/run observation.
Original rows, observation times and source payloads are never removed. Raw JSON
is stored on the first observation and when its semantic content changes. A new
normalised state with identical raw JSON references that earlier payload directly;
readers resolve the complete payload. UK/location and EU reach are observed data;
missing reach remains unavailable. An absent stop date does not prove current
activity, so status remains unknown unless the source supplies a stop. Public
collection does not infer spend, conversions, performance winners or model scores.
Collection data is shown in its own panel and evidence endpoint; it is not yet
projected into legacy SQLite analytics. Snapshot URLs are not media files. The
existing bounded browser collector and media store remain a separate workflow;
automatic snapshot media capture is still outstanding.

### Meta collection diagnosis and retry

Data sources shows **Meta collection by brand** within Source health. Edit
watchlist shows the same progress beside each saved Page ID: latest run status,
ads saved, pages fetched, stopping/finish time, controlled error and numeric Graph
code, subcode and HTTP status when recorded. Ads saved counts newly written or
changed snapshots; unchanged checks confirm earlier snapshots without adding
rows. Pages fetched counts successfully committed pages at the saved cursor.
For older runs it is reconstructed from collection_cursors plus query_index.
Active progress refreshes every five seconds using small saved-status requests,
without downloading the ad dataset again. A failed refresh retains the last
details and shows one refresh notice. Unknown codes/times stay unknown.
The earlier 7,752-ad failure has no recoverable
Graph code if the old worker never recorded it; the generic message alone does
not establish that a page was too large.

Failed attempts retain a controlled error kind, timestamp, page size, numeric
Graph code/subcode, numeric HTTP status and timeout flag. The two explicitly
permitted Meta user-error fields are sanitised and limited to 300 characters
as described below. No generic provider message, request/paging URL, trace or
token is stored or logged. All events stay in the database; the latest 20 appear
under **Failure history**. Resuming an older failed run preserves its known
stopping time as a legacy event with no invented numeric code.

Current failures are separate from history. Explicit resume and successful pages
clear current errors; completed or resumed rows no longer promote an earlier
failure. A new failure after successful progress becomes current again. Queued
transient failures show the automatic retry and the next page size, not a manual
retry action. **Next attempt after** is the later of the saved queue availability
and the shared Meta pacing gate; it is an earliest eligible time, not a promise
that the worker will start at that instant. Missing times stay hidden. The known
100/2334030 code has a controlled end-date explanation. New occurrences require
checking that the already-merged date fix is deployed to the worker.

Each request has a 90-second deadline including body transfer. For Graph code 1,
HTTP 500 or a timeout, the queue retries the **same cursor** at page sizes
100, 50, 25 and 10, starting at the brand's remembered size. Each size reduction
is a new paced worker turn and does not consume a failed-page attempt. This
avoids four long requests exceeding the existing two-minute lease. After the
smallest size fails, the normal bounded attempts/backoff apply; terminal failure
retains the checkpoint. Other transient errors retain normal retry behaviour;
permission and rate-limit errors take priority over reducing page size.

A successful page commits its cursor, counters, observations and working size
atomically. The working size stays on that brand's watchlist for later pages and
runs; another brand keeps its own size. Pending smaller sizes survive a restart.
The request fields, Page/country filters, rolling 12-month window and daily
03:00 Europe/London schedule are unchanged.

Use **Retry collection** for a failed or paused brand. It resumes the existing
run from its saved cursor; it does not clear ads or start the backfill again.
The UI requires saved Page IDs, the live switch, configured token and available
data-provider budget. The authenticated same-origin POST checks workspace,
switch, token and budget again; worker dispatch also enforces the shared rate
slot, cooldown, budget and live lease. An unexpired lease cannot be stolen and
an unsaved Page ID cannot silently redirect a retry. Queued/running controls
stay disabled and read **Queued** or **Collecting**. **Collect ads** starts a brand with no run, and **Collect again**
starts the next run after completion. Deploying this change does not automatically
resume previously failed jobs.

### Meta collection storage and database health

The storage migration runs automatically at startup under the existing migration
lock. It adds nullable confirmation times, SHA-256 fingerprints, payload-source
references and a latest-observation index; it relaxes raw_payload to allow a
retained reference. It does not rewrite old payloads, remove rows or consolidate
historical duplicates. Existing full-payload rows remain readable and acquire
fingerprints only if confirmed again. The new foreign key/check applies to new
writes without a historical validation scan. The index build can briefly block
writers on a large history table; allow startup to finish before resuming deploys.

Comparison covers every sanitised stored field, including reach, delivery dates,
copy, placements and audience data, plus normalised reach/status. JSON object key
order is ignored; array order and absent versus explicit null are retained. A
reverted state still adds a change. Separate workspace/watchlist revisions keep
their own baseline, so a newly confirmed Page scope does not inherit an unrelated
source observation. The page's state writes, confirmations and cursor commit
atomically. Replay and concurrent scans cannot duplicate one state. Conflicting
states for one ad inside the same run fail the page rather than overwriting an
already committed observation. Tokens, paging URLs and provider error text remain
excluded. Storage changes do not alter collected fields or the schedule;
the recovery policy above adjusts only request page limits and deadlines.

In **Data sources > Source health > Collection database**, size is the physical
Postgres database allocation from pg_database_size(current_database()), covering
all workspaces and tables, indexes and TOAST. It excludes PostgreSQL WAL, backups,
web SQLite and stored media. The existing infrastructure health requests retain
at most one size sample per UTC hour. No background provider call or new polling
service is added. The displayed measurement time is in UK time.

Daily growth is `(latest bytes - baseline bytes) / elapsed days`, using the
nearest retained sample at least 24 hours older than the latest sample. The
actual interval appears beside it, so a gap between checks is an average over
that gap. It is Unavailable until there is a full-day baseline, and remains
Unavailable on measurement/permission failure, never an invented zero. Zero and
negative measured growth remain valid. Size measurement failure does not turn
working collection/budget health into a database connection failure. Samples are
retained; 720 hourly rows per 30-day month add only a small metadata overhead.

For **1,000 ads checked daily for a 30-day month**, a fresh watchlist retains
`1,000 + 29,000 × c` observations, where `c` is the fraction whose stored state
changes each day after the first check. An established watchlist adds about
`30,000 × c` new observations per month, plus newly discovered ads and scope
changes. Unchanged ads add no history rows, while their confirmation time advances.

Storage fixture measurements below use Postgres 17, the actual connector and
migration, and fictional ads with roughly 2.3 KiB of uncompressed source JSON,
including copy, reach and audience fields. JSON compression makes these fixtures
smaller than equally long, less repetitive real copy. This is a capacity example,
not a guaranteed upper bound. One scope, no new ads, 30 simulated daily checks:

| Changed per daily check | Retained observations / raw payloads | Live row bytes | Allocated observation relation, including indexes |
| --- | --- | --- | --- |
| None | 1,000 / 1,000 | 1.25 MiB | 17.0 MiB |
| 10% | 3,900 / 3,900 | 4.86 MiB | 25.0 MiB |
| All | 30,000 / 30,000 | 37.4 MiB | 44.6 MiB |

The old pattern retained 30,000 snapshots regardless of changes. If all active
ads change daily, little storage is saved and fingerprint metadata adds some
row overhead. Real payload lengths and reach breakdowns can be much larger.
These figures exclude collection-run/cursor/job, cost-ledger and health-sample
metadata. Size displayed in the app includes those and the rest of the database.

Confirmation updates still create Postgres MVCC tuple versions, including inline
fields. Normal autovacuum reclaims those dead versions for reuse; it does not
remove historical observations. Therefore allocated bytes can exceed live row
bytes and do not shrink immediately, even when no new history rows are added.
Keep normal autovacuum enabled and use the measured database growth for capacity
planning. Do not delete observations or run a compaction/data purge for rollout.
No claim of zero physical write cost or fixed compression ratio is made.

Reproduce each table row only in a **dedicated disposable** local Postgres/pgvector
database: set TEST_DATABASE_URL securely, then run
`node --import tsx tests/fixtures/meta-storage-benchmark.ts 0`, `0.1`, or `1`.
The benchmark truncates its fixture tables and must never target a real database.
It performs no live provider calls. It runs ordinary VACUUM on its disposable
relation before reporting physical allocation; it preserves every fixture history
row. Reproduction outputs are recorded with the PR's fixture evidence.

After merge, in Render deploy latest exter-test-drive to **exter-ai first**
(Manual Deploy > Deploy latest commit), wait for its startup migration and healthy
reader, then deploy **exter-worker**, followed by **exter-scheduler**. Keep existing
disks, secrets, flags, plans and budgets; no new environment variables or resources
are required. Old writers can still insert full payloads during rollout. Once
sparse payloads have been written, keep a hydration-compatible web reader when
rolling back; do not restore an older reader that assumes every raw_payload is
non-null. No live-account gate is closed by these fixture checks.

## Backups and restore

The web process makes online SQLite and custom-format PostgreSQL backups at
startup and checks hourly for the next UTC day when `EXTER_BACKUPS_ENABLED=true`.
It retains seven days on the mounted disk. PostgreSQL dumps are atomically renamed
only after pg_dump succeeds; credentials are passed through libpq's environment,
never as command arguments. Logs contain only success/failure summaries. Runtime
images include PostgreSQL 17 tools and ffprobe. Monitor failures: a sleeping,
stopped or unhealthy web process cannot guarantee daily backups.

Disk-local backups protect against logical mistakes, not loss of the entire disk.
Enable/verify Render's managed PostgreSQL backups/PITR for the selected paid plan
and verify persistent disk snapshots in Render. Add an off-host backup policy
before storing customer-level data. This requires the owner to verify the host
settings; committing a blueprint does not establish that backups are active.
Media is covered by a separate persistent-disk snapshot, not the database dump.

Restore into a **new**, empty database first:

1. Stop collection and video work. Preserve current files and take a fresh backup.
2. Select a dated `.dump` and `.sqlite` backup and the matching media snapshot.
3. In a secure shell with the replacement database connection already injected,
   configure libpq variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`,
   `PGDATABASE` and TLS settings) through secure environment settings or an operator
   service file, then run `pg_restore --no-owner --exit-on-error --dbname=""
   /path/to/backup.dump`. `PGDATABASE` must be the database name, not a URL.
   Never put a connection string or password in command arguments or enable shell tracing.
4. Open the restored SQLite backup separately; verify workspace/ad counts and
   reports, then replace `/var/data/exter.db` while the app is stopped. Do not copy
   a live SQLite file without its WAL; use the online backup instead.
5. Verify pgvector exists, observation counts and run cursors match, and sample
   media hashes resolve. Update DATABASE_URL to the restored database and restart
   web, worker and scheduler. Verify authenticated pages and APIs.
6. Keep the pre-restore copies until the restored workflow passes its checks.

Local restore validation is recorded in `research/IMPLEMENTATION-REVIEW.md`.
A local restore is not evidence of a restore from Render's own managed backups.

## Logs and validation

Use each Render service's Logs view. Web reports only credential presence,
startup port and sanitised backup summaries. Worker errors are stored as safe,
controlled messages in collection runs. Do not enable request-header, raw provider
response or connection-string logging. HTTP access logs must omit Authorization.

Run `npm test`, `npm run build`, `npm run secrets:check` and, against a dedicated
disposable PostgreSQL/pgvector database, `TEST_DATABASE_URL=... npm run test:infrastructure`.
The integration test truncates its test tables: never point it at production.
Neither CI nor fixture tests prove Meta approval, Gemini model availability or live
accuracy. Live reports must record real results and costs after secure credentials,
budgets, media, and labels are available.

## K03 scene extraction worker

Normal deployments require no configuration changes. Scene extraction remains
opt-in and never runs on the web service. The full labels pipeline stays disabled.
After the K02 live transfer check, build the optional `Dockerfile.worker` for the
existing worker and measure its peak memory before enabling scene work. This image
has pinned PySceneDetect/OpenCV dependencies; the ordinary web image is unchanged.
Set EXTER_KERNEL_SCENES_PATH to a separate worker cache directory and
EXTER_KERNEL_SCENES_ENABLED=true only on that worker. Existing staging settings
are also required. POST /api/kernel/jobs accepts stage="scenes" for retained videos;
its result is scenes-ready, not a completed analysis. Other requests still stage
media only. No inference or provider budget is reserved by either operation.

Feature cache entries expire after seven days; exact scope/hash/tool versions
control reuse. A root lock serialises extraction and crash cleanup. Feature output
is bounded to 128MiB per video and the feature cache to 2GiB, with 256MiB disk
headroom. Source downloads remain in the separate K02 cache; provision headroom
for both caches and validate overall retention on Render before production use.
Each process has a ten-minute watchdog; ffmpeg commands use one thread and a
three-minute timeout. Videos are limited to ten minutes and 250MiB. Up to eight
frames carry source times; missing audio stays absent. Near-duplicate media never
reuses an exact-match result. No model weights are downloaded by this stage.

## K04 offline audio adapters (validation pending)

No Render changes are required for this release. Keep EXTER_KERNEL_AUDIO_ENABLED
unset or false. The audio stage is not model-quality or capacity verified.
To prepare a later trial, the optional worker image can include audio libraries
with build argument EXTER_BUILD_AUDIO=true. Install a reviewed offline model pack
following worker/AUDIO-MODELS.md, then set EXTER_KERNEL_AUDIO_MODELS_PATH on that
worker. Do not add model dependencies or weights to the web service. Enable
EXTER_KERNEL_AUDIO_ENABLED only after the actual model and peak-memory checks.
POST /api/kernel/jobs accepts stage="audio" for retained videos, but queues it
without dispatch while the worker flag is disabled. It runs cached scene/audio
preparation and then local models; it never calls Gemini. Full timed audio
features are stored with the worker scene cache, and the job returns a summary.

## K05 visual evidence (validation pending)

Normal deployment requires no settings changes. Keep EXTER_KERNEL_VISUAL_ENABLED
unset or false. The optional worker image can include visual libraries with build
argument EXTER_BUILD_VISUAL=true; it installs headless OpenCV, not GUI libraries.
The pinned RapidOCR package contains OCR assets, but production adapters use only
the reviewed local pack described in worker/VISUAL-MODELS.md. No models download
at worker startup or from a web request. Set EXTER_KERNEL_VISUAL_MODELS_PATH only
on a capacity-verified worker with that pack installed, then enable the flag.

POST /api/kernel/jobs accepts stage="visual" for retained videos, images and
individual carousel slides. Videos reuse the verified scene samples; stills use
one untimed frame. The result is visual-ready with a small summary. Full timed
OCR and generic presence evidence remains in the worker cache. No Gemini call or
provider budget reservation occurs. Real OCR synthetic-text smoke passed; actual
face/product models, labelled-set accuracy and Render capacity remain unverified.

## Optional Meta ad media

This is media/format enrichment only. Official Meta API reach, delivery dates,
copy, status and audience evidence remain authoritative. Fixtures are not live
verification. No paid actor was run during implementation.

The selected actor is [automation_craft/facebook-ads-library-scraper](https://apify.com/automation_craft/facebook-ads-library-scraper),
pinned to build **1.3.12** (published 3 Nov 2026). Its public build definition and
Store metadata were checked on 5 Nov: maintained that week, about 12,900 successful
runs in the preceding month, direct Page and archive-ID inputs, explicit GB/date
filters and an exact result cap. Those capabilities allow subsequent batches to
request missing IDs rather than buying the full watchlist repeatedly. Current
base event prices are **$0.0005 per returned ad** ($0.50/1,000), plus
**$0.00005 per start** at its default 256 MiB. All optional detail, landing-page,
Page-details and Page-match charges are explicitly disabled. The better-known
curious_coder actor was considered, but its public input contract did not promise
retrieval of exact missing ad IDs. Recheck the chosen actor's maintenance, contract
and prices before deliberately updating the pinned build.

Every new batch requests exact archive IDs already collected for a confirmed
watchlist Page, UK, all commercial ads and all activity statuses, over the rolling
12-month window. maxAds and maxAdsPerQuery remain at most 500, with the same
maximum charge ($0.25005 for 500). The actor's required deliveredBefore is capped
to today's date in America/Los_Angeles. The official Graph connector sends only
ad_delivery_date_min, never ad_delivery_date_max, including legacy saved runs.
The 03:00 Europe/London schedule is unchanged.

Never-requested IDs take priority over daily retries. Successful batches refill
all eligible watchlists, not only the just-completed brand. An idle worker also
refills the queue (at most once per minute), repairing a missed completion
acknowledgement or restart without waiting for the next daily schedule. Brands
with paused/uncertain runs remain blocked by their existing guards. Actual
submitted IDs are recorded just before paid dispatch; queued target arrays are
not requests. A legacy Page search cannot prove that every target was requested.
Direct IDs come exclusively from that confirmed Page's official UK observations;
every output must match both archive and Page ID before any file is saved.
Unknown, wrong-Page, duplicate and unusable returned items still count against
the reservation. Existing gallery media is excluded from paid requests.
Missing/unsupported/expired assets are attempted at most once per 24 hours.

Data sources > Ad Library media shows distinct official ads per brand, images or
posters, full videos, requested, returned, matched and still missing. Missing
reasons partition ads without an image/poster: not requested, not returned,
expired, unsupported, wrong Page, budget, disk limit or failed download. Coverage
unions historical retained assets. Old Page searches are labelled incomplete:
only confirmed matched records establish their known requests and returns.
Run Details show the exact safe input (Page, GB, window, activity status and
caps), local counts, the actor's INPUT archive-ID count, and recognised numeric
run-summary requested/delivered/query counts and stop reasons. Unknown counts
stay "Not recorded". Legacy runs still show their saved Page-search cap and
window, clearly distinguished from recorded actor input. Summary/status rows
are not mistaken for matched ads. No
provider payload, media URL, console URL or token is stored with these counts.

The small-batch diagnosis is from code and public actor documentation, not access
to production logs: initial Page searches used a cap derived from the then-known
corpus, and continuation depended on a post-completion enqueue. The new exact-ID
inputs, durable request outcomes and idle refill remove those weaknesses. Future
Details distinguish a provider that returns only 20/4 ads from a locally small
request. Actor coverage itself still needs an owner-observed live run.

### Budget accounting

Every paid start first acquires the existing data_providers budget guard's maximum
hold. The existing 90% threshold and monthly budget are unchanged. Configure
**EXTER_AD_MEDIA_GBP_PER_USD** on the web service to an explicitly verified,
conservative upper GBP-per-USD rate including exchange/payment fees. There is no
invented/default exchange rate. The hold is the actor's maximum USD charge times
this ceiling, rounded up to six decimal places. The same USD maximum is sent as
Apify's maxTotalChargeUsd; maxAds is the separate actor result cap and automatic
provider restart is disabled. The final GBP ledger figure remains Estimated.

Data sources > Budgets and schedule shows results, ads retained, cost per run and
whether that cost is a maximum hold or a settled estimate. Settlement requires
recognised final numeric event counts/prices and retains at least the charge for
every consumed result plus the start. Unknown billing, optional charges, repricing
or unsupported over-cap output keeps the full hold. Ambiguous starts remain
Uncertain and cannot automatically start twice, including after a service restart.
Never clear a hold just because a file failed to download. No token, returned media
URL, provider error message or console URL enters run metadata or logs.

### Files and disk ownership

The existing web service owns /var/data/media; workers cannot read that disk. The
worker claims durable Postgres checkpoints and calls one narrowly authenticated
web media step at its fixed HTTPS origin. A dedicated service token grants this
operation only, not general app access. The web step validates the live lease,
real workspace, watchlist Page/revision and enable switch. A Postgres advisory
lock serialises media writes/transcodes across service processes.

Returned links are consumed immediately, never hotlinked or stored in Postgres.
Existing bounded raster/video downloaders enforce public HTTPS/CDN hosts, DNS and
redirect checks, MIME, magic bytes, decoded dimensions/duration and byte limits.
Images/posters: PNG, JPEG or WebP, at most 8 MiB and 40 million pixels each. Video
inputs: MP4, WebM or MOV, at most 128 MiB and ten minutes, downloaded to temporary
space only. Full video is retained only when official evidence shows 30+ running
days, top-20 published reach within its brand, or launch within the last seven days.
UK reach is used for ranking, falling back to EU reach; unknown reach never becomes
zero. Portrait and landscape output fit 720 x 1280 or 1280 x 720 respectively,
without upscaling, H.264/yuv420p with AAC when audio exists. Local ffmpeg uses two
threads, a 90-second encode deadline, stripped metadata and verified output duration.
A missing/expired poster can be generated from a retained priority video.
An unsupported/slow file remains missing without erasing previous media.

Files are immutable content-addressed objects under the existing media root's
public-ad-files directory, shared by identical files across ads in a workspace.
Only complete verified files are referenced. Temporary inputs are cleaned up;
existing media, paid analyses, observations and prior file references are never
deleted. A partial later result cannot hide an earlier retained image/poster.
Cards and Creative detail use authenticated local file routes; a poster can be
shown without a full video, and missing media keeps an ad-copy preview tile.

Data sources measures the actual media volume's used and available bytes. This
includes other files on that volume. Videos stop before 80% usage, with an extra
128 MiB preflight allowance and another check immediately before retention.
Missing disk measurements stop video downloads. Raster retention keeps an 8 MiB
headroom check. Other features retain their existing storage rules. Capacity is
unique image/poster bytes + unique eligible 720p video bytes + metadata, alongside
existing files; never assume every public ad needs a full original video.

### Render setup and rollout

1. Merge the prerequisite recovery and public-signal PRs, then this media PR into
   exter-test-drive. Render > exter-ai > Manual Deploy > Deploy latest commit.
   Wait for automatic Postgres migrations and a healthy authenticated app. Then
   deploy exter-worker and exter-scheduler. Preserve the owner's current enable flags on all three services. Do not reset
   them or raise the budget. Both switches currently remain owner-controlled.
2. In exter-ai > Environment, set APIFY_TOKEN as a Render secret and configure
   EXTER_AD_MEDIA_GBP_PER_USD. The token follows the existing creator provider
   pattern; never paste it into a database, shell log or Git file. Media actor
   access is unverified until a deliberately enabled run returns real results.
3. Generate a dedicated secret with at least 32 non-whitespace characters and put
   the same EXTER_AD_MEDIA_BROKER_TOKEN in exter-ai and exter-worker Environment.
   It must differ from admin, provider and kernel broker secrets. On exter-worker
   only, set EXTER_AD_MEDIA_BROKER_ORIGIN to exter-ai's public HTTPS origin with no
   path, query or credentials. The worker does not need APIFY_TOKEN; the scheduler
   needs neither token. Existing creator discovery still uses the web token.
4. Keep the current data provider budget; inspect available headroom in Data
   sources. When the owner chooses to start paid media collection, set
   EXTER_AD_MEDIA_ENABLED=true in **web, worker and scheduler**, save/redeploy,
   then use Data sources > Budgets and schedule > Collect missing media. Otherwise
   the next existing 03:00 UK schedule enqueues it. Official collection's switch,
   fields, pacing and schedule are unchanged. Owned sync and kernel flags stay off.
5. Check run costs, saved-file playback and disk headroom. Collect missing media
   explicitly resumes safe paused checkpoints after configuration/budget fixes.
   An Uncertain start needs operator reconciliation against Apify's run list:
   verify the exact actor/input/time and associate its confirmed run/dataset IDs
   with the existing held Postgres run before changing it back to running. Never
   issue a fresh paid start or release its reserve without evidence that no run
   was charged. This manual recovery is intentionally not an automatic retry.

Turning the flag off stops new local steps and starts; an already started remote
actor can finish within its reserved USD cap. Saved media and its read routes
remain available with the flag off. Schema additions are additive. A rollback can
leave the new tables/files in place; never remove retained files to roll back.

Fixtures: npm test covers strict source/format projection, bounded fetch failures,
priority rules, real local 720p encoding/deduplication, disk limits, token isolation
and sample/default-off guards. Against a dedicated disposable Postgres database:
`npx tsx --test --test-concurrency=1 tests/ad-media.integration.ts` with
TEST_DATABASE_URL set securely. It owns isolated schemas. No real provider calls
are permitted in tests.

### Pacific-safe collection diagnostics (6 Nov 2026)

Deploy exter-ai first and wait for additive Postgres migrations and health. Then
deploy exter-worker and exter-scheduler from the same commit. Keep the existing
Graph/media enable switches, per-run USD cap, monthly budget, actor build/prices
and 03:00 UK schedule. No rows or files are removed. Old readers can ignore new
columns; never delete request history when rolling back.

After deployment, Data sources or Edit watchlist > Retry collection resumes a
failed Graph run from its saved cursor through the existing guards. Meta's two
user-facing error fields, error_user_title and error_user_msg, are now sanitised
before storage: tokens/credential patterns and URLs are removed, controls are
stripped and each field is limited to 300 Unicode characters. They are displayed
as plain text alongside numeric codes. Generic provider messages, traces and
paging URLs remain excluded. Earlier failures cannot recover text never stored.

Use Collect missing media to resume safely paused media runs after correcting
configuration or budget. Uncertain starts still require charge reconciliation;
never create a second paid run just to replace an unknown start. Idle refill then
progresses every enabled Page watchlist automatically within the existing budget.
Fixtures include 1,200 official ads in 500/500/200-ID batches, a second brand,
partial 20-ad responses, restarts and GMT/BST boundary times. No live provider
calls were made; fixtures are not live verification.

### Collection status reader rollout (8 Nov 2026)

After merging the status fix into exter-test-drive, deploy exter-ai with
Manual Deploy > Deploy latest commit and wait for health. This repair changes
read-only status/UI code and needs no schema migration or worker retry-policy
change. Ensure exter-worker already includes PR #20's merged date fix if it has
not been deployed since 6 November; leave exter-scheduler and all enabled flags,
budgets and schedules unchanged. An old 6 November error under Failure history
is not proof of a new rejection. Review current status and progress before
manually retrying; queued/running work is already active.

### Workspace navigation and large tables (9 Nov 2026)

Research pages request `window=research` on the existing creative read endpoint.
It resolves the existing seven-day research window before reading owned cohorts,
so one response replaces the former two full-library responses. Explicit dates,
cohort separation and the default thirty-day API behaviour are preserved.

The browser shares pending reads and reuses library results for 30 seconds and
context/health results for 20 seconds. Keys include the URL, reporting dates and
sample mode. Retention is bounded to two unused library results and 24 context
results; active consumers retain their own results. Nothing is persisted in browser
storage or a new server cache. Leaving the last consumer cancels a pending read,
unless the next screen immediately takes it over. Failed reads are retryable.
Successful API writes and manual page refreshes invalidate these results.
Existing live-run status polling remains fresh and does not reload the full library.

Internal workspace links keep the app running and preserve browser history,
filters and sample scope. Action screens request only their relevant extra data.
Shared tables calculate alignment once per column and render 50 rows per page;
sorting, column availability and totals still use every matching row. Pagination
never discards ads or changes metric calculations. Small tables keep their layout.

The creative endpoint negotiates streaming gzip using Node's existing zlib at
the fastest compression level, with `Vary: Accept-Encoding`. Socket backpressure,
disconnect cleanup and the one-at-a-time library gate still apply. Clients asking
for identity encoding receive the same uncompressed JSON. No new dependency,
schema, provider call, Render setting, heap increase or worker change is required.

Fixture-only comparison against 0ee47f6: 7,800 fictional ads, 600 ms library delay
and 150 ms context delay. The recorded navigation flow drops from 14 full-library
requests to two, and four document loads to one. Winners drops from 24.6 seconds
to about 0.3 seconds. Cold Home drops from 3.25 seconds to about 1.8 seconds.
Some already fast transitions vary by a few hundred milliseconds; these local
measurements are not production timing guarantees. The identical fixture library
is 10,021,710 bytes as JSON and 185,369 bytes with gzip level 1. Browser timings use
uncompressed intercepted fixture responses, so they exclude the gzip benefit.
See `output/playwright/workspace-loading/` and the execution plan for raw results.

After merging into exter-test-drive: Render > exter-ai > Manual Deploy > Deploy
latest commit. Wait for `/health` to pass, then hard-refresh one browser tab to
load the new bundle. Check Home, Winners, a filtered Creatives link, Creative
detail and browser Back. Confirm the library request has `Content-Encoding: gzip`
and that recent navigation reuses it. Leave worker/scheduler, switches, secrets,
budgets and stored collection checkpoints unchanged. Roll back the web deploy if
needed; no migration or data recovery is involved. Live timing and heap recovery
still need observation after deployment.

### Web heap exhaustion and large-library reads (8 Nov 2026)

The owner reported `FATAL ERROR: Reached heap limit Allocation failed -
JavaScript heap out of memory` from exter-ai instance 6k9vd at 20:49 GMT. This
confirms a Node heap abort, not its exact allocation frame. Private Render logs
were not accessible from the development environment. A provider-disabled
7,800-ad fixture reproduced the same abort on the original aa7330f reader.

Public library reads now project pg row events directly into the creative list,
without retaining a second array of raw payloads. The same latest-observation
SELECT, workspace/revision checks, raw-payload references and 100,000-row bound
remain. Saved media history is grouped as rows arrive, preserving older posters
and files. Identity maps replace repeated full-list scans. An empty owned-account
result no longer clones every public creative. No database row or file changes.

The response keeps the same JSON shape and all its ads. It uses chunked HTTP
encoding, row by row, with socket backpressure instead of building one large JSON
string. Private no-store headers and authentication remain. Full-library builds
are limited to one active response per web process, with up to eight waiting
requests and a 30-second queue deadline. Queue overflow/expiry returns an explicit
503 busy response with Retry-After: 2, never an empty successful library. Closed
waiting requests are removed. Health, source-status and media routes do not use
this gate. A slow client can delay another full-library response; it cannot queue
unbounded copies of the dataset.

A clean original checkout and the repaired checkout were compared in production
mode with identical fixtures and a **192 MiB local test heap**. The original
aborted before returning a library. The repair returned three overlapping
responses, each with 7,800 ads and identical 11,326,079-byte JSON bodies. The
fixture includes a 24 KB stored-only raw field per ad to stress raw buffering;
its payload distribution is synthetic, not a production measurement. One final
run sampled a 160.8 MiB heap peak, 68.4 MiB heap at completion and 301.1 MiB RSS.
These figures vary by runtime and data. The full projected list still grows with
ad/analysis count; this repair bounds transient raw/history/encoding copies and
concurrent builds, without silently truncating records.

The heap flag belongs only to the regression fixture. **Do not set it in Render**
or raise the existing heap limit or plan for this patch. After merge into
exter-test-drive, use **exter-ai > Manual Deploy > Deploy latest commit** and wait
for health. Verify the authenticated /api/health route, the library ad count and
Render's memory graph while opening Home, Creatives and Creative detail. Leave
worker/scheduler checkpoints, flags, provider budgets, Gemini settings and the
03:00 schedule unchanged. No migration or fresh collection is needed. A code
rollback retains every observation, file and paid analysis.

Reproduction: `node --max-old-space-size=192 --import tsx
tests/fixtures/library-memory-server.ts` in production mode with fixture-only
admin settings and FIXTURE_REQUESTS=3. The fixture blocks provider fetches and
uses synthetic database responses. `npm test` includes this regression. Real pg
streaming and retained-history checks use tests/library-read.integration.ts with
a dedicated disposable TEST_DATABASE_URL. Fixtures are not live verification.


### Complete previews and product-category batches (9 Nov 2026)

Deploy this change after the large-library memory/navigation repairs. It does not
change `render.yaml`, enable flags, budgets, the 03:00 UK collection schedule,
official reach/dates or existing video/kernel models. Do not reset the owner's
switches or raise any cap because more provider credit is available.

1. Merge the PR into **exter-test-drive**. In Render, open **exter-ai > Manual
   Deploy > Deploy latest commit**. Wait for its automatic additive Postgres
   migration and healthy app before deploying the other services. No rows or
   media files are deleted. The new preview-day/category tables are additive.
2. On **exter-ai > Environment**, keep the existing `APIFY_TOKEN`,
   `EXTER_AD_MEDIA_GBP_PER_USD`, `GEMINI_API_KEY` and positive finite
   `GEMINI_REQUEST_RESERVE_GBP` secret/configuration values. The GBP/USD ceiling
   must be positive and at most 10. The web service owns media files and paid
   provider transport; do not copy provider keys to the scheduler or worker.
3. Deploy **exter-worker**, then **exter-scheduler**, from the same commit. Keep
   the shared media broker secret on web/worker, fixed public HTTPS broker origin
   on worker, and matching owner-selected `EXTER_AD_MEDIA_ENABLED` values across
   all three. Existing owned-sync and kernel gates retain their current status.
4. Check **Data sources > Ad Library media** and **Category tagging**, then edit
   **Brand research > Primary categories**. Existing missing ads refill in batches
   of at most 500 under the same per-run provider ceiling. New collection runs
   hand their ads to the queue; daily retries are limited by UK calendar day.
   Creatives shows observed public image/video coverage. Unknown media/category
   tags remain outside comparisons until enrichment finishes.
5. Verify a real preview, full-video playback, run costs and a same-format sample.
   Fixture results below are **not live verification**. A missing provider preview
   remains a copy tile with its original ad link. Seven distinct failed retry
   days with a reason permit the final “No preview from Meta” label; queued days,
   missing keys and budget pauses do not advance that counter.

The existing pinned media actor and charge guard are unchanged. Catalogue product
images and nested snapshots are accepted as media only; actor reach/dates/copy do
not replace the official API. Video-only results can yield a bounded JPEG poster
without retaining the full video. Preview gaps precede optional video upgrades;
priority full videos precede other videos, newest first. All full videos remain
720p H.264, content-addressed, and fail closed at the existing 80% disk guard.
Legacy posters are recorded separately from known full videos so they can upgrade.

Product tagging uses `gemini-2.5-flash-lite:batchGenerateContent`, a genuine
asynchronous inline batch of at most 500 text-only requests. On 9 Nov 2026 the
[official pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite)
lists batch input at USD 0.05 and output at USD 0.20 per million tokens, lower than
the other Flash-Lite model. See [batch API](https://ai.google.dev/gemini-api/docs/batch-api)
and [model lifecycle](https://ai.google.dev/gemini-api/docs/deprecations). There is
no synchronous or more expensive fallback, and no change to existing analysis
models. Batch completion can take up to 24 hours; several bounded batches can be
pending at once. Untagged, unchanged ads are not submitted again after a valid
unknown result; changed text gets a new source hash and retains the prior label
history. Reach/date restatements alone do not reclassify an ad.

Before each paid start, reserve the greater of the existing request minimum and
a conservative token-byte/output bound using the configured currency ceiling.
The inference budget guard applies independently of the media-provider guard.
Hold the reserve when usage/model provenance is missing or settlement would exceed
it. Confirmed HTTP rejections release an uncharged hold. Interrupted or ambiguous
starts become **Needs review** and cannot start again automatically: reconcile the
Google batch name and cost with the existing held row before resuming. Transient
poll failures reuse the same operation; failed/partial outputs can retry missing
labels on a later UK day. Never store tokens, provider URLs or provider error text.

Storage planning, additional to existing media/observation storage: 1,000 unchanged
ads normally need two category-batch metadata rows and 1,000 compact category rows,
roughly 1–3 MB including indexes (not media). If all 1,000 ads lack previews for an
entire 30-day month, 30,000 compact failed-day rows at a planning allowance of
0.5–1 KB each use about 15–30 MB including indexes. Successful previews stop adding
failed-day rows. Actual copy lengths, changed classifications, indexes and database
page allocation vary; use Data sources health measurements for real growth.
No retention cleanup or deletion is introduced.

Local fixture validation uses `tests/public-comparisons.test.ts`,
`tests/public-category-api.test.ts`, `tests/public-media.integration.ts` and
`tests/ui_public_media_browser.py`, alongside the existing media/memory tests.
The integration runner requires a dedicated disposable `TEST_DATABASE_URL` and
owns isolated schemas. All providers/files are substituted; browser external
requests are blocked. No live or paid test calls are permitted.
## Accuracy framework rollout

After merging the accuracy PR into `exter-test-drive`, open Render > `exter-ai`
> Manual Deploy > Deploy latest commit. Wait for Live and a healthy `/api/health`.
No Blueprint sync, new secret, switch change or Postgres migration is needed.
The web adds its SQLite measurement tables automatically on its existing disk;
keep that disk and its backups. Worker and scheduler do not need a manual deploy
for this feature and never read the web disk. Do not change provider budgets or
existing collection/media switches for accuracy checks.

Open Settings > Accuracy and choose Check saved data. Check the actual measured
counts, nulls and dates. Owned results need previously synced account days; no
sync starts here. Models remain unvalidated until an audited real outcome run
passes every gate. Fixtures are not live verification. See
[accuracy operations](ACCURACY.md) for offline evaluation, analysed draft files,
scoped threshold overrides and immutable recommendation results.

## Database startup deadlines and migration receipts

A build can succeed while the process never binds its port. The 10 Nov 2026 log
for commit 6db19f5 ended after credential-presence messages, before the listener.
The old database connection, migration lock and schema queries had no deadline.
Those logs alone cannot identify which wait blocked, or prove a live database
lock. Render's later SIGTERM was cleanup after the deployment timeout.

Startup now logs trusted phase names: read_schema, connect, begin, check_receipt,
advisory_lock, public_schema, kernel_schema, owned_schema, record_receipt and
commit. Local database, route construction, recovery and listening phases follow.
Only controlled failure codes and five-character SQLSTATE codes are logged;
connection strings, credentials, SQL and database message text stay out of logs.

- Connection/pool acquisition has a 10-second timeout. Startup tries an unavailable
  connection at most twice, normally failing in roughly 21 seconds.
- Database lock waits have a five-second limit and individual SQL statements a
  60-second limit. The entire startup migration/retry sequence has a 90-second
  deadline. Transient lock/deadlock failures retry only within that deadline.
- Failed migrations discard their own connection, rolling back its transaction
  and cancelling outstanding work. They do not terminate other database sessions.
- Successful migrations record the SHA-256 of the three schema files in the
  additive exter_schema_migrations table, inside the same transaction. An unchanged
  web/worker/scheduler startup reads its receipt and skips repeated ALTER/index
  work. Concurrent migrators recheck after obtaining the existing advisory lock.
- Explicit npm run db:migrate still replays the SQL, including safe historical
  data repairs. It records its receipt only after successful commit. Receipts
  and original application records are preserved.

After merging this repair into exter-test-drive, use Render > exter-ai > Manual
Deploy > Deploy latest commit. Watch for Database initialisation complete, then
Exter AI available on port. Wait for Live and check /api/health with the existing
Basic Auth login. Then deploy the same revision on exter-worker and exter-scheduler. Keep the
scheduler's normal 03:00 UK schedule; a manual job run is not needed for rollout. No new environment settings,
port, plan, provider switch, budget or health-check configuration is needed.
Keep the current persistent disk and PostgreSQL database.

If it still fails, use its controlled phase/code: database_unavailable at connect
means check database availability and the saved connection configuration;
migration_lock_timeout identifies database contention; migration_statement_timeout
identifies an overlong schema statement. SQLSTATE 42501 means permissions.
Inspect the database's active transactions/locks before any manual intervention;
never delete records or indiscriminately terminate sessions. A current unauthenticated
401 confirms the web listener/auth gate responds, not that authenticated data
checks passed. Do not increase port-scan timeouts to hide an unfinished migration.

Fixture evidence: the actual production entrypoint with a deliberately stalled
local database handshake exits with a controlled error after two attempts. Local
PostgreSQL fixtures verify cache hits under held relation/advisory locks, failed
DDL rollback, transient lock recovery, preserved ads/budgets and explicit repair
replay. Fixtures are not a diagnosis or verification of the live database.

## UK Instagram creator research

Merge the creator skill/brief PR before the creator feature PR. This adds isolated
Postgres creator tables; existing ad history and collection schedules are unchanged.
Run `npm run db:migrate` once, then deploy exter-ai, exter-worker and exter-scheduler
from exter-test-drive. No new service, dependency, model or Render plan is needed.
The web service quotes and queues; workers perform bounded lookups. The scheduler
queues saved creators whose calendar-month refresh is due. No provider work runs
on web startup or a page read. Creator thumbnails are bounded small PNGs in
Postgres, so workers never need the web service disk.

Configure these **Render secrets/settings**, never .env committed to Git:

| Variable | Services | Purpose |
| --- | --- | --- |
| APIFY_TOKEN | exter-ai, exter-worker | Existing server-side client. Do not expose it to the browser. |
| APIFY_INSTAGRAM_ACTOR_ID | exter-ai, exter-worker | `apify/instagram-scraper`, the maintained actor whose details/posts/mentions/search schema is supported. |
| APIFY_REQUEST_RESERVE_GBP | exter-ai, exter-worker | Existing positive conservative per-batch maximum. Review current actor prices before setting; no limit was raised by this PR. |
| EXTER_AD_MEDIA_GBP_PER_USD | exter-ai, exter-worker | Existing conversion used to turn the GBP reservation into a provider USD ceiling; existing fallback 0.8. |
| EXTER_INSTAGRAM_ACCOUNT_ID | all three | Numeric ID of Exter's own linked Instagram professional account, not a username or Page ID. |
| EXTER_INSTAGRAM_ACCESS_TOKEN | all three | Dedicated Facebook Login user token with the approved professional-account permissions. Store only in Render secrets. |
| META_API_VERSION | exter-ai, exter-worker | Existing optional Graph version override; v26.0 by default. |

Official Business Discovery setup:
1. Use an Instagram Business account linked to a Facebook Page you manage.
2. Add the Instagram API with Facebook Login to the app. Grant the user access
   to that Page and professional account. Locate its `instagram_business_account.id`
   through the Page. Business Discovery uses this account as the querying account.
3. Request `instagram_basic`, `instagram_manage_insights` and
   `pages_read_engagement`. `pages_show_list` is needed when locating the Page.
   Complete App Review/Advanced Access and business verification where required
   for accounts outside the app's assigned roles. Confirm scopes and supported
   fields for the app's current API version in the official documentation.
4. Generate and renew a suitable long-lived user token through the approved app
   flow, then set the two EXTER_INSTAGRAM values on Render. An ads_archive token
   does not establish these permissions. No target creator credentials are used.
5. Make a separate authorised smoke check against a known public professional
   account before client rollout. Unsupported personal/private accounts and
   hidden counts remain Unverified. Fixtures did not verify live app access.

The existing client now has a separate research operation with bounded dataset
pages, <=199 projected records per actor run, 20-profile enrichment batches,
`maxItems`, `maxTotalChargeUsd`, a 120-second actor timeout and no automatic paid
restart. The estimate reserves all planned source and possible enrichment batches
at the configured maximum. Each batch rechecks the existing 90% data-provider
budget gate. Unknown bills keep their full hold. Currency conversion and provider
pricing are operational assumptions, not an invoice. Changing provider settings
invalidates a queued quote. A crash after paid dispatch stops that run; reconcile
its charge before requesting another estimate. Raw result datasets are deleted
after projection where accessible; configure short provider retention too.

Official refreshes use the shared Graph pacing gate and have no paid scraping
step. The scheduler needs the Instagram account configuration to enqueue them;
only the worker sends requests. Failures preserve prior successful counts and
check times, and show the current verification failure. Unshortlisted discoveries
expire after 90 days. Saved profiles require a continuing-purpose review every
90 days. Delete creator also removes previews and validation and suppresses
recollection by a workspace-scoped handle hash. The hash is still personal data.

Privacy before client use: record the UK GDPR purpose/lawful basis and any
legitimate-interests assessment, provide the applicable Article 14 notice, check
processor/transfer terms, and provide access, objection, deletion and human-review
routes. No follower lists, personal emails, phone numbers or home addresses are
kept. Only explicitly declared public business email is exported. No outreach is
implemented; public contact details do not establish PECR consent. Profile/post
previews do not grant content reuse rights.

Fill `research/creator-briefs/test-set.csv` with independent yes/no judgements,
then use Settings > Accuracy > Score creator test set. Individual-creator, good-fit and UK
precision each need 85%, at least 20 predicted positives each and complete label
matching for the current brief/rule version. Any refreshed or changed profile
invalidates that result. Empty labels, fixtures and sample workspaces cannot open
a client gate. Research CSVs remain labelled internal and are not client reports.

Documentation inspected 10 November 2026:
- https://apify.com/apify/instagram-scraper/input-schema
- https://docs.apify.com/api/v2/actors-runs-post
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery/

The official documentation endpoint rate-limited this review. Permission/setup
instructions above follow the Facebook Login Business Discovery contract; a live
permission check remains required. No paid actor or official account call was made.

Creator queue/API integration is part of `npm run test:infrastructure`. It creates
and drops only its own random schema in the dedicated TEST_DATABASE_URL database;
all provider, official account and image calls in it use fixtures.

### Strict creator screening rollout

After merging into exter-test-drive, use Render Manual Deploy > Deploy latest
commit on exter-ai first. Its normal startup applies the additive infrastructure
schema before serving requests. Once it is Live, deploy the same commit to
exter-worker and exter-scheduler. The schema adds only creator_discovery_rejected
and its time index. If an explicit migration recheck is needed, run
`npm run db:migrate` in exter-ai Shell after the new commit is Live. No new
secrets, switches, models or budget settings are needed.

The first creator read rechecks existing full profiles in bounded batches under
the workspace lock, without calling a provider. Old-rule jobs are cancelled and
old accuracy results are invalidated. Paid profile history stays in place.
New rejected candidates keep minimal decision diagnostics, not raw posts/bios.
They include official follower checkpoints for the next growth check, without
replacing older profile history. These expire after 90 days; deleting a creator
also removes its diagnostics. A newer rejection cannot be restored to Results
from an older retained profile; it requires a fresh complete check.

Results, saving, CSV exports and segments require every brief rule passed.
Unknown inputs stay in Needs review. New creators without follower history or
comment samples will therefore remain there until checks are available. Refresh
keeps the existing official-check schedule and budget; no automatic paid retry
was added. No fixture or empty label set establishes client readiness.

The label header is now
`handle,good_fit,is_uk,is_individual,account_type,notes`. Include independently
reviewed business and repost negatives with `good_fit=no,is_individual=no`.
All three precision checks need 85%, twenty predicted positives, complete label
matching and both negative groups. The repository file stays header-only for the
owner to label; fixture handles must not be copied into it as real verification.

### Creator run duration, partial results and billing recovery

Instagram creator runs use the existing actor with `timeout=900` and unchanged
result/charge caps. Status polling starts at five seconds, moves to ten seconds
after one minute and fifteen seconds after two minutes. A polling attempt waits
at most twenty minutes. Safe status/dataset GETs retry temporary 429, 5xx and
network failures five times with exponential backoff. Paid starts are never
retried automatically. Failed checks never send a provider abort request.

The worker saves the actor/run ID, dataset ID and budget reservation for each
search step in creator_provider_runs, renews its lease and resumes that same
paid run after a restart. A pending check keeps its hold. Final failed, timed-out
or aborted actors still provide any partial dataset; profiles are screened by
the same strict rules and the next search step can continue. Dataset deletion
happens only after projection and the step update are committed. Unknown reads
keep the dataset for a later attempt; provider retention limits still apply.

Authenticated final `usageTotalUsd` is the actual provider charge. GBP uses the
exchange rate frozen at dispatch, rounded to six decimal places. Settlement
updates the existing budget row under its normal lock, preserving the original
reserve. A genuine zero is valid; missing usage is not zero. Unknown or running
charges keep their holds. A higher confirmed charge is recorded truthfully and
the existing budget guard blocks later spend; limits are never raised.

Creators > Find creators > Search progress shows provider run links, live
record counts and per-run actual USD charge, converted GBP and remaining hold
in Details. Records may be posts or repeated creators; they are not a count of
qualified individual creators. Reconcile queues metadata reads in the worker;
it starts no actor and can run when paid discovery is budget-paused.

Earlier code did not retain run/reservation identities for discovery jobs.
Reconcile cannot infer their cost from a timestamp or treat a failed search as
free. For an earlier failed search, open Details, select its hold, enter the
Apify run ID and choose Confirm and reconcile. Exter verifies the configured
actor, saved input, start window and unique run-to-hold link before reading its
final usage. Unverified, missing or unrelated mappings retain their hold. Repeat
for each earlier run. No provider error text, credentials or paging URLs are saved.

After merge, deploy exter-ai from exter-test-drive; normal startup applies the
additive schema before serving. Once Live, deploy the same commit to exter-worker
and exter-scheduler. Existing APIFY_TOKEN and budget configuration stay unchanged;
the worker needs provider access for discovery and reconciliation. New searches
use the longer window automatically. Use Reconcile for earlier holds. Fixtures
are not live billing verification and this change does not refund provider fees.

Provider contract checked 10 November 2026:
https://docs.apify.com/api/client/js/reference/next/interface/Run
The documented authenticated usageTotalUsd represents the run's total real cost.

## Public media recovery (10 Nov 2026)

Deploy this revision to exter-ai, exter-worker and exter-scheduler; run
`npm run db:migrate` once. Schema additions preserve all existing records/files.
Keep existing switches, limits and model settings unchanged.

Data sources > Ad Library media > Ads without media shows each ad's reason,
archive ID and start date. Coverage checks actual files on the web disk, with
bounded concurrency and a short presence cache. File serving still hashes content.
Exact-ID batches omit date filters so older inactive ads remain eligible.
Transient downloads retry three times against the same result, without paid
restarts. Expired or unsupported files retain their daily retry reason.

Text-only tagging now runs in the worker independently of media downloads.
Configure existing GEMINI_API_KEY, GEMINI_REQUEST_RESERVE_GBP and
EXTER_AD_MEDIA_GBP_PER_USD on exter-worker and exter-ai. No new secret names,
model settings or budget limits. Data sources > Category tagging shows the cost
estimate and reserve before Tag ads now / Resume tagging. Stale quotes are rejected.
Unclear text stays untagged; this patch starts no visual analysis automatically.

Winners falls back to saved longest-running ads, labelled Not yet like-for-like,
with exact missing-category/format counts and coverage. Qualified comparisons
still need ten matching ads on at least one side. Reach and dates are unchanged.

The owner cancelled production verification of the three historical ads. After
deploy, check their brand/start dates in Ads without media and report the reasons.
Fixtures do not verify those ads or guarantee that archived previews still exist.

## Automatic brand onboarding (BO-01 to BO-07, 10 Nov 2026)

This change builds on PR #32. Merge that media/Winners fix before this PR; both
PRs target exter-test-drive. Nothing is deployed by these instructions alone.

1. Deploy the same commit to exter-ai and exter-worker after running
   `npm run db:migrate` once against the existing Postgres database. Then deploy
   exter-scheduler at that commit. The new onboarding/profile/vocabulary tables
   preserve observations, files, paid analyses and costs. Replacing the unique
   brand-watchlist index allows one watchlist per brand/Page. Each Page keeps its
   own cursor, failures, daily slot and media batches. No rows are deleted.
2. Keep existing budgets, model settings, Render plans and switches. The web
   service needs META_ACCESS_TOKEN, GEMINI_API_KEY, APIFY_TOKEN,
   GEMINI_REQUEST_RESERVE_GBP and EXTER_AD_MEDIA_GBP_PER_USD in secure settings.
   The worker needs the existing collection/media/tagging keys and the same GBP
   ceiling/reserve settings. Tokens stay only in Render secrets.
3. Web and worker need the same EXTER_AD_MEDIA_BROKER_TOKEN. Set the worker's
   EXTER_AD_MEDIA_BROKER_ORIGIN to the web service's HTTPS origin. These are the
   existing media broker settings; onboarding reuses that machine authentication
   without depending on the media switch. Workers never open the web SQLite
   database or media disk. The scheduler needs DATABASE_URL and its existing
   collection switches; monthly reviews also refill from the configured worker.
4. Existing EXTER_META_LIBRARY_ENABLED and EXTER_AD_MEDIA_ENABLED still govern
   official collection and media downloads respectively. They are not changed or
   enabled by onboarding. Disabled or budget-blocked stages appear paused.
5. Add a brand using only its name and public website. Brand research and Data
   sources show its checklist, counts, estimates, held amounts and known costs.
   Website and competitor understanding use the existing asynchronous
   gemini-2.5-flash-lite inline batch method. Competitor sites share one batch,
   rather than waiting for separate batches in sequence. Completion can take up
   to 24 hours. Known token usage settles the conservative GBP estimate; unknown
   charges and ambiguous starts keep their holds and cannot automatically restart.
6. Pages search may require additional Meta permissions. Its permission/schema
   refusal falls back to Ad Library domain evidence. Discovery uses UK active
   ads; brand identity search uses UK ALL ads. Every request, including Page
   pictures, shares the existing Meta pacing and provider-budget guard. Large
   discovery pages resume the same cursor at 50, 25, then 10 results after the
   initial 100. No token, provider paging URL or error-message body is stored.
7. Domain-backed high-confidence Pages are confirmed automatically. Ambiguous
   matches stay in Needs one click. Every relevant Page found gets a separate
   watchlist. A no-ad brand still gets competitor research and a no-UK-ads note.
   Searches are bounded: at most ten keyword searches, three pages each, eight
   suggested-brand lookups and 24 candidate websites. Counts mean ads found in
   those searches, not an exhaustive market total. Never pad a short list with
   weak matches, retailers or resellers without a relevant own-brand range.
8. Specific product categories become My categories and the shared tagging
   vocabulary. Manual category/keyword/Page choices win, including an empty
   category list. Vocabulary changes invalidate old tag matches without deleting
   them. Existing source facts and paid website analyses are preserved; replacing
   current website research archives its previous full record in web SQLite.
9. Remove or swap competitors from the checklist; removed domains remain
   suppressed. Manual Edit watchlist supports several Pages and overrides setup.
   Monthly reviews suggest new verified brands without silently replacing the
   chosen set. Missing previews retain daily retry reasons; unclear ad text stays
   untagged. A partial preview pass is shown as needing attention, not 100%.

Verification uses fictional websites, Graph/model/actor responses and isolated
local database schemas. It is not live verification of Meta permissions, a real
brand's competitor set, costs, match accuracy, previews or prediction gates.

### Continuous preview backfill and catalogue recovery (10 Nov 2026)

Build the updated Docker image; restarting an old image does not install its HEIC
support. The web image now includes `libheif-examples` and
`libheif-plugin-libde265`, alongside existing FFmpeg. No npm dependency, model,
Render plan, budget limit or live switch changes. JPEG/PNG previews remain accepted;
WebP/AVIF are decoded and resized to JPEG. HEIC uses bounded local HEIF decoding,
then the same JPEG preview path. Decoded images are limited to 40 million pixels,
source files to the existing 8 MiB limit, previews to 1600px, videos to 128 MiB.
HTML/SVG, private hosts, unapproved redirects and invalid containers remain blocked.
Official dates, reach and historical rows are unchanged.

1. Merge the preview-recovery PR into `exter-test-drive`.
2. Run `npm run db:migrate` against the shared collection database.
3. Rebuild and deploy the same revision to `exter-ai`, `exter-worker` and
   `exter-scheduler`. Keep the existing token, broker origin/secret, exchange-rate
   ceiling, switches and budgets. The worker still sends retention work to the
   disk-owning web service; it cannot read the web disk itself.
4. Existing undispatched plans are retained and reordered without a paid start.
   Never-requested ads proceed in consecutive batches of at most 500. Longest-
   running leaders and high UK reach precede newer ads. Initial batches continue
   automatically for every enabled watchlist Page, not just the first brand.
5. `Collect missing media` starts/resumes all enabled brands in the workspace;
   per-brand actions scope it to that brand. Watch requested/media counts and the
   estimated first-pass remaining cost. Estimates exclude unpredictable fallback
   lookups. Each paid start independently reserves within the existing provider
   budget and per-run cap. Disk checks precede paid starts; videos stop at 80%.
6. Recovery first re-reads recognised failed results from their existing paid
   dataset, without starting or charging another actor. Temporary media URLs
   remain in the provider's dataset, never in Exter's database or logs. Expired
   datasets and missing/expired/wrong-Page results get one exact-ID detail lookup,
   without dates and without a GB query filter. The saved official UK ad and its
   Page must still match. Unresolved failed ads retry daily; unknown paid starts
   retain their hold and never automatically restart. Safe read failures keep
   the same actor run. Optional full-video transcodes follow preview coverage.
7. Check Data sources → Ads without media. Filter by an archive ID to see its
   Page, returned/matched status, one missing reason and bounded file diagnostics
   (MIME/category, controlled code and HTTP number). Reason totals are distinct
   ads and sum to the missing count; per-file details may contain several attempts.
8. Winners initially shows only ads with previews. Its toggle reveals loading
   states and reasons. Catalogue titles/descriptions use stored product-card
   details when official copy is a template; the original official copy stays
   unchanged. Brand logos use the existing shared saved-logo/fallback path.

The release target is at least 95% preview coverage for each brand. Fixture results
are not a production forecast. See `docs/review/media-backfill/README.md` for
confirmed code causes, supplied production figures and the limits of verification.

### Creator-first discovery rollout

Deploy the same commit to exter-ai and exter-worker; retain the existing provider
and dedicated official-check tokens in Render secrets. No new key or budget change is required. Run `npm run db:migrate` once in the
web service Shell after deploying this commit, then deploy the worker and scheduler
to the same commit. The additive migration adds only `stop_requested` to creator
searches and deletes nothing. The existing server-side provider client now uses
`apify/instagram-hashtag-analytics-scraper` for top and recent hashtag posts
(`hashtags`, `includeTopPosts`, `includeLatestPosts`), and the configured profile
scraper for mentions, profile enrichment. The hashtag
actor exposes top/recent posts to paid accounts; missing access must be resolved
in the provider account. Both actor paths use the existing per-lookup reservation,
real-usage reconciliation and charge cap. No command-line scraper is used.

Open Creators for the existing brand after deployment. A new screening version
rechecks saved full profiles automatically, including existing Valentte results,
without a provider call. “Recheck saved results” repeats this locally from stored
profiles. Inspect Rejected and its reason counts. Older searches discarded public
follower counts and deleted the paid dataset after projection; those unavailable
numbers cannot be recovered by rescreening. They stay unknown, never guessed.
Minimal old rejections keep their dated decisions. A deliberate new search uses
editable suggested hashtags and competitor queries, then an explicit estimate
and approval. Scraper numbers read Observed (public profile); only official
checks read Verified. The owner-labelled accuracy gates still apply.

“Stop search” is available on active searches. The API records a durable stop;
the worker aborts the current known provider run, processes its partial dataset,
and settles its real usage, releasing the unused reserve. No later search step
starts. While the provider confirms the stop or final charge, the page shows
Stopping. Temporary failures reuse the same run, never start a replacement.
Unknown historical run IDs or missing billing keep their holds for Reconcile.
The rules upgrade also stops incompatible old searches safely rather than losing
an active paid dataset. Results and source/check dates remain unchanged by a
local recheck. Missing required checks reject; Needs review is only for genuine
mixed creator-founders. Keywords never search account names.

### Bounded SQL web reads (11 Nov 2026)

This supersedes the whole-library response used by the earlier streaming repair.
The creative endpoint now returns a bounded page (50 rows by default; `limit`
1–100 and `offset`), plus complete SQL totals, coverage, filter options and research
summaries. Creatives and Winners navigate between pages. Home selects five ads
per qualifying format in SQL. Data sources counts and missing-media pages use
SQL aggregates. A page length is never used as a workspace denominator.

`web_creative_index` holds rebuildable current card/search metadata, keyed by
workspace, brand, platform and ad. Its refresh streams at most 500 narrow records
at once. Ignored raw fields, provider accounting, embeddings and full raw payloads
stay out of this cache and the HTTP response. Only changed source versions are
updated; selected pages hydrate existing paid analysis and retained files. Legacy
standalone imports use a temporary SQLite metadata index and bounded hydration.
Owned benchmarks aggregate in SQL using the shared CA-01/CA-02 metric rules, with
account, currency, attribution and event scopes kept separate.

This adds the two metadata tables and lookup indexes. Run `npm run db:migrate`
once from the **new release's** web shell, or let the existing startup migration
receipt apply them. No historical observation, ad, analysis or media file is
removed. Allow roughly 2–6 MB per 1,000 ads for the current metadata cache and its
indexes, depending on copy and published breakdown size; this is a current cache,
not another daily history. The first read builds missing metadata; later reads
update changed versions. Bulk metadata joins use transaction-local planner
settings and a 30-second statement deadline. They do not change database defaults.

After merging into exter-test-drive, deploy exter-ai, exter-worker and
exter-scheduler from that branch. Do not change Render plans, heap flags, switches,
secrets or budgets. Check Creatives totals and next/previous navigation, Winners'
preview filter, and Data sources coverage against the saved account. The web
process logs `web_memory` once per minute (heap used, runtime heap limit,
percentage, RSS and measurement time). Data sources warns at 80% of the actual
runtime heap limit; its health refresh does not reload the creative library.

`npm run test:infrastructure` includes a disposable 50,000-ad workspace with an
ignored 24 KB raw field per ad. A separate HTTP client drives three consecutive
500-ID batches, filtered and overlapping page reads, Home, Winners and Data
sources. The actual web app runs with a test-only heap cap below 200 MB. A local
run peaked at approximately 116 MB heap. This is fixture evidence, not a live
Render benchmark; never apply the fixture heap flags to Render.

The integration regressions also retain their original assertions: monthly
creator refresh is due from the successful profile check, and a saved poster
cannot postpone a full-video upgrade. Only a genuine video request starts its
daily retry interval. Priority/newest ordering and the 80% video disk stop remain.

### Worker failure isolation (11 Nov 2026)

The worker supervises brand setup, public collection, owned sync, media, creator
search, category tagging and media processing independently. An exception in one
queue leaves the other queues running. Database connection loss can stop the
process; statement timeouts and lock failures become job failures.
Creator job heartbeats are released even when saving the failure itself throws.

`worker_job_failures` stores the latest safe diagnostic, consecutive failure count
and next attempt for each job. Failed steps back off for at least one minute,
then two minutes. Three consecutive failures pause the job across restarts. A
successful step resets its streak. Existing permission, budget and uncertain-paid
guards can block earlier. Normal pending polls, request pacing and smaller-page
fallbacks are not failed attempts. Existing provider backoffs remain in force.

Data sources now includes **Worker jobs**, with the job type, ID, failure count,
reason, time, SQLSTATE or HTTP status, and application stack location. **Retry
saved step** resumes the existing checkpoint through its normal guards. It keeps
the paid run, provider identity, retained files and cost hold. Uncertain paid starts
still need reconciliation. Existing collection, media, setup and tagging retry
controls also clear their worker pause after passing their existing guards.

Worker logs include `worker_started` and structured `worker_job_failed` events.
`jobId: "@queue"` means a failure before a claim or while refilling the queue after
a completed job. Logs contain a bounded, sanitised message and application stack
location. Tokens, URLs, raw SQL parameters, driver details and provider bodies are
excluded. Media/setup web steps pass the same safe diagnostic to the worker, so
an internal 503 no longer hides its SQL cause.

One reproduced failure path is a timeout while queueing the next media batch after
the previous paid run completes. Its original handler could change completed work
back to paused. Completion now stays final and queue refill backs off separately.
Media/tagging queries select narrow latest-observation keys before extracting
payload fields, reducing work across large observation histories.

Rollout: merge into **exter-test-drive**, deploy **exter-ai**, **exter-worker** and
**exter-scheduler** from the same revision, and run `npm run db:migrate` in the new
web release's Render Shell if startup has not already applied it. The migration
adds the diagnostic table and index. Keep existing switches, secrets, plans,
budgets and schedules. Confirm the worker command is `npm run worker`; its logs
should show `worker_started`. Then open Data sources > Worker jobs to identify
any failing job and its saved reason.

The supplied incident logs show `server/index.ts`, historical web OOMs and deploy
replacements. They do not identify the production worker's failed job. The media
timeout and recovery behaviour are reproduced with fixtures; production recovery
remains unverified until the repaired worker is deployed.

### Creative index recovery (16 Nov 2026)

Research requests never rebuild the creative index. The worker claims a durable
`creative_index_jobs` row and asks the existing machine-authenticated web adapter
for one local-disk step. Each step selects at most 500 ad identities before reading
payload fields, then commits the index rows and checkpoint together. No step starts
a provider call. The web adapter is necessary because imports and paid analysis
remain on the web disk; the worker cannot mount that disk.

Deploy the same revision to `exter-ai`, `exter-worker` and `exter-scheduler`, with
web first when deploying manually. Existing startup migrations add the queue and
register its worker diagnostics; no evidence is deleted. Web deployment queues
all real workspaces once, and successful collection, media and category runs queue
refreshes. The scheduler also queues a refresh. Keep the existing
`EXTER_AD_MEDIA_BROKER_TOKEN` and `EXTER_AD_MEDIA_BROKER_ORIGIN` configured on web
and worker. Indexing does not depend on the paid-media collection switch.

Pages show the already indexed ads and `Indexing ads: X of Y`. With an empty
index they read at most 48 recent source ads, or a bounded local-import page.
A cancelled chunk rolls back only that chunk; a restart resumes its saved key.
After three failed steps the job pauses. Data sources > worker details shows the
safe error and Retry action, which preserves the checkpoint. Look for
`worker_job_failed` with `jobType: index` and `api_request_failed` in Render logs.
API logs contain route patterns and safe reasons, never query strings or tokens.

### Creative read queue follow-up (16 Nov 2026)

Index polling waits five seconds after the previous load settles. It expires only
completed creative results, keeping shared pending reads and context-cache TTLs.
Postgres admits two bounded pages; the legacy local-import path keeps its single
reader memory guard. Navigation disconnects cancel the tagged read transaction and
release its connection. Cancellation matches both backend PID and a unique local
application name, protecting index jobs and other operations.

Deploy this follow-up to `exter-ai` after merging. It needs no migration, new secret,
provider call or worker/scheduler change. Previously loaded results stay visible
with the reason when a background refresh fails. Indexing still runs in the worker.

## Preview handoff recovery (18 November 2026)

Deploy this change to **exter-ai and exter-worker**. No migration or new secrets
are required. Keep the current media switch, budget and disk limits. The worker
uses the existing service token and web origin; missing broker configuration now
produces a controlled diagnostic instead of silently leaving work unqueued.

A committed collection page queues missing previews before the entire backfill
finishes. Worker refill also checks for newly collected brands while older runs
are active. The existing 500-ad batch, daily failed-ad retry and paid-call guards
remain in force. For historical gaps, Data sources → Collect missing media starts
the existing backfill. Retry a paused media job after correcting its configuration.

Creatives refreshes visible pending previews every 30 seconds after the previous
read settles. It does not start paid work from a page read. Unrequested ads show
copy and their actual collection state rather than promising an active backfill.
Fixture checks are not live verification of production coverage.

## TikTok public ads (23 November 2026)

Deploy this revision to **exter-ai**, **exter-worker** and **exter-scheduler**.
For a manual rollout, deploy web first and wait for its startup migration and Live
status, then deploy worker and scheduler from the same revision. If startup has
not applied the additive schema, run `npm run db:migrate` in the new web release's
Render Shell. No historical ads, observations, media or paid analyses are deleted.

Keep `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` in Render secrets on **web and
worker**. The owner reports both are configured. The scheduler only enqueues jobs;
it needs neither key. Keep the existing `EXTER_AD_MEDIA_BROKER_TOKEN` and
`EXTER_AD_MEDIA_BROKER_ORIGIN` on web and worker. The worker claims durable steps;
the authenticated web adapter uses the web disk, existing media store and existing
video/image analysis services. TikTok files come directly from API CDN URLs,
without a paid media scraper. No new secret, plan, price or budget setting is added.

On deployment and after brand setup, advertiser discovery queues for real brands
and configured competitors without a TikTok watchlist. A unique saved-website
match can confirm automatically. Other suggestions appear under **Data sources >
TikTok advertisers** and in **Competitors > Edit watchlist** as **Needs one click**.
Confirm a suggestion or enter business IDs manually; manual choices take priority.
GB and IE are the starting country list. Edit each advertiser to include the
relevant supported EU countries. GB remains required. A country or permission
refusal is displayed with the provider's sanitised reason; an EU-only fallback is
never substituted silently.

Confirmed advertisers start a fixed 12-month backfill, then use the existing
03:00 Europe/London slot. Queries include active and inactive ads, at most ten per
page. The API searches names rather than IDs; Exter accepts only confirmed business
IDs. Each page and `search_id` checkpoint is committed, with repeated-page checks.
Transient errors back off and pause after three attempts. Retry keeps its saved
cursor; an explicitly retried expired search starts a new run and keeps earlier
observations. Every API request, including token requests, shares a 20-second
Postgres gate and the existing data-provider budget guard. Free API requests settle
zero-charge ledger entries. Missing keys or a paused budget start no requests.

Images and videos are downloaded immediately with bounded, allowlisted public
fetches. Existing content-addressed storage deduplicates bytes; video posters and
720p H.264 files follow the existing disk limit. Failed media is retried from fresh
API details on the next collection. Coverage and controlled reasons appear per
brand. Tokens and temporary media URLs are not stored in observations or logs.
Changed source fields create observations; unchanged rows only advance confirmation.
Retained creatives use the existing analysis prompts, fixed factors and AI budget
guard. Unchanged inputs reuse completed work; uncertain starts pause for review.

Research defaults to a single platform. Creatives can browse Meta, TikTok or All;
comparison filters allow selecting either platform. Rounded published reach stays
Estimated and retains its source display. Exact counts are Observed. Working Score
uses the existing weights within brand, platform, category and format. Missing
organic data and unlinked concept iterations are not invented; the calculation
expander explains the available inputs and unfinished active durations.

### Post-deploy ION8 smoke test

This is a live check, deliberately excluded from CI and not run during development:

1. Open the real **ION8** workspace after web, worker and scheduler are deployed.
2. In **Data sources > TikTok advertisers**, confirm the domain-backed advertiser
   or enter the correct business ID. Check GB is enabled.
3. Click **Check 10 ION8 UK ads**. This separate smoke job is allowed only on Render,
   requests GB only, stops at ten matching ads, and uses normal pacing and budgets.
4. Watch the per-brand status, successful check, saved count and media coverage.
   Open **Creatives**, choose **TikTok** and ION8, then open a saved ad to inspect
   its retained video/image, published reach, source dates and analysis status.
5. If refused, use the shown sanitised reason to correct approval or configuration
   before retrying. Do not treat a configured credential or fixture as live access.

Fixture screenshots and comparisons with Exter's references are in
`docs/review/tiktok-commercial/`. They contain fictional brands and do not confirm
live coverage, country access, analysis accuracy or prediction validation.

## Creator Sales Signal and outcome forecasting (20 November 2026)

Merge the creator-performance PR into `exter-test-drive`. Deploy **exter-ai**,
then **exter-worker** and **exter-scheduler**, from that branch. Web startup applies
the additive schema under the existing receipt. If a manual migration is needed,
run `npm run db:migrate` in exter-ai's Render Shell and check for exit code 0 before
restarting the worker and scheduler. No new secret, plan, provider, dependency or
budget setting is required. Existing live switches remain unchanged.

The existing background creative index adds direct creator links in its committed
500-ad chunks. Its final creator phase refreshes at most 100 profile summaries per
chunk, including saved profiles on deploy. Research pages read cached summaries;
opening a creator reads at most 48 linked ads. No page requests a public scrape.
Existing creator search still requires its cost quote and an explicit start.

Partnership/co-author/whitelist identities need an actual handle or professional
profile URL. Public copy needs an explicit credit; video handles need a recorded
moment. Names or faces alone cannot link an ad. Missing source identity stays
missing. Returned owned metadata can link an explicit partnership identity; where
it is absent, confirm **saved owned ad IDs** in Creators. An archive ID is never an
owned ID by assumption. No new unsupported Graph fields or provider calls were added.

In Creators → Creator performance, download the CSV template, choose the account
or Reported campaigns, currency, category and product/price tier, then upload up
to 500 past campaigns (1 MB). Only the workspace's own brand is accepted. Imported
observations are labelled separately from account reporting. IDs are checked in the
selected account; purchases/views are never invented. Exact repeats are idempotent;
changed rows need a new campaign identifier. Original imports are not kept as raw
files. Existing owned days and public observations remain unchanged.

Sales Signal weights are initial documented assumptions, not measured performance
accuracy. Working Score remains unassessed until the real score exists. Country
and age/gender figures describe published ad reach, not creator followers.

Forecast training is an explicit bounded local calculation on at most 5,000
campaigns, not a startup task or a paid model request. Fifty distinct creators in
one reporting group need resolved outcomes **and signal snapshots recorded before
the campaign**. Retrospective imports without earlier snapshots can inform research
but cannot train a historical forecast. The newest fifth of creators is held out;
the newest fifth of earlier creators calibrates the error range. Neither enters
coefficient fitting. Versions include the frozen training-data/parameter hash.

Use **Check saved outcomes** on the creator model, then Settings → Accuracy. The
server calculates AUC/calibration from immutable owned per-ad outcomes, exact ad
IDs and saved asset families. Missing or overlapping identities fail closed.
Validation admits at most 20,000 per-ad results per reporting group; training
selects only campaign features and totals, excluding those per-ad arrays.
Imports cannot manufacture 3,000 verified holdout ads. Forecasts remain hidden
until the existing AUC/calibration gates and the additional regression error/range
checks pass. Fixtures never open a real gate. No forecasts enter client reports.

Delete creator clears the new creator links, features, imported summaries and
models using that creator. Public source history and owned reporting days remain
intact. Imports and explicit creator-detail reads renew the research-use date;
unsaved profile expiry follows the existing 90-day rule in bounded batches.

## TikTok completed-date recovery (24 November 2026)

Deploy the same revision to **exter-ai**, **exter-worker** and **exter-scheduler**,
with web first for a manual rollout. No migration, new secret or setting is needed.
The 03:00 Europe/London schedule, budgets, request pacing and media broker stay
in force.

New collection, backfill, smoke and advertiser-discovery ad queries end yesterday
UTC. The calendar-year minimum is based on today's UTC date, so the max fallback
does not push the minimum outside the supported window. The client also clamps
any requested today/future max before dispatch. Saved valid ranges remain fixed
for their `search_id`; changing a date never reuses its old cursor. Today's ads
are included by the following day's rolling query.

The worker automatically repairs paused/failed TikTok source jobs with the specific
`ad_published_date_range.max` / before-today rejection. This includes unconfirmed
advertiser discovery. The scheduler also checks for this recovery independently
of the daily collection slot. No manual retry is required for that error.

Recovery keeps the old run, cursor, observations, files and charges. It supersedes
the rejected job and queues a fresh search with corrected dates. If yesterday is
still rejected around a source date rollover, the next attempt ends two days back.
A repeated rejection then stays paused for the rest of that UTC day; a later day
can recover again. Auth, budget and unrelated worker failures, changed watchlist
revisions, disabled collection and active leases remain protected. Paid-analysis
jobs are never restarted by this recovery.

After deployment, check Data sources > TikTok advertisers for queued/running
replacements and the next successful check. Fixtures prove date and recovery
behaviour, not production approval or successful live collection.

### Recover a rejected preview start (28 November 2026)

A confirmed HTTP 401 at media-run creation means dispatch was rejected. New
rejections release their own cost hold and pause for configuration. Existing
uncertain runs can be recovered by **Data sources > Ad Library media > Collect
missing media** only when the stored worker diagnostic records that exact 401,
the lease has expired, and no provider run, dataset or results exist. The release
and checkpoint update commit together; ledger rows, original holds and request
history stay in place. Timeouts, network failures, 429 and 5xx remain uncertain.
The API returns a review error when an uncertain start still blocks queueing.

Deploy exter-ai and exter-worker from the reviewed revision; no migration, new
variable or budget change is required. Correct APIFY_TOKEN in Render before
retrying ION8. Keep tokens out of chat, command history and logs. Then click
Collect missing media for ION8 and watch image/poster and video coverage increase.
The standard back-to-back batching, costs, priority and disk checks still apply.
Meta code 10/subcode 2332002 requires restoring Ad Library authorisation before
Retry collection. Analysis also needs room under the existing inference budget;
change that limit only with owner approval. A successful queue response alone
never establishes retained previews or completed analysis.

## Organic TikTok posts (OR-01..07, 29 November 2026)

This is separate from public ads and Instagram creator discovery. No existing
collection switch, model setting, service plan or budget limit changes. Fixtures
are not live verification and do not release any validation gate.

Deployment order:

1. Deploy this commit to `exter-ai`, `exter-worker` and `exter-scheduler` from
   `exter-test-drive`. Run `npm run db:migrate` once using the deployed environment
   before starting the new jobs. The migration adds organic tables/indexes and an
   optional provider-run foreign key. It preserves ads, analyses and cost history.
2. On all three services set `APIFY_TIKTOK_ACTOR_ID=clockworks/tiktok-scraper`.
   The maintained profile/post/search actor's documented input matches this
   adapter: profiles, search queries, hashtags, post URLs, completed-date bounds
   and `resultsPerPage`. An alternative actor must accept the same contract and
   return canonical post URLs, `authorMeta`, counts and media fields. No download,
   subtitle or AI actor add-ons are enabled.
3. Keep `APIFY_TOKEN` in Render secrets on web and scheduler; configure it on
   worker as well for consistent health/configuration. Use the existing
   `APIFY_REQUEST_RESERVE_GBP` and `EXTER_AD_MEDIA_GBP_PER_USD` on all three.
   Each paid start reserves the configured amount, sets `maxTotalChargeUsd`,
   persists its run/dataset identity before polling, then settles authenticated
   final usage. Unknown starts/charges keep their hold and need review; they are
   never silently replayed. Existing 90%-of-budget and disk guards still apply.
4. Reuse `EXTER_AD_MEDIA_BROKER_ORIGIN` and the matching secret broker token on
   web/worker. Workers delegate bounded source/media steps to the authenticated
   web broker; the worker never assumes access to the web disk. Retained files
   use the existing bounded raster/video storage and 720p H.264 conversion.
   Videos stop at the existing 80% disk threshold. Signed URLs are used immediately
   and discarded; only canonical post URLs and opaque dataset offsets persist.
5. For the optional partnership register, keep the existing `TIKTOK_CLIENT_KEY`
   and `TIKTOK_CLIENT_SECRET` on web. Approved `research.adlib.basic` access is
   required. The official commercial-content endpoint **excludes UK and Swiss
   creators**. Exter queries known creator handles with `creator_country_code=ALL`
   for EEA disclosures, then exact-filters brand names and post URLs. This source
   supplies labels/links, not engagement or downloads. UK posts come from public
   scrapes and their published disclosures; do not claim UK register coverage.
6. Open **Organic > Find official accounts** (also **Data sources > Organic
   TikTok**). Website/Page checks are free; ambiguous accounts need confirmation
   or manual entry. A paid profile lookup has a separate cost review. Set only
   brand-specific hashtags. Choose **Review collection cost** before enabling
   daily tracking for each account. The view shows the lookup maximum, remaining
   provider budget and AI request reserve before approval. Actual actor charges
   and remaining holds appear per run. Analysis costs remain token estimates,
   shown in post details and the existing AI ledger, not provider invoices.
7. The first approved run covers a completed 90-day window. Daily runs share
   the existing **03:00 Europe/London** slot and re-pull seven days for restated
   counts. Sources are deliberately bounded (up to 200 posts per lookup and 50
   lookups per approved plan); the UI calls them a saved sample, not exhaustive
   coverage. Repeated post IDs/brand mentions count once. Missing media retries
   saved dataset rows up to three times for free, then the next approved plan may
   refresh up to 50 exact missing-post URLs. Never increase a budget to bypass a
   pause. Stop aborts paid work, imports partial results and reconciles usage.
8. Top 20 brand and 20 creator posts per account use the unchanged native
   video/image analysers in a separate `organic-analysis.db` beside `EXTER_DB_PATH`.
   They cannot leak into the ad index or ad counts. Restarted paid analyses are
   marked interrupted, not replayed. The owner confirmed the 47-factor schema is a separate following PR. This
   branch stores the full existing fields, original analysis inputs and a nullable
   `profile_version` hook; no new checklist or prompt is introduced here.
   Only the same media file or a manually confirmed concept can supply Organic
   response in the same-platform Working Score. Ten eligible brand baseline posts
   are required. Existing weights and official reach/dates remain unchanged.

Privacy: public captions, minimal professional handles, aggregate counters and
post media only. No private profiles, DMs, follower lists, commenter identities
or personal contact details. Organic account/post/creator deletion suppresses
re-import and removes its references from trends, scores and analysis reads.
Costs and unrelated ad evidence stay intact. In-flight native analysis writes
are fenced in the separate namespace. Retained content-addressed files may also
be referenced by ads; deletion removes access/references without deleting shared
ad media. Apply the existing retention policy to unreferenced disk objects.

After deployment, confirm one domain-backed account, approve its displayed cost
within the existing budget, then verify real posts, previews, counters, source
labels, final charge and the following daily run. No live scrape or model call
was made while developing this change.

### Shared creative profiling (PF-01..07)

Deploy after the Organic tracking change. Run `npm run db:migrate` once against
Render Postgres, then deploy `exter-ai`, `exter-worker` and `exter-scheduler` from
`exter-test-drive`. The migration adds profile versions, jobs, corrections and
independent review records; it does not rewrite native analyses or source facts.
No dependencies, model selection, Render plans or budget limits change.

Profiling reuses `GEMINI_API_KEY` on the web service and the existing
`EXTER_AD_MEDIA_BROKER_ORIGIN` / `EXTER_AD_MEDIA_BROKER_TOKEN` connection between
worker and web. The web disk retains `profile-analysis.db` beside `EXTER_DB_PATH`;
workers never open that disk. The same retained media objects are registered by
reference rather than downloaded again. Keep that SQLite file with web backups
alongside `organic-analysis.db` and the main database. No new provider token is
needed, and no model runs on startup or inside a page request.

A completed background index refresh enqueues Proven winner/Rising ads and each
brand/platform's top 50 public ads. The existing daily indexing slot also finds
new eligible rows. Organic tracking profiles its top 20 brand posts and 20 creator
posts per account alongside native analysis. Previously analysed posts can use
the profiling queue. Paused tracking does not start paid profiling. These are
analysis selections, not a claim that every ad or post has been profiled.

Existing AI reservations/accounting apply to the extended native generation.
No key, missing media or paused budget means no dispatch. Input/media/schema/
prompt/settings identities prevent daily reach updates from buying the same
profile again. Known attempts resume their saved result; an uncertain start is
paused and never automatically charged again. An earlier paused native analysis
also blocks a new paid profile until it is reviewed. Profile job failures use the
existing three-failure worker policy and Data sources worker diagnostics.

Check Creative detail's **Creative profile**, and **Creative profile checks** on
Accuracy. Internal research can inspect Estimated fields. Client consumers must
use `/api/profiles/client`; the endpoint strips Estimated fields until the exact
field/model/settings/format has 90% agreement on 200 independent media examples.
Existing client reports do not include raw profile records. Human corrections
annotate the profile while preserving original native tags/history. Viewed or
corrected answers cannot count as blind validation. Fixtures release no gate.
Creator aggregation, matching and narratives are a subsequent feature.

No live analysis or provider verification was performed for this change. After
deploy, check the job status and existing AI cost ledger before reviewing a real
profile. The own-account Phase 0/Phase 1 live gates remain open.

## Decision-ready analysis, portfolios and read-only access

Deploy the additive schema with `npm run db:migrate`, then deploy web, worker and
scheduler from the same commit. Keep the existing broker token/origin on all
three; the new decision job uses that broker because the worker cannot read the
web service's media disk. Index builds remain background, committed chunks. No
request refreshes the creative index. Old source rows/media/paid runs are retained.

Data sources > Creative analysis shows preparation and profile coverage. Wait for
input preparation, approve each category pain vocabulary, review the historical
text backfill quote, then approve it. New items queue automatically within the
existing AI budget. Full analysis keeps its existing native cost/dispatch guards;
Proven winner/Rising, top 50 per brand/platform and top organic posts are eligible.
The text estimate assumes four characters per input token, 768 first-frame tokens and 2,048 output tokens per item, at the existing batch rates. It is an estimate, not billing evidence. Text and full-analysis reserve ceilings are shown separately. The full reserve allows two native requests per item and their configured retries; it is a conservative hold estimate, not a promise of total spend. Historical full work also requires the frozen input approval.
Unknown paid starts keep their hold; use the original batch identifier to resume,
never start another paid request to replace an uncertain one. Low budgets pause
work. Per-field client validation gates stay closed until real blind reviews pass.

Instagram organic accounts reuse the public-post pipeline, exact brand-reference
checks and domain-confirmed identity. Configure the existing server-side public
actor and cost reserve. Approve its plan before collection. Public profiles/posts
only, no personal contact details. Monthly/deletion/suppression rules also apply
to profiles, territory associations and commerce observations.

### Public creator-commerce adapter

No client shop is needed for **Estimated GMV (public signals)**. On exter-ai and
exter-worker configure `APIFY_TIKTOK_SHOP_ACTOR_ID` to a vetted UK public-data actor,
using the existing `APIFY_TOKEN`, `APIFY_REQUEST_RESERVE_GBP` and GBP conversion.
No actor is enabled or paid call made by this change. Confirm its UK coverage,
licence, pricing and output contract before enabling it. Never scrape private
seller pages. Data sources and Creators show the quote before a paid lookup.
The existing paid-run client stores the run/dataset ID, caps the charge, retains
partial results and settles actual usage. Unknown starts cannot replay.

The adapter sends `contractVersion: exter-creator-commerce-v1`, `country: GB`,
`creatorHandles`, `categoryKeywords`, `dateFrom`, `dateTo`, `includeProducts`,
`includeShops`, `maxResults: 500`. Use a configured adapter actor that implements
that contract; arbitrary actors have different inputs and must be mapped first.
Dataset rows follow `shared/decision/commerce.ts`: platform/handle/country,
sourceType/sourceUrl/checkedAt, inclusive from/to, currency/metric/definition,
GMV and items `{value,min,max}` (exact OR range), orders/commission, video/LIVE/
showcase split, products and shops with stable public links. No temporary URL,
secret, personal email/address/phone, or guessed missing number is accepted.
Unattributed all-brand sales cannot be attached to a competitor. Another licensed
provider implements `CreatorCommerceSource` in `server/commerce/adapter.ts`; the
screens, source precedence, budgets and validation contract stay unchanged.

### TikTok Shop: not approved, default off

As confirmed by the owner on 30 November 2026, Partner access is still under
review, no app exists and no scopes are approved. Leave
`EXTER_TIKTOK_SHOP_ENABLED=false` on exter-ai, exter-worker and exter-scheduler.
Every official request and sync checks it, even if credentials are present.
No live smoke test or token entry is authorised by this PR.

Once a Partner app is approved, its `TIKTOK_SHOP_APP_KEY` and
`TIKTOK_SHOP_APP_SECRET` belong in Render secrets on exter-ai and exter-worker.
Set the assigned `TIKTOK_SHOP_SERVICE_ID`, register
`https://YOUR-EXTER-HOST/api/shop/callback`, and set `EXTER_SHOP_VAULT_KEY` to a
random 32-byte base64 secret on the web service. Do not paste any secret into
chat, source files or a command log. Each seller must explicitly authorise their
own shop. Confirm the shop in Data sources before backfill. Tokens are encrypted
in the private persistent web media directory; Postgres contains opaque references
only. Back up the vault and encryption key separately. Worker calls go through
the authenticated web broker. No provider credential is exposed through MCP.

Request these read permissions; Partner status alone does not grant them:

| Feature | Exact permission / scope | Token and contract |
| --- | --- | --- |
| Confirm authorised shops | `seller.authorization.info` | Seller token, user_type 0; GET `/authorization/202309/shops` |
| Marketplace creators and performance | Read Creator Marketplace (`seller.creator_marketplace.read`) | Authorised GB seller/shop cipher; GET `/affiliate_seller/202406/marketplace_creators/{creator_user_id}`; all-brand last-30-day figures/ranges |
| Direct shop video and LIVE performance | `data.shop_analytics.public.read` | Seller token; video list 202605 and LIVE list 202609; shop timezone, windows no longer than 30 days |
| Shop affiliate orders and commissions | Read Seller Affiliate Collaborations, scope ID `733764` | Seller token; request Search Seller Affiliate Orders by its permission name in the Partner console. Confirm the assigned app's current endpoint/response contract before enabling commission ingestion |
| Partner campaign creator/product content statistics | Read Affiliate Partner Campaigns (`partner.tap_campaign.read`, scope ID `733508`) | Partner token user_type 3, authorised category asset, campaign/product IDs and temporary creator ID; not a seller token |

The direct-video/LIVE adapter is implemented and disabled; unavailable commission
stays null. The seller-order permission is documented, but commission ingestion
must not be enabled by guessing an endpoint. Campaign statistics are a different
scope/attribution grain and cannot be substituted for whole-shop or marketplace
GMV. Marketplace values remain ranges; no midpoint is presented as observed GMV.
Affiliate GMV includes paid orders with returns/refunds attributed within 14 days
of a product-link click, across LIVE/video/showcase. Direct content GMV, attributed
GMV, affiliate GMV and shop overview GMV must not be summed together. Portfolios
select one metric/source/window/currency and keep unmatched creators in totals.

Official contracts consulted (sample payloads only, no live data):

- [Affiliate Seller API overview](https://partner.tiktokshop.com/docv2/page/6697960798b0a502f89e3d00)
- [New affiliate APIs](https://partner.tiktokshop.com/docv2/page/new-apis-and-webhook-for-affiliates-beta)
- [Marketplace creator performance](https://partner.tiktokshop.com/docv2/page/get-marketplace-creator-performance-202406)
- [Affiliate permission mapping](https://partner.tiktokshop.com/docv2/page/affiliate-integration)
- [Campaign creator content statistics](https://partner.tiktokshop.com/docv2/page/get-affiliate-campaign-creator-product-content-statistics-202501)
- [Shop performance](https://partner.tiktokshop.com/docv2/page/get-shop-performance-202405)
- [Shop video list](https://partner.tiktokshop.com/docv2/page/kpkfccsa)
- [Shop LIVE list](https://partner.tiktokshop.com/docv2/page/get-shop-live-performance-list-202609)
- [November window limits](https://partner.tiktokshop.com/docv2/page/pcr7j9rd)

### Read-only MCP connection

On exter-ai set `EXTER_PUBLIC_ORIGIN=https://YOUR-EXTER-HOST` (origin only).
Data sources > Read access creates a named user grant, explicit brand allowlist,
client/internal audience and expiry. Copy the personal key once into the client's
secret storage. Only its hash is stored. Revoke there to stop existing OAuth and
personal tokens immediately. Never use the app administrator password or any
provider token. Grant client access by default; internal grants can read labelled,
unvalidated research. Client factor gates apply server-side.

For Claude's remote connector, add `https://YOUR-EXTER-HOST/mcp/v1` as the remote
MCP URL. It supports OAuth discovery, public client registration, PKCE and rotating
refresh tokens. Enter the personal read key on Exter's consent page, then review
the named user, brands and audience before confirming. Redirect/resource binding,
short-lived single-use codes, origin checks and per-key limits are enforced.
No write tools, collection, sync, analysis, spending or messaging are available.

For Claude Desktop or Claude Code using a local stdio bridge, run Node 24+ from
this checkout with `npm run mcp:read`; supply `EXTER_MCP_URL` (the same HTTPS URL)
and `EXTER_MCP_READ_KEY` through the client's secret environment. In a desktop
MCP config use command `node`, args `--import`, `tsx`,
`/ABSOLUTE/CHECKOUT/scripts/exter-read-bridge.ts`, and those environment variables.
The remote connector uses OAuth; the local bridge uses the revocable personal key.
Do not put the actual key into a committed config. The legacy local monitor is
unchanged. Tool output contains bounded structured records, source links, basis,
coverage and validation metadata, never raw provider rows, paging URLs or tokens.

Verification is fixture-only. These checks do not confirm Partner approval,
actor coverage or any live measurement gate.

Discovery still requires every hard creator rule. Commerce is an additional
ranking, not a bypass. Instagram and TikTok handles are different identities:
use “Link confirmed commerce profile” only after checking they belong to the same
person. An identical handle or display name never links accounts automatically.
The linked public commerce record keeps its original platform, source and dates.

A built-in mapping is also supplied for
[`lergassy/tiktok-shop-creators-scraper`](https://apify.com/lergassy/tiktok-shop-creators-scraper),
whose public documentation lists UK support, recent maintenance, estimated revenue,
units and video/LIVE split. Set `APIFY_TIKTOK_SHOP_ACTOR_ID` to that actor to use
its documented input instead of the neutral adapter contract. It uses UK category
keywords, the last 30 days, revenue ranking, at most five inputs/500 rows, and
`addAnalytics=false` so contact enrichment is never requested. Revenue is USD
in every market: it is not silently converted to GBP. At the documented November
pricing, allow for the $0.025 start fee and minimum 25 billable rows per input,
plus ordinary row charges. The configured reserve/actor cap remains the ceiling;
low reserves can return partial or no results. Verify current terms/pricing before
using it. Sample payloads test the mapping; no live run has been made. Arbitrary
actors must implement the neutral contract or receive another explicit mapping.

#### Competitor and worker recovery, 1 December 2026
Deploy the same revision to exter-ai, exter-worker and exter-scheduler. Run
`npm run db:migrate` in the web service shell if migration is not already applied.
The schema additions are additive. Web startup queues research for real empty
workspaces (including ION8); a minute sweep catches an old lease expiring. Workers
resume the known old acknowledgement pauses and adapt index chunks after 57014.
Only a confirmed unbilled profiling schema rejection gets a fresh attempt.

On Competitors, check the automatic suggestions, manual Add form and source
statuses. On Data sources, check index progress and the safe error shown beside
any pain-point proposal. Existing provider switches, secrets, quotes and budgets
still apply. Organic paid backfills require their existing displayed cost approval.
Confirm ION8's actual competitor names and reasons, indexing, profiling and one
pain-point proposal after deploy. This task's fixtures cannot verify those live runs.
