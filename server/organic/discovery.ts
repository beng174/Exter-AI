import type pg from "pg";
import { load } from "cheerio";
import {
  fetchBrandWebsitePage,
  type BrandResearchOptions,
} from "../brand-research.js";
import { handleCandidates, domainMatches } from "../../shared/organic/rules.js";
import { claimMetaRequest } from "../infrastructure/meta-rate.js";
import { reserveCost } from "../infrastructure/budget.js";
import { boundedPublicBody } from "../connectors/public-json.js";
export async function discoverOrganicAccount(
  pool: pg.Pool,
  account: Record<string, any>,
  options: BrandResearchOptions & {
    env?: Record<string, string | undefined>;
  } = {},
) {
  const env = options.env || process.env,
    candidates = [];
  let failed = false;
  try {
    const page = await fetchBrandWebsitePage(
      "https://" + account.domain,
      account.domain,
      options,
    );
    const $ = load(page.html),
      links: string[] = [];
    $("a[href]").each((_i, el) => {
      if (links.length < 300)
        try {
          links.push(new URL($(el).attr("href") || "", page.url).href);
        } catch {}
    });
    candidates.push(
      ...handleCandidates(links, account.domain, "website", page.url, true,account.platform),
    );
  } catch {
    failed = true;
  }
  if (candidates.some((c) => c.domainMatch)) return candidates;
  if (env.META_ACCESS_TOKEN?.trim()) {
    const ids = (
      await pool.query(
        "SELECT page_ids FROM watchlists WHERE workspace_id=$1 AND brand_key=$2 AND platform='Meta' AND enabled ORDER BY id LIMIT 4",
        [account.workspace_id, account.brand_key],
      )
    ).rows
      .flatMap((r) => r.page_ids)
      .filter((id: unknown) => typeof id === "string" && /^\d{1,30}$/.test(id))
      .slice(0, 4);
    for (const id of ids) {
      if (await claimMetaRequest(pool, 20000)) break;
      await reserveCost(pool, "data_providers", "meta_organic_identity", 0);
      const version = env.META_API_VERSION || "v26.0";
      if (!/^v\d+\.0$/.test(version)) break;
      const response = await (options.fetch || fetch)(
        `https://graph.facebook.com/${version}/${id}?fields=website,about`,
        {
          headers: { Authorization: `Bearer ${env.META_ACCESS_TOKEN}` },
          redirect: "error",
          signal: AbortSignal.timeout(30000),
        },
      );
      if (!response.ok) {
        failed = true;
        await response.body?.cancel();
        continue;
      }
      let row: any;
      try {
        row = JSON.parse(await boundedPublicBody(response, 100000));
      } catch {
        failed = true;
        continue;
      }
      const text = [row.website, row.about]
          .filter(
            (v) =>
              typeof v === "string" &&
              !v.includes(env.META_ACCESS_TOKEN || "\u0000"),
          )
          .join(" "),
        urls = text.match(/https:\/\/[^\s<>"']+/g) || [];
      const matched = urls.some((u) => domainMatches(u, account.domain));
      candidates.push(
        ...handleCandidates(
          urls,
          account.domain,
          "page",
          `https://www.facebook.com/${id}`,
          false,account.platform,
        ).map((c) => ({
          ...c,
          domainMatch: matched,
          reason: matched
            ? "The saved Page links to this website and account."
            : c.reason,
        })),
      );
    }
  }
  if (failed && !candidates.length)
    throw new Error(
      "The website or saved Page could not be checked. Retry or enter the handle.",
    );
  return [...new Map(candidates.map((c) => [c.handle, c])).values()].slice(
    0,
    3,
  );
}
