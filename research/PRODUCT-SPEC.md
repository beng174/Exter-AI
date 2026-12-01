# Exter AI: Product Spec

Competitor setup and empty-workspace recovery follow CR-01..07 in
`research/AUTOMATIC-ONBOARDING-SPEC.md` (owner revision, 1 December 2026).
Website, Meta, TikTok and saved creator/review sources work independently. The
top five verified same-product UK competitors can be added automatically; manual
name/website entry is always available. Explicit identities and removals win.
Only the selected brand and its configured competitors appear in its workspace.

Worker repair (owner follow-up, 1 December 2026):

- WR-01: broker replies carry a fixed worked boolean and bounded diagnostics,
  never profiles or raw results. Accept up to 256 KiB for compatibility, record
  actual received bytes on overflow, and distinguish invalid JSON/content from
  a source failure. Resume known acknowledgement-paused jobs automatically;
  preserve paid identifiers, holds and uncertain starts.
- WR-02: avoid exploding constrained-schema states for 47-factor profiling.
  Transport the extension with a compact schema and validate all controlled
  values/evidence locally. Keep models, request count, output caps, quotes and
  budget guards. Test schema complexity/size regressions for every media path.
- WR-03: on a statement timeout, keep the saved checkpoint and reduce the next
  index chunk adaptively. Metadata selection precedes payload access. Add indexes
  for that query, keep prior commits and never rebuild inside a page request.
- WR-04: retire fixed-demo collection routes/UI and obsolete demo-competitor
  workspace index jobs. Keep historical ads, media, paid analyses and source rows.
- WR-05: rejected AI calls show their actual sanitised status/message, bounded
  to 300 characters with credentials and URLs removed. Keep unknown paid holds.
  A pain-point rejection is diagnosed separately from broker acknowledgement
  failures. Record actual post-deploy outcomes only after they are observed.

Source of truth for what Exter AI does. Exported from the live spec doc on 3 Nov 2026. If this file and any older spec (BUILD-SPEC.md, COMPLETION-PLAN.md) disagree, this file wins.

## What Exter AI is

Exter AI is Exter Media's creative intelligence engine. It watches the public ads of a brand and its competitors, reads every creative with AI, and turns that into ranked angles and ready-to-shoot briefs before any budget is spent.

**The one question it answers:** what should this brand make next, and what is the market evidence for it?

- **Public data first.** Ad libraries, public organic posts and customer reviews. A client's own ad account is an optional extra, used later to calibrate scores.
- **The edge versus Defy and Somin.** Exter does not try to out-collect them. Its edge is the full loop: competitor ads plus customer reviews, into proven-demand angles, briefs and matched creators.
- **Who it serves.** Exter Media's team first, as the research engine inside the agency service. Clients see a clean, read-only report of their own brand.

**What it is not:** a tracker of competitors' sales or conversions (public data cannot show them), a guaranteed performance predictor, or a self-serve SaaS product yet.

## Who uses it and what it must do

Four users, eight jobs. Every screen in Exter should serve at least one of these jobs.

| User | What they do in Exter |
| --- | --- |
| Exter strategist | Sets up a brand and its competitors, reviews the analysis, picks angles, writes briefs, exports reports |
| Media buyer | Chooses which creatives to test next, watches what competitors launch each week |
| Client (read-only) | Sees their landscape, opportunities and briefs; comments |
| Prospect (sales demo) | Sees a teardown of their own brand against 3 competitors |

**The eight jobs, in priority order**

1. **Map the landscape:** which brands advertise in the category, how many ads, which formats, since when.
2. **Understand every creative:** hook, angle, offer, claims, format, audio, creator, with timestamps.
3. **Spot patterns and gaps:** what everyone does, what nobody does, what each brand leans on.
4. **Turn gaps into briefs:** 3 opportunity angles, each with hooks, format, script beats, proof and creator type.
5. **Mine customer voice:** recurring needs, objections and phrases from reviews, linked to angles.
6. **Find creators who fit:** relevance, tone, language, location, engagement consistency, with example posts.
7. **Score creatives:** a best-practice score now; a predictive score once enough history exists.
8. **Monitor and report:** weekly changes (new ads, stopped ads, new angles) and a clean client report.

## Data sources

Phase 1 runs on two official sources only: the Meta Ad Library API and the TikTok Commercial Content API. Both cover ads shown in the UK and EU, and both publish reach, which is what makes performance estimates possible. Everything else waits until these two are live.

**Meta Ad Library API: what it returns** ([field reference](https://developers.facebook.com/docs/graph-api/reference/archived-ad/))

| Data | Fields | What Exter uses it for |
| --- | --- | --- |
| Advertiser | Page ID, page name, beneficiary and payer (EU ads) | Which brand ran it |
| Ad copy | Body text, link titles, link descriptions, link captions (landing domain), languages | Copy analysis, landing pages |
| Timing | Created, delivery start, delivery stop | Days active, launch cadence, survival |
| Placements | Facebook, Instagram, Messenger, Audience Network | Platform mix, expansion to new placements |
| Reach | Total EU reach; reach by location for the EU and the UK | Reach velocity, share of voice, spend ranges |
| Audience reached | Age and gender distribution (UK and EU ads) | Who each ad actually reaches |
| Targeting | Age range, gender, locations chosen (UK and EU ads) | Each brand's targeting strategy |
| Creative file | Snapshot page link only, not the video or image file | Exter opens the snapshot and saves the file |

Coverage: commercial ads shown in the UK or EU, searchable for one year after they ran ([details](https://adsuploader.com/blog/facebook-ad-library-api)). Spend and impressions exist only for political ads.

**TikTok Commercial Content API: what it returns** ([ad details](https://developers.tiktok.com/doc/commercial-content-api-get-ad-details), [search](https://developers.tiktok.com/doc/commercial-content-api-query-ads))

| Data | Fields | What Exter uses it for |
| --- | --- | --- |
| Advertiser | Business ID, business name, country, paid by, TikTok account, follower count | Which brand ran it, brand size |
| Creative | Caption, video file links, image links, call to action, landing page, app download link | Creative analysis (video files come directly, no capture needed) |
| Objective | Campaign objective, for example Sales | Separating sales ads from awareness ads |
| Timing and status | First shown, last shown, active or inactive | Days active, cadence, survival |
| Reach | Unique users seen (rounded, for example "11K"), by country, by age and gender | Reach velocity, share of voice, who it reaches |
| Targeting | Users targeted, countries, age, gender, audiences included and excluded, interests, creator and video interactions, cities, languages, devices, spending power | Each brand's targeting strategy |
| Rejections | Reasons and affected countries for rejected ads | Compliance flags |

Search works by keyword (up to 50 characters) with filters for publish date (from 1 October 2022), country, ad type, status, reach band, age and gender, 10 results per page. There is no advertiser filter, so Exter searches each brand's name and keeps ads whose business ID matches. Field names in TikTok's docs are inconsistent (for example `paid_for_by` vs `paid_by`, `videos` vs `ad_videos`); verify against live responses.

**Neither source gives** spend, impressions, clicks, CTR, conversions or likes on ads. Exter estimates performance from reach, survival and scaling instead.

**Later sources (phase 2):** Google Ads Transparency Center, Instagram and YouTube organic posts, customer reviews, brand websites, and optional client ad accounts.

**Rules for every source**

- Save the video or image file at the moment of collection. Links expire within days.
- Preserve history. Meta API collection adds a dated observation when a stored
  field changes. An identical check advances last_confirmed_at on the latest
  observation instead of duplicating it. Keep the first raw payload and each
  changed payload; later observations may reference the earlier unchanged
  payload. Never delete old rows.
- Show the last successful check and the sample size next to every number.
- A failed source shows as failed with its reason, never as an empty result.

## Public previews and like-for-like comparisons (9 Nov 2026)

Owner-authorised extension to public collection; official reach and dates do not change.
Target an image, video poster or catalogue product image for every collected ad.
Hand new ads to the existing media queue after each successful collection.
Initial preview backfills continue in consecutive budgeted batches, without a daily
cap, prioritising longest-running leaders and high UK reach before new ads. Daily
limits apply to failed retries. Recover from existing paid datasets before buying
another lookup. Unreturned ads can use exact-ID detail lookup across countries,
while the original official UK record and Page remain mandatory. The client target
is at least 95% preview coverage per brand, with one controlled reason for the rest.
Winners defaults to ads with previews; a toggle reveals loading states. Catalogue
templates use stored product-card titles/images without altering official copy. Retry
missing previews daily, with controlled reasons. Show “No preview from Meta” only
after seven distinct failed UK days with a recorded reason. Budget/configuration
pauses do not count as failed media days. Show public image/video coverage on Creatives.

Retain full 720p H.264 videos for priority ads first (30+ days, brand top 20 by
published reach, or launched in the last seven days). With headroom below the
existing 80% disk limit, extend full videos to other known video ads, newest first.
Missing previews take precedence over optional video upgrades. Keep existing actor
result limits, price ceiling, budget guards, files and history.

Keep two separate fields: **media format** is Observed from media (video, static
image, carousel, catalogue); **creative style** remains the existing Modelled
UGC/creator-led/studio classification. **Product categories** are Modelled from
copy, headline and landing-page path using low-cost asynchronous Flash-Lite batches.
Store classification provenance separately; never replace official fields.
Unknown classifications are excluded from comparisons rather than guessed.

Each workspace has editable primary categories in Brand research. The owner's
home-fragrance workspace defaults to home fragrance and candles. Public comparisons
on Home, Competitors, Winners, Formats, Patterns, Creative detail and Briefs default
to **My categories** and **Same format**. Explicit category/format controls and
source-linked sample sizes describe the selected group. This does not filter or
combine private account performance, currencies or reporting scopes.

- Overview tables use format row groups inside one table, ordered by the brand's
  ad count, largest first. Show “Video · you 46 ads · competitors 312”.
- Hide a format group only when both sides have fewer than 10 ads; mention the
  hidden formats once. This visibility rule does not change metric formulas.
- Charts use a format switch, defaulting to the brand's largest visible format.
- Detail comparisons always use the selected ad's own format and a shared product
  category. Rank similar competitor ads by matching angle, then matching offer.
- Brief comparisons require all cited ads to belong to one eligible format group.
- Samples remain fictional, read-only and isolated behind `?demo=1`.

## Getting access: Meta and TikTok

Meta is waiting on Meta; TikTok needs one application, which TikTok says it answers within 2 working days. Exter collects nothing new from either until access is live.

**Meta Ad Library API (inactive today)**

The Exter AI Library app went to Meta App Review on 2 Nov 2026 (most reviews finish within 20 days, so expect it by about 22 Nov). Separately, the API still refuses the account with error 2332002, which has been reported to Meta with trace IDs.

1. **Before activation:** Codex builds and tests the connector on recorded sample responses. Browser capture keeps saving creative files.
2. **Activation day:** when the test query returns ads, generate a fresh token, extend it to 60 days, and add it as `META_ACCESS_TOKEN` on exter-ai and exter-worker in Render.
3. **Same day:** backfill the last 12 months for every watchlist brand, then collect daily at 3am.
4. **First week:** reach velocity, share of voice and spend ranges switch on; Working Score confidence rises from Medium to High.
5. **Within 60 days:** replace the token with a Business Manager system-user token so collection never stops on expiry.

**TikTok Commercial Content API (approved, wiring in progress)**

1. **Account:** create a TikTok for Developers account with the official Exter Media email.
2. **Application:** apply on the [Commercial Content API page](https://developers.tiktok.com/products/commercial-content-api), describing Exter Media as an agency researching UK and EU ad transparency data. TikTok's page names "the public and researchers" and says nothing about commercial use, so ask TikTok in writing whether agency use is allowed.
3. **Keys:** on approval, add the client key and secret to Render as `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`.
4. **Connector:** search each brand's name, keep ads whose business ID matches, fetch full details, and download video files at once (the links are signed and expire).
5. **If TikTok says no to agency use:** keep TikTok out of client reports, ask what terms they would accept, and use third-party library readers only if TikTok's terms allow it.

## TikTok public activation (23 Nov 2026)

The owner confirms API approval and client credentials on exter-ai and exter-worker.
This authorises TK-01..07 below; fixtures do not confirm live endpoint access.

- **TK-01 Identity:** discover advertiser IDs and names, then compare landing-page
  domains from ad details. Automatically confirm only an unambiguous domain-backed
  match; otherwise show up to three choices and manual business-ID entry. Include
  each configured competitor, preserve manual overrides and separate Meta identities.
- **TK-02 Collection:** use durable jobs at 03:00 Europe/London, a fixed rolling
  twelve-month window per run, all activity states and GB plus selected EU markets.
  Resume search_id with exactly the original filters. Search the advertiser name
  and retain only confirmed business IDs. Commit small steps, use shared pacing and
  budget guards, and keep change-only history. Missing reach is never zero.
- **TK-03 Media:** retain API images/videos immediately through the existing bounded
  media store and authenticated web broker. No paid scraper. Generate posters,
  respect disk limits, preserve files, and show per-brand coverage and failure reasons.
- **TK-04 Research:** include TikTok in Creatives, detail, Winners, Patterns and
  Competitors. Default comparisons stay within one platform, category and format;
  explicit All browsing never creates a combined cross-platform performance score.
  Working Score uses the existing four-signal formula and weights, dropping missing
  organic/concept signals. Show confidence, sample and each assessed signal.
- **TK-05 Analysis:** send retained TikTok creatives through the same video/image
  analysis and fixed-factor profiling as Meta. Reuse analysis deduplication,
  inference budgets and uncertain-start guards; do not replace the pipeline.
- **TK-06 Health:** show credentials configured separately from successful access,
  last successful request, ads/media per brand, run progress and safe source errors.
  Strip credentials and URLs from provider errors; cap text at 300 characters.
- **TK-07 Live gate:** CI uses fixtures only. After deployment, explicitly run a
  ten-ad ION8 GB smoke collection, with normal matching, files and screen projection.
  Do not claim live verification or start the smoke test before deployment.

TikTok rounded reach remains a reported rounded value, labelled Estimated when
used numerically. Exact published counts are Observed. Its first/last shown dates
and status stay distinct; an active last-shown date is not a delivery stop.
Official contracts: [query](https://developers.tiktok.com/doc/commercial-content-api-query-ads),
[advertisers](https://developers.tiktok.com/doc/commercial-content-api-query-advertisers),
[details](https://developers.tiktok.com/doc/commercial-content-api-get-ad-details).

## What Exter reads from every creative

Exter analyses each unique creative once. Free open-source tools extract what is said and shown, a low-cost model picks the fixed values, and only unclear cases get full video analysis. Fixed values make ads countable across brands; a short note explains each choice.

| Field | Allowed values | Example: Valentte ad 1321091253011155 |
| --- | --- | --- |
| Format | UGC, creator-led, founder-led, studio product, lifestyle, motion graphics, static graphic, mixed | Studio product |
| Hook type | Offer-led, scarcity or restock, problem, question, bold claim, social proof, demo, testimonial, unboxing, trend | Scarcity or restock ("sells out fast, back now") |
| Angle | Value or bundle, urgency, gifting, quality or luxury, problem-solution, identity or values, social proof, newness, seasonal | Value or bundle, plus urgency |
| Offer type | Percent off, price drop, bundle or multibuy, free gift, free shipping, none | Bundle plus percent off (£39.99, over 50% off) |
| Claims | Each claim tagged: price, comparative, superlative, performance, provenance, values, social proof | "Made in the UK" (provenance), "5 Star Reviews" (social proof) |
| Audio | Voiceover, on-camera speech, music only, music plus voiceover, silent | Voiceover |
| People | Person on camera; talking to camera | No person on camera |
| Pacing | Length, cuts in first 3 seconds, seconds until product appears, captions on or off | 32 seconds, captions on |
| Text | Full transcript and on-screen text, each with timestamps | 8 spoken lines, 11 text overlays |
| Call to action | Exact CTA words | "Tap below to shop yours before it's gone" |
| Creator | Creator handle, only with proof (branded-content label or visible handle) | None |

**Rules**

- Comparative and superlative claims ("8x stronger than other reed diffusers", "UK's best") get a flag: may need substantiation under ASA rules.
- Background song lyrics are never treated as a voiceover.
- Unsure means "unknown", never a guess.
- A field is shown to clients only after it matches human labels on at least 90% of a 200-ad test set.

**How a video is analysed**

| Step | Tool | Output | Cost per ad |
| --- | --- | --- | --- |
| 1. Deduplicate | File hash and visual fingerprint | Each creative analysed once, however many ad IDs use it | Free |
| 2. Cut and sample | ffmpeg, PySceneDetect | Length, aspect ratio, scene cuts, cuts in the first 3 seconds, keyframes (one per cut, plus 3 a second in the first 3 seconds) | Free |
| 3. Speech | faster-whisper (open-source Whisper) | Timestamped transcript and language | Free |
| 4. Audio type | Audio classifier (YAMNet) | Voiceover, music only, music plus voiceover, silent; song lyrics never counted as voiceover | Free |
| 5. On-screen text | RapidOCR on keyframes | Timestamped overlays, captions on or off, prices and offers shown | Free |
| 6. People and product | Face detection; image matching against product photos from the brand's site | Person on camera, talking to camera, seconds until the product appears | Free |
| 7. Classify | Gemini 3.1 Flash-Lite, given steps 2 to 6 plus 8 low-resolution keyframes; thinking off, labels only | Format, hook type, angle, offer, claim types, CTA | About £0.0008 |
| 8. Escalate | Gemini Flash on the full video, only for low-confidence results and each week's top 10 ads | A second opinion on hard cases | About £0.013, on roughly 1 ad in 10 |

"Free" means no per-ad fee: steps 1 to 6 run on the Render worker Exter already pays for (Standard plan, 2 GB). Step 7 is priced at Flash-Lite's $0.25 per million input tokens and $1.50 per million output tokens ([pricing](https://www.usagepricing.com/blueprint/activity/google-gemini-2026-07-28-gemini-36-flash-ai-plus)); batch mode halves it.

**Cost per 1,000 creatives**

| Method | Cost |
| --- | --- |
| Current: Gemini Flash watches every full video at 3 frames a second | About £13 now; about £27 after Google's price rise on 1 Jan 2027 |
| New default: free extraction, Flash-Lite labels in batch mode, 1 in 10 escalated | About £1.70 to £3.50 |
| Fully free: free extraction plus an open model ([Qwen3-VL](https://freeapihub.com/ai-models/qwen3-vl), Apache 2.0) on Exter's own computer | £0 in fees; slower, needs a capable machine |

**Why quality holds:** transcripts and on-screen text come from tools built only for that job, and the model only chooses labels from that evidence. The new pipeline replaces the current one only if it matches the current method's accuracy within 2 points, field by field, on the 200 human-labelled ads.

## What Exter works out from public data

Public data never shows sales, so Exter infers performance from what advertisers do with their own money. Brands see their sales and keep paying for ads that work; how long an ad runs, how often it is copied and how widely it reaches are public signals of that decision.

| Metric | How it is calculated | Type | Needs |
| --- | --- | --- | --- |
| Days active | Stop date (or last seen) minus start date | Observed | Any collection |
| Relative longevity | Days active divided by the brand's median days active | Estimated | 10+ ads, 3+ stopped, for that brand |
| Reach per day | Published UK reach, or EU reach when UK is absent, divided by positive days running; an average over the saved period | Estimated | Published reach and running dates |
| Duplicates | Number of ad IDs using the same video or image file | Observed | Media saved |
| Iteration count | New versions of the same concept launched within 45 days | Estimated | AI analysis |
| Estimated impressions | Reach multiplied by a frequency range you set | Estimated, shown as a range | Meta or TikTok reach |
| Estimated spend | Impressions divided by 1,000, multiplied by a CPM range from your benchmarks | Estimated, shown as a range | Meta or TikTok reach |
| Modelled reach | For ads without reach: a model trained on ads that have it; hidden if its error is above 50% | Modelled | Meta or TikTok reach |
| Share of voice | A brand's estimated impressions divided by the whole watchlist's | Estimated | Meta or TikTok reach |
| Organic engagement | Engagements per view, or per follower; the two are never mixed | Observed | Organic sources |
| Proven-ad signal | Ran 30+ days, top third of the brand's longevity, and scaled (copied or iterated) | Estimated, rules-based | Collection history |
| Creative score | 0 to 100 against a best-practice checklist (hook in 2 seconds, product early, captions, clear offer, CTA, proof) | Estimated, rules-based | AI analysis |
| Predictive score | Likelihood a new creative becomes a proven ad, learned from creative features | Modelled | About 3,000 resolved ads from 30+ advertisers |
| Opportunity score | How often customers raise a need, against how few competitors address it | Estimated | Reviews plus AI analysis |
| Creator fit | Relevance, tone, language, location and engagement consistency, each shown separately | Estimated | Creator posts |

**The predictive score ships only when it earns it:** trained on older ads, tested on newer ones, beating simple baselines (AUC of at least 0.70). Until then the screen shows the rules-based proven-ad signal, labelled as such.

## Which ads are working: the Working Score

Every ad gets a Working Score from 0 to 100, recalculated daily and reported weekly. It ranks ads by how much their advertiser is backing them, which is the best public proof that an ad sells.

**Refresh:** daily once the Meta and TikTok APIs are connected (collection runs at 3am), weekly reporting on Mondays. Public sources update daily, so "real time" means within 24 hours.

**The four signals**, each turned into a percentile (0 to 100) against the same brand's other ads, so a small brand is not punished for spending less than a big one:

| Signal | What it measures | Calculation | Weight |
| --- | --- | --- | --- |
| Survival (S) | The advertiser keeps paying for it | Days active divided by the brand's median days active; ads still running are handled as unfinished, not short | 35% |
| Scaling (C) | The advertiser is putting more behind it | Duplicates (same file in several ad IDs) plus new versions of the same concept within 45 days | 25% |
| Reach velocity (R) | How fast it reaches people | UK and EU reach divided by days active (Meta reach or TikTok unique users seen) | 25% |
| Organic response (O) | How people react when it also runs as a post | Engagements divided by views, against the brand median | 15% |

```latex
\text{Working Score} = \frac{0.35\,S + 0.25\,C + 0.25\,R + 0.15\,O}{\text{sum of weights of available signals}}
```

When a signal is missing (no reach yet, no matching organic post), its weight is dropped and the rest are rescaled, and the confidence label falls.

| Label | Rule |
| --- | --- |
| Proven winner | Score 75 or more, and running 30+ days |
| Rising | Under 14 days old, and top third of the brand for reach velocity or already duplicated |
| Steady | Score 40 to 74 |
| Switched off fast | Stopped within 7 days of launch: likely a losing test |

**Confidence:** High when reach is available and the ad has been observed for 21+ days; Medium with survival and scaling only; Low under 7 days of history. Confidence is shown next to every score.

**Calibration:** for Exter Media clients who connect their ad account, compare the score with real ROAS and CPA every month and adjust the weights. The score is never described as sales or ROAS.

Automatic brand setup follows [AUTOMATIC-ONBOARDING-SPEC.md](AUTOMATIC-ONBOARDING-SPEC.md)
(BO-01 to BO-07): website understanding, domain-backed Page confirmation, verified
UK competitors and budgeted collection/enrichment. Manual overrides remain authoritative.

## Brand vs competitors: what is missing and what to work on

Exter compares the brand with its competitors on the same fields, then turns the differences into a ranked list of what to test, scale, fix or stop.

**Scorecard (brand against the competitor average, every week)**

| Metric | Calculation |
| --- | --- |
| Share of voice | Brand's estimated impressions divided by the watchlist total; before the Meta API, share of active ads |
| Activity | Active ads, new ads this week, ads stopped this week |
| Staying power | Median days running; share of ads that are proven winners |
| Testing pace | New concepts per month; versions per concept |
| Creative mix | Share of ads by format, hook type, angle, offer type and claim type |

**Three numbers behind every recommendation**, worked out for each value of each field (for example the angle "gifting"):

- **Usage gap:** competitors' share of ads using it minus the brand's share, in percentage points.
- **Category win rate:** proven winners using it divided by all category ads using it (only when 10+ ads use it).
- **Customer demand:** share of the brand's reviews that mention the matching need or objection.

```latex
\text{Priority} = \text{category win rate} \times \text{usage gap} \times (1 + \text{customer demand})
```

**What each result means**

| Action | When | What Exter suggests |
| --- | --- | --- |
| Test now | High category win rate, brand uses it 15+ points less than competitors | A brief with 3 variants, linked to the competitor ads that prove it |
| Scale | The brand's own winners sit in an angle competitors barely use | More versions of the winning concept, new creators |
| Fix | The brand uses it a lot but wins less than the category | New hooks or formats for the same angle |
| Reduce | Low win rate everywhere, and the brand overuses it | Move budget to Test now items |
| Watch | A competitor angle that is new or rising this week | Note in the report; test if it is still rising next week |

The top 3 priorities each week come with the numbers, 3 example ads and a ready brief.

## The weekly report

Every Monday at 6am, Exter freezes a weekly data pack per client brand covering the previous 7 days (Excel, CSV and chart images). Exter Media writes the client report from it; the pack covers everything below, with definitions and sample sizes.

1. **Headline:** 3 findings in one sentence each, with the number behind each one.
2. **Top working ads:** the 5 highest Working Scores for the brand and for each competitor, with thumbnail, score, label, confidence and the signal that drives it.
3. **Rising this week:** new ads already scaling fast, brand and competitors.
4. **What changed:** ads launched and stopped, new concepts, new offers, shifts in angle mix, share of voice up or down. Campaigns launched and ended this week, with offers.
5. **Offers:** share of new ads with an offer and the deepest discount, per brand, against the same week last year.
6. **Brand vs competitors scorecard:** this week against last week.
7. **What to work on:** the top 3 priorities (Test now, Scale, Fix, Reduce), each with its numbers, 3 example ads and a linked brief.
8. **Last week's tests:** how the brand's newly launched ads are doing on the Working Score.
9. **Data coverage:** ads observed, sources checked, last successful check, what is estimated and why.

Every number in the report opens its ads and its calculation. Each week is saved, so trends build up month on month.

## Market activity layer (added 16 Nov 2026)

Exter ranks individual creatives. This layer adds the campaign-level view agencies plan with: what each competitor is running, with which offers, how this compares with last year, and what to do this week. It reuses data Exter already collects wherever possible.

**1. Weekly opportunities (Home)**

Every Monday, Exter writes up to 3 opportunity cards per client brand. Each card has:

- A one-line play, written as an action ("Put the refill kit in your gifting ads this week").
- Tier (1 to 3) and timing (This week, Next 2 weeks, Plan for next month).
- The evidence: the numbers behind it (Working Score winners, usage gap, offer share, creator trend size, last year's timing), each one opening its ads or posts.
- What changed since last week, and whether last week's suggestion was acted on.
- What to do: 2 to 4 specific steps (how many ads, which format, which campaign, which creators, which words customers use).
- Sources and a link to the brief.

Cards expire when their trigger stops being true. Opportunities and briefs keeps the full history.

**2. Campaigns**

Exter groups each brand's ads (and later posts, emails and creator content) into named campaigns. The grouping signals are: same landing page or collection, same stated offer, same theme or product, launch dates within 14 days, and similar copy. AI names each campaign ("Black Friday Sale, up to 50% off"). Each campaign shows its brand, dates, status (live or ended), pieces by channel, active ads, offer and depth, products featured, its top ads by Working Score, and a weekly launch chart. Labelled Estimated, because the grouping is inferred. Strategists can merge, split or rename campaigns.

**3. Offer tracking**

For every new ad, Exter reads the stated offer from the copy, headline and on-screen text: percent off, money off, bundle, free gift, free delivery, discount code, buy one get one, or none. It also reads the depth ("up to 50%"). Weekly per brand, it shows: the share of new ads with an offer, the mix of offer types, and the deepest discount stated. Observed from the ad text. Feeds the scorecard, campaigns and opportunities.

**4. Same period last year**

For any date range, Exter shows each brand's campaigns and stated offers in the same weeks last year, with their dates and length. It uses the ad library's history where it keeps it (EU-delivered ads, and UK where available) plus Exter's own saved history. Missing sources are named, never filled in. This is used to plan seasonal moments (Black Friday, Christmas, January sale, Mother's Day).

**5. Creator trends**

Exter tracks public creator and press posts that mention or tag the client brand and its competitors (Instagram and TikTok first). Each post is classed as paid (#ad, paid partnership), gifted, affiliate (discount code), brand partnership or earned. Weekly per brand: creator posts by type, creator size, views and interactions, and discount codes seen. Trends: recurring themes across posts (for example "Black Friday wishlists"), with the posting accounts per week, total reach and phase (Emerging, Rising, Steady, Fading), plus the top posts. These creators feed the Creators screen as warm candidates.

**6. Product and review signals**

Per competitor website (product feeds where public): product launches, removals, low stock, stockouts, restocks and markdowns, weekly. Per brand: review rating and count, with change over time. These are used as evidence in opportunities (for example "competitor stocked out of X"). Phase 2. Collected within the data-provider budget, with UK GDPR rules unchanged.

**Order:** 1 to 3 first (they use ads already collected), then 4, then 5 and 6. None of this starts until the core loop works on real data: Winners, creative breakdown, Patterns, briefs.

## Creator Sales Signal and ROAS forecasting

Owner-authorised extension, 20 November 2026. These items extend Creators without
changing its strict individual-creator screening, data budgets or privacy rules.
Sales Signal is an **Estimated research checklist**, never ROAS, verified sales,
a conversion prediction or permission to weaken the existing Results gate.

### CP-01 Creator ad evidence

Link only directly supported creator identities: partnership/co-author or
whitelisted creator handles/profile links, explicit ad-copy credits, and visible
handles with recorded on-screen timestamps. A name, face, ordinary brand mention
or a guessed handle is insufficient. Copy credits need wording such as “with”,
“by”, “featuring” or a creator-credit label beside the handle. Keep the proof kind,
short supporting quote/timestamp, source ad, brand and check date. Several proof
kinds for one ad count as one ad; one creator can feature in many ads.

Per creator show featured ads, brands, days running, exact creative/copy versions,
published UK reach, real Working Score when available, and published reached
age/gender/country groups. Never invent a Working Score. This is the audience of
the linked ads, not a demographic inference about the creator or their followers.
Per-ad reach can overlap; totals describe published ad reach, not unique people.
Archive IDs never establish owned-account ad identity. Build links in bounded
background index chunks, including existing ads on deploy, not raw scans on reads.

### CP-02 Creator Sales Signal

Version `creator-sales-v1` is a provisional deterministic checklist needing outcome
validation. Its five maximum weights are: ad backing 35, repeat brand use 20,
sponsored response 15, audience fit 20 and authenticity 10. Each part is normalised
0–100. Overall score = sum(part value × available weight) / available weight,
rounded to an integer. Missing parts drop out, never fail or earn free points.
Coverage is available weight / 100; show Provisional below full coverage. High
confidence requires >=80% coverage and >=10 distinct ads; Medium requires >=50%
and >=3 ads; otherwise Low. These are evidence sufficiency labels, not probabilities.

- Ad backing: mean of the median real Working Score and longevity, each half of
  the 35 weight. Longevity = min(longest observed days / 90, 1) × 100. Omit either
  missing half and reduce coverage. These are advertiser-backing signals only.
- Repeat brand use: share of linked brands with at least two dated campaign
  bursts, separated by 30 days, ×100. Require explicit partnership/whitelist proof
  or reported campaigns. Ad copies/versions within a burst are not separate deals.
  The interface calls this repeat brand use; it cannot prove payment or a contract.
- Sponsored response: median post engagement / median organic engagement / 2,
  capped at 1, ×100. Use dated likes+comments divided by the same checked follower
  count. Need at least three disclosed paid posts and three organic posts within
  the latest twelve. Gifted/unclear posts are excluded from the organic baseline.
  A zero or absent organic baseline leaves this part unassessed.
- Audience fit: equally weighted available subparts: published UK share of linked
  ads' country reach; fraction of the brief's niche terms matched in saved public
  text; overlap with requested reached ages/genders, when explicitly selected.
  Do not use the creator's likely base as their audience's country. A UK-only
  publication does not prove 100% of the whole audience is UK. Mark country reach
  as a published sample. Missing subparts reduce the available 20 weight.
- Authenticity: reuse the existing assessed comment/history risk check: 100 when
  assessed with no flags, 0 with recorded flags, otherwise unassessed. This cannot
  prove fake followers or fraud.

Show earned/available weight, confidence, each formula and its source counts.
Example: “3 competitor ads, longest 74 days, 9 versions”. All counts open those ads.
Keep original observation dates and metrics. Saved segments and exports share the
same Sales Signal filter. No Sales Signal can admit a rejected creator to Results.

### CP-03 Discovery controls

Add a plain-English brief helper that proposes supported filters and displays them
before any paid search. Parse country, follower range/tier, selected content style,
niche and minimum Sales Signal; unrecognised requests stay visible as not applied.
It does not silently execute a search or use niche terms for account-name searches.
“Find creators like these” accepts one to three valid handles, using the existing
budgeted seed discovery. “Find creators for this brief” carries the selected stored
opportunity's category, creator profile and format into an editable search brief.
Keep the existing price quote and explicit Find creators step. Support sort/filter
by Sales Signal; missing scores sort last. Screening rules always apply first.

### CP-04 Own-account outcomes and history import

Observed spend, ROAS, CPA, hook and hold rates use shared/owned-metrics.ts and its
minimum samples, only for the connected workspace's owned ad IDs with explicit
partnership/whitelist identity. Never match archive and owned IDs by numeric
coincidence. Preserve account, currency, attribution, event, category, format and
dates as separate cohorts. Missing identity can be confirmed against an owned ad
in Creators; confirmation does not turn a public ad into an owned record.

Import CSV columns: creator_handle, brand, platform, start_date, end_date, spend,
revenue, roas, cpa, content_type. Optional campaign_id, purchases and ad_ids support
stronger checks and deduplication. Select currency, category, account/reporting
scope and product in the import form. Only the workspace's own brand is allowed;
never import competitor outcomes. Non-negative finite values, valid inclusive
dates, handles and formats are mandatory; empty optional metrics remain missing.
If spend and revenue exist, ROAS must match revenue/spend within rounding tolerance.
If purchases exist, CPA must match spend/purchases. Reject invalid rows atomically,
report row numbers and retain prior imports. Duplicate campaigns are idempotent;
conflicting revisions require a new campaign identifier. Label “Observed · imported”
and distinguish it from synced account reporting. Imports never invent purchases,
video views or impressions, and cannot establish an ad-level validation gate.
Store the Sales Signal feature snapshot only when recorded before campaign start;
late retrospective features cannot enter forecast training.

### CP-05 ROAS forecast training and publication

Training is explicit, bounded and off web startup. Only after at least 50 distinct
creators have resolved own-brand outcomes within one reporting cohort may Exter fit
a regularised log(1+ROAS) regression on the five Sales Signal inputs and missingness
flags. Freeze features before campaign start, and outcomes before the holdout.
Hold out the newest 20% of creators in time order; no creator/family crosses the
split. Reserve the newest fifth of the earlier creators for range calibration;
fit coefficients on the remaining earlier creators only. Predictions use only training data. Save model version, coefficients,
cohort, feature times, split dates and training IDs. Report held-out mean absolute
error against a training-median baseline and an empirical 90% error range. Do not
use training error as confidence or fit the final model on the holdout.

Fifty creators permit training, not publication. The existing AC-04 gates remain:
3,000 independent resolved holdout ads, account/category/format separation, AUC
>=0.70 for beating the account benchmark and passing calibration, from real owned
outcomes. Imports without those linked verified ad outcomes cannot release that
gate. A continuous forecast additionally needs held-out absolute error better than
the median baseline and >=85% coverage of its stated 90% range. Show validation
score, sample, version, range and confidence whenever a forecast is published.
Fixtures never open a live gate. Keep unvalidated forecasts out of cards, exports
and client reports. Below 50 show “Forecast available after 50 creator outcomes
(X so far)”. Above 50 but before validation say “Forecast is in validation”.
Expose model checks on Settings > Accuracy; never call a public Sales Signal ROAS.

### CP-06 Privacy and safety

Public professional profiles and explicitly published business contacts only.
No personal contacts, follower lists or inferred sensitive traits. Public ad reach
demographics describe published ad audiences only. Keep workspace access, deletion,
suppression, retention and fixture/sample isolation unchanged. Delete creator also
removes their new association/profile data and training artefacts containing it.
No outreach, provider calls from reads, budget increases or official reach/date
changes are authorised by this extension. Fixtures are not live verification.

## Organic TikTok tracking (29 November 2026)

Owner-authorised extension: TikTok now; Instagram later through the same platform
interfaces. Public brand and creator posts are separate from ads and owned-account
outcomes. Existing collection, media, analysis, budget and accuracy gates remain.

### OR-01 Official accounts

For each workspace brand and configured competitor, discover its official handle
from its own website links, published Meta Page links, or exact-name profile
candidates whose bio links to the saved domain. Auto-confirm only a domain-backed
match. Otherwise show Needs one click, the source and manual entry. A manual
confirmation is recorded separately from automatic domain proof. Replacing an
account invalidates old job revisions without deleting collected history.

### OR-02 Public posts and cost approval

Use the existing server-side provider client with APIFY_TIKTOK_ACTOR_ID and the
Render-only APIFY_TOKEN. Support the documented profile/search/hashtag/video input
contract; reject unsupported actor configuration rather than guessing inputs.
Before enabling collection, show the maximum posts per step, number of steps,
estimated maximum GBP hold, remaining shared budget and the actor's charge cap.
Store that approved plan on the account. Start with a 90-day backfill; collect
and refresh that rolling window daily in the existing 03:00 Europe/London slot.
Changes to account identity, actor or charge bounds need a fresh estimate.

Use durable jobs with leases and revision checks, resumable provider runs and
bounded result pages. Reserve before each paid start, persist its checkpoint
before dispatch, never replay an uncertain start, reconcile authenticated final
usage, and release unused reserve. A failed status read never aborts a paid run.
Keep partial results after timeout/abort. Apply the existing provider budget,
rate pacing, disk checks and authenticated web media broker. No provider calls
from page reads, startup or fixtures; collection needs explicit cost approval.

Save only public post ID/URL, author handle, publication date, caption, hashtags,
sound ID/name, published views/likes/comments/shares/saves, duration and format.
Missing counts are null, including saves. Preserve dated change-only observations
and a latest-read record; a repeated state only advances last-confirmed time.
Retain bounded video/image/poster files immediately, content-addressed and deduped,
with the existing 720p and 80% disk controls. Never persist temporary media URLs,
provider datasets, tokens or raw provider error bodies. Failed downloads retain
a controlled reason and can be retried without buying unrelated posts again.

### OR-03 Creator references and disclosures

Discover public creator posts using the official handle, editable brand hashtags,
brand-name queries and authors already seen in ads. Keep a post only when its
caption, tags, mention or official brand_names explicitly references that brand.
Use exact token/phrase boundaries; category-only matches and unrelated substring
matches are rejected. Account discovery is separate from post discovery.

Query the approved Commercial Content API's commercial_content endpoint for
known creator handles. Its documented country coverage excludes UK creators;
use its supported ALL/EEA coverage, show that limitation, and never infer a UK
partnership from absence in that register. It supplies labels, named brands and
post links, not engagement counts or downloadable videos. Join by canonical
post ID/URL to public post observations, never by similar caption alone.

Disclosure precedence is paid partnership/#ad/#sponsored, gifted/#gifted,
affiliate/explicit commission or a stated discount code, then earned (no disclosure
found). Preserve all disclosure flags and the matching public words/label.
Earned describes an observed absence of disclosure, not proof of no payment.
A promotional-content label on the brand's own post identifies self-promotion,
not a creator's paid deal. Store source/basis and source dates with each result.
Link creators and their post evidence to Creators as research candidates; this
never bypasses strict qualification or publishes an unqualified creator in Results.

### OR-04 Existing creative analysis

After collection, queue the 20 highest-view brand posts and 20 highest-view
creator-reference posts per tracked brand/window for the existing video/image
analysis and its fixed field taxonomy. The owner confirmed the new 47-factor
schema belongs in a separate following PR. Reuse current fields and validation
without changing prompts here. Store versioned analysis inputs (public post text,
context, format, timing and retained media references) plus a nullable
`profile_version` field, so the next schema can reuse the original inputs.
Do not claim a 47-factor profile exists before that follow-up is implemented.
Rank known views first; missing views
never become zero. Keep the same prompts, model methods, budgets and per-file
reuse. Changed metrics do not rerun a completed analysis of unchanged media/copy.
Protect unknown paid analysis starts; keep failure and coverage visible.

### OR-05 Organic page and calculations

Add Research > Organic, with a brand/competitor selector and URL filters. Use
shared page headers, source pills, tiles, post cards, tables and section spacing
from Creatives/Creators and the design reference rules. No new screen reference
exists for Organic; those existing Exter components define its layout.

Show 90-day post counts, views, engagement, posting frequency, top posts, format,
hook and sound breakdowns, organic vs disclosed paid posts, Creators talking about
[brand], and category creator trends. Counts/bars/rows open the matching stored
posts using URL filters. Use bounded SQL pages and aggregates, never all posts in
web memory. Keep missing-value sections muted and explain gaps once. Source
coverage, sample size, dates and last check accompany comparisons.

Definitions for pure shared functions and matching SQL:
- Interactions = likes + comments + shares, only when all three are known.
  Saves are shown separately; differing source availability cannot change this
  numerator. Engagement rate per post = interactions / positive views * 100.
- Summary engagement = sum interactions / sum views * 100 across posts with all
  required fields and positive views. Show that eligible denominator separately.
  Never mix this with creator follower-based engagement or ad reach.
- Posting frequency = distinct posts / inclusive calendar days in the selected
  window * 7 (posts per week). Partial collection is labelled as a saved sample.
- Views = sum of latest published post views, not unique reach or impressions.
  Reposted copies and repeated references never double-count one platform post.
- Disclosure comparison uses the same eligible per-view definition and window;
  no competitor sales, ROAS or causal uplift is inferred.
- Weekly trends group creator posts in the workspace category by a saved analysed
  theme (Modelled), falling back to explicit non-brand hashtags (Observed).
  Count distinct posting accounts and post IDs per ISO week and sum known views.
  Category-only discovery is forbidden: every included post first references a
  tracked brand. No growth phase is invented when prior-week coverage is absent.

### OR-06 Organic response in Working Score

Keep the existing four weights (35/25/25/15) and availability normalisation.
Link a public ad and post automatically only through the same retained media
hash; otherwise require an explicit saved concept confirmation. Same brand,
platform and format are mandatory. Proposed text/tag similarity alone never
changes scores. Match within the selected category where tags exist.

Use eligible earned, non-promotional post interaction/view rates and the tracked
brand's median, within format and the same 90-day window. Require ten eligible
brand baseline posts and a positive median. A matched ad's organic value is the
median of its eligible matched-post rates divided by that baseline median.
Turn available organic values into the existing same-brand/cohort percentile,
then include the unchanged 15% weight. Missing, disclosed-paid or mismatched
posts leave this component unavailable and the other weights rescale as before.
Show the matched posts, baseline size and concept-link basis. Public post
engagement is Observed; the percentile and Working Score remain Estimated.
No official ad reach, dates, private outcomes or prediction gates change.

### OR-07 Public-data privacy and deletion

Collect public posts and minimal public professional profile handles only.
No private accounts, DMs, follower lists, individual commenters, personal contacts
or inferred sensitive traits. Store counts, not comment text. Restrict retained
media and source reads to the existing authenticated workspace. Provide stop,
account removal and post/creator deletion with suppression so daily jobs cannot
immediately reimport deleted records. Exclude deleted material from scores,
trends and creator evidence. Keep unrelated ads, outcomes and cost history.
Fixtures are not live verification and never release accuracy or own-account gates.

Provider contracts checked 29 November 2026:
[TikTok commercial-content query](https://developers.tiktok.com/docs/en/commercial-content-api-query-commercial-content),
[profile scraper input](https://apify.com/clockworks/tiktok-scraper/input-schema).

## Ad and creator profiling

Owner-authorised follow-up, 29 November 2026. This extends organic tracking
OR-01..07. Build the shared schema and ad/organic profiling now. Creator profile
aggregation, creator matching and narrative generation belong to the following
PR; schema support for a creator does not enable those features.

### PF-01 Shared 47-factor schema

One versioned schema serves ads, organic posts and creators. Each factor stores
`value` (null when unsupported), evidence (timestamp, exact quote or public source),
confidence (null when unassessed) and basis: **Observed** or **Estimated**. Model
confidence is not measured accuracy. Do not turn absent facts into zero or model
opinion into a source fact. A profile includes entity/workspace identity, schema,
prompt/model/settings provenance, input/media hashes and creation time.

| Group | Factors | Count |
| --- | --- | --- |
| A Audience | Primary persona; secondary persona; age band; gender skew; life stage; role; price tier; location/culture; interests; lifestyle/values; identity/subculture | 11 |
| B Psychology | Main pain point; secondary pain points; desired outcome; job to be done; emotional driver; objection addressed; buying occasion; awareness stage; market sophistication | 9 |
| C Message | Theme; angle; hook type; hook text (first 2 seconds); main claim; claim type; proof type; offer type; offer depth; call to action; tone; story structure | 12 |
| D Execution | Format; length; who is on screen; their age/gender; setting; production style; pacing; audio; captions/on-screen text; product first appearance; language/accent | 11 |
| E Delivery | Published age/gender reach; targeting chosen; placements; dates/season | 4 |

Persona, life stage, pain point, emotional driver, awareness stage, story structure
and setting use versioned controlled vocabularies. Every vocabulary includes
`Other`, which requires the person's free-text description. Null remains distinct
from Other. Secondary personas/pain points may contain several choices. Other
factors use bounded text, structured published facts, numbers or arrays as defined
in the shared schema. Timing is seconds within the retained video's duration;
first-two-second hook evidence must lie in that interval. Quotes must be tied to
the supplied copy/transcript/on-screen text, not invented sources.

Initial vocabularies are Exter's implementation choices, not performance rules:
- Persona: Gift buyer, Home enthusiast, Parent, Value seeker, Professional,
  Self-care buyer, Outdoor enthusiast, Creator, Other.
- Life stage: Student, Early career, Parent of young children, Parent of teens,
  Mid career, Empty nester, Retired, Other.
- Pain point: Cost, Time, Convenience, Quality, Choice, Confidence, Comfort,
  Waste, Performance, Other.
- Emotional driver: Relief, Belonging, Pride, Joy, Security, Trust, Curiosity,
  Nostalgia, Urgency, Other.
- Awareness: Unaware, Problem aware, Solution aware, Product aware, Most aware,
  Other.
- Story: Problem and solution, Demonstration, Testimonial, Before and after,
  Day in the life, Founder story, Comparison, List, Unboxing, Offer first, Other.
- Setting: Home, Kitchen, Bathroom, Studio, Shop, Outdoors, Office, Car, Gym,
  Mixed, Other.

### PF-02 Map current analysis and source facts

Existing fixed-taxonomy hook type, angle, offer, claims, format, audio and creator
attribution remain canonical. Map their values/evidence into the profile, with
analysis/source pointers; never ask the model to create a competing taxonomy.
Legacy `format` describes production (studio/UGC/etc.); map that to Production
style. Media container format (video/image/carousel/catalogue), duration, published
reach, advertiser targeting, placements and dates come from stored source/media
metadata. Existing model-generated tags/transcription stay Estimated in this
schema. Retain their original taxonomy/provenance outside the profile unchanged.
Creator credit does not prove an on-screen identity. Published targeting does not
prove the audience reached. Do not infer a person's age, gender or sensitive
identity from appearance; use an explicit statement or leave the factor null.
Audience hypotheses describe the creative's message, not a real person's traits.

### PF-03 Extend the existing analysis on eligible content

Extend the current native video/image prompt only for eligible profiling jobs.
Request remaining factors alongside the original validated fields; map canonical
fields/facts on the server. Keep the existing model, processing mode, retained
media, accounting and AI budget guard. The extension has its own version included
in cache/config identity, so historical paid analyses remain readable and never
silently recoded or mistaken for the new profile.

Eligible ads: existing Proven winner or Rising Working labels, plus the top 50
public ads per brand/platform, ranked by Working Score when available, then UK
reach, running duration and stable ID. Missing scores never imply poor performance.
Top organic posts use OR-04's top 20 brand and 20 creator posts by views per account.
Queue in bounded SQL batches after indexing/media/analysis and at the existing
daily slot. Only retained, complete media can start profiling; missing media stays
pending with its real fix. Check the AI budget before every dispatch. Persist the
start checkpoint, native attempt and original inputs before work. Ambiguous starts
keep their hold and never automatically start another paid request.

### PF-04 Storage and replay hooks

Store append-only profile versions and corrections, plus a bounded current view.
Inputs include safe public copy, source facts, category/brand context, native field
references and retained media hashes/references, never temporary download URLs or
provider credentials. Organic posts use their saved `analysis_inputs` and
`profile_version`. Repeated equal inputs/version reuse a profile; changed media,
copy or profile prompt creates a new version and preserves the old one. A restart
recovers a recorded attempt; it cannot erase or replay unknown paid work.

### PF-05 Correction and field accuracy

Creative detail exposes **Correct a tag** for each factor. Store the original
machine value, human correction, evidence, exact input/media identity and version;
never rewrite the source or history. A correction is not a validated prediction.
Keep a correction's judgement Estimated even when a human supplied it.

Add persona, pain point, emotional driver, awareness stage and story structure to
ACCURACY-SPEC's tag measurements. Every Estimated profile factor has its own
version/format-specific gate: at least 200 independent blind human labels and
90% exact agreement. Unsupported machine values count as mistakes; disputed or
uncertain labels are excluded transparently. In-product corrections may improve
a profile but are not blind test labels and cannot release a gate. Fixtures never
release client access. Missing measurements fail closed.

### PF-06 Creative detail and client publication

Show **Creative profile** on Creative detail, grouped A Audience through E
Delivery, with values, basis, confidence and source/quote/timestamp evidence. A
missing factor stays Not assessed with one section explanation. Video timestamps
seek the retained player where possible. Keep the existing layout/components and
move methodology behind About this data/How profiling works. Organic post details
use the same schema/rendering. Creator display/aggregation waits for the next PR.

Internal users may inspect Estimated factors with their unvalidated status.
Client views, links and reports exclude each Estimated factor until its exact
field/version/format gate passes. Observed facts remain source-labelled. Apply the
same server-side publication function everywhere; query parameters or a client
flag cannot promote a failed gate. Existing likelihood/ROAS gates and all Working
Score/Creative score formulas remain unchanged.

### PF-07 Privacy and boundaries

Use retained public media and approved account facts only; do not identify faces,
infer protected traits, claim sales from public ads or scrape extra personal data.
Deletion/suppression removes matching organic profiles and prevents late writes.
Keep unrelated ads, media, paid analyses, source facts and cost records. No new
model or creator discovery source, outcome prediction, matching, narrative or
client gate release is authorised by this profiling implementation.

## Platform screens

Fourteen screens, one per job. The rule across all of them: every number and every finding opens the ads behind it.

| Screen | What it shows | What you can do |
| --- | --- | --- |
| Brands | All client and prospect brands, last checked, alerts | Add a brand, its competitors and category keywords |
| Overview | 3 weekly opportunity cards; ads collected, active and analysed; format mix; top hooks and angles; what changed this week | Click any number or finding to see its ads |
| Campaigns | Live and ended campaigns per brand, with offer, dates, channels and top ads | Merge, split or rename campaigns |
| Last year | Campaigns and offers in the same weeks last year | Choose a date range |
| Creative library | Gallery of every ad as a thumbnail with format, days running and 2 to 3 tags | Filter by brand, format, hook, angle, offer, UGC; search transcripts and on-screen text |
| Ad detail | The video or image beside its full analysis | Play, jump to a timestamp, open in Meta Ad Library, previous and next ad |
| Competitors | The brand against 3 to 5 competitors: activity, longevity, format mix, hooks, angles, offers, UGC share | Switch metrics, open example ads per brand |
| Patterns | Bar charts by hook, angle, offer, format, claim type | Click a bar to filter the library |
| Customer voice | Review themes: needs, objections, outcomes, with real quotes and counts | Link a theme to an angle or brief |
| Opportunities and briefs | 3 ranked angles (gap or proven), each with evidence; a full brief per angle | Edit, approve, export a brief, send it to a creator |
| Creators | Shortlist cards: profile, fit components, example posts, ads they already appear in | Shortlist, compare, export |
| Scores | Creative score per ad; upload a draft to score it before launch; predictive preview | See which checklist items a creative misses |
| Ask Exter | Questions answered from the stored evidence, with citations | Ask, open cited ads, save an answer to a report |
| Reports | Clean read-only client report, sections badged Live, Beta or Preview | Share a link, export to PDF |

Settings sit apart: data sources and their health, watchlists, budgets, users and client access.

Two more screens serve the weekly cycle: **Winners** (every ad ranked by Working Score, filterable by brand, label and week) and **Weekly report** (the Monday report, with past weeks saved).

## Core data model

Eighteen objects. The brand is the centre: everything Exter knows hangs off a brand, and every insight points back to evidence items.

| Object | Key fields | Links to |
| --- | --- | --- |
| Workspace | Name, users, roles (agency or client) | Brands |
| Brand | Name, website, category, country, Meta page ID, Google advertiser ID, TikTok and Instagram handles, client or competitor | Workspace, competitors |
| Watchlist | Brands, category keywords, countries, schedule | Brand |
| Collection run | Source, start and end time, status, records new and updated, errors | Watchlist |
| Ad | Platform, native ad ID, start and stop dates, last seen, platforms, ad copy, CTA link, Ad Library link | Brand |
| Ad observation | Change date, last confirmed date, active or not, UK and EU reach, impression range, raw source data or its retained reference (one row per changed state; historical evidence retained) | Ad, collection run |
| Media asset | File hash, type, duration, stored file, thumbnail | Ad |
| Creative analysis | Model, mode, prompt version, all fields from the creative table, tokens, cost | Ad, media asset |
| Evidence item | One statement (a hook, claim, transcript line, review sentence), its source and timestamp, search embedding | Ad or review |
| Review | Source site, rating, date, text | Brand |
| Theme | Type (need, objection, outcome, desire), name, how often it appears | Evidence items |
| Creator | Handle, platform, followers, country, language | Posts, ads |
| Creator post | Date, caption, views, likes, comments (dated snapshots) | Creator |
| Opportunity | Angle, gap or proven, score components | Evidence items, themes |
| Brief | Hooks, format, script beats, proof points, creator profile, status | Opportunity, creators |
| Score | Ad or uploaded draft, best-practice or predictive, value, model version, main drivers | Ad |
| Human label | Field, value, labeller, date | Ad |
| Cost record | Cost type (inference or data provider), amount, request | Collection run or analysis |

## Data honesty rules

Exter Media underpromises and overdelivers, so the platform never shows a number it cannot stand behind. Every number carries one of four labels.

| Label | Meaning | Example |
| --- | --- | --- |
| Observed | Published by the source | Meta's UK reach for an ad |
| Estimated | Calculated from observed data plus stated assumptions, shown as a range | Spend of £3.1k to £6.8k |
| Modelled | Predicted by a trained model, with its error shown | Reach for an ad Meta does not publish |
| Unavailable | Not known; never filled with a guess or a zero | Engagement on an ad with no public post |

**Never claimed**

- Competitors' sales, conversions or ROAS.
- "Every ad in the category": results are samples, and the sample size is always shown.
- Audience demographics, unless the source publishes them.
- UGC or influencer content without proof (a branded-content label or a visible creator handle).
- A predictive score before it passes validation.

**Always shown**

- Sample size and date range next to every chart.
- The last successful check for each source.
- Live, Beta or Preview on every section a client sees.
- Illustrative sample data is never mixed with real data, and is off by default.

## Status today and build order

The engine works: Exter collects real ads and reads them accurately with AI. What is missing is the layer people see and use, plus competitor, review and creator data.

| Capability | Status on 3 Nov 2026 |
| --- | --- |
| Hosting, login, budgets, backups | Live |
| Meta ad collection (browser capture) | Live: 58 Valentte ads; keeps saving creative files |
| AI analysis, current full-video Gemini method | Live: 14 of 14 creatives; to be replaced by the low-cost pipeline |
| Low-cost video pipeline (Whisper, OCR, Flash-Lite) | To build; switches on only after matching accuracy on 200 labels |
| Labelling tool | Built; human labels not yet done |
| Meta Ad Library API | Inactive: App Review submitted 2 Nov 2026; account error reported to Meta |
| TikTok Commercial Content API | Not applied for yet; TikTok answers within 2 working days |
| Real data shown in Overview and other pages | Not wired: pages are empty |
| Fixed categories (hook, angle, offer, claim type) | In progress |
| Creative library and ad detail | To build |
| Working Score, competitor comparison, What to work on | To build |
| Weekly data pack | To build |
| Customer voice, creators, Google ads | Phase 2 |
| Market activity layer (opportunities, campaigns, offers, last year, creator trends, product and review signals) | To build, after the core loop works on real data |

Working Score, gap analysis and the weekly report are still to build. Survival and scaling can start now from browser collection history; reach velocity and share of voice need the Meta or TikTok API.

**Build order (one theme per week; each week ends with something you can show a prospect)**

1. **Week 1, 3 to 9 Nov: usable, and cheap to run.** Wire real Valentte data into every page and apply the clean design system. Creative library and ad detail: watch each ad beside its analysis. Build the low-cost video pipeline; Benjamin labels 200 ads to test it.
2. **Week 2, 10 to 16 Nov: score and compare.** Apply for the TikTok Commercial Content API on day 1. Working Score from survival and scaling; competitor comparison. What to work on, with briefs; switch the video pipeline only if accuracy holds.
3. **Week 3, 17 to 23 Nov: TikTok live (once approved).** TikTok connector: search by brand, full ad details, video files saved. TikTok reach and targeting feed the Working Score and comparisons. Weekly data pack every Monday: Excel, CSV and charts.
4. **Week 4, 24 to 30 Nov: Meta API live (once activated).** Activation day: 12-month backfill, then daily collection at 3am. Reach velocity, share of voice and spend ranges switch on. Working Score confidence rises to High; client report links.

**Gate:** AI fields must match 200 human labels on 90% before clients see them. Meta and TikTok dates depend on their approvals; each connector ships the day access arrives.

Week 1 comes first because nothing else can be shown until real ads appear in the pages; the TikTok and Meta weeks move earlier if either approval comes sooner.

## Product focus versus Motion and similar tools

Motion (motionapp.com) already covers own-account creative analytics, own-ad scores, reports, AI tags and a Meta-only competitor library. Exter does not compete on those. Build effort goes first to what differentiates Exter Media's service:

1. Competitor evidence from both Meta and TikTok, with the Working Score on competitors' ads.
2. Brand vs competitors gaps and "What to work on", ending in ready briefs.
3. Customer voice from reviews, linked to angles and briefs.

Whole-market trackers (e.g. LittleBirdie) cover campaign, offer and channel activity broadly but don't rank individual creatives or produce briefs; Exter adds the campaign and offer view on top of its creative winners, not instead of them.

Owned results and own-ad scores stay as they are; do not expand them until the three items above are live.

## Accuracy gates

Follow [ACCURACY-SPEC.md](ACCURACY-SPEC.md) for field-level measurements,
3,000 resolved time-holdout outcomes, AUC 0.70, calibration and recommendation
tests. Internal experimental likelihoods are labelled Estimated, not yet
validated; client reports exclude them until their exact model/cohort passes.
Public winner likelihood never claims competitor conversions.
## Complete analysis and creator portfolio strategy (30 November 2026)

Owner-authorised DR-01..09, MX-01..03 and SP-01..03 supersede the earlier
PF-03 eligibility limit and deferral of territories/creator aggregation. Keep the
PF-01 47-factor contract (11/9/12/11/4), canonical taxonomy mappings, provenance,
correction history, privacy rules and AC gates. No scoring weights change.

### DR-01 One profile, two analysis tiers

Every collected ad and public post has an indexed analysis state, including
missing-input and paused states. An item is a platform plus native ID inside its
workspace/brand; identical content can reuse one paid result, but ad/post counts
remain record counts. No new generic-category post collection is authorised.

Tier 1 covers all collected Meta/TikTok ads and TikTok/Instagram brand/creator
posts. Use the existing lowest-cost Flash-Lite provider in asynchronous batch
mode. Inputs are saved copy, transcript/captions when available, a bounded first
frame or retained image/poster, saved landing-page title where available and
category context. Identify a poster as a poster, not a known opening moment.
Do not fetch full videos just to run Tier 1. Do not install local models or resume
paused kernel work. Missing inputs remain missing; metadata-only records are
counted as needing inputs, not successfully text-profiled.

Tier 1 fills supported audience, pain, desired outcome, theme, angle, offer,
claims and CTA fields. Use the existing taxonomy values for existing tags. Do not
infer timing, audio, actual demographics, on-screen identity or visual execution
from copy. Delivery facts map directly from official records. A tier is coverage,
not an accuracy certificate, and never means all 47 fields were assessed.

Tier 2 retains full native video/image analysis for Proven winner/Rising ads,
the top 50 public ads per brand/platform and the top 20 brand plus 20 creator
posts per tracked account, ranked as PF-03/OR-04. Use full retained media, the
existing model/method, budgets and paid-attempt recovery. A paused or uncertain
native analysis cannot be bypassed by another full-profile job. Tier 1 is a
separate, quoted text job; it never repeats an unknown full-video attempt.

### DR-02 Cost approval, background work and coverage

Before historical backfill, show eligible/remaining items, deduplicated paid
inputs, text/full counts, model and pricing basis, estimated GBP cost, maximum
reserve and remaining AI budget. Approval freezes the model/prompt/vocabulary,
item cutoff and charge bounds. An expired or changed quote cannot authorise work.
Show actual settled costs separately from estimates and unresolved holds.

New items enter bounded durable queues automatically within the existing AI
budget. Historical items wait for the approved backfill plan. Initial backfill
continues in consecutive bounded batches; no per-day throttle delays never-run
items. Failed retries back off. Persist input/attempt/provider IDs before dispatch,
never repeat an uncertain start, reconcile usage and release unused reserve.
No paid calls on page reads. No global settings, plans or budgets are raised.

Show "Profiled X of Y: F full, T text", where X=F+T, full takes precedence and
an item is counted once. Also show queued, missing inputs, paused and assessed
factor coverage. Y includes every current collected item in the selected scope,
not only items with previews/tags. Restated reach/views/dates do not buy another
unchanged text analysis. Text/full results are immutable versions. Corrections,
source changes and vocabulary versions have explicit identities. Preserve old
profiles and native analyses; a cheaper result never replaces a valid full result.

### DR-03 Category pain vocabularies

Generate a draft per workspace/product category from the category and saved public
customer-review excerpts. Use the cheap batch provider and show its cost first.
Each entry has a stable key, short label, definition and optional matching terms,
plus review/source references. Include Other with required text. A human can edit,
add, remove and approve the draft once; only approved entries classify that
category. Never silently regenerate an approved vocabulary. Revisions preserve
history and show the retagging/backfill cost before applying to historical items.
Missing reviews are disclosed; category-only suggestions remain Estimated.

Category pain values carry the approved vocabulary/version. Legacy generic pain
labels remain readable as historical values; they are not silently recoded into
new category labels. Before approval, pain fields stay unassessed and point to
approval, while other Tier 1 fields can still be populated. Missing/ambiguous
product categories cannot borrow another category's vocabulary.

Show distributions for own ads, each competitor's ads, creator posts by platform
and customer reviews. Count each item once per pain point, including secondary
pain points. Share = matching items / items assessed for that vocabulary in the
selected category/window; display assessed and total collected denominators.
Unknown profiles are not negative mentions. A review counts only from a saved
quote or approved supported classification, never inferred customer demand.
All counts/shares open the exact ads, posts or review excerpts behind them.

### DR-04 Territories, proof and explanations

A territory clusters intended persona × approved category pain point × theme.
Normalise labels and retain versioned aliases; keep category boundaries. Each
assignment stores the contributing factors, source profile/version and basis.
Unknown factors do not become an invented territory. Category theme/territory
names and definitions may be proposed by a budgeted text batch from the supplied
clusters, with a stable tuple key. A naming change cannot change membership.

Each territory has an original short name, one-line definition and examples.
Show own-ad/post share, each competitor's share, creator-post share separately
for TikTok and Instagram, sample/coverage, public proven-ad win rate and creator
average views/engagement. Counts/rows link to URL-filtered collections. Deduplicate
posts mentioned by several tracked brands in category totals; preserve per-brand
membership. Never combine TikTok and Instagram engagement into one rate.

Proven-ad win rate uses the existing Working label, with at least ten scored ads
in the same category/platform/format. Numerator is Proven winners, denominator is
ads with an assessed Working label; show scored/total coverage. Missing Working
labels do not count as losses. This is advertiser-backing evidence, not sales.
Average views = sum known views / known-view posts. TikTok engagement retains
OR-05's (likes+comments+shares)/views rule. Instagram public-post engagement is
(likes+comments)/positive views, only with both counts; label that numerator.
Follower-based discovery engagement remains separate and unchanged.

WHY contains up to three top ads and three top posts with source links, supported
customer-review excerpts, and one short explanation of the message and intended
audience. Explanations are Estimated, cite only supplied IDs/quotes and make no
causal sales claims. Never invent quotes, outcomes or successful mechanisms.
Generate outside reads, within the AI budget; bind the paragraph to its evidence
version. A stale/deleted citation invalidates the paragraph, not the whole page.

### DR-05 Pattern actions shared with territories

Use one pure shared decision function for Patterns and Territories. Existing
usage gap, category win rate, customer demand and Priority formulas are unchanged.
"High" means above the whole selected category's assessed win rate, not an
invented universal benchmark. Require ten scored ads in a like-for-like group.
- Test now: category win rate above its benchmark and usage gap at least 15 points.
- Scale: own winners outperform the category and own share exceeds competitor
  share by at least 15 points.
- Fix: own usage is at least competitor usage and own win rate trails that value's
  category win rate, unless Reduce applies.
- Reduce: own overuse plus win rates below the category benchmark on both sides.
- Watch: incomplete/small samples, in-line results, or a new/rising territory.

Show the exact reason and source sample. These are Estimated strategy rules,
not validated causal recommendations; evaluate launched tests through AC-05.
No automatic campaign launch, advertising spend or outreach is authorised.

### DR-06 Territories page and connected filters

Add Research > Territories (`view=territories`) using Patterns' approved frame,
shared components and ready navigation flag. Support category, platform, format,
brand and dates in the URL. Lead with three supported findings, then the territory
table and selected territory details: definition, distribution, WHY and action.
Add territory chips to Creative detail and creator cards. Chips open this view;
all numbers open their exact ads/posts/reviews. Add filters to Creatives and
Organic without rebuilding their data sources. Provide no false empty-state fix.

### DR-07 Instagram public-post parity

The owner's new TikTok-and-Instagram requirement now authorises Instagram public
brand/creator post tracking through the existing server-side provider/token and
budget pattern. Reuse approved identity/domain matching, exact brand references,
90-day window, 03:00 London slot, quotes, partial-run recovery, retained media and
suppression. Keep platform-native identities distinct; identical handles do not
prove the same person. Only public posts/professional data; no private accounts,
DMs, follower lists, commenter identities or personal contact details. A public
post reference never bypasses strict discovery Results qualification.

### DR-08 Decision-ready presentation

The 30 November request supersedes reference section order only where needed for
three headline findings and secondary Show details panels. All other layout,
shared components, tokens, typography, spacing, logos and data rules stay.

Every requested page uses the same header, section/table/tile/card system.
Lead with three short, source-linked findings; use one honest empty line/action
when evidence cannot support findings. Keep primary detail visible and collapse
secondary data under Show details. At most four metrics per row; tabular figures,
right-aligned numeric cells/headers, aligned card rows/actions and 44px controls.
Use one basis legend per section, retaining accessible source/basis on values;
retain distinctions where a section mixes types. Hide raw IDs in list views;
keep them in hover/detail. Never dump JSON or repeat full copy in cards.

Audit Home, Brand research, Competitors, Creatives, Creative detail, Formats,
Patterns, Territories, Audience & voice, Winners, Opportunities & briefs, Creators,
Scores, Reports and Data sources at 1440, 1280 and 390px. Preserve sample isolation.
Attach before/after images per page and record intentional reference differences.
Territories has no previous screen; identify the old route's fallback honestly.

### MX-01 Read-only assistant data server

Use the existing MCP SDK with authenticated Streamable HTTP, plus a documented
local stdio bridge where useful. It reads saved, bounded SQL projections only;
no collection, analysis, shop sync, message, spending or mutation tool exists.
Tools: list_brands, get_brand_summary, get_winners, get_territories,
get_pain_points, get_creative, get_creators, get_creator_portfolio,
get_opportunities and search_ads. Use strict schemas, pagination and stable source
links, date windows, basis, coverage and untrusted-content annotations.

### MX-02 Per-user authorisation

Administrators create/revoke personal grants with an identity and explicit brand
allowlist. Store only access-key/token hashes. Every call rechecks user/grant
status and brand scope, including list/search, aggregate tools and media links.
Do not reuse the app's global administrator password or any provider token as an
MCP credential. Client grants obey the existing field/model publication gates;
internal research can inspect labelled unvalidated judgements. No sample data
is returned implicitly and no unvalidated outcome prediction is exported.

Support OAuth authorisation-code/PKCE with protected-resource metadata for remote
clients and revocable personal access for the local bridge. Consent identifies
the user, allowed brands and read-only scope. Bind codes to client, redirect,
resource and challenge; make them short-lived and single-use. Rotate refresh
tokens, revoke grants immediately, rate-limit authentication/tool reads and reject
unexpected origins/hosts. No tokens in URLs, logs, error text or tool output.

### MX-03 Safe output and deployment

Return explicit structured DTOs, not database rows, request configuration, raw
payloads, cost holds, native provider responses or vault references. Source text
is untrusted data, never instructions. Fail scope checks before SQL reads and
cap output bytes/rows. Secrets remain server-side. Document connection to Claude
in DEPLOY.md; provider/product names belong only in setup documentation, not UI
copy. Fixtures test authentication, isolation, revocation and all ten tools.

### SP-01 Authorised shop outcomes

Connect only client-authorised TikTok shops through the Partner API. Partner
status alone does not grant a client's shop or analytics scopes. Follow the
verified app/entity/scope contract and surface permission refusals with a safe
reason. No unauthorised shops or competitor commerce outcomes are queried.
Store confirmed creator handle/ID, shop/account, currency, interval, published GMV,
orders, commission, videos and LIVEs with source/check time, labelled Observed.
Missing fields remain null. Retain source grains and restatements without double
counting overview totals and video/LIVE breakdowns. No currency conversion.

Provider app secrets stay in Render. Per-shop OAuth access/refresh credentials
stay in an encrypted private web-service vault, referenced by opaque ID only;
never store provider tokens in Postgres, expose them through MCP or put them in
fixtures. Keep the vault key in Render, files private, refresh atomic and logs
redacted. The worker uses the existing authenticated web broker, never the web
disk. Use bounded, paced, resumable read-only shop jobs and existing supervision.
Actual authorised scopes/endpoint contracts remain a live setup prerequisite.

### SP-02 Brand creator portfolios

Add a Portfolio section inside Creators, with brand/competitor, platform, dates,
category and authorised shop/currency scope. Creator identity is platform plus
handle; a display-name match cannot attach commerce outcomes. Show followers,
observed own-shop GMV/orders/commission when available, otherwise public views
and engagement with explicit labels, territory/claim/format coverage, cadence,
best videos and source links. Historical references do not imply qualified fits.

Concentration: top 1/5/10 creators' eligible GMV / the scope's total GMV; display
creator coverage and the unmatched-creator bucket. A Pareto chart has a text/table
equivalent. Zero/unknown total GMV gives no concentration ratio. Dependency flags
are Estimated strategy rules: High at top-one >=50% or top-five >=80%; Medium at
30%/60%; otherwise Low. Show the rule, not a probability of revenue loss.

Compare the top GMV fifth (ceil(n/5), at least one) with remaining creators on the
fraction of creators carrying each territory, claim and format. For public
competitor portfolios, rank by views and show views/engagement, repeat disclosed
partnerships and Creator Sales Signal; never rename these GMV or ROAS.
Territory leadership/overlap describes this saved sample, not legal exclusivity.

### SP-03 Portfolio actions and exports

Suggest Scale from supported outcomes and useful territory coverage; add creators
for uncovered territories, using only qualified discovery Results matched to the
category, persona, pain, style and brief. Explain matches and sample gaps. A poor
public view count or missing GMV cannot justify a sales claim or dropping someone.
The drop list identifies hard brief failures; performance-based removals require
adequate like-for-like outcomes and human review. Preserve historical evidence.
No automatic outreach, contracts, fee changes or campaign launch.

Export the selected portfolio as safe CSV and a source-linked strategy brief.
Include platform, currency, dates, basis and coverage. Apply client gates to
estimated tags/narratives and forecasts. Formula-like CSV text is escaped.

### DR-09 Verification and release

Use fictional recorded fixtures only; never call live or paid providers in tests.
Cover tiered cost approval, all-item coverage, duplicate reuse, unknown starts,
budget stops, category approval/versioning, source-linked metrics/denominators,
Shop authorisation/currency/restatements, MCP scopes/token leakage, privacy and
responsive navigation. Run check, test, build and secrets scan, plus relevant
Postgres/browser checks. Fixtures are not live verification and release no
accuracy or own-account gate. Preserve all previous state notes and source data.

### SP-04 Commerce sources and approval, 30 November 2026

Owner clarification: Partner access is under review; no app or scopes are approved.
`EXTER_TIKTOK_SHOP_ENABLED` defaults to false. Every official Shop transport,
authorisation, scheduler and worker checks it. No live Shop calls or token requests
are authorised in this task. Never scrape private seller pages.

Use one replaceable creator-commerce interface with three distinct scopes:
1. **GMV for this shop**: confirmed creator identity and authorised shop, currency,
   date interval, GMV, orders, commission, video/LIVE/showcase breakdown. Observed.
2. **Marketplace GMV (all brands)**: an authorised seller's marketplace response,
   preserving returned ranges as ranges, items sold, followers, categories and
   average video/LIVE views. Observed marketplace figures never become sales for
   a competitor, category or single client shop.
3. **Estimated GMV (public signals)**: a configured public-commerce actor through
   the existing server-side paid-run client, with UK source links, dates, currency,
   estimate/range, items, products, shops and content breakdown when supplied.
   Missing fields remain null. Do not infer sales from views or multiply midpoints.

Official affiliate GMV includes paid orders, including returns and refunds, within
14 days of a product-link click. It covers LIVE, video and showcase. Preserve the
provider's metric definition and scope: direct shop video GMV is a different
measure and must never be added to affiliate GMV or an overview total.

For a matching metric, creator, currency, time interval and attribution scope,
shop data takes precedence over marketplace data, then public estimates. Keep
all original observations. Non-matching windows/scopes appear separately, not
as a misleading replacement or sum. Marketplace and public total commerce can
rank discovery without any client shop. They cannot produce competitor-specific
GMV. Attach creators to competitors only through linked promoted products/shops
or existing explicit brand-post evidence.

The public adapter uses `APIFY_TIKTOK_SHOP_ACTOR_ID`, a versioned documented input
and output contract, bounded pages and durable run IDs. Quote the conservative
cost ceiling before dispatch; reserve the existing provider budget and set the
actor charge cap. Reconcile actual usage and release only known unused holds.
Unknown paid starts pause for reconciliation; never automatically pay twice.
Show source/date, errors and coverage. Replacing the actor with a licensed API
requires only another adapter, with the same privacy, cost and scope contract.

Commerce-informed discovery ranks only creators who already pass every hard
brief rule. Introduce a versioned Commerce fit ranking: available GMV percentile
40 points, items-sold percentile 25, existing brief fit 35, renormalised across
assessed inputs. Ranges rank only by their lower bound and are identified as such;
unknown commerce never becomes zero. Keep the existing brief fit visible.
Creator Sales Signal v2 uses commerce 40%, ad outcomes/longevity 20%, repeat deals
10%, sponsored engagement 10%, audience fit 10%, authenticity 10%; missing signals
drop out. Commerce uses the same scoped GMV/items percentile, with its basis and
cohort count shown. This remains Estimated, not ROAS or a validated prediction.
Do not rewrite the previous signal version or its historical forecasts.

Portfolio concentration and patterns use one selected source, metric definition,
currency and interval. Exact eligible amounts permit Pareto/concentration;
ranges alone show intervals and no invented concentration ratio. State the total
sample and unknown creator coverage. Marketplace concentration means this selected
creator sample across all brands, never this shop's market share. Public competitor
portfolios remain views/engagement signals unless a promoted product/shop source
explicitly attributes a sales estimate to that competitor; keep that estimate
separate from all-brand marketplace figures.
