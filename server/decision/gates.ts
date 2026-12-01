/** Exact model/prompt/vocabulary/format gates; fixture labels never release client fields. */
export function judgementGate(profileId:string,fields=['primaryPersona','mainPainPoint','theme']){
 const names=fields.map(v=>"'"+v+"'").join(',');
 return `EXISTS(SELECT 1 FROM creative_profiles gate_profile WHERE gate_profile.id=${profileId} AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY[${names}]) needed(factor) WHERE NOT EXISTS(SELECT 1 FROM(SELECT media_hash,(array_agg(expected ORDER BY created_at DESC,id DESC))[1] expected,(array_agg(actual ORDER BY created_at DESC,id DESC))[1] actual FROM creative_profile_labels l WHERE l.workspace_id=gate_profile.workspace_id AND l.version_key=gate_profile.model_version_key AND l.format=gate_profile.format AND l.factor=needed.factor AND l.blind AND NOT l.fixture GROUP BY media_hash HAVING count(DISTINCT expected)=1) independent HAVING count(*)>=200 AND count(*) FILTER(WHERE expected=actual)::float8/count(*)>=.9)))`;
}
