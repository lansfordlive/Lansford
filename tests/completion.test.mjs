import test from 'node:test';import a from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import ganache from 'ganache';import {BrowserProvider,ContractFactory,Contract,Interface} from 'ethers';
import {compile} from '../scripts/compile.mjs';import {vaultDirectory,decodeMarketCap} from '../server/vaults.mjs';import {factsOf,unmatchedNumbers} from '../server/explain.mjs';import {clientAddress} from '../server/http.mjs';import {application,chatPayload,currentLabel} from '../server/index.mjs';import {configuration} from '../server/config.mjs';import {store} from '../server/store.mjs';import {gpuService} from '../server/gpu.mjs';import {chainAdapter,paymentABI} from '../server/chain.mjs';import {renderShell} from '../server/pages.mjs';import {v2Vault,morphoFixture,capData} from './helpers.mjs';
const reverts=async fn=>a.rejects(async()=>{const tx=await fn();await tx.wait()});
const quiet={readiness:async()=>({ok:false,reason:'Not configured'}),position:async()=>null};
async function serve(c={},deps={}){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lansford-c-')),config={...configuration({}),data:dir,...c},app=application(config,{chain:quiet,vaults:()=>vaultDirectory(config,morphoFixture),...deps});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
 const as=(session,u,b,method,extra={})=>fetch(base+u,{method:method||(b?'POST':'GET'),headers:{Origin:config.site,Cookie:'lf_session='+session.token,'X-CSRF-Token':session.csrf,'Content-Type':'application/json',...extra},...(b?{body:JSON.stringify(b)}:{})});
 return {app,base,as,close:async()=>{await new Promise(r=>{app.server.close(r);app.server.closeAllConnections()});app.close();fs.rmSync(dir,{recursive:true,force:true})}}}

test('Vault V2 behavior: yield converts, illiquidity reverts, shares exit in kind, stray tokens are recoverable',async()=>{
 const g=ganache.provider({logging:{quiet:true},wallet:{totalAccounts:4},chain:{chainId:4663,hardfork:'shanghai'}}),p=new BrowserProvider(g),me=await p.getSigner(0),treasury=await p.getSigner(1),other=await p.getSigner(2),addr=await me.getAddress();
 const out=compile({'Mock.sol':{content:v2Vault}}),deploy=async(f,n,args=[])=>{const c=out[f][n],x=await new ContractFactory(c.abi,c.evm.bytecode.object,me).deploy(...args);await x.waitForDeployment();return x},ok=async tx=>(await tx).wait();
 try{
  const token=await deploy('Mock.sol','Asset'),reward=await deploy('Mock.sol','Asset'),vault=await deploy('Mock.sol','VaultV2Like',[token.target]),f=await deploy('Lansford.sol','LansfordFactory',[token.target,vault.target,await treasury.getAddress()]);
  await ok(f.createAccount());const acc=new Contract(await f.accounts(addr),out['Lansford.sol'].LansfordAccount.abi,me);
  await ok(token.mint(addr,100000000n));await ok(token.approve(acc.target,100000000n));await ok(acc.deposit(100000000n,1n));await ok(token.mint(vault.target,20000000n));
  a.equal(await vault.maxWithdraw(acc.target),0n);
  await ok(acc.harvest(5000000n));a.equal(await token.balanceOf(await treasury.getAddress()),5000000n);
  let pos=await acc.position();a.equal(pos.basis,100000000n);a.ok(pos.yieldAssets>=14999990n&&pos.yieldAssets<=15000000n);
  await reverts(()=>acc.harvest(pos.yieldAssets+1000n,{gasLimit:900000n}));a.ok((await acc.position()).assets>=100000000n);
  await ok(vault.lend(await other.getAddress(),114000000n));await reverts(()=>acc.harvest(2000000n,{gasLimit:900000n}));a.equal((await acc.position()).basis,100000000n);
  const half=pos.shares/2n;await reverts(()=>acc.connect(other).withdrawShares(half));await ok(acc.withdrawShares(half));a.equal(await vault.balanceOf(addr),half);a.ok((await acc.position()).basis<=50000001n);
  await ok(reward.mint(acc.target,7n));await reverts(()=>acc.connect(other).sweep(reward.target,7n));await ok(acc.sweep(reward.target,7n));a.equal(await reward.balanceOf(addr),7n);await reverts(()=>acc.sweep(vault.target,1n));
 }finally{p.destroy();await g.disconnect()}
});

test('vault facts are decoded from the source and missing fees are not shown as zero',async()=>{
 a.deepEqual(decodeMarketCap(capData('0x'+'11'.repeat(20),'915000000000000000')),{collateral:'0x'+'11'.repeat(20),lltv:.915});a.equal(decodeMarketCap('0x'),null);
 const r=await vaultDirectory({chainId:4663,token:'',upstream:''},morphoFixture);a.equal(r.items.length,3);
 const galaxy=r.items.find(x=>x.name.startsWith('Galaxy')),mev=r.items.find(x=>x.name.startsWith('MEV'));
 a.ok(Math.abs(galaxy.managementFee-.0005)<1e-8);a.equal(galaxy.performanceFee,null);a.ok(galaxy.liquidityRatio<.002);a.ok(galaxy.signals.some(s=>s.level==='caution'&&/0\.2% of assets/.test(s.text)));
 a.equal(Math.round(mev.tvl),41649);a.equal(mev.governance.feesChangeInstantly,true);a.equal(galaxy.governance.feesChangeInstantly,false);a.equal(mev.markets[0].collateralSymbol,'COLL-A');
 const broken=await vaultDirectory({chainId:4663,token:'',upstream:''},async u=>{if(/vaults-v2\?/.test(u))return morphoFixture(u);throw Error('down')});a.equal(broken.items.length,3);a.equal(broken.items[0].liquidityRatio,null);
});

test('AI explanation: closed by default, capped per wallet and day, cached, free for the user, advice refused',async()=>{
 const model={id:'m',name:'Test only',inputMicrosPerMillion:500000,outputMicrosPerMillion:2000000,maxOutputTokens:512,minimumChargeMicros:10};let calls=0,text='The yield is interest paid by borrowers. MEV averaged 4.62% and Galaxy 1.3%. A figure of 77.7% is not in the data. '+'You decide and sign. '.repeat(4);
 const providers={infer:async(_,b)=>{calls++;a.match(b.messages[0].content,/do not recommend/);return {choices:[{message:{content:text}}],usage:{prompt_tokens:900,completion_tokens:200}}}};
 const models={chat:[model],images:[]},closed=await serve({inferKey:'t'},{models,providers});
 try{const s=closed.app.store.session('alice');a.equal((await closed.as(s,'/api/vaults/explain',{addresses:['0x1']})).status,503)}finally{await closed.close()}
 const x=await serve({inferKey:'t',explainAccepted:true,explainPerWallet:2,explainBudget:20000},{models,providers});
 try{
  const list=(await(await fetch(x.base+'/api/vaults')).json()).items.map(v=>v.address),alice=x.app.store.session('alice'),bob=x.app.store.session('bob'),ask=(s,addresses)=>x.as(s,'/api/vaults/explain',{addresses});
  a.equal((await fetch(x.base+'/api/vaults/explain',{method:'POST',headers:{Origin:'http://localhost:3194','Content-Type':'application/json'},body:'{}'})).status,401);
  let r=await(await ask(alice,[list[0],list[2]])).json();a.deepEqual(r.unmatched,['77.7']);a.equal(r.cached,false);
  r=await(await ask(bob,[list[2],list[0]])).json();a.equal(r.cached,true);a.equal(calls,1);a.equal(x.app.store.account('alice').balance,0);
  a.equal((await ask(alice,['0x'+'9'.repeat(40)])).status,404);a.equal((await ask(alice,list.concat('0x1'))).status,400);
  text='I recommend this vault because it is great. '.repeat(5);a.equal((await ask(alice,[list[1]])).status,502);a.equal((await ask(alice,[list[0]])).status,429);
  x.app.store.run('UPDATE explanations SET cost=19999');a.equal((await ask(bob,[list[0]])).status,429);a.equal(calls,2);
 }finally{await x.close()}
 a.deepEqual(unmatchedNumbers('13% and 13.2%',[{p:{aPercent:13.2}}]),[]);a.equal(factsOf([{name:'<b>x</b>{ignore}',markets:[],governance:null}])[0].name,'bxbignore');
});

test('rate limits follow the visitor behind a local proxy and cannot be spoofed from outside',async()=>{
 const req=(peer,xff)=>({socket:{remoteAddress:peer},headers:{'x-forwarded-for':xff}});
 a.equal(clientAddress(req('127.0.0.1','6.6.6.6, 9.9.9.9')),'9.9.9.9');a.equal(clientAddress(req('::ffff:127.0.0.1','9.9.9.9')),'9.9.9.9');a.equal(clientAddress(req('8.8.8.8','1.1.1.1')),'8.8.8.8');a.equal(clientAddress(req('127.0.0.1')),'127.0.0.1');a.equal(clientAddress(req('127.0.0.1','9.9.9.9'),0),'127.0.0.1');
 a.equal(clientAddress(req('::1','2001:db8:1:2:3::4')),clientAddress(req('::1','2001:db8:1:2:ffff:1:2:3')));
 const x=await serve();try{let blocked=0;for(let i=0;i<220;i++){const r=await fetch(x.base+'/api/build',{headers:{'X-Forwarded-For':'10.0.0.'+i}});await r.text();if(r.status===429)blocked++}a.equal(blocked,0);let same=0;for(let i=0;i<190;i++){const r=await fetch(x.base+'/api/build',{headers:{'X-Forwarded-For':'10.9.9.9'}});await r.text();if(r.status===429)same++}a.equal(same,10)}finally{await x.close()}
});

test('GPU: provider 404 closes the session only when its list confirms the instance is gone',async()=>{
 for(const listed of [false,true]){const s=store(':memory:');try{s.credit({chain:1,tx:'t',logindex:0,owner:'o',amount:5000000,kind:'topup'});const r=s.reserve({owner:'o',idem:'12345678',fingerprint:'f',kind:'gpu',amount:2000000});s.run('INSERT INTO gpu(id,owner,card,request,providerid,label,state,rate,budget,created,deadline,quote) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)','g','o',null,r.id,7,'l','running',1,2000000,1,2,'{}');
  const g=gpuService({vastKey:'x'},s,{vast:async(u,m)=>{if(m==='DELETE'){const e=Error('404');e.upstream=404;throw e}return {instances:listed?[{id:7}]:[]}}});await g.tick();a.equal(s.get('SELECT state FROM gpu').state,listed?'terminating':'invoice_pending');a.equal(s.account('o').balance,3000000)}finally{s.close()}}
});

test('recovery by transaction hash finds the order, checks the owner and credits once',async()=>{
 const owner='0x'+'1'.repeat(40),router='0x'+'2'.repeat(40),tx='0x'+'a'.repeat(64),id='0x'+'b'.repeat(64),iface=new Interface(paymentABI),log={...iface.encodeEventLog(iface.getEvent('CreditsFunded'),[id,owner,owner,1000000n]),index:0,address:router};
 const chain=chainAdapter({rpc:'http://localhost',chainId:4663,decimals:6,paymentRouter:router,settlementAccepted:true,confirmations:2},{getNetwork:async()=>({chainId:4663n}),getTransactionReceipt:async()=>({status:1,hash:tx,logs:[log],confirmations:async()=>5})});
 // New top-ups are off in this deployment. A paid transaction must still be recoverable.
 const x=await serve({paymentRouter:router,settlementAccepted:true},{chain:{...chain,readiness:quiet.readiness}});
 try{const mine=x.app.store.session(owner),bob=x.app.store.session('0x'+'7'.repeat(40));x.app.store.run('INSERT INTO payment_orders VALUES(?,?,?,?,0)',id,owner,1000000,1);
  a.equal((await x.as(mine,'/api/payments/order',{amount:1000000})).status,503);a.equal((await x.as(bob,'/api/funding/claim',{tx})).status,404);
  const r=await(await x.as(mine,'/api/funding/claim',{tx})).json();a.equal(r.duplicate,false);a.equal(r.kind,'topup');a.equal((await(await x.as(mine,'/api/funding/claim',{tx})).json()).duplicate,true);
  const activity=await(await x.as(mine,'/api/activity')).json();a.equal(activity.summary.fromTopup,1000000);a.equal(activity.orders[0].claimed,1)}finally{await x.close()}
});

test('agent total budget holds across days; older databases gain the column without losing cards',()=>{
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'lansford-m-')),'db.sqlite');let s=store(file);s.credit({chain:1,tx:'t',logindex:0,owner:'o',amount:9000000,kind:'yield'});const old=s.createCard('o','old',1000000);s.db.exec('ALTER TABLE cards DROP COLUMN total');s.close();s=store(file);
 try{a.equal(s.get('SELECT total FROM cards WHERE id=?',old.id).total,null);const c=s.createCard('o','capped',1000000,1500000),day=86400000,at=(idem,amount,now)=>s.reserve({owner:'o',card:c.id,idem,fingerprint:'f',kind:'chat',amount,now});
  s.settle(at('a',900000,day).id,900000,{});a.throws(()=>at('b',700000,day*2),/total budget/);s.settle(at('c',600000,day*2).id,600000,{});a.throws(()=>s.createCard('o','bad',100,50));
  const sum=s.summary('o');a.equal(sum.fromYield,9000000);a.equal(sum.spent,1500000);a.equal(sum.agents[0].name,'capped')}finally{s.close();fs.rmSync(path.dirname(file),{recursive:true,force:true})}
});

test('chat parameters are honored or refused; /v1 errors use the OpenAI shape',async()=>{
 const models={chat:[{id:'m',name:'t',inputMicrosPerMillion:1,outputMicrosPerMillion:1,maxOutputTokens:100}],images:[]},b={model:'m',messages:[{role:'user',content:[{type:'text',text:'hi'}]}]};
 a.deepEqual(chatPayload({...b,temperature:0,max_completion_tokens:5,stop:'x'},models).payload,{model:'m',messages:[{role:'user',content:'hi'}],max_tokens:5,stream:false,temperature:0,stop:'x'});
 a.throws(()=>chatPayload({...b,tools:[{}]},models),/Unsupported parameter: tools/);a.throws(()=>chatPayload({...b,stream:true},models),/Streaming/);a.throws(()=>chatPayload({...b,temperature:9},models));
 const x=await serve({inferKey:'t',chatAccepted:true},{models,providers:{infer:async()=>{throw Error('timeout')}}});
 try{x.app.store.credit({chain:1,tx:'t',logindex:0,owner:'o',amount:1000000,kind:'topup'});const card=x.app.store.createCard('o','sdk',1000000),r=await fetch(x.base+'/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+card.key,'Content-Type':'application/json'},body:JSON.stringify(b)});a.equal(r.status,502);a.equal(r.headers.get('x-should-retry'),'false');a.equal(typeof (await r.json()).error.message,'string')}finally{await x.close()}
});

test('status agrees everywhere; pages carry their own metadata; unknown pages are readable',async()=>{
 a.equal(currentLabel({id:'vaults',status:'Live'},{vaults:{ready:false}}),'Unavailable');a.equal(currentLabel({id:'chat',status:'Planned'},{chat:{ready:true}}),'Planned');
 const x=await serve();try{await(await fetch(x.base+'/api/vaults')).text();const status=await(await fetch(x.base+'/api/status')).json(),llms=await(await fetch(x.base+'/llms.txt')).text();for(const f of status.features)a.ok(llms.includes(`${f.name}: ${f.current}.`),f.name);a.equal(status.features.find(f=>f.id==='vaults').current,'Live');
  const html=async(u,accept='text/html')=>{const r=await fetch(x.base+u,{headers:{Accept:accept}});return [r.status,await r.text()]};
  let [code,body]=await html('/vaults');a.equal(code,200);a.match(body,/<title>Vaults — Lansford<\/title>/);a.match(body,/og:image/);[code,body]=await html('/nope"><x');a.equal(code,404);a.match(body,/id="root"/);a.ok(!body.includes('"><x'));a.equal((await html('/api/nope'))[0],401);a.equal((await html('/index.html'))[1].includes('og:title'),true)}finally{await x.close()}
 a.equal((renderShell('<title>x</title>','https://a.b','/').match(/<title>/g)||[]).length,1);
});
