import {boundedPublicBody} from '../connectors/public-json.js';
import {workerDiagnostic} from '../infrastructure/worker-diagnostics.js';
export interface GeminiRejection {httpStatus:number;providerStatus:string|null;code:number|null;message:string}
/** Read only the provider's explanatory error, never request bodies or credentials. */
export async function geminiRejection(response:Response,env:Record<string,string|undefined>):Promise<GeminiRejection>{
 let error:any;
 try{error=JSON.parse(await boundedPublicBody(response,65536))?.error;}catch{/* No body or an oversized/non-JSON response stays a controlled failure. */}
 const message=workerDiagnostic(new Error(typeof error?.message==='string'?error.message:'The AI service refused the request without a readable reason.'),env).message;
 return {httpStatus:response.status,providerStatus:typeof error?.status==='string'&&/^[A-Z_]{1,60}$/.test(error.status)?error.status:null,code:typeof error?.code==='number'&&Number.isSafeInteger(error.code)?error.code:null,message};
}
export const geminiRejectionText=(d:GeminiRejection)=>`Gemini HTTP ${d.httpStatus}${d.providerStatus?' '+d.providerStatus:''}: ${d.message}`.slice(0,300);
