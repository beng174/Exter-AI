import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import type {ProfileSource} from '../profiling/inputs.js';
import {AdMediaStorage} from '../ad-media/storage.js';
const run=promisify(execFile);
/** Only retained, content-verified local media. No download to run the cheap tier. */
export async function firstFrame(source:ProfileSource,storage=new AdMediaStorage()){
 const asset=source.assets.find(a=>a.role==='video')||source.assets.find(a=>a.role==='image')||source.assets.find(a=>a.role==='poster');if(!asset)return null;
 const file=await storage.store.load(asset.ref);if(!file)return null;const temp=await mkdtemp(join(tmpdir(),'exter-profile-frame-'));
 try{const path=join(temp,'frame.jpg');await run('ffmpeg',['-v','error','-nostdin','-protocol_whitelist','file,pipe','-i',file.absolutePath,'-frames:v','1','-vf','scale=320:320:force_original_aspect_ratio=decrease','-c:v','mjpeg','-q:v','5','-threads','1','-map_metadata','-1','-y',path],{timeout:10000,maxBuffer:100000});const bytes=await readFile(path);return bytes.length<=80000?{image:bytes.toString('base64'),source:asset.role==='video'?'First video frame at 0:00':asset.role==='image'?'Saved source image':'Saved video poster; its timing is unknown'}:null;}catch{return null;}finally{await rm(temp,{recursive:true,force:true});}
}
