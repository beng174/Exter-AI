// Imports a reviewed list of UK TikTok Shop creator estimates into a workspace's creator commerce.
//
// Each row is an Estimated public signal (all brands the creator sold, not one brand's sales).
// No contact details are accepted. Rows are validated against the shared commerce schema.
//
// Usage (Render Shell on the web service, from /app):
//   node --import tsx scripts/import-creator-commerce.ts --workspace <brandId> --file <creators.json> [--dry-run]
//
// File shape:
// { "version": "exter-creator-commerce-import-v1", "checkedAt": ISO, "from": "YYYY-MM-DD", "to": "YYYY-MM-DD",
//   "currency": "GBP", "scope": { "type": "all_brands" | "shop", "id": null | "shop id", "label": "…" },
//   "creators": [ { "handle", "followers", "gmv", "items", "videoGmv", "liveGmv", "averageVideoViews",
//                   "categories": [], "products": [ { "id", "name", "url" } ] } ] }
import { readFile } from "node:fs/promises";
import pg from "pg";
import { commerceRecordSchema, amount, type CreatorCommerce } from "../shared/decision/commerce.js";
import { saveCommerce } from "../server/commerce/store.js";

const args = process.argv.slice(2);
let workspace = "", file = "", dryRun = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--workspace") workspace = args[++i] || "";
  else if (args[i] === "--file") file = args[++i] || "";
  else if (args[i] === "--dry-run") dryRun = true;
  else throw new Error(`Unknown option ${args[i]}`);
}
if (!workspace || !file) throw new Error("Usage: --workspace <brandId> --file <creators.json> [--dry-run]");

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const money = (v: unknown) => (v === null || v === undefined ? null : amount(num(v)));
const CONTACT = /@[a-z0-9-]+\.[a-z]{2,}|\+?\d[\d\s-]{8,}\d/i;

export function commerceRows(raw: any): CreatorCommerce[] {
  if (raw?.version !== "exter-creator-commerce-import-v1") throw new Error("Unknown file version.");
  const scopeType = raw.scope?.type === "shop" ? "shop" : "all_brands";
  const scopeId = scopeType === "shop" ? String(raw.scope.id || "") : null;
  if (scopeType === "shop" && !scopeId) throw new Error("A shop scope needs its shop id.");
  const definition =
    scopeType === "shop"
      ? `Estimated UK GMV from public TikTok Shop signals for ${String(raw.scope.label || "this shop").slice(0, 120)} only. Not a confirmed sales figure.`
      : "Estimated UK GMV from public TikTok Shop signals across every brand the creator sold. Not sales for any one brand.";
  return (raw.creators as any[]).map((c) => {
    const handle = String(c.handle || "").replace(/^@/, "").toLowerCase();
    for (const v of [c.name, ...(c.categories || [])]) if (typeof v === "string" && CONTACT.test(v)) throw new Error(`Remove contact details for @${handle}.`);
    return commerceRecordSchema.parse({
      platform: "TikTok", handle, country: "GB", sourceType: "public_estimate", scopeType, scopeId,
      sourceUrl: `https://www.tiktok.com/@${handle}`, checkedAt: raw.checkedAt, from: raw.from, to: raw.to,
      currency: raw.currency, metric: "public_estimated_gmv",
      gmv: amount(num(c.gmv)), items: amount(num(c.items)), orders: null, commission: null,
      videoGmv: money(c.videoGmv), liveGmv: money(c.liveGmv), showcaseGmv: null,
      followers: num(c.followers) === null ? null : Math.round(c.followers), averageVideoViews: num(c.averageVideoViews), averageLiveViews: num(c.averageLiveViews),
      categories: (c.categories || []).map((s: string) => String(s).slice(0, 160)).slice(0, 30),
      products: (c.products || []).slice(0, 20).map((p: any) => ({ id: String(p.id).slice(0, 100), name: String(p.name).slice(0, 200), url: p.url, shopId: null, brandKey: null, gmv: null, items: null })),
      shops: [], shopId: null, definition,
    });
  });
}

async function main() {
  const rows = commerceRows(JSON.parse(await readFile(file, "utf8")));
  console.log(`${rows.length} creators read. Top: ${rows.slice(0, 5).map((r) => "@" + r.handle).join(", ")}`);
  if (dryRun) return console.log("Dry run: nothing saved.");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  try {
    await saveCommerce(pool, workspace, rows);
    console.log(`Saved ${rows.length} creator estimates.`);
  } finally {
    await pool.end();
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("Stopped:", (e as Error).message); process.exitCode = 1; });
