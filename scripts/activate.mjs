// Operator tool: check, test and open features one at a time. Run it on the server; keys are read from the env file and never printed.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';import {DatabaseSync} from 'node:sqlite';import {Contract,JsonRpcProvider,Wallet,formatUnits} from 'ethers';
import {configuration,manifest,modelConfig,version} from '../server/config.mjs';import {application} from '../server/index.mjs';import {store} from '../server/store.mjs';import {providers} from '../server/providers.mjs';import {MEDIA} from '../server/media.mjs';

const flags={explain:['EXPLAIN_ACCEPTED'],chat:['CHAT_ACCEPTED'],images:['IMAGES_ACCEPTED'],agents:['AGENTS_ACCEPTED'],payments:['PAYMENTS_ACCEPTED','SETTLEMENT_ACCEPTED'],yield:['YIELD_ACCEPTED','SETTLEMENT_ACCEPTED'],compute:['COMPUTE_ACCEPTED'],video:['VIDEO_ACCEPTED'],voice:['VOICE_ACCEPTED'],model3d:['MODEL3D_ACCEPTED']};
const mediaKinds=['video','voice','model3d'],keyNeeded='FAL_KEY (node scripts/activate.mjs set-key fal)';
const usd=n=>'$'+(n/1e6).toFixed(6);

/** What each feature still needs, in order. An empty list means it can be tested. */
export function missing(c,models){
 const settle=[!c.token&&'SETTLEMENT_TOKEN',!c.treasury&&'TREASURY_ADDRESS'],ai=[!c.inferKey&&'INFERHUB_API_KEY'],chat=[!models.chat.length&&'a chat model in MODELS_FILE'];
 return Object.fromEntries(Object.entries({explain:[...ai,...chat],chat:[...ai,...chat],agents:[...ai,...chat],images:[...ai,!models.images.length&&'an image model: activate.mjs image-model <id> <price in USD>'],payments:[...settle,!c.paymentRouter&&'PAYMENT_ROUTER_ADDRESS (node scripts/deploy.mjs --only payments)'],yield:[...settle,!c.upstream&&'UPSTREAM_VAULT_ADDRESS (node scripts/activate.mjs vault <address>)',!c.factory&&'FACTORY_ADDRESS (node scripts/rehearse.mjs, then node scripts/deploy.mjs --only vault)'],compute:[!c.vastKey&&'VAST_API_KEY',!c.vastImage.includes('@sha256:')&&'VAST_IMAGE pinned with @sha256:'],...Object.fromEntries(mediaKinds.map(k=>[k,[!c.falKey&&keyNeeded]]))}).map(([k,v])=>[k,v.filter(Boolean)]));
}
const accepted=c=>({explain:c.explainAccepted,chat:c.chatAccepted,images:c.imagesAccepted,agents:c.agentsAccepted,payments:c.paymentsAccepted&&c.settlementAccepted,yield:c.yieldAccepted&&c.settlementAccepted,compute:c.computeAccepted,video:c.videoAccepted,voice:c.voiceAccepted,model3d:c.model3dAccepted});

/** Change named true/false lines only. Other lines, permissions and ownership stay as they are. */
export function setFlags(file,names,value){
 let raw=fs.readFileSync(file,'utf8');const st=fs.statSync(file);
 for(const name of names){
  const re=new RegExp(`^[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=.*$`,'gm'),found=raw.match(re)||[];
  if(found.length>1)throw Error(`${name} appears ${found.length} times in the env file. Keep one line, then run this again. Nothing changed.`);
  raw=found.length?raw.replace(re,`${name}=${value}`):raw.replace(/\n?$/,`\n${name}=${value}\n`);
 }
 const tmp=file+'.tmp-'+process.pid;fs.writeFileSync(tmp,raw,{mode:0o600,flag:'wx'});try{fs.chownSync(tmp,st.uid,st.gid)}catch{}fs.renameSync(tmp,file);
}

/** Runs the real app and the real provider against a throwaway database, so production accounts are never touched. */
export async function trial(feature,c,models,deps={}){
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'lansford-trial-')),conf={...c,data,site:'http://localhost',testers:[],explainAccepted:true,chatAccepted:true,imagesAccepted:true,agentsAccepted:true,videoAccepted:true,voiceAccepted:true,model3dAccepted:true,mediaPoll:deps.poll||4000},s=store(path.join(data,'lansford.sqlite')),steps=[];
 let cost=0;const real=deps.providers||providers(c),watched={...real,infer:async(...a)=>{const out=await real.infer(...a);if(Number.isFinite(out?.usage?.cost))cost+=Math.ceil(out.usage.cost*1e6);return out}};
 const app=application(conf,{store:s,models,providers:watched,chain:{readiness:async()=>({ok:true}),position:async()=>null},...(deps.vaults?{vaults:deps.vaults}:{})});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;let cookie='',csrf='',n=0;
 const call=async(u,body,{method,key}={})=>{const r=await fetch(base+u,{method:method||(body?'POST':'GET'),headers:{Origin:conf.site,'Content-Type':'application/json','Idempotency-Key':'trial-request-'+(++n),...(key?{Authorization:'Bearer '+key}:{Cookie:cookie,'X-CSRF-Token':csrf})},...(body?{body:JSON.stringify(body)}:{})});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const type=r.headers.get('content-type')||'';return {status:r.status,type,data:type.includes('json')?await r.json():Buffer.from(await r.arrayBuffer())}};
 const check=(ok,label,x)=>{const why=x&&!ok?` (${x.status} ${x.data?.error?.message||x.data?.error||''})`:'';steps.push({ok:Boolean(ok),label:label+why});if(!ok)throw Object.assign(Error('Stopped at: '+label+why),{trial:true})};
 const out={steps};
 try{
  const wallet=Wallet.createRandom(),ch=(await call('/api/auth/challenge',{address:wallet.address})).data,v=await call('/api/auth/verify',{id:ch.id,signature:await wallet.signMessage(ch.message)});check(v.status===200,'Wallet sign-in',v);csrf=v.data.csrf;const owner=wallet.address.toLowerCase();
  const start=5000000;s.credit({chain:0,tx:'trial',logindex:0,owner,amount:start,kind:'topup'});
  const balance=()=>s.account(owner).balance,m=models.chat[0],ask={model:m?.id,messages:[{role:'user',content:'Reply with one short sentence: what is a vault?'}],max_tokens:Math.min(64,m?.maxOutputTokens||64)};
  if(feature==='explain'){
   const list=await call('/api/vaults');check(list.data.items?.length,'Vault data loaded',list);
   const r=await call('/api/vaults/explain',{addresses:list.data.items.slice(0,3).map(x=>x.address)});check(r.status===200,'Explanation received and passed the no-advice check',r);out.text=r.data.text;check(!r.data.unmatched.length,'Every percentage matches the source data'+(r.data.unmatched.length?`; not found: ${r.data.unmatched.join(', ')}`:''));check(balance()===start,'User credits untouched');out.charged=Number(s.get('SELECT SUM(cost) n FROM explanations').n);
  }else if(feature==='chat'){
   const r=await call('/api/chat',ask);check(r.status===200,'Real answer received',r);out.text=r.data.choices[0].message.content;out.charged=r.data.lansford.costMicros;check(balance()===start-out.charged,`Balance fell by exactly the charge, ${usd(out.charged)}`);check(!s.get("SELECT id FROM requests WHERE state NOT IN ('settled','failed')"),'Nothing left on hold');
  }else if(feature==='agents'){
   const low=await call('/api/cards',{name:'Trial',ceiling:1});check(low.status===201,'Card created',low);const key=low.data.key,id=low.data.id;
   let r=await call('/v1/chat/completions',ask,{key});check(r.status===402,'Request above the daily limit was blocked',r);
   await call('/api/cards/'+id,{ceiling:1000000},{method:'PATCH'});r=await call('/v1/chat/completions',ask,{key});check(r.status===200,'Request inside the limit was answered',r);out.charged=r.data.lansford.costMicros;check(s.spent(id)===out.charged,'Spending recorded on the card');
   await call('/api/cards/'+id,{paused:true},{method:'PATCH'});r=await call('/v1/chat/completions',ask,{key});check(r.status===401,'Paused card was refused',r);
   await call('/api/cards/'+id,{paused:false},{method:'PATCH'});await call('/api/cards/'+id,{revoked:true},{method:'PATCH'});r=await call('/v1/chat/completions',ask,{key});check(r.status===401,'Revoked card was refused',r);
  }else if(feature==='images'){
   const im=models.images[0],r=await call('/api/images',{model:im.id,prompt:'A single glass sphere on a dark blue background, studio light'});check(r.status===200,'Image received',r);out.charged=r.data.costMicros;const f=await call(r.data.url);check(f.status===200&&f.type.startsWith('image/'),'Image saved and opens as '+f.type,f);out.image=f.data;out.ext=f.type.split('/')[1];check(balance()===start-im.priceMicros,`Balance fell by exactly the price, ${usd(im.priceMicros)}`);if(cost)check(cost<=im.priceMicros,`Provider cost ${usd(cost)} is within your price`);
  }else if(mediaKinds.includes(feature)){
   const prompt={video:'A glass sphere floating above calm dark water at night, slow camera move',voice:'Welcome to Lansford. Your vault yield can pay for this.',model3d:'A simple wooden chair'}[feature],price=c.mediaPrice[feature];
   const r=await call('/api/media',{kind:feature,prompt});check(r.status===202,'Job accepted by the provider',r);check(balance()===start-price,'Price held while it is being made');
   let j=r.data;for(const end=Date.now()+21*60000;j.state==='working'&&Date.now()<end;){await new Promise(x=>setTimeout(x,deps.poll||4000));j=(await call('/api/media/'+j.id)).data}
   check(j.state==='done','File finished'+(j.error?`: ${j.error}`:''));const f=await call(j.url);check(f.status===200&&f.data.length>1000,`File saved and opens as ${f.type}, ${(f.data.length/1e6).toFixed(2)} MB`,f);
   out.charged=j.costMicros;out.image=f.data;out.ext={'video/mp4':'mp4','audio/wav':'wav','audio/mpeg':'mp3','model/gltf-binary':'glb'}[f.type]||'bin';check(j.costMicros===price&&balance()===start-price,`Charged exactly the price, ${usd(price)}`);
   cost=MEDIA[feature].providerMicros;check(cost<=price,`Provider list price ${usd(cost)} is within your price`);
  }else throw Error('This feature is tested in the website with a wallet listed in TEST_WALLETS. See README, Operator tools.');
  out.ok=true;
 }catch(e){if(!e.trial)throw e;out.ok=false;out.error=e.message}
 finally{out.providerCost=cost;await new Promise(r=>{app.server.close(r);app.server.closeAllConnections()});app.close();fs.rmSync(data,{recursive:true,force:true})}
 return out;
}

/** On-chain and GPU features are proven by records in the production database, made with a private test wallet. */
export function record(feature,db){
 const n=sql=>Number(db.prepare(sql).get().n);
 if(feature==='payments')return n("SELECT COUNT(*) n FROM receipts WHERE kind='topup'")>0;
 if(feature==='yield')return n("SELECT COUNT(*) n FROM receipts WHERE kind='yield'")>0;
 if(feature==='compute')return n("SELECT COUNT(*) n FROM gpu g JOIN requests r ON r.id=g.request WHERE r.state='settled' AND r.cost>0")>0;
}

async function main(){
 const args=process.argv.slice(2),at=args.indexOf('--env');let envFile='/project/lansford/shared/.env';if(at>=0)[envFile]=args.splice(at,2).slice(1);
 const withdrawn=args.includes('--withdrawal-tested'),[command='status',feature,price]=args.filter(x=>!x.startsWith('--'));
 if(!fs.existsSync(envFile))throw Error('Env file not found: '+envFile);process.loadEnvFile(envFile);
 const c=configuration(),models=modelConfig(),need=missing(c,models),file=path.join(c.data,'acceptance.json'),proof=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
 const valid=(f)=>{if(!flags[f])throw Error('Choose one of: '+Object.keys(flags).join(', '))};
 // A new model or price needs a new test.
 const setup=f=>JSON.stringify(mediaKinds.includes(f)?{id:MEDIA[f].id,priceMicros:c.mediaPrice[f]}:f==='images'?models.images[0]:f==='explain'?(models.chat.find(m=>m.id===c.explainModel)||models.chat[0]):models.chat[0]);
 if(command==='status'){
  console.log(`Lansford ${version}\n`);const open=accepted(c);
  for(const f of Object.keys(flags))console.log(`${f.padEnd(9)} ${open[f]?'OPEN':need[f].length?'NEEDS  '+need[f].join('; '):['payments','yield','compute'].includes(f)?'READY FOR A PRIVATE TEST on the website'+(c.testers.length?'':' (first: test-wallet 0xYOUR_ADDRESS)'):proof[f]?.ok&&proof[f].setup===setup(f)?'TESTED, run: open '+f:'READY TO TEST, run: test '+f}`);
  return;
 }
 if(command==='test'){valid(feature);if(need[feature].length)throw Error(`${feature} still needs: ${need[feature].join('; ')}`);
  console.log(`Testing ${feature} with the real provider and a throwaway account…\n`);const r=await trial(feature,c,models);
  for(const x of r.steps)console.log((x.ok?'  ok    ':'  FAIL  ')+x.label);if(r.text)console.log('\nAnswer to review:\n'+r.text);
  if(r.image){const p=path.join(c.data,'trial-'+(feature==='images'?'image':feature)+'.'+r.ext);fs.writeFileSync(p,r.image,{mode:0o600});console.log('\nFile to review: '+p)}
  console.log(`\nService charge ${usd(r.charged||0)}; provider cost ${r.providerCost?usd(r.providerCost):'not reported'}.`);
  proof[feature]={ok:r.ok,at:new Date().toISOString(),version,charged:r.charged??null,setup:setup(feature)};fs.mkdirSync(c.data,{recursive:true,mode:0o700});fs.writeFileSync(file,JSON.stringify(proof,null,2),{mode:0o600});
  console.log(r.ok?`PASSED. Read the result above. To open it: node scripts/activate.mjs open ${feature}`:`NOT PASSED. ${r.error}. The feature stays closed.`);if(!r.ok)process.exitCode=1;return;
 }
 if(command==='open'){valid(feature);if(need[feature].length)throw Error(`${feature} still needs: ${need[feature].join('; ')}`);
  if(['payments','yield','compute'].includes(feature)){const p=path.join(c.data,'lansford.sqlite');if(!fs.existsSync(p))throw Error('Production database not found');const db=new DatabaseSync(p,{readOnly:true});let ok;try{ok=record(feature,db)}finally{db.close()}if(!ok)throw Error(`No completed real ${feature} test was found in the database. Test it on the website with a TEST_WALLETS wallet first.`);if(feature==='yield'&&!withdrawn)throw Error('Withdraw from the vault with your test wallet too, then add --withdrawal-tested')}
  else if(!proof[feature]?.ok||proof[feature].setup!==setup(feature))throw Error(`Run "test ${feature}" first, with the current model and price.`);
  setFlags(envFile,flags[feature],'true');console.log(`${feature} is set to open. Apply it with: pm2 restart lansford`);if(['chat','images','agents',...mediaKinds].includes(feature)&&!accepted(c).payments&&!accepted(c).yield)console.log('Note: people cannot get credits yet, because payments and yield are closed.');return;
 }
 if(command==='close'){valid(feature);setFlags(envFile,[flags[feature][0]],'false');console.log(`${feature} is set to closed. Apply it with: pm2 restart lansford`);return}
 if(command==='test-wallet'){if(!/^0x[0-9a-fA-F]{40}$/.test(feature||''))throw Error('Usage: test-wallet 0xYOUR_PUBLIC_ADDRESS');const all=[...new Set([...c.testers,feature.toLowerCase()])];setFlags(envFile,['TEST_WALLETS'],all.join(','));console.log(`Test wallets: ${all.join(', ')}. Apply with: pm2 restart lansford`);return}
 if(command==='set-key'){
  // The key arrives on standard input, so it is never in the command line, the shell history or the output.
  if(feature!=='fal')throw Error('Usage: set-key fal, with the key on standard input');if(process.stdin.isTTY)throw Error('Use the command from README, Operator tools, which hides the key while you paste it');let key='';for await(const x of process.stdin)key+=x;key=key.trim();if(!/^[A-Za-z0-9_:.-]{20,200}$/.test(key))throw Error('That does not look like a fal.ai key. Nothing changed.');
  setFlags(envFile,['FAL_KEY'],key);console.log('The fal.ai key is saved on this server. Next: node scripts/activate.mjs test voice');return
 }
 if(command==='media-price'){
  const micros=Math.round(Number(price)*1e6);if(!mediaKinds.includes(feature)||!Number.isSafeInteger(micros)||micros<=0)throw Error('Usage: media-price <video|voice|model3d> <USD>');if(micros<MEDIA[feature].providerMicros)throw Error(`The provider charges ${usd(MEDIA[feature].providerMicros)}, so this price would lose money. Nothing changed.`);
  setFlags(envFile,[{video:'VIDEO_PRICE_MICROS',voice:'VOICE_PRICE_MICROS',model3d:'MODEL3D_PRICE_MICROS'}[feature]],String(micros));console.log(`${feature} costs ${usd(micros)}. Test it again before opening: node scripts/activate.mjs test ${feature}`);return
 }
 if(command==='image-model'){
  const micros=Math.round(Number(price)*1e6);if(!feature||!Number.isSafeInteger(micros)||micros<=0)throw Error('Usage: image-model <model id> <price per image in USD>');if(!process.env.MODELS_FILE)throw Error('MODELS_FILE is not set');
  const list=await fetch(c.inferURL+'/models',{signal:AbortSignal.timeout(20000)});if(!list.ok)throw Error('The model list is unavailable');const found=(await list.json()).data?.find(m=>m.id===feature);if(!found)throw Error('This model is not in the InferHub list');if(found.output_modality&&!String(found.output_modality).includes('image'))throw Error('This model does not make images');
  models.images=[{id:feature,name:String(found.upstream_label||found.name||feature).slice(0,60),priceMicros:micros},...models.images.filter(m=>m.id!==feature)];const tmp=process.env.MODELS_FILE+'.tmp-'+process.pid;fs.writeFileSync(tmp,JSON.stringify(models,null,2)+'\n',{mode:0o600});fs.renameSync(tmp,process.env.MODELS_FILE);console.log(`${feature} added at ${usd(micros)} per image. Next: node scripts/activate.mjs test images`);return;
 }
 const caps={'max-topup':['MAX_TOPUP_MICROS','top-up'],'max-deposit':['MAX_DEPOSIT_MICROS','vault deposit'],'max-gpu':['MAX_GPU_BUDGET_MICROS','GPU session']};
 if(caps[command]){const [key,label]=caps[command],micros=Math.round(Number(feature)*1e6);if(!Number.isSafeInteger(micros)||micros<100000||micros>1000000000)throw Error(`Usage: ${command} <USD>, for example: ${command} 20`);setFlags(envFile,[key],String(micros));console.log(`The most per ${label} is set to ${micros/1e6} USD. Apply with: pm2 restart lansford`);return}
 if(command==='ca'){
  // Shows what is really at the address first, because look-alike tokens use the same name and ticker.
  if(!/^0x[0-9a-fA-F]{40}$/.test(feature||''))throw Error('Usage: ca <$LANS contract address>, then the same command with --confirm');
  const p=new JsonRpcProvider(c.rpc,c.chainId,{staticNetwork:true}),t=new Contract(feature,['function name() view returns(string)','function symbol() view returns(string)','function decimals() view returns(uint8)','function totalSupply() view returns(uint256)'],p);let name,symbol,supply;
  try{[name,symbol]=await Promise.all([t.name(),t.symbol()]);supply=formatUnits(await t.totalSupply(),await t.decimals())}catch{throw Error('No readable token at that address on Robinhood Chain')}finally{p.destroy()}
  console.log(`Name ${name}\nTicker ${symbol}\nSupply ${supply}\nAddress ${feature}`);if(symbol!==manifest.brand.ticker)throw Error(`The ticker is not ${manifest.brand.ticker}. Nothing changed.`);
  if(!args.includes('--confirm')){console.log('\nNothing changed yet. Compare every character with the address from your own launch, then add --confirm.');return}
  setFlags(envFile,['LANS_TOKEN_ADDRESS'],feature.toLowerCase());console.log('\nThe website will show this address. Apply with: pm2 restart lansford');return
 }
 if(command==='vault'){
  if(!/^0x[0-9a-fA-F]{40}$/.test(feature||''))throw Error('Usage: vault <vault address>, as shown in the Morpho link on the Vaults page');if(c.factory)throw Error('The yield contract is already deployed for one vault, so the vault can no longer change.');
  const p=new JsonRpcProvider(c.rpc,c.chainId,{staticNetwork:true}),v=new Contract(feature,['function asset() view returns(address)','function name() view returns(string)'],p);let name;try{if((await v.asset()).toLowerCase()!==c.token)throw Error('This vault does not use the settlement token');name=await v.name()}catch(e){throw Error(e.shortMessage?'No readable vault at that address':e.message)}finally{p.destroy()}
  setFlags(envFile,['UPSTREAM_VAULT_ADDRESS'],feature.toLowerCase());console.log(`Vault set: ${name}. Next: node scripts/rehearse.mjs`);return
 }
 if(command==='release'){
  if(!feature)throw Error('Usage: release <request id>, or release all. It returns the held credits in full. Request ids: scripts/pending.mjs');
  const p=path.join(c.data,'lansford.sqlite');if(!fs.existsSync(p))throw Error('Production database not found');const s=store(p);
  // A request can still be running for up to 90 seconds, so only older ones are touched. GPU sessions keep their own review.
  try{const rows=s.all("SELECT * FROM requests WHERE kind IN ('chat','image') AND state IN ('held','reconciling') AND created<?",Date.now()-300000).filter(r=>feature==='all'||r.id===feature);if(!rows.length){console.log('Nothing to release. Requests newer than five minutes and GPU sessions are left alone.');return}
   for(const r of rows){s.settle(r.id,0,{error:'This request did not finish. Its credits were returned.'},{digest:'operator-release',ref:'activate.mjs release'});console.log(`${r.id}  ${r.kind}  returned ${usd(r.reserved)}`)}}finally{s.close()}
  return;
 }
 throw Error('Commands: status, test <feature>, open <feature>, close <feature>, test-wallet <address>, image-model <id> <price>, media-price <video|voice|model3d> <USD>, set-key fal, release <request id|all>, vault <address>, ca <token address>, max-topup|max-deposit|max-gpu <USD>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(fs.realpathSync(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exit(1)});
