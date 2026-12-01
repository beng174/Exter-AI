import { useState } from "react";
import {
  PROFILE_FACTORS,
  type ProfileFactorKey,
} from "../../../shared/profiling/types";
import { profileValueText } from "../../../shared/profiling/format";
import { SectionCard } from "../ui";
import {
  ProfileValueEditor,
  profileRequest,
  profileValueReady,
} from "../ui/CreativeProfile";
export function ProfileAccuracy({
  workspaceId,
  onSaved,
}: {
  workspaceId: string;
  onSaved?: () => void;
}) {
  const [factor, setFactor] = useState<ProfileFactorKey>("primaryPersona"),
    [review, setReview] = useState<any>(null),
    [value, setValue] = useState<unknown>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<any>(null);
  const start = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await profileRequest("/review", { workspaceId, factor });
      setReview(r);
      setValue(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await profileRequest("/review/submit", {
        workspaceId,
        sessionId: review.session.id,
        value,
      });
      setResult(r);
      setReview(null);
      onSaved?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SectionCard title="Creative profile checks">
      <p className="reference-muted">
        Label an unseen creative before seeing Exter's answer. Corrections do
        not count here.
      </p>
      <div className="accuracy-form">
        <label>
          Field
          <select
            value={factor}
            disabled={Boolean(review?.session)}
            onChange={(e) => setFactor(e.target.value as ProfileFactorKey)}
          >
            {PROFILE_FACTORS.filter((d) => !d.sourceOnly).map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="button secondary"
          disabled={busy || Boolean(review?.session)}
          onClick={start}
        >
          Review unseen creative
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {review && !review.session && (
        <p className="reference-muted">{review.reason}</p>
      )}
      {review?.session && (
        <div className="profile-editor">
          {review.media
            ?.filter((m: any) => ["image", "video"].includes(m.role))
            .slice(0, 10)
            .map((m: any) =>
              m.role === "video" ? (
                <video
                  key={m.url}
                  controls
                  preload="metadata"
                  src={m.url}
                  style={{ maxWidth: "100%", maxHeight: 360 }}
                />
              ) : (
                <img
                  key={m.url}
                  src={m.url}
                  alt="Creative being checked"
                  style={{
                    maxWidth: "100%",
                    maxHeight: 360,
                    objectFit: "contain",
                  }}
                />
              ),
            )}
          <p>{review.copy}</p>
          {review.sourceUrl && (
            <a href={review.sourceUrl} rel="noreferrer" target="_blank">
              Open original
            </a>
          )}
          <ProfileValueEditor
            factor={factor}
            value={value}
            onChange={setValue}
          />
          <button
            className="button primary"
            disabled={busy || value === null || !profileValueReady(value)}
            onClick={save}
          >
            Save independent label
          </button>
          <button
            className="button secondary"
            onClick={() => {
              setReview(null);
              setValue(null);
            }}
          >
            Leave unassessed
          </button>
        </div>
      )}
      {result && (
        <p>
          Your label: {profileValueText(result.expected)}. Exter's answer:{" "}
          {profileValueText(result.actual)}.
        </p>
      )}
    </SectionCard>
  );
}
