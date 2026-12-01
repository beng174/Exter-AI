# Automatic UK brand onboarding

Authorised 10 November 2026. PRODUCT-SPEC remains the main product spec. This
module implements the owner's automatic onboarding instruction; it overrides the
older requirement for manual confirmation of every Page only within this flow.
The low-cost kernel remains paused. No prediction or accuracy gate changes.

- BO-01: name and public website only. Read homepage, up to two collections,
  three products and two About/story pages, at most eight pages per site. Use the
  existing bounded same-domain public fetch. Keep short text and source links,
  not HTML, scripts, provider URLs or credentials. Product prices come only from
  structured Product offers. Understanding, claims, audience and categories are
  Modelled with source quotes. Save specific product categories as My categories
  and discovery keywords. Existing manual categories remain authoritative.
- BO-02: rate-limited Pages search plus UK Ad Library ALL search. An exact Page
  name with its website matching the saved domain, or UK ads linking directly to
  that domain, permits automatic confirmation. Name/username similarity alone
  never does. Include every relevant Page found, each with its own watchlist,
  cursor and jobs. Show the top three ambiguous candidates for one-click Confirm.
  Pages-search permission failure falls back to the Ad Library. A bounded search
  is never described as an exhaustive directory of Pages or ads.
- BO-03: discover advertisers through up to ten category keyword searches (UK,
  active), plus up to eight AI-suggested brand/domain leads. Verify candidate
  websites and same-category products before acceptance. Exclude the own domain
  and retailers, resellers and marketplaces without a proven own-brand range in
  the relevant category. Rank UK ads found, published reach, category/keyword
  overlap and comparable GBP product prices. Auto-add at most eight qualifying
  high-confidence brands; never pad fewer than five with weak matches. Reasons
  and match confidence are visible; confidence is an estimated rule score, not
  calibrated prediction accuracy. Owners can remove, add or swap with one action.
- BO-04: durable worker-driven setup with one bounded operation per leased web
  step. Web owns SQLite and media; worker owns scheduling. Reserve before paid
  dispatch, store estimates before starting, settle only known usage, and keep
  ambiguous-start holds. Use existing asynchronous text batch model, budgets,
  rate limits and collection/media switches. No new secret names or limits.
- BO-05: enqueue official brand/Page collections, then existing media and category
  jobs. Keep official reach and dates unchanged. Progress reads never call
  providers. Show source counts, image/poster and tagged percentages, estimates,
  held costs and known costs. Missing previews retain their daily reason/retry;
  unknown text stays untagged. Winners retains the honest longest-running fallback.
- BO-06: monthly competitor reviews suggest new verified same-category UK brands;
  they do not silently alter the saved set. Removed competitors stay suppressed.
  Manual Page/category changes win. No-UK-ad brands still get competitor research.
- BO-07: fixture-only verification of a bottle brand, multiple Pages, no own ads,
  identity ambiguity, retailers, budget/configuration/rate pauses, lease/restart
  safety, manual overrides, monthly suggestions and sample isolation. Run all four
  project checks and record browser screenshots. Fixtures are not live validation.

## Competitor recovery revision, 1 December 2026

This owner-authorised revision supersedes the older eight-auto-add limit and the
requirement that every competitor must have Meta ads before it can qualify.

- CR-01: queue website research for every new brand and existing real workspaces
  with no configured competitors. Recover at deploy without a page request doing
  collection. Save public website research before optional paid interpretation.
  Failed/skipped sources show their reason and Retry; other sources continue.
- CR-02: independently discover UK same-product advertisers through Meta active
  category searches, TikTok commercial searches, saved organic/creator mentions
  and co-mentions in posts/reviews, plus website-analysis suggestions. Suggested
  names require real domain/identity and UK activity verification. Keep source
  examples. Do not attribute category-wide activity to a specific brand.
- CR-03: rank category match, UK ad/organic activity, comparable prices and
  audience overlap. Exclude self, retailers, marketplaces and resellers unless a
  relevant own-brand range is proved. Auto-add at most five high-confidence
  competitors; show the next ten as suggestions. Never pad a weak list. Review
  monthly; later candidates are suggestions and removals remain authoritative.
- CR-04: manual Add competitor accepts name and public website without a saved
  suggestion or onboarding run. Optional Meta Page ID, TikTok advertiser ID,
  TikTok handle and Instagram handle take precedence. Edit/remove/swap persist.
  Automatic identity confirmation requires exact name plus matching website
  domain; other candidates show Needs one click with linked examples.
- CR-05: each addition hands off to existing Meta/TikTok ads, configured organic
  and creator-post plans, media, category/profile/index queues. Keep switches,
  pacing, budgets, paid-start holds and required reviewed quotes. A quote-needed
  step is visible, not silently paid or falsely labelled collecting.
- CR-06: Competitors and onboarding share management, logos, discovery source,
  reasons/confidence, per-platform status and bounded SQL ad/post counts. Empty
  sets say No competitors yet and retain the Add form. Hide fixed-demo collection
  controls and links for real workspaces. Reads show only the current brand and
  its explicitly configured competitors, never all saved brands.
- CR-07: fixture tests cover empty-workspace/deploy recovery, independent source
  failure, rankings/exclusions, manual matching/overrides, complete handoff,
  monthly suggestions and cross-workspace isolation. All four checks and CI must
  pass. After deployment, recovery starts ION8 immediately. Report actual names
  and reasons only from its real completed run; fixtures are not live evidence.
