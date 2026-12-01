import { useEffect, useState } from "react";
import {
  PROFILE_GROUPS,
  PROFILE_FACTORS,
  PROFILE_VOCABULARIES,
  type CreativeProfile as Profile,
  type ProfileFactorKey,
  type ProfileFactor,
} from "../../../shared/profiling/types";
import { profileValueText } from "../../../shared/profiling/format";
import { sampleCreativeProfile } from "../../../shared/sample/profile";
import { SectionCard, DataLabel } from "./index";
import "./CreativeProfile.css";
export function profileValueReady(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return Boolean(value.trim());
  if (Array.isArray(value))
    return value.length > 0 && value.every(profileValueReady);
  if (typeof value === "object" && (value as any).choice === "Other")
    return Boolean((value as any).other?.trim());
  return true;
}
export async function profileRequest(path: string, body: unknown) {
  const r = await fetch("/api/profiles" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    v = await r.json();
  if (!r.ok) throw new Error(v.error || "The profile action could not finish.");
  return v;
}
export function ProfileValueEditor({
  factor,
  value,
  onChange,
}: {
  factor: ProfileFactorKey;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const d = PROFILE_FACTORS.find((d) => d.key === factor)!,
    vocab = d.vocab ? PROFILE_VOCABULARIES[d.vocab] : null;
  if (d.kind === "choice" || d.kind === "choices") {
    const chosen =
      d.kind === "choices"
        ? Array.isArray(value)
          ? value
          : []
        : [value || { choice: "", other: null }];
    return (
      <div className="profile-choice-editor">
        {chosen.map((v: any, i) => (
          <div key={i}>
            <label>
              Value
              <select
                aria-label="Value"
                value={v?.choice || ""}
                onChange={(e) => {
                  const next = {
                    choice: e.target.value,
                    other: e.target.value === "Other" ? "" : null,
                  };
                  onChange(
                    d.kind === "choices"
                      ? chosen.map((x, j) => (j === i ? next : x))
                      : next,
                  );
                }}
              >
                <option value="">Choose a value</option>
                {vocab?.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {v?.choice === "Other" && (
              <label>
                Describe Other
                <input
                  aria-label="Describe Other"
                  value={v.other || ""}
                  onChange={(e) =>
                    onChange(
                      d.kind === "choices"
                        ? chosen.map((x, j) =>
                            j === i ? { ...v, other: e.target.value } : x,
                          )
                        : { ...v, other: e.target.value },
                    )
                  }
                />
              </label>
            )}
            {d.kind === "choices" && (
              <button
                type="button"
                className="button secondary"
                onClick={() => onChange(chosen.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {d.kind === "choices" && (
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              onChange([...chosen, { choice: "Other", other: "" }])
            }
          >
            Add value
          </button>
        )}
      </div>
    );
  }
  if (d.values)
    return (
      <label>
        Value
        <select
          aria-label="Value"
          value={typeof value === "string" ? value : ""}
          onChange={(e) =>
            onChange(d.kind === "texts" ? [e.target.value] : e.target.value)
          }
        >
          <option value="">Choose a value</option>
          {d.values.map((v) => (
            <option key={v} value={v}>
              {v.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <label>
      Value
      {d.kind === "number" ? (
        <input
          aria-label="Value"
          type="number"
          min="0"
          value={typeof value === "number" ? value : ""}
          onChange={(e) =>
            onChange(e.target.value === "" ? null : Number(e.target.value))
          }
        />
      ) : (
        <textarea
          aria-label="Value"
          rows={3}
          value={
            d.kind === "texts"
              ? Array.isArray(value)
                ? value.join("\n")
                : ""
              : typeof value === "object" && value !== null
                ? JSON.stringify(value)
                : String(value ?? "")
          }
          onChange={(e) =>
            onChange(
              d.kind === "texts"
                ? e.target.value.split("\n").filter(Boolean)
                : e.target.value,
            )
          }
        />
      )}
    </label>
  );
}
export function CreativeProfilePanel({
  workspaceId,
  entityId,
  kind = "ad",
  sample = false,
  onSeek,
  onSlide,
}: {
  workspaceId: string;
  entityId: string;
  kind?: "ad" | "organic_post";
  sample?: boolean;
  onSeek?: (seconds: number) => void;
  onSlide?: (slide: number) => void;
}) {
  const [data, setData] = useState<{
      id?: string;
      profile: Profile | null;
      reason?: string;
      corrected?: string[];
    } | null>(null),
    [error, setError] = useState(""),
    [edit, setEdit] = useState<ProfileFactorKey | null>(null),
    [value, setValue] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [all, setAll] = useState(false);
  const load = async (signal?: AbortSignal) => {
    if (sample) {
      setData({ profile: sampleCreativeProfile(workspaceId, entityId) });
      return;
    }
    const r = await fetch(
        `/api/profiles?${new URLSearchParams({ workspaceId, kind, id: entityId })}`,
        { signal },
      ),
      v = await r.json();
    if (!r.ok)
      throw new Error(v.error || "The creative profile could not be read.");
    setData(v);
    setError("");
  };
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    setEdit(null);
    void load(controller.signal).catch((e) => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [workspaceId, entityId, kind, sample]);
  useEffect(() => {
    if (sample || data?.profile) return;
    const controller = new AbortController();
    let pending = false;
    const timer = setInterval(() => {
      if (pending) return;
      pending = true;
      void load(controller.signal)
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        })
        .finally(() => {
          pending = false;
        });
    }, 15000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [workspaceId, entityId, kind, sample, Boolean(data?.profile)]);
  const save = async () => {
    if (!edit) return;
    setBusy(true);
    setError("");
    try {
      await profileRequest("/correct", {
        workspaceId,
        profileId: data?.id,
        factor: edit,
        value,
      });
      setEdit(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const evidence = (f: ProfileFactor) =>
    f.evidence.map((e, i) => (
      <span key={i}>
        {e.startSeconds !== undefined ? (
          <button
            type="button"
            className="profile-evidence-link"
            disabled={!onSeek}
            onClick={() => onSeek?.(e.startSeconds!)}
          >
            {Math.floor(e.startSeconds / 60)}:
            {String(Math.floor(e.startSeconds % 60)).padStart(2, "0")}
          </button>
        ) : e.imageIndex !== undefined ? (
          <button
            type="button"
            className="profile-evidence-link"
            disabled={!onSlide}
            onClick={() => onSlide?.(e.imageIndex! - 1)}
          >
            Image {e.imageIndex}
          </button>
        ) : e.url ? (
          <a href={e.url} target="_blank" rel="noreferrer">
            {e.source}
          </a>
        ) : (
          e.source
        )}
        {e.quote && <q>{e.quote}</q>}
      </span>
    ));
  return (
    <SectionCard
      title="Creative profile"
      actions={
        data?.profile ? (
          <div className="profile-editor-actions">
            <button
              type="button"
              className="button secondary"
              disabled={sample}
              title={sample ? "Sample data is read-only" : undefined}
              onClick={() => {
                setEdit("primaryPersona");
                setValue(data.profile!.factors.primaryPersona.value);
              }}
            >
              Correct a tag
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => setAll(!all)}
            >
              {all ? "Hide unassessed fields" : "Show all fields"}
            </button>
          </div>
        ) : undefined
      }
    >
      {error && <p role="alert">{error}</p>}
      {!data?.profile ? (
        <p className="reference-muted">
          {data?.reason || error || "Loading the creative profile…"}
        </p>
      ) : (
        <div className="creative-profile">
          <details className="profile-about">
            <summary>About this profile</summary>
            <p>
              Estimated fields describe the message, not the person. Confidence
              is not measured accuracy.
            </p>
            <p>
              Client views hide estimated fields until independent checks reach
              90% agreement.
            </p>
            <p>
              Corrections keep the original analysis. Corrections never count as
              independent checks.
            </p>
          </details>
          {edit && (
            <div className="profile-editor">
              <label>
                Field to correct
                <select
                  aria-label="Field to correct"
                  value={edit}
                  onChange={(e) => {
                    const key = e.target.value as ProfileFactorKey;
                    setEdit(key);
                    setValue(data.profile!.factors[key].value);
                  }}
                >
                  {PROFILE_FACTORS.filter((d) => !d.sourceOnly).map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              <ProfileValueEditor
                factor={edit}
                value={value}
                onChange={setValue}
              />
              <div className="profile-editor-actions">
                <button
                  className="button primary"
                  disabled={busy || value === null || !profileValueReady(value)}
                  onClick={save}
                >
                  Save correction
                </button>
                <button
                  className="button secondary"
                  onClick={() => setEdit(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {PROFILE_GROUPS.map((g) => {
            const fields = PROFILE_FACTORS.filter((d) => d.group === g.id),
              assessed = fields.filter(
                (d) => data.profile!.factors[d.key].value !== null,
              );
            return (
              <details className="profile-group" key={g.id} open={g.id === "A"}>
                <summary>
                  {g.id} · {g.label}
                  <small>
                    {assessed.length} of {fields.length} assessed
                  </small>
                </summary>
                <div className="profile-fields">
                  {fields
                    .filter(
                      (d) => all || data.profile!.factors[d.key].value !== null,
                    )
                    .map((d) => {
                      const f = data.profile!.factors[d.key];
                      return (
                        <article key={d.key} className="profile-factor">
                          <h4>{d.label}</h4>
                          <div className="profile-factor-value">
                            <strong title={f.reason}>
                              {profileValueText(f.value)}
                            </strong>
                            {f.value !== null && <DataLabel basis={f.basis} />}
                          </div>
                          <div className="profile-evidence">
                            {evidence(f)}
                            {f.confidence !== null && (
                              <small>
                                Confidence {Math.round(f.confidence * 100)}%
                                {data.corrected?.includes(d.key)
                                  ? " · Corrected"
                                  : ""}
                              </small>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  {!all && assessed.length < fields.length && (
                    <p className="reference-muted">
                      {fields.length - assessed.length}{" "}
                      {fields.length - assessed.length === 1
                        ? "field"
                        : "fields"}{" "}
                      not assessed.
                    </p>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
