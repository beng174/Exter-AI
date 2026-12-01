import { randomUUID } from "node:crypto";
import type pg from "pg";
import {
  PROFILE_FACTORS,
  PROFILE_VERSION,
  PROFILE_PROMPT_VERSION,
  profileSchema,
  factorSchema,
  missingFactor,
  type CreativeProfile,
  type ProfileFactorKey,
  type ProfileInput,
  type ProfileFactor,
} from "../../shared/profiling/schema.js";
import {
  profileVersionKey,
  mappedProfileFactors,
  clientProfile,
  type ProfileGate,
} from "../../shared/profiling/rules.js";
import { profileHash } from "./inputs.js";
export async function saveProfile(
  pool: Pick<pg.Pool, "query">,
  raw: CreativeProfile,
) {
  const p = profileSchema.parse(raw),
    id = profileHash([
      p.entity,
      p.inputHash,
      p.version,
      p.promptVersion,
      profileVersionKey(p),
    ]);
  // A forgotten post cannot be resurrected by a late paid completion.
  const saved = await pool.query(
    `INSERT INTO creative_profiles(id,workspace_id,entity_kind,entity_id,brand_key,input_hash,media_hash,schema_version,prompt_version,model_version_key,format,data,created_at)
 SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13 WHERE $3<>'organic_post' OR EXISTS(SELECT 1 FROM organic_posts WHERE workspace_id=$2 AND post_id=$4 AND platform=$12::jsonb#>>'{entity,platform}')
 ON CONFLICT(id) DO NOTHING`,
    [
      id,
      p.entity.workspaceId,
      p.entity.kind,
      p.entity.id,
      p.entity.brandKey,
      p.inputHash,
      p.mediaHash,
      p.version,
      p.promptVersion,
      profileVersionKey(p),
      p.format,
      JSON.stringify(p),
      p.createdAt,
    ],
  );
  return { id, profile: p, saved: Boolean(saved.rowCount) };
}
export async function profileGates(
  pool: Pick<pg.Pool, "query">,
  workspace: string,
  version?: string,
  format?: string,
): Promise<ProfileGate[]> {
  // Aggregate human labels in SQL; never load ads or every label on a page.
  const rows = (
    await pool.query(
      `WITH scoped AS(SELECT * FROM creative_profile_labels WHERE workspace_id=$1 AND blind AND NOT fixture AND ($2::text IS NULL OR version_key=$2) AND ($3::text IS NULL OR format=$3)), unique_media AS(SELECT factor,version_key,format,media_hash,count(DISTINCT expected)::integer choices,(array_agg(expected ORDER BY created_at DESC,id DESC))[1] expected,(array_agg(actual ORDER BY created_at DESC,id DESC))[1] actual,max(created_at) checked FROM scoped GROUP BY factor,version_key,format,media_hash) SELECT factor,version_key,format,count(*) FILTER(WHERE choices=1)::integer sample,count(*) FILTER(WHERE choices=1 AND expected=actual)::integer matched,count(*) FILTER(WHERE choices>1)::integer excluded,max(checked) checked FROM unique_media GROUP BY factor,version_key,format ORDER BY max(checked) DESC LIMIT 470`,
      [workspace, version || null, format || null],
    )
  ).rows;
  return rows.map((r) => ({
    factor: r.factor,
    version: r.version_key,
    format: r.format,
    sample: r.sample,
    matched: r.matched,
    excluded: r.excluded,
    score: r.sample ? r.matched / r.sample : null,
    status:
      r.sample < 200
        ? "Not enough data"
        : r.matched / r.sample >= 0.9
          ? "Live"
          : "In validation",
    checkedAt: new Date(r.checked).toISOString(),
    fixture: false,
  }));
}
export async function readProfile(
  pool: Pick<pg.Pool, "query">,
  input: ProfileInput,
  client = false,
) {
  const row = (
    await pool.query(
      "SELECT id,data FROM creative_profiles WHERE workspace_id=$1 AND entity_kind=$2 AND entity_id=$3 AND input_hash=$4 AND schema_version=$5 AND prompt_version=$6 AND brand_key=$7 AND data#>>'{entity,platform}'=$8 ORDER BY CASE WHEN data->>'tier'='text' THEN 1 ELSE 0 END, created_at DESC LIMIT 1",
      [
        input.entity.workspaceId,
        input.entity.kind,
        input.entity.id,
        input.inputHash,
        PROFILE_VERSION,
        PROFILE_PROMPT_VERSION,
        input.entity.brandKey,input.entity.platform,
      ],
    )
  ).rows[0];
  if (!row) return null;
  const p = profileSchema.parse(row.data),
    corrections = (
      await pool.query(
        "SELECT DISTINCT ON(factor) factor,corrected,created_at FROM creative_profile_corrections WHERE workspace_id=$1 AND profile_id=$2 ORDER BY factor,created_at DESC,id DESC",
        [input.entity.workspaceId, row.id],
      )
    ).rows;
  for (const c of corrections)
    p.factors[c.factor as ProfileFactorKey] = factorSchema(c.factor).parse(
      c.corrected,
    ) as ProfileFactor;
  // Restated official facts never require another model call or overwrite history.
  const mapped = mappedProfileFactors(input);
  for (const d of PROFILE_FACTORS)
    if (d.sourceOnly) p.factors[d.key] = mapped[d.key] || missingFactor();
  const gates = await profileGates(
    pool,
    input.entity.workspaceId,
    profileVersionKey(p),
    p.format,
  );
  return {
    id: row.id,
    profile: client ? clientProfile(p, gates) : p,
    gates,
    corrected: corrections.map((c) => c.factor),
  };
}
export async function correctProfile(
  pool: Pick<pg.Pool, "query">,
  workspace: string,
  id: string,
  key: ProfileFactorKey,
  value: unknown,
) {
  const def = PROFILE_FACTORS.find((d) => d.key === key);
  if (!def || def.sourceOnly)
    throw new Error("Official facts cannot be changed here.");
  const row = (
    await pool.query(
      "SELECT data FROM creative_profiles WHERE id=$1 AND workspace_id=$2",
      [id, workspace],
    )
  ).rows[0];
  if (!row) throw new Error("Choose a current profile.");
  const p = profileSchema.parse(row.data),
    corrected = factorSchema(key).parse({
      value,
      confidence: 1,
      basis: "Estimated",
      evidence: [{ kind: "source", source: "Workspace correction" }],
    });
  await pool.query(
    "INSERT INTO creative_profile_corrections(id,workspace_id,profile_id,factor,original,corrected) VALUES($1,$2,$3,$4,$5,$6)",
    [
      randomUUID(),
      workspace,
      id,
      key,
      JSON.stringify(p.factors[key]),
      JSON.stringify(corrected),
    ],
  );
  return { saved: true };
}
export async function beginProfileReview(
  pool: Pick<pg.Pool, "query">,
  workspace: string,
  key: ProfileFactorKey,
  reviewer: string,
) {
  const def = PROFILE_FACTORS.find((d) => d.key === key);
  if (!def || def.sourceOnly)
    throw new Error("Choose a creative judgement to check.");
  const row = (
    await pool.query(
      `SELECT p.* FROM creative_profiles p WHERE p.workspace_id=$1 AND NOT EXISTS(SELECT 1 FROM creative_profiles newer WHERE newer.workspace_id=p.workspace_id AND newer.entity_kind=p.entity_kind AND newer.entity_id=p.entity_id AND newer.created_at>p.created_at) AND NOT (p.data->>'fixture')::boolean AND p.media_hash IS NOT NULL AND p.data#>>ARRAY['factors',$2,'value'] IS NOT NULL AND NOT EXISTS(SELECT 1 FROM creative_profile_exposures e JOIN creative_profiles seen ON seen.id=e.profile_id WHERE e.workspace_id=p.workspace_id AND e.reviewer=$3 AND seen.media_hash=p.media_hash) AND NOT EXISTS(SELECT 1 FROM creative_profile_corrections c WHERE c.profile_id=p.id AND c.factor=$2) AND NOT EXISTS(SELECT 1 FROM creative_profile_review_sessions s JOIN creative_profiles old ON old.id=s.profile_id WHERE s.workspace_id=p.workspace_id AND s.factor=$2 AND s.reviewer=$3 AND old.media_hash=p.media_hash AND old.model_version_key=p.model_version_key) ORDER BY random() LIMIT 1`,
      [workspace, key, reviewer],
    )
  ).rows[0];
  if (!row) return null;
  const id = randomUUID();
  await pool.query(
    "INSERT INTO creative_profile_review_sessions(id,workspace_id,profile_id,factor,reviewer) VALUES($1,$2,$3,$4,$5)",
    [id, workspace, row.id, key, reviewer],
  );
  // The caller gets the source, never this machine answer, until submitting.
  return {
    id,
    entity: row.data.entity,
    factor: key,
    inputHash: row.input_hash,
  };
}
export async function submitProfileReview(
  pool: pg.Pool,
  workspace: string,
  id: string,
  value: unknown,
) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const row = (
      await c.query(
        "SELECT s.*,p.data,p.input_hash,p.media_hash,p.model_version_key,p.format FROM creative_profile_review_sessions s JOIN creative_profiles p ON p.id=s.profile_id WHERE s.id=$1 AND s.workspace_id=$2 FOR UPDATE OF s",
        [id, workspace],
      )
    ).rows[0];
    if (!row || row.submitted_at)
      throw new Error("This check has already finished.");
    if (
      value === null ||
      !factorSchema(row.factor).shape.value.safeParse(value).success
    )
      throw new Error("Choose a supported value.");
    if (
      (
        await c.query(
          "SELECT 1 FROM creative_profile_exposures e JOIN creative_profiles p ON p.id=e.profile_id WHERE e.workspace_id=$1 AND e.reviewer=$2 AND p.media_hash=$3 LIMIT 1",
          [workspace, row.reviewer, row.media_hash],
        )
      ).rowCount
    )
      throw new Error(
        "The answer was viewed. This check cannot count as independent.",
      );
    const actual = row.data.factors[row.factor]?.value ?? null;
    await c.query(
      "INSERT INTO creative_profile_labels(id,workspace_id,profile_id,session_id,factor,input_hash,media_hash,version_key,format,expected,actual,blind,fixture) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12)",
      [
        randomUUID(),
        workspace,
        row.profile_id,
        id,
        row.factor,
        row.input_hash,
        row.media_hash,
        row.model_version_key,
        row.format,
        JSON.stringify(value),
        JSON.stringify(actual),
        row.data.fixture,
      ],
    );
    await c.query(
      "UPDATE creative_profile_review_sessions SET submitted_at=now() WHERE id=$1",
      [id],
    );
    await c.query("COMMIT");
    return { saved: true, expected: value, actual };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
