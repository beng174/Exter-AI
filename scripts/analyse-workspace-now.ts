// Runs a workspace's creative profiles, narrative territories and their names now,
// in this process, instead of waiting for the overnight batch queue.
//
// It reuses the worker's own steps (sync, profile batches, clusters, narratives) and only
// swaps the batch provider for standard requests to the same model, so the results are
// saved exactly as the worker would save them.
//
// Usage (Render Shell on the web service, from /app):
//   node --import tsx scripts/analyse-workspace-now.ts --workspace <brandId> [--approve-pains] [--dry-run]
//
// --dry-run        show what would be analysed and the estimated cost, then stop
// --approve-pains  approve the proposed category pain points so territories can form
//                  (they can be edited later; without it the script stops and lists them)
// --platform TikTok  analyse only this platform's creatives (others stay waiting for approval)
import pg from "pg";
import { randomUUID } from "node:crypto";
import { openDatabase, readBrand } from "../server/db.js";
import { configuredCreativeCompetitors } from "../server/demo/creative-competitors.js";
import { syncDecisionItems } from "../server/decision/sync.js";
import { stepDecision } from "../server/decision/jobs.js";
import { quoteProfiles, approveProfiles } from "../server/decision/batches.js";
import { decisionBatchBody, DecisionProvider, type DecisionRequest } from "../server/decision/provider.js";
import { CATEGORY_MODEL } from "../server/public-categories/provider.js";
import { PAIN_PROMPT } from "../server/decision/vocabulary.js";
import { reviewQuotes } from "../server/decision/narratives.js";
import { profileHash } from "../server/profiling/inputs.js";
import { decisionInventory } from "../server/decision/inventory.js";
import { releaseGeminiCost } from "../server/infrastructure/budget.js";

const args = process.argv.slice(2);
let workspace = "", dryRun = false, approvePains = false, platform: string | null = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--workspace") workspace = args[++i] || "";
  else if (a === "--dry-run") dryRun = true;
  else if (a === "--approve-pains") approvePains = true;
  else if (a === "--platform") platform = args[++i] || null;
  else throw new Error(`Unknown option ${a}`);
}
if (!workspace) throw new Error("Usage: --workspace <brandId> [--approve-pains] [--dry-run]");

const PREFIX = "batches/exter-now-";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
const db = openDatabase(process.env.EXTER_DB_PATH || ".data/exter.db", false);
const owner = "manual-" + randomUUID();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (line: string) => console.log(line);

/** Same requests and response shape as the batch provider, answered one by one. */
class StandardRequests {
  private results = new Map<string, unknown[]>();
  done = 0;
  failed = 0;
  private async one(request: unknown) {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) throw new Error("GEMINI_API_KEY is not set on this service.");
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${CATEGORY_MODEL}:generateContent`,
          { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(request), redirect: "error", signal: AbortSignal.timeout(90_000) },
        );
        const body = await response.json().catch(() => null);
        if (response.ok) return body;
        if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2)
          return { error: { status: response.status, message: String((body as any)?.error?.message || "").slice(0, 200) } };
      } catch (error) {
        if (attempt === 2) return { error: { status: null, message: (error as Error).message.slice(0, 200) } };
      }
      await sleep(1500 * (attempt + 1));
    }
    return { error: { status: null, message: "No response." } };
  }
  async start(items: DecisionRequest[]) {
    const requests = decisionBatchBody(items).batch.input_config.requests.requests;
    const out: unknown[] = new Array(requests.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(8, requests.length) }, async () => {
        while (next < requests.length) {
          const i = next++, r = requests[i];
          const response: any = await this.one(r.request);
          if (response?.error) this.failed++;
          else this.done++;
          out[i] = { metadata: r.metadata, response };
        }
      }),
    );
    const name = PREFIX + randomUUID();
    this.results.set(name, out);
    return name;
  }
  async poll(name: string) {
    // A batch the background worker already sent keeps using the batch queue.
    if (!name.startsWith(PREFIX)) return new DecisionProvider({ env: process.env }).poll(name);
    const responses = this.results.get(name);
    if (!responses) throw new Error("These results were made by an earlier run. Run the script again.");
    return { done: true, metadata: { state: "JOB_STATE_SUCCEEDED" }, response: { inlinedResponses: responses } };
  }
}
const provider = new StandardRequests();

async function lease() {
  await pool.query("INSERT INTO decision_workers(id,workspace_id) VALUES(md5($1),$1) ON CONFLICT(workspace_id) DO NOTHING", [workspace]);
  for (let i = 0; i < 40; i++) {
    const got = await pool.query(
      "UPDATE decision_workers SET lease_owner=$2,lease_until=now()+interval '60 minutes' WHERE workspace_id=$1 AND (lease_until IS NULL OR lease_until<now() OR lease_owner LIKE 'manual-%') RETURNING id",
      [workspace, owner],
    );
    if (got.rowCount) return;
    await sleep(3000);
  }
  throw new Error("The background worker is busy with this workspace. Try again in a minute.");
}
let leased = false;
process.on("SIGINT", () => {
  log("Stopping safely…");
  (leased ? release() : Promise.resolve()).finally(() => pool.end().finally(() => process.exit(130)));
});
async function release() {
  const open = (await pool.query(
    "SELECT id,reservation_id FROM decision_batches WHERE workspace_id=$1 AND provider_name LIKE $2 AND status NOT IN ('complete','failed')",
    [workspace, PREFIX + "%"],
  )).rows;
  for (const b of open) {
    if (b.reservation_id) await releaseGeminiCost(b.reservation_id, pool).catch(() => {});
    await pool.query("UPDATE decision_batches SET status='failed',error='Stopped before its results were saved. Run the analysis again.',finished_at=now() WHERE id=$1", [b.id]);
    await pool.query("UPDATE decision_items SET status='queued',batch_id=NULL WHERE workspace_id=$1 AND batch_id=$2 AND status='running'", [workspace, b.id]);
  }
  await pool.query("UPDATE decision_workers SET lease_owner=NULL,lease_until=NULL,available_at=now() WHERE workspace_id=$1 AND lease_owner=$2", [workspace, owner]);
}

async function progress() {
  const items = (await pool.query(
    "SELECT count(*) FILTER(WHERE kind<>'review')::integer total,count(*) FILTER(WHERE kind<>'review' AND profile_id IS NOT NULL)::integer profiled,count(*) FILTER(WHERE kind<>'review' AND territory_key IS NOT NULL)::integer placed,count(*) FILTER(WHERE kind<>'review' AND status='blocked')::integer blocked,count(DISTINCT author) FILTER(WHERE kind='organic_post' AND author IS NOT NULL)::integer creators FROM decision_items WHERE workspace_id=$1",
    [workspace],
  )).rows[0];
  const named = (await pool.query("SELECT count(*)::integer n FROM decision_territories WHERE workspace_id=$1 AND explanation IS NOT NULL", [workspace])).rows[0].n;
  const territories = (await pool.query("SELECT count(*)::integer n FROM decision_territories WHERE workspace_id=$1", [workspace])).rows[0].n;
  return { ...items, territories, named };
}
async function batches(since: Date) {
  return (await pool.query(
    "SELECT kind,status,error FROM decision_batches WHERE workspace_id=$1 AND created_at>=$2 ORDER BY created_at",
    [workspace, since],
  )).rows as { kind: string; status: string; error: string | null }[];
}

async function run(since: Date, label: string, until?: () => Promise<boolean>) {
  let idle = 0;
  for (let step = 1; step <= 150; step++) {
    await pool.query("UPDATE decision_batches SET available_at=now() WHERE workspace_id=$1 AND status IN ('queued','running')", [workspace]);
    await stepDecision(pool, db, workspace, { env: process.env, provider: provider as unknown as DecisionProvider });
    const all = await batches(since);
    const stuck = all.find((b) => ["paused", "uncertain"].includes(b.status) || (b.status === "failed" && b.error !== "The proposal quoted a review that does not match."));
    if (stuck) throw new Error(`${plain(stuck.kind)} stopped: ${stuck.error || stuck.status}`);
    const active = all.filter((b) => ["queued", "running", "starting"].includes(b.status)).length;
    const p = await progress();
    log(`${label} · ${p.profiled}/${p.total} analysed · ${p.territories} territories (${p.named} named) · ${p.creators} creators · ${provider.done} requests ok${provider.failed ? `, ${provider.failed} failed` : ""}`);
    if (until && (await until())) return;
    idle = active ? 0 : idle + 1;
    if (idle >= 2) return;
  }
}
const plain = (kind: string) => ({ profiles: "Creative analysis", clusters: "Territory grouping", narrative: "Territory naming", vocabulary: "Pain point proposal" } as Record<string, string>)[kind] || kind;

async function main() {
  const brand = readBrand(db, workspace);
  if (!brand || brand.mode === "demo") throw new Error("Choose a real workspace ID.");
  const keys = [workspace, ...configuredCreativeCompetitors(db, brand).map((c) => c.brandId || c.key)];
  log(`${brand.name}: ${keys.length - 1} competitors in scope.`);
  if (!process.env.GEMINI_API_KEY?.trim()) throw new Error("GEMINI_API_KEY is not set on this service.");
  for (const name of ["GEMINI_REQUEST_RESERVE_GBP", "EXTER_AD_MEDIA_GBP_PER_USD"])
    if (!(Number(process.env[name]) > 0)) throw new Error(`${name} is missing or not a number on this service.`);

  log("Waiting for the background worker to pause this workspace…");
  await lease();
  leased = true;
  try {
    const started = new Date();
    log("Preparing ads and posts (no cost)…");
    for (let i = 0; i < 20; i++) {
      const saved = await syncDecisionItems(pool, db, workspace, keys, 500);
      const inv = await decisionInventory(pool, workspace);
      log(`  ${inv.total - inv.preparing} of ${inv.total} ready`);
      if (!saved || inv.preparing === 0) break;
    }
    const inv = await decisionInventory(pool, workspace);
    log(`Sources: ${inv.ads} ads and ${inv.posts} posts. ${inv.preparing ? `${inv.preparing} could not be prepared and are skipped.` : "All prepared."}`);

    const category = (await pool.query(
      "SELECT category FROM decision_items WHERE workspace_id=$1 AND kind<>'review' AND category IS NOT NULL GROUP BY category ORDER BY count(*) DESC LIMIT 1",
      [workspace],
    )).rows[0]?.category as string | undefined;
    if (!category) throw new Error("This workspace has no product category. Set one in brand setup first.");
    log(`Category: ${category}`);

    // 1. Pain points: territories need an approved list for the category.
    let vocab = (await pool.query("SELECT * FROM decision_pain_vocabularies WHERE workspace_id=$1 AND category=$2 ORDER BY (status='approved') DESC,version DESC LIMIT 1", [workspace, category])).rows[0];
    if (!vocab && !dryRun) {
      const propose = async (quotes: { quote: string; url: string | null }[]) => {
        const key = profileHash(quotes.length ? category : [category, "category-only"]);
        await pool.query("INSERT INTO decision_batches(id,workspace_id,kind,items) VALUES($1,$2,'vocabulary',$3)", [
          randomUUID(), workspace, JSON.stringify([{ key, category, quotes, request: { key, prompt: PAIN_PROMPT, data: { category, quotes } } }]),
        ]);
        // Stop as soon as the proposal is saved, so no creative is analysed before approval.
        await run(started, "Pain points", async () => Boolean((await pool.query("SELECT 1 FROM decision_pain_vocabularies WHERE workspace_id=$1 AND category=$2", [workspace, category])).rowCount));
      };
      const quotes = await reviewQuotes(db, workspace);
      try {
        await propose(quotes);
      } catch (error) {
        if (!quotes.length) throw error;
        // A proposal that misquotes a review is refused. Close it and ask again from the category alone.
        log(`Pain points from reviews were refused (${(error as Error).message}). Asking from the category only.`);
        const open = (await pool.query("SELECT id,reservation_id FROM decision_batches WHERE workspace_id=$1 AND kind='vocabulary' AND created_at>=$2 AND status NOT IN ('complete','failed')", [workspace, started])).rows;
        for (const b of open) {
          if (b.reservation_id) await releaseGeminiCost(b.reservation_id, pool).catch(() => {});
          await pool.query("UPDATE decision_batches SET status='failed',error='The proposal quoted a review that does not match.',finished_at=now() WHERE id=$1", [b.id]);
        }
        await propose([]);
      }
      vocab = (await pool.query("SELECT * FROM decision_pain_vocabularies WHERE workspace_id=$1 AND category=$2 ORDER BY version DESC LIMIT 1", [workspace, category])).rows[0];
      if (!vocab) throw new Error("No pain points were proposed. Run the script again.");
    }
    if (vocab && vocab.status !== "approved") {
      log("Proposed pain points:");
      for (const t of vocab.terms) log(`  - ${t.label}: ${t.definition}`);
      if (!approvePains) {
        log("Run again with --approve-pains to approve these and continue.");
        return;
      }
      await pool.query("UPDATE decision_pain_vocabularies SET status='approved',approved_at=now() WHERE id=$1", [vocab.id]);
      await pool.query("UPDATE decision_items SET source_updated='epoch',profile_id=NULL,profile_tier=NULL,status='waiting_approval',territory_key=NULL,tuple_key=NULL,vocabulary_id=NULL,pain_keys='{}' WHERE workspace_id=$1 AND category=$2", [workspace, category]);
      await pool.query("UPDATE decision_policies SET backfill_before=NULL,approved_quote=NULL WHERE workspace_id=$1", [workspace]);
      await pool.query("DELETE FROM decision_backfill_inputs WHERE workspace_id=$1", [workspace]);
      for (let i = 0; i < 12; i++) if (!(await syncDecisionItems(pool, db, workspace, keys, 500))) break;
      log("Pain points approved.");
    } else if (vocab) log(`Pain points: ${vocab.terms.length} approved.`);

    // 2. Cost check and approval, then profiles, territories and names.
    const quote = await quoteProfiles(pool, workspace);
    if (!quote.configured) throw new Error("The AI cost settings are incomplete on this service.");
    const byPlatform = (await pool.query(
      "SELECT platform,kind,count(DISTINCT input_hash)::integer n FROM decision_items WHERE workspace_id=$1 AND kind<>'review' AND profile_id IS NULL AND status IN ('queued','waiting_approval','blocked') GROUP BY 1,2 ORDER BY 1,2",
      [workspace],
    )).rows;
    for (const r of byPlatform) log(`  Not analysed yet: ${r.n} ${r.platform} ${r.kind === "ad" ? "ads" : "posts"}`);
    const scoped = byPlatform.filter((r) => !platform || r.platform === platform).reduce((n, r) => n + r.n, 0);
    const share = quote.uniqueItems ? scoped / quote.uniqueItems : 0, estimate = (quote.estimatedGbp ?? 0) * share * 2;
    log(`To analyse${platform ? ` (${platform} only)` : ""}: ${scoped} creatives · estimated £${estimate.toFixed(2)} · about ${Math.max(1, Math.ceil(scoped / 150))} min.`);
    if (dryRun) return log("Dry run: nothing was sent.");
    if (platform && scoped) {
      await pool.query("INSERT INTO decision_backfill_inputs(workspace_id,input_hash,quote_hash) SELECT DISTINCT workspace_id,input_hash,$2 FROM decision_items WHERE workspace_id=$1 AND platform=$3 AND kind<>'review' AND profile_id IS NULL AND status IN ('queued','waiting_approval','blocked') ON CONFLICT(workspace_id,input_hash) DO UPDATE SET quote_hash=excluded.quote_hash,approved_at=now()", [workspace, quote.hash, platform]);
      await pool.query("UPDATE decision_policies SET max_batch_gbp=GREATEST(COALESCE(max_batch_gbp,0),$2) WHERE workspace_id=$1", [workspace, quote.maximumPerBatch]);
      await pool.query("UPDATE decision_items SET status='queued',reason=NULL WHERE workspace_id=$1 AND platform=$2 AND kind<>'review' AND profile_id IS NULL AND status IN ('waiting_approval','blocked')", [workspace, platform]);
    } else if (scoped) {
      try {
        await approveProfiles(pool, workspace, quote.hash);
      } catch {
        // Some sources could not be prepared; approve what is ready, exactly as the approval would.
        await pool.query("INSERT INTO decision_backfill_inputs(workspace_id,input_hash,quote_hash) SELECT workspace_id,input_hash,$2 FROM decision_items WHERE workspace_id=$1 AND profile_id IS NULL AND status IN ('queued','waiting_approval','blocked') ON CONFLICT(workspace_id,input_hash) DO UPDATE SET quote_hash=excluded.quote_hash,approved_at=now()", [workspace, quote.hash]);
        await pool.query("UPDATE decision_policies SET backfill_before=$2,approved_quote=$3,max_batch_gbp=$4 WHERE workspace_id=$1", [workspace, quote.cutoff, quote.hash, quote.maximumPerBatch]);
        await pool.query("UPDATE decision_items SET status='queued',reason=NULL WHERE workspace_id=$1 AND profile_id IS NULL AND status IN ('waiting_approval','blocked')", [workspace]);
      }
    }
    await run(started, "Analysis");
    // The worker settles at batch prices. Standard requests cost twice that, so record the real cost.
    const fixed = await pool.query(
      "UPDATE cost_ledger l SET cost_gbp=l.cost_gbp*2 FROM decision_batches b WHERE b.workspace_id=$1 AND b.provider_name LIKE $2 AND b.created_at>=$3 AND b.actual_gbp IS NOT NULL AND l.id=b.reservation_id AND l.status='settled' RETURNING l.cost_gbp",
      [workspace, PREFIX + "%", started],
    );
    await pool.query("UPDATE decision_batches SET actual_gbp=actual_gbp*2 WHERE workspace_id=$1 AND provider_name LIKE $2 AND created_at>=$3 AND actual_gbp IS NOT NULL", [workspace, PREFIX + "%", started]);
    const spent = fixed.rows.reduce((s, r) => s + Number(r.cost_gbp), 0);
    log(`Recorded AI cost: £${spent.toFixed(3)}.`);
    const p = await progress();
    log(`Done: ${p.profiled} of ${p.total} creatives analysed, ${p.placed} placed in ${p.territories} territories, ${p.named} territories named, ${p.creators} creators.${p.blocked ? ` ${p.blocked} returned no usable answer.` : ""}`);
  } finally {
    await release();
  }
}

main()
  .catch((error) => {
    console.error("Stopped:", (error as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
