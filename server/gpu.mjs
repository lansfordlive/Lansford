import {randomUUID} from 'node:crypto';import {assert,hash} from './store.mjs';
export function gpuService(c,s,p){
 const clean=o=>({id:o.id,model:o.gpu_name||'GPU',memoryGB:Number(o.gpu_ram)/1024,count:o.num_gpus,hourlyUSD:o.dph_base??o.dph_total,storageUSDPerGBMonth:o.storage_cost??null,networkOutUSDPerTB:o.inet_up_cost??null,reliability:o.reliability2??o.reliability??null,location:o.geolocation??null});
 // Vast.ai returns a different selection on every search, so an offer someone just saw is remembered. The provider still decides at rent time.
 const seen=new Map(),REMEMBER=600000;
 async function offers(){assert(c.vastKey,'GPU provider is not connected',503);const data=await p.vast('/bundles','POST',{limit:30,type:'on-demand',verified:{eq:true},rentable:{eq:true},rented:{eq:false},num_gpus:{eq:1},...(c.vastImage?.includes('vastai/base-image@')?{cuda_max_good:{gte:12.9}}:{}),order:[['dph_total','asc']]});assert(Array.isArray(data.offers),'Provider returned no offer list',502);const list=data.offers.filter(o=>Number.isFinite(o.dph_total)&&o.dph_total>0).map(clean),at=Date.now();for(const [k,x]of seen)if(at-x.at>REMEMBER)seen.delete(k);for(const o of list){seen.delete(o.id);seen.set(o.id,{at,offer:o})}while(seen.size>2000)seen.delete(seen.keys().next().value);return list}
 /** Documented answers that mean nothing was created: bad request, refused, no such offer, offer gone, too many requests. */
 const declined=e=>[400,401,403,404,410,429].includes(e?.upstream);
 const quotes=new Map();
 async function quote(auth,offerId,budget,hours,ssh){assert((c.computeAccepted||c.testers?.includes(auth.owner))&&c.vastKey&&c.vastImage.includes('@sha256:'),'GPU rentals are not activated',503);assert(Number.isSafeInteger(budget)&&budget>=100000&&budget<=c.maxGpu,'Invalid GPU budget');assert(typeof hours==='number'&&Number.isFinite(hours)&&hours>=0.1&&hours<=c.maxHours,'Invalid session duration');assert(typeof ssh==='string'&&ssh.length<2000&&/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256) [A-Za-z0-9+/=]+(?: [^\r\n]*)?$/.test(ssh),'Provide an SSH public key');const known=seen.get(offerId),offer=known&&Date.now()-known.at<=REMEMBER?known.offer:(await offers()).find(o=>o.id===offerId);assert(offer,'That GPU is no longer listed. Choose another one.',409);const rate=Math.ceil(offer.hourlyUSD*1000000+c.disk*Number(offer.storageUSDPerGBMonth||0)*1000000/720);assert(Math.ceil(rate*hours)<=budget,'Budget is below quoted compute and storage cost');for(const [k,q]of quotes)if(q.expires<Date.now())quotes.delete(k);assert(quotes.size<1000,'Quote capacity reached',429);const id=randomUUID();const data={id,offer,budget,hours,rate,ssh,expires:Date.now()+45000,owner:auth.owner,card:auth.card||null,disk:c.disk,policy:'Budget is a maximum internal charge. Compute/storage are estimated; network traffic is added from provider billing, and you never pay more than the budget.'};quotes.set(id,data);return data}
 const publicSession=g=>({id:g.id,providerid:g.providerid,state:g.state,budget:g.budget,deadline:g.deadline});
 async function rent(auth,id,idem){
  const previous=s.get('SELECT * FROM requests WHERE owner=? AND idem=?',auth.owner,idem);if(previous){const old=s.get('SELECT * FROM gpu WHERE request=?',previous.id);assert(old&&old.card===(auth.card||null)&&JSON.parse(old.quote).id===id,'Idempotency key already used',409);return publicSession(old)}
  const q=quotes.get(id);assert(q&&q.owner===auth.owner&&q.card===(auth.card||null)&&q.expires>Date.now(),'Quote expired; request a new quote',409);
  const r=s.reserve({owner:auth.owner,card:auth.card,idem,fingerprint:hash(JSON.stringify(q)),kind:'gpu',amount:q.budget});
  quotes.delete(id);
  const sid=randomUUID(),label='lansford-'+sid,deadline=Date.now()+q.hours*3600000;s.run('INSERT INTO gpu(id,owner,card,request,label,state,rate,budget,created,deadline,quote) VALUES(?,?,?,?,?,?,?,?,?,?,?)',sid,auth.owner,auth.card||null,r.id,label,'provisioning',q.rate,q.budget,Date.now(),deadline,JSON.stringify(q));
  try{const out=await p.vast('/asks/'+q.offer.id,'PUT',{client_id:'me',image:c.vastImage,disk:c.disk,runtype:'ssh',label,cancel_unavail:true});assert(out.success&&Number.isSafeInteger(out.new_contract),'Provider did not confirm instance creation',502);s.run('UPDATE gpu SET providerid=?,state=? WHERE id=?',out.new_contract,'key_pending',sid);quotes.delete(id);await attach(s.get('SELECT * FROM gpu WHERE id=?',sid));return publicSession(s.get('SELECT * FROM gpu WHERE id=?',sid))}catch(e){
   if(declined(e)&&!s.get('SELECT providerid FROM gpu WHERE id=?',sid).providerid){seen.delete(q.offer.id);const taken=[404,410].includes(e.upstream),message=taken?'Someone else just took that GPU. No credits were used. Choose another one.':'The GPU provider did not accept this request. No credits were used. Try another GPU.';if(!taken)console.error(`GPU request declined by the provider: HTTP ${e.upstream}`);s.settle(r.id,0,{error:message});s.run('UPDATE gpu SET state=?,last_error=? WHERE id=?','settled',message,sid);assert(false,message,409)}
   s.run('UPDATE gpu SET state=?,last_error=? WHERE id=?','reconciling','Creation/access outcome unknown; never recreate automatically',sid);throw e}
 }
 async function attach(g){const q=JSON.parse(g.quote);const result=await p.vast('/instances/'+g.providerid+'/ssh','POST',{ssh_key:q.ssh});assert(result.success,'SSH attachment was not confirmed',502);s.run('UPDATE gpu SET state=?,ssh=?,last_error=NULL WHERE id=?','starting','attached',g.id)}
 // A 404 on delete counts as destroyed only when the provider's own list also has no such instance.
 async function missing(g){const r=await p.vast('/v1/instances?limit=25&select_filters='+encodeURIComponent(JSON.stringify({id:{eq:g.providerid}})));return Array.isArray(r.instances)&&!r.instances.some(x=>x.id===g.providerid||x.label===g.label)}
 async function terminate(g){assert(g.providerid,'Instance ID unresolved; operator must reconcile by label',409);if(['invoice_pending','settled'].includes(g.state))return publicSession(g);s.run('UPDATE gpu SET state=? WHERE id=?','terminating',g.id);try{let gone=false;try{const r=await p.vast('/instances/'+g.providerid,'DELETE');assert(r.success===true,'Provider termination not confirmed',502)}catch(e){if(e.upstream!==404||!await missing(g))throw e;gone=true}s.run('UPDATE gpu SET state=?,last_error=? WHERE id=?','invoice_pending',gone?'The provider no longer lists this instance. Final charges are being reviewed.':null,g.id);return {id:g.id,state:'invoice_pending'}}catch(e){s.run('UPDATE gpu SET last_error=? WHERE id=?','Termination will be retried; reservation remains held',g.id);throw e}}
 // Final billing. Vast.ai lists charges per instance but does not say when a list is final, so a total is accepted only when the session
 // ended at least three hours ago and two readings an hour apart agree. Anything else stays on hold for the operator.
 const HOUR=3600000;let billedAt=0;
 async function charges(g){let total=0,found=0,after;const day={gte:Math.floor(g.created/86400000)*86400,lte:Math.floor(Date.now()/1000)+86400};
  for(let page=0;page<20;page++){const q=new URLSearchParams({select_filters:JSON.stringify({day,type:{in:['instance']}}),limit:'500',...(after?{after_token:after}:{})}),r=await p.vast('/charges?'+q);assert(r?.success!==false&&Array.isArray(r?.results),'Invalid provider charge list',502);for(const x of r.results)if(x.source==='instance-'+g.providerid){assert(Number.isFinite(x.amount)&&x.amount>=0,'Invalid provider charge',502);total+=x.amount;found++}after=r.next_token;if(!after)return {total:Math.ceil(Math.round(total*1e9)/1000),found}}
  throw Error('Too many charge pages')}
 async function bill(now=Date.now()){
  if(!c.vastKey||now-billedAt<600000)return;billedAt=now;
  for(const g of s.all("SELECT * FROM gpu WHERE state='invoice_pending' AND providerid IS NOT NULL")){
   let d={};try{d=JSON.parse(g.details||'{}')}catch{}const save=()=>s.run('UPDATE gpu SET details=? WHERE id=?',JSON.stringify(d),g.id);
   if(!d.ended){d.ended=now;save()}if(now-d.ended<3*HOUR)continue;
   let x;try{x=await charges(g)}catch{continue}if(!x.found)continue;
   if(d.billed?.total!==x.total){d.billed={total:x.total,at:now};save();continue}if(now-d.billed.at<HOUR)continue;
   const r=s.get('SELECT * FROM requests WHERE id=?',g.request),cost=Math.min(x.total,r.reserved),evidence={source:'instance-'+g.providerid,providerTotalMicros:x.total,readings:[d.billed.at,now],ended:d.ended};
   s.settle(r.id,cost,{...evidence,costMicros:cost},{digest:hash(JSON.stringify(evidence)),ref:evidence.source});if(x.total>cost)console.log(`GPU ${g.id}: provider charged ${x.total}, the user paid the reserved ${cost}.`);
  }}
 let busy=false;
 async function tick(){if(busy||!c.vastKey)return;busy=true;try{
  try{await bill()}catch(e){console.error('GPU billing check failed: '+e.message)}
  const active=s.all("SELECT * FROM gpu WHERE state IN ('provisioning','reconciling','key_pending','starting','running','terminating')");if(!active.length)return;
  for(let g of active){
   const card=g.card?s.get('SELECT paused,revoked FROM cards WHERE id=?',g.card):null;
   // A listing outage must not block a direct destruction attempt for a known instance.
   if(g.providerid&&(g.deadline<=Date.now()||g.state==='terminating'||card?.paused||card?.revoked)){try{await terminate(g)}catch{};continue}
   // Query by exact ID or unique label rather than relying on an unpaginated account list.
   const filters=g.providerid?{id:{eq:g.providerid}}:{label:{eq:g.label}};let match;try{const r=await p.vast('/v1/instances?limit=25&select_filters='+encodeURIComponent(JSON.stringify(filters)));assert(Array.isArray(r.instances),'Invalid provider instance list',502);match=r.instances.find(x=>x.id===g.providerid||x.label===g.label)}catch{continue}
   if(!g.providerid&&match){s.run('UPDATE gpu SET providerid=?,state=? WHERE id=?',match.id,'key_pending',g.id);g={...g,providerid:match.id,state:'key_pending'}}
   if(g.providerid&&(g.deadline<=Date.now()||g.state==='terminating'||card?.paused||card?.revoked||['exited','offline','unknown'].includes(match?.actual_status))){try{await terminate(g)}catch{};continue}
   if(g.providerid&&!g.ssh){try{await attach(g);g={...g,ssh:'attached'}}catch{s.run('UPDATE gpu SET last_error=? WHERE id=?','SSH attachment pending; operator should inspect provider access',g.id);continue}}
   if(match){const details={status:match.actual_status||match.cur_state,sshHost:match.ssh_host,sshPort:match.ssh_port};s.run('UPDATE gpu SET state=?,details=? WHERE id=?',details.status==='running'?'running':'starting',JSON.stringify(details),g.id)}
  }
 }catch{}finally{busy=false}}
 return {offers,quote,rent,terminate,tick,bill};
}
