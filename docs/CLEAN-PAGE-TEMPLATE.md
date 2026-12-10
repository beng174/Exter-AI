# Shared page template

The 10 December presentation revision changes React and CSS only. Existing endpoint shapes, comparison rules, budgets and background jobs remain unchanged.

For the incoming `view=tiktok`, use `PageHeader` from `src/components/ui/PageHeader.tsx` with `title`, a one-line `subtitle`, and `metrics` containing exactly three or four `PageKpi` objects. The shell supplies brand switching, URL-backed date/platform filters, source status and the Sample label. Pass null for unknown values or changes; never invent a previous period. Use the existing URL parameter names and navigation helpers.

For standalone reuse, `PageTemplate` from `src/components/ui/PageTemplate.tsx` accepts `title`, `subtitle`, `controls`, `status`, `metrics`, `actions`, `primary` and `children`. `primary` is a full-width chart/grid; children are twelve-column section cards. It performs no network calls. `CleanEmpty` gives an icon, sentence and action. `SectionCard`, `CreativeCard`, `DataTable` and the existing Recharts visuals share the clean tokens in `src/tokens.css` and layout in `src/clean.css`.

The TikTok sidebar entry is ready and uses the current OrganicPage while the separate feature branch supplies its new sections. Legacy `view=organic` redirects to `view=tiktok`. Do not copy the shell or add another header, KPI strip or brand/date/platform controls. Keep setup, run diagnostics, provider errors and cost controls under Settings > Data status. Main screens link there through the shared status pill.

Render deployment: merge into exter-test-drive and deploy exter-ai from that branch. This presentation change needs no database migration, new environment variable or worker/scheduler change. Browser screenshots use fictional API fixtures and are not production verification.
