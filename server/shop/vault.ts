import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile,rename,lstat,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
export class ShopVault {
 private key:Buffer;readonly root:string;
 constructor(env:Record<string,string|undefined>=process.env,root=resolve(env.MEDIA_STORAGE_PATH||env.EXTER_MEDIA_ROOT||'.data/media','shop-credentials')){this.key=Buffer.from(env.EXTER_SHOP_VAULT_KEY||'','base64');if(this.key.length!==32)throw new Error('Configure the private shop credential key.');this.root=root;}
 async put(value:unknown){await mkdir(this.root,{recursive:true,mode:0o700});const info=await lstat(this.root);if(!info.isDirectory()||info.isSymbolicLink())throw new Error('Shop credential storage is unavailable.');const ref=randomUUID(),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,iv);cipher.setAAD(Buffer.from(ref));const bytes=Buffer.concat([iv,cipher.update(JSON.stringify(value),'utf8'),cipher.final(),cipher.getAuthTag()]);await writeFile(join(this.root,ref),bytes,{mode:0o600,flag:'wx'});return ref;}
 async get(ref:string){if(!/^[a-f0-9-]{36}$/.test(ref))throw new Error('Invalid shop credential reference.');const directory=await lstat(this.root);if(!directory.isDirectory()||directory.isSymbolicLink())throw new Error('Shop credential storage is unavailable.');const path=join(this.root,ref),info=await lstat(path);if(!info.isFile()||info.isSymbolicLink()||info.size>32000)throw new Error('Shop credentials cannot be read safely.');const b=await readFile(path),decipher=createDecipheriv('aes-256-gcm',this.key,b.subarray(0,12));decipher.setAAD(Buffer.from(ref));decipher.setAuthTag(b.subarray(-16));try{return JSON.parse(Buffer.concat([decipher.update(b.subarray(12,-16)),decipher.final()]).toString());}catch{throw new Error('Shop credentials cannot be read safely.');}}
 async remove(ref:string){if(/^[a-f0-9-]{36}$/.test(ref))await unlink(join(this.root,ref)).catch(()=>{});}
}
