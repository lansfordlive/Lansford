import fs from 'node:fs';import {Readable} from 'node:stream';import {pipeline} from 'node:stream/promises';import {assert} from './store.mjs';
import {fetchJSON} from './http.mjs';
export function providers(c){
 const infer=(p,body,model)=>fetchJSON(c.inferURL+p,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${c.inferKey}`,'Content-Type':'application/json',...(p==='/chat/completions'&&model?{'x-max-input-price':String(model.inputMicrosPerMillion/1000000),'x-max-output-price':String(model.outputMicrosPerMillion/1000000)}:{})},...(body?{body:JSON.stringify(body)}:{})},90000);
 const vast=(p,method='GET',body)=>fetchJSON('https://console.vast.ai/api'+(p.startsWith('/v1/')?p:'/v0'+p),{method,headers:{Authorization:`Bearer ${c.vastKey}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const auth={Authorization:`Key ${c.falKey}`,'Content-Type':'application/json'};
 const fal=(url,method='GET',body)=>fetchJSON(url,{method,headers:auth,redirect:'error',...(body?{body:JSON.stringify(body)}:{})},30000);
 /** Copies a finished file from fal.ai's own storage to disk, with a size limit. The key is not sent there. */
 async function falFile(url,file,limit){
  const u=new URL(url);if(u.protocol!=='https:'||!(/(^|\.)fal\.media$/.test(u.hostname)||u.hostname==='storage.googleapis.com'&&u.pathname.startsWith('/falserverless/')))throw Error('unexpected file host '+u.hostname);
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(180000)});if(!r.ok||!r.body)throw Error('file answered '+r.status);let size=0;
  await pipeline(Readable.fromWeb(r.body),async function*(src){for await(const x of src){size+=x.length;if(size>limit)throw Error('file is too large');yield x}},fs.createWriteStream(file,{mode:0o600}));
 }
 return {infer,vast,fal,falFile};
}
export function chatReservation(model,messages,maxTokens){const bytes=messages.reduce((s,m)=>s+Buffer.byteLength(m.content,'utf8')+2048,2048);return Math.max(model.minimumChargeMicros??1,Math.ceil(bytes*model.inputMicrosPerMillion/1000000)+Math.ceil(maxTokens*model.outputMicrosPerMillion/1000000)+1)}
export function chatCost(model,usage){assert(usage&&Number.isSafeInteger(usage.prompt_tokens)&&usage.prompt_tokens>=0&&Number.isSafeInteger(usage.completion_tokens)&&usage.completion_tokens>=0,'Usage missing; reservation retained for reconciliation',409);return Math.max(model.minimumChargeMicros??1,Math.ceil(usage.prompt_tokens*model.inputMicrosPerMillion/1000000)+Math.ceil(usage.completion_tokens*model.outputMicrosPerMillion/1000000))}
