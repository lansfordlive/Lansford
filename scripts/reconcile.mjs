import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {configuration} from '../server/config.mjs';import {store,assert} from '../server/store.mjs';import {chatCost} from '../server/providers.mjs';
const args=process.argv.slice(2),arg=k=>args[args.indexOf(k)+1];
assert(args.includes('--request')&&args.includes('--evidence')&&args.includes('--reviewed-final'),'Usage: node --env-file=.env scripts/reconcile.mjs --request UUID --evidence /absolute/final-provider-evidence.json --reviewed-final');
const c=configuration(),s=store(path.join(c.data,'lansford.sqlite'));try{
 const r=s.get('SELECT * FROM requests WHERE id=?',arg('--request'));assert(r,'Request not found');assert(!['settled','failed'].includes(r.state),'Request is already finalized');
 const file=arg('--evidence');assert(path.isAbsolute(file),'Evidence path must be absolute');const bytes=fs.readFileSync(file);assert(bytes.length<10000000,'Evidence file too large');const evidence=JSON.parse(bytes);assert(evidence.requestId===r.id&&typeof evidence.providerReference==='string'&&evidence.providerReference.length>0,'Evidence must identify the exact request and provider reference');assert(evidence.final===true,'Provider outcome must be reviewed as final');
 let cost;
 if(r.kind==='gpu'){const g=s.get('SELECT * FROM gpu WHERE request=?',r.id);assert(g&&((g.state==='invoice_pending'&&g.providerid)||(!g.providerid&&evidence.outcome==='not_charged'&&evidence.source===g.label)),'Confirm instance destruction, or verify an unresolved label never created an instance, before settling GPU credits');}
 if(evidence.outcome==='not_charged'){assert(evidence.reason&&typeof evidence.reason==='string','Include the verified no-charge reason');cost=0}
 else if(r.kind==='gpu'){
  const g=s.get('SELECT * FROM gpu WHERE request=?',r.id);assert(g&&g.state==='invoice_pending'&&g.providerid,'Terminate and confirm the GPU before charge settlement');assert(evidence.source===`instance-${g.providerid}`,'Wrong provider instance');assert(Number.isSafeInteger(evidence.totalChargeMicros)&&evidence.totalChargeMicros>=0,'Provide final total charges in integer micros');cost=Math.min(evidence.totalChargeMicros,r.reserved);
 }else if(r.kind==='chat'){
  const model=JSON.parse(r.metadata||'{}').model;assert(model,'Original model rate snapshot missing');cost=chatCost(model,evidence.usage);
 }else if(r.kind==='image'){assert(evidence.outcome==='delivered'&&evidence.outputId,'Verify saved output or restore it before charging');assert(s.get('SELECT id FROM outputs WHERE id=? AND request=?',evidence.outputId,r.id),'Verified saved output not found');cost=r.reserved}
 assert(Number.isSafeInteger(cost)&&cost>=0&&cost<=r.reserved,'Settlement cannot exceed the user reservation');
 const digest=createHash('sha256').update(bytes).digest('hex'),dir=path.join(c.data,'reconciliation');fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.writeFileSync(path.join(dir,r.id+'-'+digest+'.json'),bytes,{mode:0o600});
 s.settle(r.id,cost,{reconciled:true,requestId:r.id,costMicros:cost,evidenceSha256:digest},{digest,ref:evidence.providerReference});
 console.log(JSON.stringify({requestId:r.id,costMicros:cost,releasedMicros:r.reserved-cost,evidenceSha256:digest}));
}finally{s.close()}
