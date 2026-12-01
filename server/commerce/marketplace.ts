import type pg from 'pg';
import {ShopProvider,ShopError,MARKETPLACE_SCOPE,shopEnabled} from '../shop/provider.js';
import {ShopVault} from '../shop/vault.js';
import {marketplaceCommerce} from './adapter.js';
import {saveCommerce} from './store.js';
/** Seller-authorised read only. No Partner approval or creator ID is inferred. */
export async function refreshMarketplace(pool:pg.Pool,account:any,ids:string[],options:{env?:Record<string,string|undefined>;provider?:ShopProvider;vault?:ShopVault;now?:Date}={}){
 const env=options.env||process.env;if(!shopEnabled(env)||account.status!=='connected'||!account.scopes.includes(MARKETPLACE_SCOPE)||ids.length<1||ids.length>20||ids.some(id=>!/^[A-Za-z0-9_-]{1,100}$/.test(id)))throw new ShopError('permission');
 const now=options.now||new Date(),to=now.toISOString().slice(0,10),from=new Date(Date.parse(to)-29*86400000).toISOString().slice(0,10),vault=options.vault||new ShopVault(env),credentials=await vault.get(account.vault_ref),provider=options.provider||new ShopProvider({env,before:async()=>{const {reserveCost}=await import('../infrastructure/budget.js');await reserveCost(pool,'data_providers','shop',0);}});
 if(credentials.expiresAt<=now.getTime())throw new ShopError('permission');let saved=0;for(const id of ids){const raw=await provider.get('/affiliate_seller/202406/marketplace_creators/'+id,credentials.access_token,{shop_cipher:account.shop_cipher});const row=marketplaceCommerce(raw,{from,to,currency:'GBP',checkedAt:now.toISOString()});await saveCommerce(pool,account.workspace_id,[row]);saved++;}return {saved,from,to,label:'Marketplace GMV (all brands)'};
}
