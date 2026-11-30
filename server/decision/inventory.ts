import type pg from 'pg';
/** Counts source identities only. It never selects an observation or raw provider payload. */
export async function decisionInventory(pool:Pick<pg.Pool,'query'>,workspace:string,keys?:string[]){
 keys=keys||(await pool.query("SELECT brand_keys FROM decision_policies WHERE workspace_id=$1",[workspace])).rows[0]?.brand_keys||[workspace];
 const r=(await pool.query(`WITH identities AS(
 SELECT DISTINCT w.brand_key,p.platform,p.native_id FROM watchlists w JOIN public_ads p ON p.platform=w.platform AND w.page_ids @> to_jsonb(ARRAY[p.advertiser_id]) WHERE w.workspace_id=$1 AND ($2::text[] IS NULL OR w.brand_key=ANY($2))
 UNION SELECT brand_key,platform,native_id FROM web_creative_index i WHERE i.workspace_id=$1 AND ($2::text[] IS NULL OR i.brand_key=ANY($2)) AND (i.source_type='legacy' OR EXISTS(SELECT 1 FROM watchlists w WHERE w.id=i.watchlist_id AND w.revision=i.revision AND w.workspace_id=i.workspace_id AND w.page_ids @> to_jsonb(ARRAY[i.page_id])))
 ),posts AS(SELECT DISTINCT p.platform,p.post_id,a.brand_key FROM organic_posts p JOIN organic_post_brands b ON b.workspace_id=p.workspace_id AND b.platform=p.platform AND b.post_id=p.post_id JOIN organic_accounts a ON a.id=b.account_id AND a.revision=b.account_revision AND a.deleted_at IS NULL WHERE p.workspace_id=$1 AND ($2::text[] IS NULL OR a.brand_key=ANY($2))) SELECT (SELECT count(*)::integer FROM identities) ads,(SELECT count(*)::integer FROM posts) posts,(SELECT count(*)::integer FROM decision_items WHERE workspace_id=$1 AND kind<>'review' AND ($2::text[] IS NULL OR brand_key=ANY($2))) prepared`,[workspace,keys||null])).rows[0];return {...r,total:r.ads+r.posts,preparing:Math.max(0,r.ads+r.posts-r.prepared)};
}
