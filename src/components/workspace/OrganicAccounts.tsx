import { useState } from "react";
import { api } from "../../lib/api";
import { SectionCard, StatusChip, DataTable } from "../ui";
import { BrandName } from "../ui/BrandIdentity";
import { ukDate, plainEnum } from "../../../shared/creative-presentation";
import type {
  OrganicAccount,
  OrganicPlan,
  OrganicView,
} from "../../../shared/organic/types";
import "./Organic.css";
const money = (v: number) => `£${v.toFixed(2)}`;
export function OrganicAccounts({
  workspaceId,
  data,
  refresh,
}: {
  workspaceId: string;
  data: OrganicView | null;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [quote, setQuote] = useState<{
      account: string;
      hash: string;
      plan: OrganicPlan;
      identity: boolean;
      remainingGbp: number;
      analysisReserveGbp: number | null;
      analysisRemainingGbp: number;
    } | null>(null),
    [editing, setEditing] = useState(""),
    [handle, setHandle] = useState(""),
    [tags, setTags] = useState("");
  async function act(path: string, body: Record<string, unknown> = {}) {
    setBusy(path);
    setError("");
    try {
      const value = await api<any>("/api/organic/" + path, {
        workspaceId,
        ...body,
      });
      refresh();
      return value;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "This action could not finish.",
      );
    } finally {
      setBusy("");
    }
  }
  async function estimate(a: OrganicAccount, identity = false) {
    const value = await act(identity ? "identity-quote" : "quote", {
      accountId: a.id,
    });
    if (value) setQuote({ account: a.id, ...value, identity });
  }
  return (
    <SectionCard
      title="Organic accounts"
      actions={
        <button
          className="button secondary"
          disabled={Boolean(busy)}
          onClick={() => void act("setup")}
        >
          Find official accounts
        </button>
      }
    >
      {error && (
        <p role="status" className="reference-muted">
          {error}
        </p>
      )}
      {!data ? (
        <p className="reference-muted">Reading public-post accounts.</p>
      ) : !data.accounts.length ? (
        <p className="reference-muted">
          Find official accounts for your brand and competitors.
        </p>
      ) : (
        <div className="organic-account-grid">
          {data.accounts.map((a) => (
            <article className="organic-account" key={a.id}>
              <header>
                <BrandName name={a.name} size={20} /><small>{a.platform}</small>
                <StatusChip
                  status={
                    a.enabled
                      ? "Daily tracking"
                      : a.status === "needs_review"
                        ? "Needs one click"
                        : plainEnum(a.status)
                  }
                />
              </header>
              <p>
                {a.handle ? (
                  <a
                    href={a.platform==="Instagram"?`https://www.instagram.com/${a.handle}/`:`https://www.tiktok.com/@${a.handle}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    @{a.handle}
                  </a>
                ) : (
                  "No official account confirmed"
                )}
              </p>
              <small>
                {a.confirmedBy === "domain"
                  ? "Website match"
                  : a.confirmedBy === "manual"
                    ? "Confirmed manually"
                    : a.domain}
              </small>
              {a.error && <p className="reference-muted">{a.error}</p>}
              {!a.handle &&
                a.candidates.map((c) => (
                  <div className="organic-candidate" key={c.handle}>
                    <a href={c.sourceUrl} target="_blank" rel="noreferrer">
                      @{c.handle}
                    </a>
                    <small>{c.reason}</small>
                    <button
                      className="button secondary"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void act("account", {
                          accountId: a.id,
                          handle: c.handle,
                          confirmCandidate: true,
                        })
                      }
                    >
                      Confirm
                    </button>
                  </div>
                ))}
              {editing === a.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act("account", {
                      accountId: a.id,
                      handle,
                      hashtags: tags
                        .split(",")
                        .map((v) => v.trim().replace(/^#/, "").toLowerCase())
                        .filter(Boolean),
                    }).then((r) => {
                      if (r) setEditing("");
                    });
                  }}
                >
                  <label>
                    Official account handle
                    <input
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Brand hashtags, separated by commas
                    <input
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                    />
                  </label>
                  <div className="organic-actions">
                    <button className="button primary" disabled={Boolean(busy)}>
                      Save account
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => setEditing("")}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="organic-actions">
                  <button
                    className="button secondary"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setEditing(a.id);
                      setHandle(a.handle || "");
                      setTags(a.hashtags.join(", "));
                    }}
                  >
                    Edit account
                  </button>
                  {!a.handle && (
                    <button
                      className="button secondary"
                      disabled={Boolean(busy) || !data.configured}
                      onClick={() => void estimate(a, true)}
                    >
                      Find candidates
                    </button>
                  )}
                  {a.handle && (
                    <button
                      className="button primary"
                      disabled={Boolean(busy) || !data.configured}
                      onClick={() => void estimate(a)}
                    >
                      Review collection cost
                    </button>
                  )}
                  {a.posts > 0 && (
                    <button
                      className="button secondary"
                      disabled={Boolean(busy) || !data.configured}
                      onClick={() =>
                        void act("retry-media", { accountId: a.id })
                      }
                    >
                      Retry saved previews
                    </button>
                  )}
                  {a.enabled && (
                    <button
                      className="button secondary"
                      disabled={Boolean(busy)}
                      onClick={() => void act("pause", { accountId: a.id })}
                    >
                      Pause tracking
                    </button>
                  )}
                </div>
              )}
              {quote?.account === a.id && (
                <div
                  className="organic-quote"
                  role="region"
                  aria-label={`Collection estimate for ${a.name}`}
                >
                  <p>
                    <strong>{money(quote.plan.maximumGbp)} maximum</strong> · up
                    to {quote.plan.maxSteps}{" "}
                    {quote.plan.maxSteps === 1 ? "lookup" : "lookups"},{" "}
                    {quote.plan.maxPosts} posts each.
                  </p>
                  <p className="reference-muted">
                    {money(quote.remainingGbp)} remains before the provider
                    budget pauses.
                  </p>
                  {!quote.identity && (
                    <p className="reference-muted">
                      Up to 40 top posts also use the AI budget.{" "}
                      {quote.analysisReserveGbp
                        ? `${money(quote.analysisReserveGbp)} is held before each request. ${money(quote.analysisRemainingGbp)} remains.`
                        : "Analysis waits until an AI reserve is configured."}
                    </p>
                  )}
                  <p className="reference-muted">
                    Daily tracking reuses this limit. Actual provider charges
                    appear below.
                  </p>
                  <button
                    className="button primary"
                    disabled={
                      Boolean(busy) ||
                      quote.remainingGbp < quote.plan.reserveGbp
                    }
                    onClick={() =>
                      void act(quote.identity ? "identity-search" : "collect", {
                        accountId: a.id,
                        quoteHash: quote.hash,
                      }).then((r) => {
                        if (r) setQuote(null);
                      })
                    }
                  >
                    {quote.identity
                      ? "Run account lookup"
                      : "Approve cost and track daily"}
                  </button>
                </div>
              )}
              <p className="reference-muted">
                {a.posts.toLocaleString("en-GB")} saved posts
                {a.lastCheck ? ` · checked ${ukDate(a.lastCheck, true)}` : ""}
              </p>
              {a.latestRun && (
                <p className="reference-muted">
                  {plainEnum(a.latestRun.kind)}: {plainEnum(a.latestRun.status)}
                  {a.latestRun.error ? ` · ${a.latestRun.error}` : ""}
                </p>
              )}
              <a
                href={
                  "/?" +
                  new URLSearchParams({
                    view: "organic",
                    brandId: workspaceId,
                    account: a.id,
                  })
                }
              >
                View posts and runs
              </a>
              <button
                className="text-button"
                disabled={Boolean(busy)}
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove ${a.name}'s organic account and its post references?`,
                    )
                  )
                    void act("forget", { kind: "account", value: a.id });
                }}
              >
                Remove account
              </button>
            </article>
          ))}
        </div>
      )}
      {data && !data.configured && (
        <p className="reference-muted">
          Set the public-post actor, token and cost reserve in Render.
        </p>
      )}
      {data && data.runs.length > 0 && (
        <DataTable
          caption="Public-post collection runs"
          showBasis={false}
          basis="Observed"
          rowKey={(r) => r.id}
          rows={data.runs}
          columns={[
            {
              key: "when",
              label: "Started",
              value: (r) => ukDate(r.startedAt, true),
            },
            {
              key: "status",
              label: "Status",
              value: (r) => plainEnum(r.status),
              render: (r) => <StatusChip status={plainEnum(r.status)} />,
            },
            {
              key: "posts",
              label: "Posts read",
              align: "number",
              value: (r) => r.posts,
            },
            {
              key: "held",
              label: "Held",
              align: "number",
              value: (r) => r.held,
              render: (r) => money(r.held),
            },
            {
              key: "cost",
              label: "Actual cost",
              align: "number",
              value: (r) => r.cost,
              render: (r) =>
                r.cost === null ? (
                  <span title="The provider has not confirmed its final charge.">
                    Unavailable
                  </span>
                ) : (
                  money(r.cost)
                ),
            },
            {
              key: "run",
              label: "Provider run",
              value: (r) => r.providerRuns.find((v) => v.id)?.id || null,
              render: (r) => (
                <div>
                  {r.providerRuns
                    .filter((v) => v.id)
                    .map((v) => (
                      <a
                        key={v.id}
                        href={`https://console.apify.com/actors/runs/${v.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {v.id}
                      </a>
                    ))}
                  {r.error && <small>{r.error}</small>}
                </div>
              ),
            },
            {
              key: "action",
              label: "Action",
              value: (r) => r.status,
              render: (r) =>
                ["queued", "running", "starting"].includes(r.status) ? (
                  <button
                    className="button secondary"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void act("stop", {
                        accountId: r.accountId,
                        jobId: r.id,
                      })
                    }
                  >
                    Stop collection
                  </button>
                ) : r.status === "paused" ? (
                  <button
                    className="button secondary"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void act("retry", {
                        accountId: r.accountId,
                        jobId: r.id,
                      })
                    }
                  >
                    Retry saved step
                  </button>
                ) : null,
            },
          ]}
        />
      )}
    </SectionCard>
  );
}
