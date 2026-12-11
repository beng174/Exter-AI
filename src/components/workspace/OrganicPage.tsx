import {ResearchLoading,ResearchEmpty} from "../ui/ResearchLoading";
import {CleanEmpty} from "../ui/PageTemplate";
import {CreativeProfilePanel} from "../ui/CreativeProfile";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import {
  PageHeader,
  SectionCard,
  DataTable,
  DataLabel,
  MetaLine,
} from "../ui";
import { BrandName } from "../ui/BrandIdentity";
import { ukDate, plainEnum } from "../../../shared/creative-presentation";
import { organicRate } from "../../../shared/organic/rules";
import type { OrganicView } from "../../../shared/organic/types";
import { OrganicAccounts } from "./OrganicAccounts";
import { SourceLabel } from "../ui/SourceLabel";
import { navigateHref, NAVIGATION_EVENT } from "../../navigation";
import "./Organic.css";
import { TikTokChannels, TikTokLiveSection, TikTokTypeBadge, isLiveTeaser, useLiveSessions } from "./TikTokChannels";
const PROFILE_DIMENSIONS = ["Hook", "Angle", "Audience", "Story"];
const number = (n: number | null) =>
  n === null
    ? "Unavailable"
    : n.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const title = (copy: string | null) =>
  copy?.split(/(?<=[.!?])\s+|\n/)[0] || "Public post";
function OrganicPreview({ post }: { post: OrganicView["posts"][number] }) {
  const [failed, setFailed] = useState(""),
    key = post.video || post.thumbnail || "";
  const reason: Record<string, string> = {
    not_requested: "Preview pending",
    expired: "The media link expired. Tracking will retry.",
    unsupported: "The source file could not be read.",
    disk: "Video download is waiting for disk space.",
    provider: "The download did not finish.",
    file_missing: "The stored file is missing. Retry its preview.",
    source_changed: "The saved result changed. Tracking will retry.",
    no_media: "The source did not provide a file.",
  };
  return (
    <div className="organic-poster">
      {key && failed !== key ? (
        post.video ? (
          <video
            controls
            preload="none"
            poster={post.thumbnail || undefined}
            src={post.video}
            onError={() => setFailed(key)}
          />
        ) : (
          <img
            src={post.thumbnail!}
            alt=""
            loading="lazy"
            onError={() => setFailed(key)}
          />
        )
      ) : (
        <div className="organic-copy-tile">
          <BrandName name={post.brandName} size={20} />
          <SourceLabel name={post.platform} detail="Public post" inline />
          <strong>{title(post.caption)}</strong>
          <small
            title={
              failed === key
                ? "The stored preview could not be opened."
                : reason[post.mediaStatus] ||
                  "The preview is waiting for collection."
            }
          >
            {post.mediaStatus === "not_requested" && !failed
              ? "Preview pending"
              : "Preview unavailable"}
          </small>
        </div>
      )}
    </div>
  );
}
export function useOrganic(workspaceId: string, query = "", enabled = true) {
  const [data, setData] = useState<OrganicView | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setData(null);
      setError("");
      return;
    }
    let active = true;
    const controller = new AbortController();
    api<OrganicView>(
      `/api/organic?workspaceId=${encodeURIComponent(workspaceId)}${query ? "&" + query : ""}`,
      undefined,
      { signal: controller.signal },
    )
      .then((r) => {
        if (active) {
          setData(r);
          setError("");
        }
      })
      .catch((e) => {
        if (active && !controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Public posts could not be read.",
          );
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [workspaceId, query, revision, enabled]);
  useEffect(() => {
    if (
      !data?.runs.some((r) =>
        ["queued", "running", "starting", "stopping"].includes(r.status),
      )
    )
      return;
    const timer = setInterval(() => setRevision((v) => v + 1), 15000);
    return () => clearInterval(timer);
  }, [data?.runs.map((r) => r.status).join(",")]);
  return { data, error, refresh: () => setRevision((v) => v + 1) };
}
export function OrganicSourcePanel({ workspaceId }: { workspaceId: string }) {
  const { data, error, refresh } = useOrganic(workspaceId);
  return (
    <>
      {error && (
        <p role="status" className="reference-muted">
          {error}
        </p>
      )}
      <OrganicAccounts
        workspaceId={workspaceId}
        data={data}
        refresh={refresh}
      />
    </>
  );
}
export function OrganicCreatorEvidence({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  const handle =
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("organicHandle") || "";
  useEffect(() => {
    const controller = new AbortController();
    api<{ creators: any[] }>(
      `/api/organic/authors?workspaceId=${encodeURIComponent(workspaceId)}&author=${encodeURIComponent(handle)}`,
      undefined,
      { signal: controller.signal },
    )
      .then((r) => setRows(r.creators))
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [workspaceId, handle]);
  return (
    <SectionCard title="Creators talking about your brands">
      {error ? (
        <p className="reference-muted">{error}</p>
      ) : !rows.length ? (
        <p className="reference-muted">
          Public brand mentions appear after organic collection.
        </p>
      ) : (
        <>
          <p className="reference-muted">
            Post authors appear here before creator suitability checks.
          </p>
          <DataTable
            caption="Creators with public brand references"
            showBasis={false}
            basis="Observed"
            rows={rows}
            rowKey={(r) => r.handle + ":" + r.type}
            onRow={(r) => {
              navigateHref(
                `/?view=organic&brandId=${workspaceId}&account=${r.brands[0]?.id || ""}&author=${r.handle}&kind=creator`,
              );
            }}
            columns={[
              {
                key: "creator",
                label: "Creator",
                value: (r) => "@" + r.handle,
              },
              {
                key: "brands",
                label: "Brands",
                value: (r) => r.brands.map((b: any) => b.name).join(", "),
                render: (r) => (
                  <span>
                    {r.brands.map((b: any) => (
                      <BrandName key={b.id} name={b.name} size={16} />
                    ))}
                  </span>
                ),
              },
              { key: "type", label: "Type", value: (r) => plainEnum(r.type) },
              {
                key: "posts",
                label: "Posts",
                align: "number",
                value: (r) => r.posts,
              },
              {
                key: "views",
                label: "Views",
                align: "number",
                value: (r) => r.views,
              },
              {
                key: "last",
                label: "Latest post",
                value: (r) => ukDate(r.last),
              },
              {
                key: "delete",
                label: "Action",
                value: (r) => r.handle,
                render: (r) => (
                  <button
                    className="text-button"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Delete this public creator and their posts?",
                        )
                      )
                        void api("/api/organic/forget", {
                          workspaceId,
                          kind: "author",
                          value: r.handle,
                        })
                          .then(() =>
                            setRows((v) =>
                              v.filter((row) => row.handle !== r.handle),
                            ),
                          )
                          .catch((e) => setError(e.message));
                    }}
                  >
                    Delete creator posts
                  </button>
                ),
              },
            ]}
          />
        </>
      )}
    </SectionCard>
  );
}
function OrganicAnalysisDetails({
  analysis,
}: {
  analysis: Record<string, any>;
}) {
  const fields = analysis.fields || {},
    text = (v: any) =>
      typeof v?.value === "string" && v.value !== "unknown" ? v.value : null;
  return (
    <details>
      <summary>Creative analysis</summary>
      <dl>
        {[
          ["Hook", "hook"],
          ["Angle", "angle"],
          ["Format", "format"],
          ["Call to action", "cta"],
        ].map(([label, key]) =>
          text(fields[key]) ? (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{plainEnum(text(fields[key])!)}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {["keyClaims", "spokenTranscript", "onScreenText"].map((key) =>
        Array.isArray(fields[key]) && fields[key].length ? (
          <div key={key}>
            <h4>
              {
                {
                  keyClaims: "Claims",
                  spokenTranscript: "What is said",
                  onScreenText: "On-screen text",
                }[key]
              }
            </h4>
            {fields[key]
              .filter((v: any) => text(v))
              .map((v: any, i: number) => (
                <p key={i}>{text(v)}</p>
              ))}
          </div>
        ) : null,
      )}
    </details>
  );
}
export function OrganicPage({
  workspaceId,
  sample = false,
}: {
  workspaceId: string;
  sample?: boolean;
}) {
  const [location, setLocation] = useState(
    typeof window === "undefined" ? "" : window.location.search,
  );
  const lives = useLiveSessions(workspaceId);
  useEffect(() => {
    const update = () => setLocation(window.location.search);
    window.addEventListener(NAVIGATION_EVENT, update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener(NAVIGATION_EVENT, update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  const params = new URLSearchParams(location),
    query = new URLSearchParams();
  for (const key of [
    "account",
    "from",
    "to",
    "kind",
    "type",
    "author",
    "format",
    "hook",
    "sound",
    "theme",
    "week",
    "offset",
    "post",
  ])
    if (params.has(key)) query.set(key, params.get(key)!);
  const { data, error, refresh } = useOrganic(
      workspaceId,
      sample ? "demo=1" : query.toString(),
      !sample,
    ),
    [expanded, setExpanded] = useState(""),
    [linkAd, setLinkAd] = useState(""),
    [message, setMessage] = useState("");
  const filter = (values: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(values)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (!Object.hasOwn(values, "offset")) url.searchParams.delete("offset");
    navigateHref(url);
  };
  const meta = data
    ? {
        sampleSize: data.summary.posts,
        from: data.from,
        to: data.to,
        sampleUnit: "posts" as const,
        lastChecked: data.summary.lastCheck,
      }
    : {};
  if (sample)
    return (
      <div className="reference-page organic-page">
        <PageHeader
          title="TikTok"
          subtitle="Public posts and creator mentions."
        />
        <SectionCard title="Public posts">
          <CleanEmpty sentence="Sample public posts are not available yet." action={`/?view=creatives&brandId=${workspaceId}&demo=1`} label="Explore ads"/>
        </SectionCard>
      </div>
    );
  return (
    <div className="reference-page organic-page">
      <PageHeader
        title="TikTok"
        metrics={[{label:'Public posts',value:data?.summary.posts,basis:'Observed'},{label:'Views',value:data?.summary.views,basis:'Observed'},{label:'Engagement rate',value:data?.summary.engagement==null?null:number(data.summary.engagement)+'%',basis:'Observed'},{label:'Posts per week',value:data?.summary.posts||data?.summary.lastCheck?data.summary.frequency:null,basis:'Observed'}]}
        subtitle={
          data
            ? `${ukDate(data.from)} to ${ukDate(data.to)} · public posts`
            : "Public brand posts and creator mentions."
        }
        actions={
          <button className="button secondary" onClick={refresh}>
            Refresh
          </button>
        }
      />
      {!data ? (
        <SectionCard title="Public posts">{error?<ResearchEmpty workspace={workspaceId} sentence="Public posts are temporarily unavailable."/>:<ResearchLoading key={workspaceId+query.toString()} workspace={workspaceId} message="Loading public posts…"/>}</SectionCard>
      ) : !data.total&&!data.posts.length ? (
        <SectionCard title="Public posts"><ResearchEmpty workspace={workspaceId} sentence="No public posts are available yet."/></SectionCard>
      ) : (
        <>
          <TikTokChannels workspaceId={workspaceId} organicPosts={data.summary.posts} creatorCount={data.creators.length} lives={lives.sessions} />
          <TikTokLiveSection sessions={lives.sessions} error={lives.error} />
          <SectionCard title="Post filters"><div className="organic-filters" aria-label="Organic post filters">
            <label>
              Brand
              <select
                aria-label="Brand"
                value={data.selected || ""}
                onChange={(e) =>
                  filter({ account: e.target.value, author: null, post: null })
                }
              >
                <option value="all">All tracked brands</option>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.platform}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Posts
              <select
                aria-label="Posts"
                value={params.get("kind") || "all"}
                onChange={(e) => filter({ kind: e.target.value })}
              >
                <option value="all">All public posts</option>
                <option value="brand">Official account</option>
                <option value="creator">Creator references</option>
              </select>
            </label>
            <label>
              Type
              <select
                aria-label="Type"
                value={params.get("type") || "all"}
                onChange={(e) => filter({ type: e.target.value })}
              >
                {[
                  "all",
                  "earned",
                  "paid",
                  "gifted",
                  "affiliate",
                  "promotional",
                ].map((v) => (
                  <option value={v} key={v}>
                    {v === "all" ? "All disclosures" : plainEnum(v)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From
              <input
                type="date"
                value={params.get("from") || data.from}
                onChange={(e) => filter({ from: e.target.value })}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={params.get("to") || data.to}
                onChange={(e) => filter({ to: e.target.value })}
              />
            </label>
            <button
              className="button secondary"
              onClick={() =>
                filter({
                  format: null,
                  author: null,
                  type: null,
                  kind: null,
                  hook: null,
                  sound: null,
                  theme: null,
                  week: null,
                  post: null,
                  offset: null,
                })
              }
            >
              Clear filters
            </button>
          </div>
</SectionCard>
          <details className="workspace-data-note clean-collapse">
            <summary>About this data</summary>
            <p>{data.coverage}</p>
            <p>
              Views are post counts, not unique reach. Missing counts stay
              unavailable.
            </p>
            <p>Engagement uses likes, comments and shares divided by views.</p>
            <p>
              {data.summary.engagementSample.toLocaleString("en-GB")} posts have
              all required engagement counts.
            </p>
            <p>
              Earned means no disclosure was found. Payment may still be
              undisclosed.
            </p>
            <p>
              Public search results are a saved sample. Analysis uses the
              existing creative checks.
            </p>
          </details>
          <SectionCard
            title="Top posts"
            actions={
              <span>
                Showing {data.posts.length} of{" "}
                {data.total.toLocaleString("en-GB")}
              </span>
            }
          >
            <div id="organic-posts" className="organic-post-grid">
              {data.posts.map((post) => (
                <article className="organic-post-card" key={post.id}>
                  <OrganicPreview post={post} />
                  <div className="organic-card-body">
                    <header>
                      <BrandName name={post.brandName} size={20} />
                      <a href={post.url} target="_blank" rel="noreferrer">
                        @{post.author}
                      </a>
                      <span className="tt-badges">
                        <TikTokTypeBadge type={post.kind === "creator" ? "creator" : "organic"} />
                        {(post.promotional || post.disclosure === "paid") && <TikTokTypeBadge type="paid" />}
                        {isLiveTeaser(post.caption) && <TikTokTypeBadge type="teaser" />}
                      </span>
                    </header>
                    {post.video || post.thumbnail ? (
                      <h3>{title(post.caption)}</h3>
                    ) : (
                      <span aria-hidden="true" />
                    )}
                    <small>
                      {ukDate(post.publishedAt)}
                      {post.duration
                        ? ` · ${Math.floor(post.duration / 60)}:${String(Math.floor(post.duration % 60)).padStart(2, "0")}`
                        : ""}
                    </small>
                    <div className="organic-card-metrics">
                      <span>
                        Views <strong>{number(post.views)}</strong>{" "}
                        {post.views !== null && <DataLabel basis="Observed" />}
                      </span>
                      <span>
                        Engagement{" "}
                        <strong>
                          {organicRate(post) === null
                            ? "Unavailable"
                            : number(organicRate(post)! * 100) + "%"}
                        </strong>{" "}
                        {organicRate(post) !== null && (
                          <DataLabel basis="Observed" />
                        )}
                      </span>
                    </div>
                    <div className="organic-actions">
                      <button
                        className="text-button"
                        onClick={() =>
                          setExpanded(expanded === post.id ? "" : post.id)
                        }
                      >
                        {expanded === post.id
                          ? "Show less"
                          : "Show post details"}
                      </button>
                      <a href={post.url} target="_blank" rel="noreferrer">
                        Open post
                      </a>
                    </div>
                    {expanded === post.id ? (
                      <div className="organic-post-details">
                        <p>{post.caption || "No caption was published."}</p>
                        <dl>
                          {[
                            ["Likes", post.likes],
                            ["Comments", post.comments],
                            ["Shares", post.shares],
                            ["Saves", post.saves],
                          ].map(([key, value]) => (
                            <div key={String(key)}>
                              <dt>{key}</dt>
                              <dd>{number(value as number | null)}</dd>
                            </div>
                          ))}
                        </dl>
                        <p>{post.sound?.name || "Sound not provided."}</p>
                        <p>{post.matchedBy.join(", ")}</p>
                        {post.analysis ? (
                          <OrganicAnalysisDetails analysis={post.analysis} />
                        ) : (
                          <p className="reference-muted">
                            Analysis appears after a retained video or image is
                            processed.
                          </p>
                        )}
                        <CreativeProfilePanel workspaceId={workspaceId} entityId={post.id} kind="organic_post" sample={data.sample}/>
                        <label>
                          Matching ad ID
                          <input
                            value={linkAd}
                            onChange={(e) =>
                              setLinkAd(e.target.value.replace(/\D/g, ""))
                            }
                          />
                        </label>
                        <button
                          className="button secondary"
                          disabled={!linkAd}
                          onClick={() =>
                            void api("/api/organic/link", {
                              workspaceId,
                              accountId: post.accountId,
                              postId: post.id,
                              adId: linkAd,
                            })
                              .then(() => {
                                setMessage("Concept link confirmed.");
                                refresh();
                              })
                              .catch((e) => setMessage(e.message))
                          }
                        >
                          Confirm same concept
                        </button>
                        <button
                          className="text-button"
                          onClick={() => {
                            if (
                              window.confirm(
                                "Delete this public post from the workspace?",
                              )
                            )
                              void api("/api/organic/forget", {
                                workspaceId,
                                kind: "post",
                                value: post.id,
                              })
                                .then(refresh)
                                .catch((e) => setMessage(e.message));
                          }}
                        >
                          Delete post
                        </button>
                      </div>
                    ) : (
                      <span aria-hidden="true" />
                    )}
                  </div>
                </article>
              ))}
            </div>
            {!data.posts.length && (
              <p className="reference-muted">
                No collected posts match these filters.
              </p>
            )}
            <MetaLine {...meta} />
            <div className="organic-actions">
              <button
                className="button secondary"
                disabled={data.offset === 0}
                onClick={() =>
                  filter({
                    offset: String(Math.max(0, data.offset - data.limit)),
                  })
                }
              >
                Previous
              </button>
              <button
                className="button secondary"
                disabled={data.offset + data.limit >= data.total}
                onClick={() =>
                  filter({ offset: String(data.offset + data.limit) })
                }
              >
                Next
              </button>
            </div>
          </SectionCard>
          {message && <p role="status">{message}</p>}
          <div className="reference-two">
            {["Brand", "Format", "Hook", "Angle", "Audience", "Story", "Sound", "Disclosure"].map((dimension) => (
              <SectionCard
                key={dimension}
                title={
                  dimension === "Disclosure"
                    ? "Organic vs paid"
                    : dimension === "Brand"
                      ? "Brands compared"
                      : dimension === "Story"
                        ? "Story structures"
                        : dimension === "Audience"
                          ? "Audiences"
                          : dimension + "s"
                }
              >
                {data.groups.some((g) => g.dimension === dimension) ? (
                  <DataTable
                    caption={dimension + " breakdown"}
                    showBasis={false}
                    basis={PROFILE_DIMENSIONS.includes(dimension) ? "Estimated" : "Observed"}
                    rows={data.groups.filter((g) => g.dimension === dimension)}
                    rowKey={(g) => g.name}
                    onRow={
                      ["Format", "Sound", "Disclosure"].includes(dimension)
                        ? (g) =>
                            filter({
                              [dimension === "Disclosure"
                                ? "type"
                                : dimension.toLowerCase()]: g.name,
                            })
                        : undefined
                    }
                    columns={[
                      {
                        key: "name",
                        label: dimension,
                        value: (g) => plainEnum(g.name),
                      },
                      {
                        key: "posts",
                        label: "Posts",
                        align: "number",
                        value: (g) => g.posts,
                      },
                      {
                        key: "views",
                        label: "Views",
                        align: "number",
                        value: (g) => g.views,
                      },
                      {
                        key: "rate",
                        label: "Engagement",
                        align: "number",
                        value: (g) => g.engagement,
                        render: (g) =>
                          g.engagement === null
                            ? "Unavailable"
                            : number(g.engagement) + "%",
                      },
                    ]}
                  />
                ) : (
                  <p className="reference-muted">
                    {PROFILE_DIMENSIONS.includes(dimension)
                      ? "Appears once posts are analysed."
                      : "No matching post information has been collected."}
                  </p>
                )}
                <MetaLine {...meta} />
              </SectionCard>
            ))}
          </div>
          <div id="organic-creators" />
          <SectionCard
            title={`Creators talking about ${data.accounts.find((a) => a.id === data.selected)?.name || "this brand"}`}
          >
            {data.creators.length ? (
              <DataTable
                caption="Public creator references"
                showBasis={false}
                basis="Observed"
                rows={data.creators}
                rowKey={(r) => r.handle + ":" + r.type}
                onRow={(r) =>
                  filter({ author: r.handle, kind: "creator", type: r.type })
                }
                columns={[
                  {
                    key: "name",
                    label: "Creator",
                    value: (r) => "@" + r.handle,
                    render: (r) => (
                      <a
                        href={`/?view=creators&brandId=${workspaceId}&organicHandle=${r.handle}`}
                      >
                        @{r.handle}
                      </a>
                    ),
                  },
                  {
                    key: "type",
                    label: "Type",
                    value: (r) => plainEnum(r.type),
                  },
                  {
                    key: "posts",
                    label: "Posts",
                    align: "number",
                    value: (r) => r.posts,
                  },
                  {
                    key: "views",
                    label: "Views",
                    align: "number",
                    value: (r) => r.views,
                  },
                  {
                    key: "first",
                    label: "First post",
                    value: (r) => ukDate(r.first),
                  },
                  {
                    key: "last",
                    label: "Latest post",
                    value: (r) => ukDate(r.last),
                  },
                ]}
              />
            ) : (
              <p className="reference-muted">
                Creator posts appear after a clear brand mention is collected.
              </p>
            )}
            <MetaLine {...meta} />
          </SectionCard>
          <SectionCard title="Creator trends in your category">
            {data.trends.length ? (
              <DataTable
                caption="Weekly themes across tracked brands"
                basis="Observed"
                showBasis={false}
                rows={data.trends}
                rowKey={(r) => r.week + r.theme}
                onRow={(r) =>
                  filter({
                    account: "all",
                    theme: r.theme,
                    week: r.week,
                    kind: "creator",
                    type: null,
                    author: null,
                    format: null,
                    hook: null,
                    sound: null,
                    post: null,
                  })
                }
                columns={[
                  { key: "theme", label: "Theme", value: (r) => r.theme },
                  { key: "week", label: "Week", value: (r) => ukDate(r.week) },
                  {
                    key: "accounts",
                    label: "Accounts",
                    align: "number",
                    value: (r) => r.accounts,
                  },
                  {
                    key: "posts",
                    label: "Posts",
                    align: "number",
                    value: (r) => r.posts,
                  },
                  {
                    key: "views",
                    label: "Views",
                    align: "number",
                    value: (r) => r.views,
                  },
                  {
                    key: "basis",
                    label: "Basis",
                    align: "chip",
                    value: (r) => r.basis,
                    render: (r) => (
                      <DataLabel
                        basis={r.basis === "Modelled" ? "Modelled" : "Observed"}
                      />
                    ),
                  },
                ]}
              />
            ) : (
              <p className="reference-muted">
                Themes appear from collected creator posts about tracked brands.
              </p>
            )}
            <MetaLine {...meta} />
          </SectionCard>

        </>
      )}
    </div>
  );
}
