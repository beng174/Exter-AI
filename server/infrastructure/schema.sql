CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS budget_settings (
 cost_type text PRIMARY KEY CHECK(cost_type IN ('inference','data_providers')),
 monthly_budget_gbp numeric NOT NULL CHECK(monthly_budget_gbp >= 0)
);
INSERT INTO budget_settings VALUES ('inference',0),('data_providers',0) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS cost_ledger (
 id text PRIMARY KEY, cost_type text NOT NULL REFERENCES budget_settings,
 provider text NOT NULL, cost_gbp numeric NOT NULL CHECK(cost_gbp >= 0),
 cost_basis text NOT NULL CHECK(cost_basis IN ('estimated','observed')),
 status text NOT NULL DEFAULT 'reserved', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cost_ledger_month ON cost_ledger(cost_type,created_at);
-- Preserve the original hold when it is later settled or explicitly released.
-- Earlier settled/released rows cannot establish their original hold; leave null.
ALTER TABLE cost_ledger ADD COLUMN IF NOT EXISTS initial_reserved_gbp numeric CHECK(initial_reserved_gbp >= 0);
UPDATE cost_ledger SET initial_reserved_gbp=cost_gbp WHERE initial_reserved_gbp IS NULL AND status='reserved';
CREATE TABLE IF NOT EXISTS watchlists (
 id text PRIMARY KEY, workspace_id text NOT NULL, page_ids jsonb NOT NULL DEFAULT '[]',
 search_terms jsonb NOT NULL DEFAULT '[]', countries jsonb NOT NULL DEFAULT '["GB"]', enabled boolean NOT NULL DEFAULT true
);
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'Meta' CHECK(platform IN ('Meta','TikTok'));
CREATE TABLE IF NOT EXISTS collection_runs (
 id text PRIMARY KEY, watchlist_id text NOT NULL REFERENCES watchlists, source text NOT NULL DEFAULT 'meta',
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, status text NOT NULL DEFAULT 'queued',
 records_new integer NOT NULL DEFAULT 0, records_updated integer NOT NULL DEFAULT 0,
 query_index integer NOT NULL DEFAULT 0, cursor text, config jsonb, errors jsonb NOT NULL DEFAULT '[]', last_successful_check timestamptz
);
CREATE TABLE IF NOT EXISTS collection_jobs (
 id text PRIMARY KEY REFERENCES collection_runs, status text NOT NULL DEFAULT 'queued',
 available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, lease_owner text,
 attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS public_ads (
 platform text NOT NULL, native_id text NOT NULL, advertiser_id text,
 first_seen_at timestamptz NOT NULL DEFAULT now(), start_time timestamptz, stop_time timestamptz,
 last_seen_active_at timestamptz, PRIMARY KEY(platform,native_id)
);
CREATE TABLE IF NOT EXISTS ad_observations (
 platform text NOT NULL, native_id text NOT NULL, run_id text NOT NULL REFERENCES collection_runs,
 workspace_id text NOT NULL, observed_at timestamptz NOT NULL DEFAULT now(),
 active_status text NOT NULL, reach jsonb NOT NULL, raw_payload jsonb NOT NULL,
 PRIMARY KEY(platform,native_id,run_id), FOREIGN KEY(platform,native_id) REFERENCES public_ads
);
CREATE TABLE IF NOT EXISTS schedule_slots (
 watchlist_id text NOT NULL REFERENCES watchlists, day date NOT NULL, run_id text NOT NULL REFERENCES collection_runs,
 PRIMARY KEY(watchlist_id,day)
);

ALTER TABLE collection_runs ADD COLUMN IF NOT EXISTS config jsonb;
CREATE TABLE IF NOT EXISTS collection_cursors (
 run_id text NOT NULL REFERENCES collection_runs, query_index integer NOT NULL, cursor text NOT NULL,
 PRIMARY KEY(run_id,query_index,cursor)
);
CREATE TABLE IF NOT EXISTS backup_runs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,created_at timestamptz NOT NULL,status text NOT NULL);

-- Durable worker supervision is separate from provider attempts and paid holds.
CREATE TABLE IF NOT EXISTS worker_job_failures (
 job_type text NOT NULL CHECK(job_type IN ('onboarding','collection','owned','media','creators','categories','kernel','index','organic','profiling','decision')),
 job_id text NOT NULL,workspace_id text,failures integer NOT NULL CHECK(failures>=0),
 status text NOT NULL CHECK(status IN ('retrying','paused','resolved')),last_error jsonb NOT NULL,
 resume_status text,last_failed_at timestamptz NOT NULL DEFAULT clock_timestamp(),next_attempt_at timestamptz,
 PRIMARY KEY(job_type,job_id)
);
CREATE INDEX IF NOT EXISTS worker_failures_workspace ON worker_job_failures(workspace_id,last_failed_at DESC) WHERE status<>'resolved';

ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS brand_key text;
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'brand' CHECK(purpose IN ('brand','discovery'));
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
DROP INDEX IF EXISTS watchlists_workspace;
-- The per-brand/Page index below permits multiple relevant Pages for one brand.
CREATE UNIQUE INDEX IF NOT EXISTS watchlists_workspace_page ON watchlists(workspace_id,platform,(page_ids->>0)) WHERE purpose='brand' AND enabled AND brand_key IS NOT NULL AND jsonb_array_length(page_ids)=1;
CREATE TABLE IF NOT EXISTS meta_request_gate(id integer PRIMARY KEY CHECK(id=1),next_request_at timestamptz NOT NULL DEFAULT now());
INSERT INTO meta_request_gate(id) VALUES(1) ON CONFLICT DO NOTHING;

-- Keep all historical rows and payloads. New unchanged checks only advance confirmation.
ALTER TABLE ad_observations ADD COLUMN IF NOT EXISTS last_confirmed_at timestamptz;
ALTER TABLE ad_observations ADD COLUMN IF NOT EXISTS payload_hash text;
ALTER TABLE ad_observations ADD COLUMN IF NOT EXISTS observation_hash text;
ALTER TABLE ad_observations ADD COLUMN IF NOT EXISTS raw_payload_run_id text;
ALTER TABLE ad_observations ALTER COLUMN raw_payload DROP NOT NULL;
CREATE INDEX IF NOT EXISTS ad_observations_latest ON ad_observations(workspace_id,platform,native_id,observed_at DESC,run_id DESC);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ad_observations_payload_source') THEN
  ALTER TABLE ad_observations ADD CONSTRAINT ad_observations_payload_source
   FOREIGN KEY(platform,native_id,raw_payload_run_id) REFERENCES ad_observations(platform,native_id,run_id) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ad_observations_payload_present') THEN
  ALTER TABLE ad_observations ADD CONSTRAINT ad_observations_payload_present
   CHECK(raw_payload IS NOT NULL OR raw_payload_run_id IS NOT NULL) NOT VALID;
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS database_size_samples (
 sample_hour timestamptz PRIMARY KEY, measured_at timestamptz NOT NULL,
 size_bytes bigint NOT NULL CHECK(size_bytes>=0)
);
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS meta_page_size integer NOT NULL DEFAULT 100 CHECK(meta_page_size IN (100,50,25,10));
ALTER TABLE collection_jobs ADD COLUMN IF NOT EXISTS page_size integer CHECK(page_size IN (100,50,25,10));
ALTER TABLE collection_runs ADD COLUMN IF NOT EXISTS pages_fetched integer CHECK(pages_fetched>=0);
ALTER TABLE collection_runs ADD COLUMN IF NOT EXISTS stopped_at timestamptz;
CREATE TABLE IF NOT EXISTS meta_collection_failures (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 run_id text NOT NULL REFERENCES collection_runs,attempted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 kind text NOT NULL CHECK(kind IN ('legacy','budget','not_connected','permission','schema','retry_limit','rate_limited','timeout','unavailable','page_size','disabled','page_id')),
 graph_code integer CHECK(graph_code>=0),graph_subcode integer CHECK(graph_subcode>=0),
 http_status integer CHECK(http_status BETWEEN 100 AND 599),page_size integer CHECK(page_size IN (100,50,25,10)),
 timed_out boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS meta_collection_failures_run ON meta_collection_failures(run_id,id DESC);

-- Media-only enrichment; official observations and retained media are never replaced.
CREATE TABLE IF NOT EXISTS ad_media_runs (
 id text PRIMARY KEY,watchlist_id text NOT NULL REFERENCES watchlists,workspace_id text NOT NULL,brand_key text NOT NULL,
 revision integer NOT NULL,page_id text NOT NULL,window_from date NOT NULL,window_to date NOT NULL,
 phase text NOT NULL CHECK(phase IN ('page','missing')),target_ids jsonb NOT NULL DEFAULT '[]',priority_ids jsonb NOT NULL DEFAULT '[]',
 cap integer NOT NULL CHECK(cap BETWEEN 1 AND 500),status text NOT NULL DEFAULT 'queued',
 actor_run_id text,dataset_id text,reservation_id text REFERENCES cost_ledger,gbp_per_usd numeric CHECK(gbp_per_usd>0),
 result_offset integer NOT NULL DEFAULT 0,results integer NOT NULL DEFAULT 0,ads_with_media integer NOT NULL DEFAULT 0,
 error_kind text,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,
 available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS ad_media_one_active ON ad_media_runs(watchlist_id) WHERE status IN ('queued','running','starting','uncertain','paused');
CREATE INDEX IF NOT EXISTS ad_media_available ON ad_media_runs(available_at) WHERE status IN ('queued','running','starting');
CREATE INDEX IF NOT EXISTS ad_media_workspace_runs ON ad_media_runs(workspace_id,started_at DESC);
CREATE TABLE IF NOT EXISTS ad_media_creatives (
 id text PRIMARY KEY,run_id text NOT NULL REFERENCES ad_media_runs,workspace_id text NOT NULL,brand_key text NOT NULL,native_id text NOT NULL,
 page_id text NOT NULL,format text CHECK(format IN ('image','video','carousel','catalogue')),assets jsonb NOT NULL DEFAULT '[]',
 video_eligible boolean NOT NULL DEFAULT false,complete boolean NOT NULL DEFAULT false,expected_videos integer NOT NULL DEFAULT 0,error_kind text,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(run_id,native_id)
);
CREATE INDEX IF NOT EXISTS ad_media_creatives_latest ON ad_media_creatives(workspace_id,brand_key,native_id,created_at DESC);

ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS download_videos boolean NOT NULL DEFAULT false;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS known_video_ids jsonb NOT NULL DEFAULT '[]';
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS known_video_candidates jsonb NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS ad_media_preview_days (
 workspace_id text NOT NULL,brand_key text NOT NULL,page_id text NOT NULL,native_id text NOT NULL,
 day date NOT NULL,run_id text NOT NULL REFERENCES ad_media_runs,attempted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reason text NOT NULL CHECK(reason IN ('not_returned','expired','unsupported','wrong_page','provider','disk')),
 PRIMARY KEY(workspace_id,brand_key,page_id,native_id,day)
);
CREATE TABLE IF NOT EXISTS ad_media_disk_health (
 id integer PRIMARY KEY CHECK(id=1),data jsonb NOT NULL,measured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public_category_batches (
 id text PRIMARY KEY,workspace_id text NOT NULL,items jsonb NOT NULL,status text NOT NULL DEFAULT 'queued',
 model text NOT NULL,provider_name text,reservation_id text REFERENCES cost_ledger,gbp_per_usd numeric,
 error_kind text,created_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,
 available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz
);
CREATE INDEX IF NOT EXISTS public_category_workspace ON public_category_batches(workspace_id,status);
CREATE TABLE IF NOT EXISTS public_category_refill_gate(id integer PRIMARY KEY CHECK(id=1),next_check timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS public_ad_categories (
 workspace_id text NOT NULL,brand_key text NOT NULL,page_id text NOT NULL,native_id text NOT NULL,source_hash text NOT NULL,
 prompt_version text NOT NULL,model text NOT NULL,categories jsonb NOT NULL,batch_id text NOT NULL REFERENCES public_category_batches,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,brand_key,page_id,native_id,source_hash,prompt_version)
);

-- Only sanitised, explicitly approved user diagnostics; generic Graph text stays excluded.
ALTER TABLE meta_collection_failures ADD COLUMN IF NOT EXISTS error_user_title text CHECK(char_length(error_user_title)<=300);
ALTER TABLE meta_collection_failures ADD COLUMN IF NOT EXISTS error_user_msg text CHECK(char_length(error_user_msg)<=300);
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS requested_ids jsonb;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS dispatched_at timestamptz;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS returned_ads integer NOT NULL DEFAULT 0;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS matched_ads integer NOT NULL DEFAULT 0;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_requested_count integer;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_returned_count integer;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_query_count integer;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_stop_reasons jsonb NOT NULL DEFAULT '[]';
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS input_details jsonb;
CREATE TABLE IF NOT EXISTS ad_media_requests (
 run_id text NOT NULL REFERENCES ad_media_runs,native_id text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),returned_at timestamptz,matched_at timestamptz,
 outcome text NOT NULL DEFAULT 'requested' CHECK(outcome IN ('requested','not_returned','expired','unsupported','wrong_page','stored','disk','provider')),
 PRIMARY KEY(run_id,native_id)
);
CREATE INDEX IF NOT EXISTS ad_media_requests_ad ON ad_media_requests(native_id,requested_at DESC);

ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_input_count integer;
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS actor_input_checked boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS ad_media_refill_gate(id integer PRIMARY KEY CHECK(id=1),next_check timestamptz NOT NULL);
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS known_media_ids jsonb NOT NULL DEFAULT '[]';

-- Public creator research is isolated by workspace; no tokens or raw provider datasets.
CREATE TABLE IF NOT EXISTS creator_discovery_settings (
 workspace_id text PRIMARY KEY, brief jsonb NOT NULL, brief_version text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS creator_discovery_quotes (
 id text PRIMARY KEY, workspace_id text NOT NULL, brief jsonb NOT NULL, brief_version text NOT NULL,
 max_cost_gbp numeric NOT NULL, per_batch_gbp numeric NOT NULL, conversion numeric NOT NULL,
 batches integer NOT NULL, expires_at timestamptz NOT NULL, used boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS creator_discovery_runs (
 id text PRIMARY KEY, workspace_id text NOT NULL, kind text NOT NULL,
 status text NOT NULL DEFAULT 'queued', brief jsonb NOT NULL, brief_version text NOT NULL,
 steps jsonb NOT NULL, step integer NOT NULL DEFAULT 0, phase text NOT NULL DEFAULT 'discover',
 max_cost_gbp numeric NOT NULL DEFAULT 0, per_batch_gbp numeric NOT NULL DEFAULT 0, conversion numeric NOT NULL DEFAULT .8,
 reserved_gbp numeric NOT NULL DEFAULT 0, found integer NOT NULL DEFAULT 0, verified integer NOT NULL DEFAULT 0,
 error text, created_at timestamptz NOT NULL DEFAULT now(), available_at timestamptz NOT NULL DEFAULT now(),
 lease_owner text, lease_until timestamptz, dispatch_started boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS creator_discovery_active ON creator_discovery_runs(workspace_id) WHERE status IN ('queued','running');
CREATE INDEX IF NOT EXISTS creator_discovery_queue ON creator_discovery_runs(status,available_at);
CREATE TABLE IF NOT EXISTS creator_discovery_results (
 workspace_id text NOT NULL, handle text NOT NULL, profile jsonb NOT NULL, evaluation jsonb NOT NULL,
 brief_version text NOT NULL, saved boolean NOT NULL DEFAULT false, needs_enrichment boolean NOT NULL DEFAULT true,
 verification_due boolean NOT NULL DEFAULT true, next_refresh_at timestamptz NOT NULL DEFAULT now(),
 used_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,handle)
);
CREATE INDEX IF NOT EXISTS creator_discovery_refresh ON creator_discovery_results(next_refresh_at) WHERE saved;
CREATE TABLE IF NOT EXISTS creator_discovery_segments (
 id text PRIMARY KEY, workspace_id text NOT NULL, name text NOT NULL, filters jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS creator_discovery_suppression (
 workspace_id text NOT NULL, handle_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,handle_hash)
);
CREATE TABLE IF NOT EXISTS creator_discovery_previews (
 workspace_id text NOT NULL, handle text NOT NULL, post_id text NOT NULL, image bytea NOT NULL CHECK(octet_length(image)<=200000),
 PRIMARY KEY(workspace_id,handle,post_id), FOREIGN KEY(workspace_id,handle) REFERENCES creator_discovery_results ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS creator_discovery_validation (
 workspace_id text PRIMARY KEY, brief_version text NOT NULL, input_hash text NOT NULL, results jsonb NOT NULL, checked_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS creator_discovery_ad_handles (
 workspace_id text NOT NULL, handle text NOT NULL, ad_ids jsonb NOT NULL, PRIMARY KEY(workspace_id,handle)
);

ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS handles jsonb NOT NULL DEFAULT '[]';

-- Minimal diagnostics for new candidates rejected by strict creator screening.
CREATE TABLE IF NOT EXISTS creator_discovery_rejected (
  workspace_id text NOT NULL, handle text NOT NULL, name text NOT NULL,
  evaluation jsonb NOT NULL, brief_version text NOT NULL, checked_at timestamptz NOT NULL,
  official_followers bigint, official_checked_at timestamptz,
  PRIMARY KEY(workspace_id,handle)
);
CREATE INDEX IF NOT EXISTS creator_discovery_rejected_checked ON creator_discovery_rejected(checked_at);

-- Durable paid creator steps. No tokens, provider URLs or raw datasets.
CREATE TABLE IF NOT EXISTS creator_provider_runs (
 reservation_id text PRIMARY KEY REFERENCES cost_ledger,workspace_id text,search_id text REFERENCES creator_discovery_runs,
 phase text,step integer,actor_id text NOT NULL,actor_run_id text UNIQUE,dataset_id text,
 status text NOT NULL DEFAULT 'STARTING',found integer,usage_usd numeric CHECK(usage_usd>=0),
 gbp_per_usd numeric NOT NULL CHECK(gbp_per_usd>0),started_at timestamptz NOT NULL,
 checked_at timestamptz,settled_at timestamptz,read_complete boolean NOT NULL DEFAULT false,
 UNIQUE(search_id,phase,step)
);
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS reconcile_requested boolean NOT NULL DEFAULT false;
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS reconcile_note text;
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS reconciled_at timestamptz;
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS reconcile_mappings jsonb NOT NULL DEFAULT '[]';
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS reconcile_window_end timestamptz;
ALTER TABLE creator_discovery_runs ADD COLUMN IF NOT EXISTS stop_requested boolean NOT NULL DEFAULT false;

-- Rebuildable current read model. Raw payloads and immutable history stay above.
CREATE TABLE IF NOT EXISTS web_creative_index (
 workspace_id text NOT NULL,brand_key text NOT NULL,platform text NOT NULL,native_id text NOT NULL,
 source_type text NOT NULL CHECK(source_type IN ('official','legacy')),source_version text NOT NULL,
 watchlist_id text,revision integer,page_id text,data jsonb NOT NULL,category_hash text,
 has_analysis boolean NOT NULL DEFAULT false,claims jsonb NOT NULL DEFAULT '[]',cta text,talking boolean,
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,brand_key,platform,native_id,source_type)
);
CREATE TABLE IF NOT EXISTS web_creative_index_state(workspace_id text PRIMARY KEY,legacy_generation text NOT NULL);
CREATE INDEX IF NOT EXISTS ad_media_creatives_lookup ON ad_media_creatives(workspace_id,brand_key,page_id,native_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ad_media_requests_latest ON ad_media_requests(native_id,requested_at DESC,run_id);
CREATE INDEX IF NOT EXISTS public_categories_latest ON public_ad_categories(workspace_id,brand_key,native_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ad_observations_run ON ad_observations(workspace_id,run_id,platform,native_id);

-- Web disk checks contain only scoped file identities and controlled availability.
CREATE TABLE IF NOT EXISTS ad_media_file_checks (
 workspace_id text NOT NULL, artifact_id text NOT NULL, available boolean NOT NULL,
 checked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,artifact_id)
);

ALTER TABLE ad_media_requests DROP CONSTRAINT IF EXISTS ad_media_requests_outcome_check;
ALTER TABLE ad_media_requests ADD CONSTRAINT ad_media_requests_outcome_check CHECK(outcome IN ('requested','not_returned','expired','unsupported','wrong_page','stored','disk','provider','no_media'));

ALTER TABLE public_category_batches ADD COLUMN IF NOT EXISTS max_cost_gbp numeric CHECK(max_cost_gbp>=0);

-- Automatic onboarding: bounded public text, verified identity metadata and cost holds.
CREATE TABLE IF NOT EXISTS brand_onboarding_runs (
 id text PRIMARY KEY,workspace_id text NOT NULL,kind text NOT NULL CHECK(kind IN ('initial','monthly')),
 status text NOT NULL DEFAULT 'queued',phase text NOT NULL DEFAULT 'website',data jsonb NOT NULL DEFAULT '{}',
 error_kind text,available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS brand_onboarding_queue ON brand_onboarding_runs(available_at) WHERE status IN ('queued','running');
CREATE TABLE IF NOT EXISTS brand_onboarding_steps (
 run_id text NOT NULL REFERENCES brand_onboarding_runs,key text NOT NULL,status text NOT NULL DEFAULT 'queued',data jsonb NOT NULL DEFAULT '{}',
 estimate_gbp numeric,reservation_id text REFERENCES cost_ledger,provider_name text,error_kind text,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(run_id,key)
);
CREATE TABLE IF NOT EXISTS brand_onboarding_profiles (
 workspace_id text PRIMARY KEY,profile jsonb NOT NULL,pages jsonb NOT NULL,price_range jsonb,
 next_review_at timestamptz NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS brand_onboarding_choices (
 workspace_id text NOT NULL,domain text NOT NULL,action text NOT NULL CHECK(action IN ('added','removed')),
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,domain)
);
CREATE TABLE IF NOT EXISTS workspace_category_vocabularies (
 workspace_id text PRIMARY KEY,categories jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS managed_by text NOT NULL DEFAULT 'manual';
DROP INDEX IF EXISTS watchlists_workspace_brand;
DROP INDEX IF EXISTS watchlists_workspace_brand_page;
CREATE UNIQUE INDEX watchlists_workspace_brand_page ON watchlists(workspace_id,platform,brand_key,(page_ids->>0)) WHERE brand_key IS NOT NULL AND jsonb_array_length(page_ids)>0;

ALTER TABLE public_category_batches ADD COLUMN IF NOT EXISTS vocabulary jsonb NOT NULL DEFAULT '[]';

ALTER TABLE public_category_batches ADD COLUMN IF NOT EXISTS estimate_gbp numeric CHECK(estimate_gbp>=0);

-- Preview recovery keeps paid dataset references, never temporary media URLs.
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS lookup_mode text NOT NULL DEFAULT 'backfill';
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS source_run_id text REFERENCES ad_media_runs;
ALTER TABLE ad_media_requests ADD COLUMN IF NOT EXISTS dataset_offset integer;
ALTER TABLE ad_media_requests ADD COLUMN IF NOT EXISTS reprocess_version text;
ALTER TABLE ad_media_creatives ADD COLUMN IF NOT EXISTS product jsonb;
ALTER TABLE ad_media_creatives ADD COLUMN IF NOT EXISTS diagnostics jsonb NOT NULL DEFAULT '[]';
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS preview_policy text NOT NULL DEFAULT 'legacy';

-- Durable, independently committed background read-index checkpoints.
CREATE TABLE IF NOT EXISTS creative_index_jobs (
 id text PRIMARY KEY,workspace_id text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','complete','paused')),
 checkpoint jsonb,processed integer NOT NULL DEFAULT 0,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),started_at timestamptz,
 finished_at timestamptz,available_at timestamptz NOT NULL DEFAULT now(),
 lease_owner text,lease_until timestamptz
);
ALTER TABLE worker_job_failures DROP CONSTRAINT IF EXISTS worker_job_failures_job_type_check;
ALTER TABLE worker_job_failures ADD CONSTRAINT worker_job_failures_job_type_check CHECK(job_type IN ('onboarding','collection','owned','media','creators','categories','kernel','index','organic','profiling','decision'));

-- TK-01..07: one public identity namespace per platform; original Meta rows remain.
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'Meta' CHECK(platform IN ('Meta','TikTok'));
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS business_name text;
ALTER TABLE watchlists ADD COLUMN IF NOT EXISTS discovery jsonb NOT NULL DEFAULT '{}';
DROP INDEX IF EXISTS watchlists_workspace_brand_page;
CREATE UNIQUE INDEX watchlists_workspace_brand_page ON watchlists(workspace_id,platform,brand_key,(page_ids->>0)) WHERE brand_key IS NOT NULL AND jsonb_array_length(page_ids)>0;
DROP INDEX IF EXISTS watchlists_workspace_page;
CREATE UNIQUE INDEX watchlists_workspace_page ON watchlists(workspace_id,platform,(page_ids->>0)) WHERE purpose='brand' AND enabled AND brand_key IS NOT NULL AND jsonb_array_length(page_ids)=1;
CREATE TABLE IF NOT EXISTS tiktok_request_gate(id integer PRIMARY KEY CHECK(id=1),next_request_at timestamptz NOT NULL DEFAULT now());
INSERT INTO tiktok_request_gate(id) VALUES(1) ON CONFLICT DO NOTHING;
ALTER TABLE collection_runs ADD COLUMN IF NOT EXISTS detail_state jsonb NOT NULL DEFAULT '{}';
ALTER TABLE ad_media_runs ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'Meta';
ALTER TABLE ad_media_creatives ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'Meta';
CREATE TABLE IF NOT EXISTS tiktok_analysis_jobs (
 id text PRIMARY KEY, workspace_id text NOT NULL,brand_key text NOT NULL,native_id text NOT NULL,
 watchlist_id text NOT NULL REFERENCES watchlists,revision integer NOT NULL,assets jsonb NOT NULL,format text NOT NULL,
 status text NOT NULL DEFAULT 'queued',error text,analysis_id text,attempt_id text,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,brand_key,native_id,revision)
);
CREATE INDEX IF NOT EXISTS tiktok_analysis_waiting ON tiktok_analysis_jobs(workspace_id,status);

ALTER TABLE public_ad_categories ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'Meta';

DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public_ad_categories'::regclass AND contype='p' AND pg_get_constraintdef(oid) LIKE '%platform%') THEN
 ALTER TABLE public_ad_categories DROP CONSTRAINT public_ad_categories_pkey;
 ALTER TABLE public_ad_categories ADD PRIMARY KEY(workspace_id,brand_key,page_id,native_id,source_hash,prompt_version,platform);
 END IF;
END $$;
ALTER TABLE tiktok_analysis_jobs ADD COLUMN IF NOT EXISTS input_hash text NOT NULL DEFAULT '';
ALTER TABLE tiktok_analysis_jobs ADD COLUMN IF NOT EXISTS attempt_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS tiktok_one_watchlist ON watchlists(workspace_id,brand_key) WHERE platform='TikTok';

-- CP-01..06: minimal public attribution and scoped creator outcomes, never tokens.
CREATE TABLE IF NOT EXISTS creator_ad_evidence (
 workspace_id text NOT NULL,handle text NOT NULL,brand_key text NOT NULL,platform text NOT NULL,native_id text NOT NULL,
 data jsonb NOT NULL,first_linked_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,handle,brand_key,platform,native_id)
);
CREATE TABLE IF NOT EXISTS creator_sales_current (
 workspace_id text NOT NULL,handle text NOT NULL,signal jsonb NOT NULL,PRIMARY KEY(workspace_id,handle)
);
CREATE TABLE IF NOT EXISTS creator_sales_history (
 workspace_id text NOT NULL,handle text NOT NULL,feature_hash text NOT NULL,features jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),category text NOT NULL DEFAULT '',PRIMARY KEY(workspace_id,handle,feature_hash)
);
CREATE INDEX IF NOT EXISTS creator_sales_history_time ON creator_sales_history(workspace_id,handle,recorded_at DESC);
CREATE TABLE IF NOT EXISTS creator_campaign_outcomes (
 workspace_id text NOT NULL,id text NOT NULL,handle text NOT NULL,cohort text NOT NULL,data jsonb NOT NULL,content_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id)
);
CREATE INDEX IF NOT EXISTS creator_outcome_cohort ON creator_campaign_outcomes(workspace_id,cohort,handle);
CREATE TABLE IF NOT EXISTS creator_forecast_models (
 workspace_id text NOT NULL,id text NOT NULL,cohort text NOT NULL,data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,id)
);
CREATE INDEX IF NOT EXISTS creator_forecast_latest ON creator_forecast_models(workspace_id,cohort,created_at DESC);
CREATE INDEX IF NOT EXISTS web_creative_copy_key ON web_creative_index(workspace_id,brand_key,(data->>'versionsCopyKey'));
CREATE INDEX IF NOT EXISTS web_creative_hash_key ON web_creative_index(workspace_id,brand_key,(data->>'versionsHashKey'));

CREATE TABLE IF NOT EXISTS creator_forecast_validation (
 workspace_id text NOT NULL,model_id text NOT NULL,data jsonb NOT NULL,
 PRIMARY KEY(workspace_id,model_id),FOREIGN KEY(workspace_id,model_id) REFERENCES creator_forecast_models(workspace_id,id) ON DELETE CASCADE
);

-- OR-01..07: public posts stay separate from ads and private account outcomes.
CREATE TABLE IF NOT EXISTS organic_accounts (
 id text PRIMARY KEY,workspace_id text NOT NULL,brand_key text NOT NULL,name text NOT NULL,domain text NOT NULL,
 platform text NOT NULL CHECK(platform IN ('TikTok','Instagram')),handle text,confirmed_by text,
 revision integer NOT NULL DEFAULT 1,enabled boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'not_requested',candidates jsonb NOT NULL DEFAULT '[]',hashtags jsonb NOT NULL DEFAULT '[]',
 approved_plan jsonb,last_successful_check timestamptz,error text,deleted_at timestamptz,
 UNIQUE(workspace_id,brand_key,platform)
);
CREATE TABLE IF NOT EXISTS organic_jobs (
 id text PRIMARY KEY,account_id text NOT NULL REFERENCES organic_accounts,workspace_id text NOT NULL,
 revision integer NOT NULL,kind text NOT NULL CHECK(kind IN ('discover','collect','analysis','disclosures','media')),
 status text NOT NULL DEFAULT 'queued',config jsonb NOT NULL DEFAULT '{}',state jsonb NOT NULL DEFAULT '{}',
 posts_saved integer NOT NULL DEFAULT 0,error text,stop_requested boolean NOT NULL DEFAULT false,
 lease_owner text,lease_until timestamptz,available_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS organic_jobs_due ON organic_jobs(available_at) WHERE status IN ('queued','running');
CREATE TABLE IF NOT EXISTS organic_schedule_slots (
 account_id text NOT NULL REFERENCES organic_accounts,day date NOT NULL,job_id text NOT NULL REFERENCES organic_jobs,PRIMARY KEY(account_id,day)
);
ALTER TABLE creator_provider_runs ADD COLUMN IF NOT EXISTS organic_job_id text REFERENCES organic_jobs;
CREATE UNIQUE INDEX IF NOT EXISTS organic_provider_step ON creator_provider_runs(organic_job_id,phase,step) WHERE organic_job_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS organic_posts (
 workspace_id text NOT NULL,platform text NOT NULL,post_id text NOT NULL,author text NOT NULL,
 published_at timestamptz NOT NULL,url text NOT NULL,data jsonb NOT NULL,content_hash text NOT NULL,
 views bigint,likes bigint,comments bigint,shares bigint,saves bigint,format text,
 media jsonb NOT NULL DEFAULT '[]',media_status text NOT NULL DEFAULT 'not_requested',media_hash text,
 media_attempts integer NOT NULL DEFAULT 0,dataset_id text,dataset_offset integer,
 analysis jsonb,analysis_status text NOT NULL DEFAULT 'not_requested',analysis_attempt text,analysis_hash text,
 analysis_inputs jsonb,profile_version text,
 last_confirmed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,platform,post_id)
);
CREATE INDEX IF NOT EXISTS organic_posts_page ON organic_posts(workspace_id,platform,published_at DESC,post_id);
CREATE INDEX IF NOT EXISTS organic_posts_author ON organic_posts(workspace_id,platform,author,published_at DESC);
CREATE INDEX IF NOT EXISTS organic_posts_identity ON organic_posts(post_id,platform,workspace_id);
CREATE TABLE IF NOT EXISTS organic_observations (
 id bigserial PRIMARY KEY,workspace_id text NOT NULL,platform text NOT NULL,post_id text NOT NULL,
 data jsonb NOT NULL,content_hash text NOT NULL,observed_at timestamptz NOT NULL,last_confirmed_at timestamptz NOT NULL,
 FOREIGN KEY(workspace_id,platform,post_id) REFERENCES organic_posts ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS organic_observations_latest ON organic_observations(workspace_id,platform,post_id,observed_at DESC);
CREATE TABLE IF NOT EXISTS organic_post_brands (
 account_id text NOT NULL REFERENCES organic_accounts,workspace_id text NOT NULL,platform text NOT NULL,post_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('brand','creator')),account_revision integer NOT NULL DEFAULT 1,matched_by jsonb NOT NULL,disclosure text NOT NULL,
 disclosure_flags jsonb NOT NULL DEFAULT '[]',promotional boolean NOT NULL DEFAULT false,official_label text,
 PRIMARY KEY(account_id,platform,post_id),FOREIGN KEY(workspace_id,platform,post_id) REFERENCES organic_posts ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS organic_brand_posts ON organic_post_brands(workspace_id,account_id,disclosure,post_id);
CREATE INDEX IF NOT EXISTS organic_post_references ON organic_post_brands(workspace_id,platform,post_id,account_id);
CREATE TABLE IF NOT EXISTS organic_topics (
 workspace_id text NOT NULL,platform text NOT NULL,post_id text NOT NULL,theme text NOT NULL,basis text NOT NULL,
 PRIMARY KEY(workspace_id,platform,post_id,theme),FOREIGN KEY(workspace_id,platform,post_id) REFERENCES organic_posts ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS organic_ad_links (
 account_id text NOT NULL REFERENCES organic_accounts,workspace_id text NOT NULL,brand_key text NOT NULL,
 platform text NOT NULL,post_id text NOT NULL,ad_id text NOT NULL,basis text NOT NULL CHECK(basis IN ('same_media','confirmed_concept')),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(account_id,platform,post_id,ad_id),
 FOREIGN KEY(workspace_id,platform,post_id) REFERENCES organic_posts ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS organic_ad_signals (
 workspace_id text NOT NULL,brand_key text NOT NULL,platform text NOT NULL,ad_id text NOT NULL,
 value numeric NOT NULL,baseline numeric NOT NULL,baseline_sample integer NOT NULL,post_ids jsonb NOT NULL,evidence jsonb NOT NULL DEFAULT '[]',
 checked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,brand_key,platform,ad_id)
);
CREATE TABLE IF NOT EXISTS organic_suppression (
 workspace_id text NOT NULL,platform text NOT NULL,kind text NOT NULL CHECK(kind IN ('post','author','account')),
 value text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,platform,kind,value)
);

-- PF-01..07: versioned creative profiles. Source facts and native histories stay canonical.
CREATE TABLE IF NOT EXISTS creative_profiles (
 id text PRIMARY KEY,workspace_id text NOT NULL,entity_kind text NOT NULL CHECK(entity_kind IN ('ad','organic_post','creator')),
 entity_id text NOT NULL,brand_key text NOT NULL,input_hash text NOT NULL,media_hash text,schema_version text NOT NULL,prompt_version text NOT NULL,
 model_version_key text NOT NULL,format text NOT NULL,data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS creative_profiles_entity ON creative_profiles(workspace_id,entity_kind,entity_id,created_at DESC);
CREATE INDEX IF NOT EXISTS creative_profiles_reuse ON creative_profiles(workspace_id,input_hash,schema_version,prompt_version,created_at DESC);
CREATE TABLE IF NOT EXISTS creative_profile_jobs (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,workspace_id text NOT NULL,entity_kind text NOT NULL CHECK(entity_kind IN ('ad','organic_post')),
 entity_id text NOT NULL,brand_key text NOT NULL,platform text NOT NULL,native_id text NOT NULL,
 status text NOT NULL DEFAULT 'queued',schema_version text NOT NULL,requested_at timestamptz NOT NULL DEFAULT now(),started_at timestamptz,
 input jsonb,input_hash text,native_attempt text,analysis_namespace text,error text,cost jsonb,paid_dispatch_in_flight boolean NOT NULL DEFAULT false,
 available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz,finished_at timestamptz,
 UNIQUE(workspace_id,entity_kind,entity_id,schema_version)
);
CREATE INDEX IF NOT EXISTS creative_profiles_due ON creative_profile_jobs(available_at) WHERE status IN ('queued','running');
CREATE TABLE IF NOT EXISTS creative_profile_corrections (
 id text PRIMARY KEY,workspace_id text NOT NULL,profile_id text NOT NULL REFERENCES creative_profiles ON DELETE CASCADE,
 factor text NOT NULL,original jsonb NOT NULL,corrected jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS creative_profile_corrections_latest ON creative_profile_corrections(workspace_id,profile_id,factor,created_at DESC);
CREATE TABLE IF NOT EXISTS creative_profile_review_sessions (
 id text PRIMARY KEY,workspace_id text NOT NULL,profile_id text NOT NULL REFERENCES creative_profiles ON DELETE CASCADE,
 factor text NOT NULL,reviewer text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),submitted_at timestamptz
);
CREATE TABLE IF NOT EXISTS creative_profile_labels (
 id text PRIMARY KEY,workspace_id text NOT NULL,profile_id text NOT NULL REFERENCES creative_profiles ON DELETE CASCADE,
 session_id text NOT NULL UNIQUE REFERENCES creative_profile_review_sessions ON DELETE CASCADE,factor text NOT NULL,
 input_hash text NOT NULL,media_hash text NOT NULL,version_key text NOT NULL,format text NOT NULL,
 expected jsonb NOT NULL,actual jsonb,blind boolean NOT NULL,fixture boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS creative_profile_labels_scope ON creative_profile_labels(workspace_id,factor,version_key,format);
CREATE TABLE IF NOT EXISTS creative_profile_exposures (
 workspace_id text NOT NULL,profile_id text NOT NULL REFERENCES creative_profiles ON DELETE CASCADE,reviewer text NOT NULL,
 seen_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,profile_id,reviewer)
);

-- DR-01..07: narrow, replayable analysis inputs. Never rebuild these on a page request.
CREATE TABLE IF NOT EXISTS decision_pain_vocabularies (
 id text PRIMARY KEY,workspace_id text NOT NULL,category text NOT NULL,version integer NOT NULL,
 status text NOT NULL CHECK(status IN ('draft','approved')),terms jsonb NOT NULL,
 approved_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(workspace_id,category,version)
);
CREATE TABLE IF NOT EXISTS decision_policies (
 workspace_id text PRIMARY KEY,installed_at timestamptz NOT NULL DEFAULT now(),backfill_before timestamptz,
 approved_quote text,max_batch_gbp numeric,auto_new boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS decision_items (
 workspace_id text NOT NULL,kind text NOT NULL CHECK(kind IN ('ad','organic_post','review')),platform text NOT NULL,
 entity_id text NOT NULL,brand_key text NOT NULL,brand_name text NOT NULL,source_updated timestamptz NOT NULL,
 source_created timestamptz NOT NULL,source_url text,copy text NOT NULL DEFAULT '',title text NOT NULL DEFAULT '',
 category text,format text,author text,published_at timestamptz,views bigint,engagement float8,working_label text,
 input jsonb NOT NULL,input_hash text NOT NULL,profile_id text REFERENCES creative_profiles(id) ON DELETE SET NULL,profile_tier text,
 vocabulary_id text REFERENCES decision_pain_vocabularies(id),pain_keys text[] NOT NULL DEFAULT '{}',
 persona text,theme text,territory_key text,status text NOT NULL DEFAULT 'waiting_approval',reason text,
 batch_id text,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,kind,platform,entity_id,brand_key)
);
CREATE INDEX IF NOT EXISTS decision_items_scope ON decision_items(workspace_id,brand_key,platform,category,format);
CREATE INDEX IF NOT EXISTS decision_items_territory ON decision_items(workspace_id,territory_key,platform,format) WHERE territory_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS decision_items_pending ON decision_items(workspace_id,status,source_created) WHERE status IN ('queued','waiting_approval');
CREATE TABLE IF NOT EXISTS decision_batches (
 id text PRIMARY KEY,workspace_id text NOT NULL,kind text NOT NULL CHECK(kind IN ('profiles','vocabulary','narrative')),
 status text NOT NULL DEFAULT 'queued',items jsonb NOT NULL,provider_name text,reservation_id text,gbp_per_usd numeric,
 input_tokens bigint,output_tokens bigint,actual_gbp numeric,error text,available_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS decision_territories (
 workspace_id text NOT NULL,key text NOT NULL,name text NOT NULL,definition text NOT NULL,
 explanation text,evidence_hash text,source_ids jsonb NOT NULL DEFAULT '[]',updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,key)
);
CREATE TABLE IF NOT EXISTS decision_workers (
 id text PRIMARY KEY,workspace_id text NOT NULL UNIQUE,available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz,
 status text NOT NULL DEFAULT 'queued',error text
);

ALTER TABLE worker_job_failures DROP CONSTRAINT IF EXISTS worker_job_failures_job_type_check;
ALTER TABLE worker_job_failures ADD CONSTRAINT worker_job_failures_job_type_check CHECK(job_type IN ('onboarding','collection','owned','media','creators','categories','kernel','index','organic','profiling','decision'));

-- MX-01..03: personal read grants store digests only. Provider credentials are unrelated.
CREATE TABLE IF NOT EXISTS mcp_read_grants (
 id text PRIMARY KEY,user_name text NOT NULL,token_hash text NOT NULL UNIQUE,brand_ids text[] NOT NULL,
 audience text NOT NULL CHECK(audience IN ('internal','client')),created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,revoked_at timestamptz,last_used_at timestamptz
);
CREATE TABLE IF NOT EXISTS mcp_read_limits (
 token_hash text NOT NULL,minute timestamptz NOT NULL,requests integer NOT NULL,PRIMARY KEY(token_hash,minute)
);
CREATE TABLE IF NOT EXISTS mcp_oauth_clients (id text PRIMARY KEY,data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS mcp_oauth_codes (
 hash text PRIMARY KEY,client_id text NOT NULL,params jsonb NOT NULL,grant_id text REFERENCES mcp_read_grants,
 expires_at timestamptz NOT NULL,consented boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS mcp_oauth_tokens (
 hash text PRIMARY KEY,client_id text NOT NULL,grant_id text NOT NULL REFERENCES mcp_read_grants,
 kind text NOT NULL CHECK(kind IN ('access','refresh')),expires_at timestamptz NOT NULL,revoked boolean NOT NULL DEFAULT false
);

-- SP-01..03: authorised shop snapshots, no credentials or signed URLs in Postgres.
CREATE TABLE IF NOT EXISTS shop_accounts (
 id text PRIMARY KEY,workspace_id text NOT NULL,brand_key text NOT NULL,shop_id text NOT NULL,shop_cipher text NOT NULL,
 name text NOT NULL,region text NOT NULL,timezone text NOT NULL DEFAULT 'Europe/London',vault_ref text NOT NULL,
 scopes jsonb NOT NULL,status text NOT NULL DEFAULT 'needs_confirmation',last_successful_check timestamptz,error text,
 UNIQUE(workspace_id,shop_id)
);
CREATE TABLE IF NOT EXISTS shop_auth_states (hash text PRIMARY KEY,workspace_id text NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS shop_sync_jobs (
 id text PRIMARY KEY,account_id text NOT NULL REFERENCES shop_accounts,workspace_id text NOT NULL,
 status text NOT NULL DEFAULT 'queued',from_date date NOT NULL,to_date date NOT NULL,kind text NOT NULL DEFAULT 'video',cursor text,
 available_at timestamptz NOT NULL DEFAULT now(),lease_owner text,lease_until timestamptz,error text,pages integer NOT NULL DEFAULT 0,
 UNIQUE(account_id,from_date,to_date)
);
CREATE TABLE IF NOT EXISTS shop_creator_outcomes (
 account_id text NOT NULL REFERENCES shop_accounts,creator_key text NOT NULL,handle text,content_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('video','live')),from_date date NOT NULL,to_date date NOT NULL,currency text NOT NULL,
 gmv numeric,orders numeric,sku_orders numeric,commission numeric,url text,title text,views bigint,
 checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,kind,content_id,from_date,to_date,currency)
);
CREATE TABLE IF NOT EXISTS shop_outcome_history (
 id bigserial PRIMARY KEY,account_id text NOT NULL REFERENCES shop_accounts,data jsonb NOT NULL,hash text NOT NULL,
 checked_at timestamptz NOT NULL DEFAULT now(),UNIQUE(account_id,hash)
);
CREATE TABLE IF NOT EXISTS decision_profile_inputs (
 workspace_id text NOT NULL,hash text NOT NULL,input jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,hash)
);
CREATE TABLE IF NOT EXISTS decision_backfill_inputs (
 workspace_id text NOT NULL,input_hash text NOT NULL,quote_hash text NOT NULL,approved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,input_hash)
);
ALTER TABLE decision_batches DROP CONSTRAINT IF EXISTS decision_batches_kind_check;
ALTER TABLE decision_batches ADD CONSTRAINT decision_batches_kind_check CHECK(kind IN ('profiles','vocabulary','narrative','clusters'));
ALTER TABLE decision_items ADD COLUMN IF NOT EXISTS tuple_key text;
CREATE TABLE IF NOT EXISTS decision_territory_aliases (
 workspace_id text NOT NULL,alias text NOT NULL,canonical text NOT NULL,category text NOT NULL,persona text NOT NULL,pain text NOT NULL,
 batch_id text NOT NULL REFERENCES decision_batches(id),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,alias,batch_id)
);
CREATE INDEX IF NOT EXISTS decision_aliases_current ON decision_territory_aliases(workspace_id,alias,created_at DESC);
-- Post identifiers are unique only within their platform.
CREATE UNIQUE INDEX IF NOT EXISTS creative_profile_jobs_identity_v2 ON creative_profile_jobs(workspace_id,entity_kind,entity_id,platform,schema_version);
DO $$ DECLARE old_name text; BEGIN
 FOR old_name IN SELECT conname FROM pg_constraint WHERE conrelid='creative_profile_jobs'::regclass AND contype='u' AND array_length(conkey,1)=4 LOOP
 EXECUTE format('ALTER TABLE creative_profile_jobs DROP CONSTRAINT %I',old_name);
 END LOOP;
END $$;
ALTER TABLE decision_policies ADD COLUMN IF NOT EXISTS brand_keys text[] NOT NULL DEFAULT '{}';

-- SP-04: public commerce is scoped independently from private shop outcomes.
CREATE TABLE IF NOT EXISTS creator_commerce_jobs (
 id text PRIMARY KEY, workspace_id text NOT NULL, brand_keys text[] NOT NULL,
 handles text[] NOT NULL, categories text[] NOT NULL DEFAULT '{}',
 from_date date NOT NULL,to_date date NOT NULL, quote_hash text NOT NULL,
 status text NOT NULL DEFAULT 'queued',offset_rows integer NOT NULL DEFAULT 0,
 error text, created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE creator_provider_runs ADD COLUMN IF NOT EXISTS commerce_job_id text REFERENCES creator_commerce_jobs(id);
CREATE UNIQUE INDEX IF NOT EXISTS commerce_paid_step ON creator_provider_runs(commerce_job_id,phase,step) WHERE commerce_job_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS creator_commerce_observations (
 workspace_id text NOT NULL, hash text NOT NULL,handle text NOT NULL,source_type text NOT NULL,
 from_date date NOT NULL,to_date date NOT NULL,currency text NOT NULL,metric text NOT NULL,
 shop_id text,data jsonb NOT NULL,checked_at timestamptz NOT NULL,
 PRIMARY KEY(workspace_id,hash),CHECK(source_type IN ('public_estimate','marketplace','shop'))
);
CREATE INDEX IF NOT EXISTS creator_commerce_reads ON creator_commerce_observations(workspace_id,handle,source_type,from_date,to_date);
CREATE TABLE IF NOT EXISTS creator_commerce_links (
 workspace_id text NOT NULL,instagram_handle text NOT NULL,tiktok_handle text NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,instagram_handle)
);
ALTER TABLE creator_commerce_observations ADD COLUMN IF NOT EXISTS scope_type text NOT NULL DEFAULT 'all_brands';
ALTER TABLE creator_commerce_observations ADD COLUMN IF NOT EXISTS scope_id text;

-- CR/WR recovery: additive queue tuning and bounded provider diagnostics.
ALTER TABLE creative_index_jobs ADD COLUMN IF NOT EXISTS chunk_size integer NOT NULL DEFAULT 500 CHECK(chunk_size BETWEEN 25 AND 1000);
ALTER TABLE creative_index_jobs ADD COLUMN IF NOT EXISTS timeout_count integer NOT NULL DEFAULT 0;
ALTER TABLE creative_index_jobs ADD COLUMN IF NOT EXISTS last_timeout_at timestamptz;
ALTER TABLE creative_index_jobs ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE decision_batches ADD COLUMN IF NOT EXISTS provider_error jsonb;
CREATE INDEX IF NOT EXISTS public_ads_advertiser_keyset ON public_ads(platform,advertiser_id,native_id);
CREATE INDEX IF NOT EXISTS collection_runs_watch_revision ON collection_runs(watchlist_id,(config->>'revision'),id);
CREATE INDEX IF NOT EXISTS ad_observations_run_ad ON ad_observations(workspace_id,run_id,platform,native_id,observed_at DESC);

ALTER TABLE creative_profile_jobs ADD COLUMN IF NOT EXISTS transport_version text NOT NULL DEFAULT 'legacy';

CREATE TABLE IF NOT EXISTS brand_onboarding_recoveries(workspace_id text PRIMARY KEY,version integer NOT NULL,run_id text NOT NULL,queued_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS onboarding_identity_domain ON brand_onboarding_runs(workspace_id,(data->>'manualDomain'),created_at DESC) WHERE data ? 'manualDomain';

-- TikTok LIVE sessions. Additive. Each row states its basis: announced (the brand's own public posts named the LIVE),
-- observed (seen live by a monitor) or official (the shop's own analytics). Unknown numbers stay NULL.
CREATE TABLE IF NOT EXISTS tiktok_live_sessions(
 id text PRIMARY KEY,workspace_id text NOT NULL,handle text NOT NULL,brand_name text NOT NULL,
 title text NOT NULL,starts_at timestamptz NOT NULL,ends_at timestamptz,
 basis text NOT NULL DEFAULT 'announced' CHECK(basis IN ('announced','observed','official')),
 offer text,source_post_ids jsonb NOT NULL DEFAULT '[]',source_url text,teaser_views bigint,
 peak_viewers bigint,gmv numeric,currency text,note text,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,handle,starts_at)
);
CREATE INDEX IF NOT EXISTS tiktok_live_sessions_workspace ON tiktok_live_sessions(workspace_id,starts_at DESC);
