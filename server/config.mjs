import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Vast.ai's own base image (tag cuda-12.9-mini-py312-2026-12-18), pinned by digest so its content cannot change.
const GPU_IMAGE='vastai/base-image@sha256:4b5985d6992bd98514767ba73565d4653013bea34679b28ce74aeace75410190';
export function configuration(env=process.env){
 const integer=(k,d,min=0,max=Number.MAX_SAFE_INTEGER)=>{const n=Number(env[k]??d);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(`Invalid ${k}`);return n};
 const url=new URL(env.SITE_URL||'http://localhost:3194');
 if(!['http:','https:'].includes(url.protocol)||url.pathname!=='/')throw Error('SITE_URL must be an HTTP(S) origin');
 if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Public SITE_URL requires HTTPS');
 const yes=k=>env[k]==='true';
 const address=k=>{const s=env[k]||'';if(s&&!/^0x[0-9a-fA-F]{40}$/.test(s))throw Error(`Invalid ${k}`);return s.toLowerCase()};
 const testers=(env.TEST_WALLETS||'').split(/[\s,]+/).filter(Boolean).map(s=>{if(!/^0x[0-9a-fA-F]{40}$/.test(s))throw Error('Invalid TEST_WALLETS');return s.toLowerCase()});
 const providerURL=new URL(env.INFERHUB_BASE_URL||'https://api.inferhub.dev/v1');
 if(providerURL.protocol!=='https:'||providerURL.hostname!=='api.inferhub.dev'||providerURL.pathname.replace(/\/$/,'')!=='/v1')throw Error('Inferhub endpoint must be https://api.inferhub.dev/v1');
 return {site:url.origin,host:env.HOST||'127.0.0.1',port:integer('PORT',3194,1,65535),data:path.resolve(ROOT,env.DATA_DIR||'data'),chainId:integer('CHAIN_ID',4663,1),rpc:env.RPC_URL||'https://rpc.mainnet.chain.robinhood.com',confirmations:integer('CONFIRMATIONS',12,2),token:address('SETTLEMENT_TOKEN'),decimals:integer('SETTLEMENT_DECIMALS',6,0,18),treasury:address('TREASURY_ADDRESS'),lans:address('LANS_TOKEN_ADDRESS'),factory:address('FACTORY_ADDRESS'),paymentRouter:address('PAYMENT_ROUTER_ADDRESS'),upstream:address('UPSTREAM_VAULT_ADDRESS'),settlementAccepted:yes('SETTLEMENT_ACCEPTED'),inferKey:env.INFERHUB_API_KEY||'',inferURL:providerURL.href.replace(/\/$/,''),vastKey:env.VAST_API_KEY||'',falKey:env.FAL_KEY||'',videoAccepted:yes('VIDEO_ACCEPTED'),voiceAccepted:yes('VOICE_ACCEPTED'),model3dAccepted:yes('MODEL3D_ACCEPTED'),mediaPrice:{video:integer('VIDEO_PRICE_MICROS',400000,1),voice:integer('VOICE_PRICE_MICROS',30000,1),model3d:integer('MODEL3D_PRICE_MICROS',250000,1)},vastImage:env.VAST_IMAGE||GPU_IMAGE,chatAccepted:yes('CHAT_ACCEPTED'),imagesAccepted:yes('IMAGES_ACCEPTED'),computeAccepted:yes('COMPUTE_ACCEPTED'),yieldAccepted:yes('YIELD_ACCEPTED'),paymentsAccepted:yes('PAYMENTS_ACCEPTED'),agentsAccepted:yes('AGENTS_ACCEPTED'),explainAccepted:yes('EXPLAIN_ACCEPTED'),explainModel:env.EXPLAIN_MODEL||'',explainBudget:integer('EXPLAIN_DAILY_BUDGET_MICROS',100000,1),explainPerWallet:integer('EXPLAIN_PER_WALLET_DAILY',5,1,100),proxyHops:integer('TRUSTED_PROXY_HOPS',1,0,5),minTopup:integer('MIN_TOPUP_MICROS',100000,1),maxTopup:integer('MAX_TOPUP_MICROS',100000000,1),maxDeposit:integer('MAX_DEPOSIT_MICROS',100000000,1),testers,maxGpu:integer('MAX_GPU_BUDGET_MICROS',20000000,1),disk:integer('GPU_STORAGE_GB',10,1,100),maxHours:integer('GPU_MAX_HOURS',4,1,24)};
}
export function modelConfig(){const p=JSON.parse(fs.readFileSync(process.env.MODELS_FILE||path.join(ROOT,'content/models.json'),'utf8'));for(const type of ['chat','images']){if(!Array.isArray(p[type]))throw Error('Invalid models configuration');for(const m of p[type]){if(m.minimumChargeMicros!==undefined&&(!Number.isSafeInteger(m.minimumChargeMicros)||m.minimumChargeMicros<1))throw Error('Invalid minimum charge');if(typeof m.id!=='string'||!m.id||typeof m.name!=='string')throw Error('Invalid model');for(const key of type==='chat'?['inputMicrosPerMillion','outputMicrosPerMillion','maxOutputTokens']:['priceMicros'])if(!Number.isSafeInteger(m[key])||m[key]<=0)throw Error(`Invalid ${m.id}.${key}`)}}return p}
export const version=JSON.parse(fs.readFileSync(path.join(ROOT,'package.json'),'utf8')).version;
export const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,'content/status.json'),'utf8'));

/** Names and reasons for every unusable setting. Values are never included, so the result is safe to log. */
export function configurationProblems(env=process.env){
 const keys=['SITE_URL','PORT','CHAIN_ID','CONFIRMATIONS','SETTLEMENT_TOKEN','SETTLEMENT_DECIMALS','TREASURY_ADDRESS','LANS_TOKEN_ADDRESS','FACTORY_ADDRESS','PAYMENT_ROUTER_ADDRESS','UPSTREAM_VAULT_ADDRESS','INFERHUB_BASE_URL','EXPLAIN_DAILY_BUDGET_MICROS','EXPLAIN_PER_WALLET_DAILY','TRUSTED_PROXY_HOPS','TEST_WALLETS','MIN_TOPUP_MICROS','MAX_TOPUP_MICROS','MAX_DEPOSIT_MICROS','MAX_GPU_BUDGET_MICROS','GPU_STORAGE_GB','GPU_MAX_HOURS','VIDEO_PRICE_MICROS','VOICE_PRICE_MICROS','MODEL3D_PRICE_MICROS'],out=[];
 for(const k of keys){if(env[k]===undefined)continue;try{configuration({[k]:env[k]})}catch(e){out.push(`${k}: ${env[k]===''?'is blank; enter a value or remove the line':env[k].startsWith(k+'=')?'the variable name was pasted into the value':e.message}`)}}
 try{modelConfig()}catch(e){out.push('Model prices file: '+(e instanceof SyntaxError?'is not valid JSON':e.code==='ENOENT'?'was not found':e.message))}
 return out;
}
