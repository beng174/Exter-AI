import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { SectionCard, DataLabel } from "../ui";
import { BrandName } from "../ui/BrandIdentity";
import { ukDate } from "../../../shared/creative-presentation";

interface LiveSession {
  id: string; handle: string; brandName: string; title: string; startsAt: string;
  basis: "announced" | "observed" | "official"; offer: string | null; sourcePostIds: string[];
  sourceUrl: string | null; teaserViews: number | null; peakViewers: number | null; gmv: number | null;
  currency: string | null; note: string | null;
}
const basisLabel = { announced: "Announced in posts", observed: "Seen live", official: "Shop analytics" } as const;
const count = (n: number | null | undefined) => (n == null ? null : n.toLocaleString("en-GB"));
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** The badge every TikTok item carries, so organic, creator, paid and LIVE content never look alike. */
export function TikTokTypeBadge({ type }: { type: "organic" | "creator" | "paid" | "live" | "teaser" | "ad" }) {
  const label = { organic: "Organic", creator: "Creator", paid: "Paid partnership", live: "LIVE", teaser: "LIVE teaser", ad: "Ad" }[type];
  return <span className={`tt-badge tt-badge-${type === "teaser" ? "live" : type}`}>{label}</span>;
}
export const isLiveTeaser = (caption: string | null) => /\blive\b|livestream/i.test(caption || "");

export function useLiveSessions(workspaceId: string) {
  const [sessions, setSessions] = useState<LiveSession[] | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setSessions(null); setError(false);
    api<{ sessions: LiveSession[] }>(`/api/tiktok/lives?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((r) => { if (active) setSessions(r.sessions); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [workspaceId]);
  return { sessions, error };
}

/** Three channels side by side: organic posts, ads and LIVE, each with its own badge. */
export function TikTokChannels({ workspaceId, organicPosts, creatorCount, lives }: {
  workspaceId: string; organicPosts: number | null; creatorCount: number | null; lives: LiveSession[] | null;
}) {
  const liveBrands = lives ? new Set(lives.map((l) => l.brandName)).size : null;
  return (
    <div className="tt-channels" aria-label="TikTok activity by type">
      <a className="tt-channel" href="#organic-posts">
        <TikTokTypeBadge type="organic" />
        <strong>{count(organicPosts) ?? "No data"}</strong>
        <span>public posts in this view</span>
      </a>
      <a className="tt-channel" href="#organic-creators">
        <TikTokTypeBadge type="creator" />
        <strong>{count(creatorCount) ?? "No data"}</strong>
        <span>creators posting about tracked brands</span>
      </a>
      <a className="tt-channel" href={`/?view=creatives&brandId=${encodeURIComponent(workspaceId)}&platform=TikTok`}>
        <TikTokTypeBadge type="ad" />
        <strong>Ads</strong>
        <span>Open TikTok ads from the public ad library</span>
      </a>
      <a className="tt-channel" href="#tiktok-live">
        <TikTokTypeBadge type="live" />
        <strong>{count(lives?.length) ?? "No data"}</strong>
        <span>{liveBrands == null ? "LIVE sessions" : `LIVE sessions from ${liveBrands} brand${liveBrands === 1 ? "" : "s"}`}</span>
      </a>
    </div>
  );
}

export function TikTokLiveSection({ sessions, error }: { sessions: LiveSession[] | null; error: boolean }) {
  return (
    <div id="tiktok-live">
      <SectionCard
        title="TikTok LIVE"
        help="LIVE sessions the tracked brands announced in their own public posts. Viewers and sales of other brands' LIVEs are not public, so they are shown only when an official source provides them."
      >
        {error ? (
          <p className="tt-live-empty">TikTok LIVE sessions could not be read. Refresh to try again.</p>
        ) : !sessions ? (
          <p className="tt-live-empty">Loading TikTok LIVE sessions…</p>
        ) : !sessions.length ? (
          <p className="tt-live-empty">No TikTok LIVE sessions found for the tracked brands yet.</p>
        ) : (
          <div className="tt-live-list">
            {sessions.map((s) => (
              <article key={s.id} className="tt-live-row">
                <div className="tt-live-when">
                  <strong>{ukDate(s.startsAt)}</strong>
                  <small>{time(s.startsAt)} UK</small>
                </div>
                <div className="tt-live-what">
                  <header>
                    <TikTokTypeBadge type="live" />
                    <BrandName name={s.brandName} size={16} />
                    <span className="tt-live-basis">{basisLabel[s.basis]}</span>
                  </header>
                  <h3>{s.title}</h3>
                  {s.offer && <p>{s.offer}</p>}
                  {s.note && <small>{s.note}</small>}
                </div>
                <dl className="tt-live-numbers">
                  <div><dt>Teaser posts</dt><dd>{s.sourcePostIds.length}</dd></div>
                  <div><dt>Teaser views <DataLabel basis="Observed" /></dt><dd>{count(s.teaserViews) ?? "Not public"}</dd></div>
                  <div><dt>Peak viewers</dt><dd>{count(s.peakViewers) ?? "Not public"}</dd></div>
                </dl>
                {s.sourceUrl && <a className="tt-live-link" href={s.sourceUrl} target="_blank" rel="noreferrer">Open teaser</a>}
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
