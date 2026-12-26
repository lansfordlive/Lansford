// Video, voice and 3D run on fal.ai. A job is submitted, followed until it finishes, copied to this server and charged once at a fixed price.
// Anything that does not end in a usable file gives the credits back.
import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';import {assert,AppError,hash} from './store.mjs';
export const VOICES={af_heart:'Heart',af_bella:'Bella',af_nova:'Nova',af_sarah:'Sarah',am_adam:'Adam',am_michael:'Michael',am_onyx:'Onyx',am_puck:'Puck'};
/** Ids, inputs and provider prices are from the fal.ai model pages, read on 26 December 2026. */
export const MEDIA={
 video:{id:'fal-ai/ltx-2.3/text-to-video/fast',name:'LTX 2.3 Fast',unit:'Per 6-second video',max:2000,providerMicros:360000,bytes:150e6,input:b=>({prompt:b.prompt,duration:6,resolution:'1080p',aspect_ratio:b.aspect,fps:25,generate_audio:true}),file:o=>o?.video?.url},
 voice:{id:'fal-ai/kokoro/american-english',name:'Kokoro',unit:'Per recording, up to 1,000 characters',max:1000,providerMicros:20000,bytes:40e6,input:b=>({prompt:b.prompt,voice:b.voice,speed:1}),file:o=>o?.audio?.url},
 model3d:{id:'hyper3d/lowpoly/text-to-3d',name:'Hyper3D Low Poly',unit:'Per 3D model',max:1000,providerMicros:200000,bytes:80e6,input:b=>({prompt:b.prompt,geometry_file_format:'glb',mesh_mode:'Raw'}),file:o=>o?.model_mesh?.url}
};
const at=(b,n,s)=>b.toString('latin1',n,n+s.length)===s;
/** Type from the file itself, never from the provider's label. */
export const mediaType=(kind,b)=>kind==='video'?(at(b,4,'ftyp')?'mp4':null):kind==='model3d'?(at(b,0,'glTF')?'glb':null):at(b,0,'RIFF')&&at(b,8,'WAVE')?'wav':at(b,0,'ID3')||(b[0]===255&&(b[1]&0xe6)===0xe2)?'mp3':null;
export const kindOf=file=>({'.mp4':'video','.wav':'voice','.mp3':'voice','.glb':'model3d'})[path.extname(file)]||'image';
const MINUTE=60000,LIMIT=20*MINUTE,ROOM=1e9;
export function mediaService(c,s,p,{room}={}){
 const dir=path.join(c.data,'outputs'),price=k=>c.mediaPrice[k];
 const free=room||(()=>{fs.mkdirSync(c.data,{recursive:true});const f=fs.statfsSync(c.data);return Number(f.bavail)*Number(f.bsize)});
 const models=()=>Object.entries(MEDIA).map(([k,m])=>({id:m.id,name:m.name,type:k,unit:m.unit,priceMicros:price(k),maxCharacters:m.max,...(k==='voice'?{voices:Object.entries(VOICES).map(([id,name])=>({id,name}))}:{})}));
 const view=j=>({id:j.id,kind:j.kind,state:j.state==='done'?'done':j.state==='failed'?'failed':'working',created:j.created,...(j.output&&s.get('SELECT id FROM outputs WHERE id=?',j.output)?{url:'/api/outputs/'+j.output,costMicros:s.get('SELECT cost FROM requests WHERE id=?',j.request)?.cost??null}:{}),...(j.error?{error:j.error}:{})});
 const fail=(j,message)=>{s.settle(j.request,0,{error:message});s.run('UPDATE media SET state=?,error=? WHERE id=?','failed',message,j.id)};
 // A restart between saving a job and hearing back from the provider leaves nothing to follow.
 for(const j of s.all("SELECT * FROM media WHERE state='submitting'"))fail(j,'This request was interrupted. No credits were used. Try again.');
 async function create(auth,body,idem){
  const kind=body?.kind,m=Object.hasOwn(MEDIA,kind||'')?MEDIA[kind]:null;assert(m,'Choose video, voice or model3d');
  const prompt=typeof body.prompt==='string'?body.prompt.trim():'';assert(prompt&&[...prompt].length<=m.max,`Enter a prompt of up to ${m.max.toLocaleString('en-US')} characters`);
  const ask={prompt,...(kind==='voice'?{voice:body.voice??'af_heart'}:{}),...(kind==='video'?{aspect:body.aspect??'16:9'}:{})};
  if(kind==='voice')assert(Object.hasOwn(VOICES,ask.voice),'Choose one of the listed voices');if(kind==='video')assert(['16:9','9:16'].includes(ask.aspect),'Choose 16:9 or 9:16');
  const input=m.input(ask),fingerprint=hash(JSON.stringify({kind,input})),before=s.get('SELECT * FROM requests WHERE owner=? AND idem=?',auth.owner,idem);
  if(!before){assert(Number(s.get("SELECT COUNT(*) n FROM media WHERE owner=? AND state NOT IN ('done','failed')",auth.owner).n)<2,'Two of your files are still being made. Wait for one to finish.',429);assert(free()>ROOM,'New files are paused for a short while. No credits were used.',503)}
  const r=s.reserve({owner:auth.owner,card:auth.card,idem,fingerprint,kind,metadata:{model:{id:m.id,priceMicros:price(kind)}},amount:price(kind)});
  if(r.replayed){const old=s.get('SELECT * FROM media WHERE request=?',r.id);assert(old,'Request not found',404);return view(old)}
  const id=randomUUID();s.run('INSERT INTO media(id,owner,card,request,kind,state,created) VALUES(?,?,?,?,?,?,?)',id,auth.owner,auth.card||null,r.id,kind,'submitting',Date.now());const job=()=>s.get('SELECT * FROM media WHERE id=?',id);
  let q;try{q=await p.fal('https://queue.fal.run/'+m.id,'POST',input);assert(q?.request_id&&[q.status_url,q.response_url].every(u=>typeof u==='string'&&u.startsWith('https://queue.fal.run/')),'Provider did not confirm the job',502)}
  catch(e){console.error(`${kind} request not started: ${e.upstream?'HTTP '+e.upstream:e.name}`);const message=[400,413,422].includes(e.upstream)?'The provider did not accept this prompt. No credits were used. Try different words.':'This is not available right now. No credits were used. Try again later.';fail(job(),message);throw new AppError(message,[400,413,422].includes(e.upstream)?400:503)}
  s.run('UPDATE media SET state=?,provider=?,status_url=?,response_url=?,cancel_url=? WHERE id=?','working',q.request_id,q.status_url,q.response_url,String(q.cancel_url||'').startsWith('https://queue.fal.run/')?q.cancel_url:null,id);return view(job());
 }
 function get(auth,id){const j=s.get('SELECT * FROM media WHERE id=? AND owner=?',id,auth.owner);assert(j&&(!auth.card||j.card===auth.card),'Request not found',404);return view(j)}
 const list=auth=>s.all('SELECT * FROM media WHERE owner=? AND (? IS NULL OR card=?) ORDER BY created DESC LIMIT 20',auth.owner,auth.card||null,auth.card||null).map(view);
 async function follow(j){
  const m=MEDIA[j.kind];
  if(Date.now()-j.created>LIMIT){if(j.cancel_url)await p.fal(j.cancel_url,'PUT').catch(()=>{});return fail(j,'This took too long and was stopped. No credits were used.')}
  let st;try{st=await p.fal(j.status_url)}catch{return}
  if(st.status!=='COMPLETED')return;
  const refused='The provider could not make this. No credits were used. Try a different prompt.';
  if(st.error)return fail(j,refused);
  const again=why=>{const n=j.tries+1;s.run('UPDATE media SET tries=? WHERE id=?',n,j.id);if(n>=5){console.error(`${j.kind} result lost: ${why}`);fail(j,'The finished file could not be saved. No credits were used. Try again.')}};
  let out;try{out=await p.fal(j.response_url)}catch(e){return e.upstream>=400&&e.upstream<500&&e.upstream!==429?fail(j,refused):again(e.message)}
  const url=m.file(out);if(typeof url!=='string')return fail(j,refused);
  const id=randomUUID(),tmp=path.join(dir,id+'.part');let ext;
  try{fs.mkdirSync(dir,{recursive:true,mode:0o700});await p.falFile(url,tmp,m.bytes);const head=Buffer.alloc(16),f=fs.openSync(tmp);try{fs.readSync(f,head,0,16,0)}finally{fs.closeSync(f)}ext=mediaType(j.kind,head);if(!ext)throw Error('unexpected file type');fs.renameSync(tmp,path.join(dir,id+'.'+ext))}
  catch(e){fs.rmSync(tmp,{force:true});return again(e.message)}
  const reserved=s.get('SELECT reserved FROM requests WHERE id=?',j.request).reserved;
  s.run('INSERT INTO outputs VALUES(?,?,?,?,?,?)',id,j.owner,m.id,j.request,id+'.'+ext,Date.now());s.settle(j.request,reserved,{id,url:'/api/outputs/'+id,costMicros:reserved});s.run('UPDATE media SET state=?,output=? WHERE id=?','done',id,j.id);
 }
 let busy=false;async function tick(){if(busy)return;busy=true;try{await Promise.all(s.all("SELECT * FROM media WHERE state='working' ORDER BY created LIMIT 20").map(j=>follow(j).catch(e=>console.error(`${j.kind} check failed: ${e.message}`))))}finally{busy=false}}
 return {models,create,get,list,tick};
}
