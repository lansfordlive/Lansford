import test from 'node:test';import a from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import ganache from 'ganache';import {BrowserProvider,ContractFactory,Wallet as EthWallet} from 'ethers';import solc from 'solc';
import {trial,missing,setFlags,record} from '../scripts/activate.mjs';import {plan,preflight,deploy as release,newWallet} from '../scripts/deploy.mjs';import {compile,standardInput} from '../scripts/compile.mjs';import {vaultDirectory} from '../server/vaults.mjs';import {configuration} from '../server/config.mjs';import {application,currentLabel} from '../server/index.mjs';import {store,AppError} from '../server/store.mjs';import {morphoFixture,v2Vault} from './helpers.mjs';
const models={chat:[{id:'m',name:'M',inputMicrosPerMillion:500000,outputMicrosPerMillion:2000000,maxOutputTokens:512,minimumChargeMicros:10}],images:[{id:'i',name:'I',priceMicros:30000}]},c={...configuration({}),inferKey:'t'},jpg=Buffer.from([255,216,255,224,1,2,3]);
const words='Borrowers pay interest against the listed collateral and that interest is the source of the rate. '.repeat(3)+'The decision and the wallet signature are yours.';
const infer=async p=>p==='/images/generations'?{data:[{b64_json:jpg.toString('base64')}],usage:{cost:.02}}:{choices:[{message:{content:words}}],usage:{prompt_tokens:40,completion_tokens:20,cost:.00001}};
const vaults=()=>vaultDirectory(c,morphoFixture);
const upstream=status=>async()=>{const e=new AppError('Upstream',502);e.upstream=status;throw e};

test('activation trials run every feature through the real app and stop on failures',async()=>{
 for(const f of ['explain','chat','agents','images']){const r=await trial(f,c,models,{providers:{infer},vaults});a.equal(r.ok,true,f+': '+r.error);a.ok(r.providerCost>0);a.ok(r.charged>0)}
 a.equal((await trial('images',c,models,{providers:{infer},vaults})).ext,'jpeg');
 const bad=await trial('chat',c,models,{providers:{infer:upstream(402)},vaults});a.equal(bad.ok,false);a.match(bad.error,/No credits were used/);
 const invented=await trial('explain',c,models,{providers:{infer:async()=>({choices:[{message:{content:words+' It pays 87.3%.'}}],usage:{prompt_tokens:1,completion_tokens:1}})},vaults});a.equal(invented.ok,false);a.match(invented.error,/87\.3/);
 const dear=await trial('images',c,models,{providers:{infer:async()=>({data:[{b64_json:jpg.toString('base64')}],usage:{cost:.5}})},vaults});a.equal(dear.ok,false);a.match(dear.error,/Provider cost/);
});

test('flags change one line at a time and refuse duplicates; missing settings are named',()=>{
 const f=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'lf-env-')),'.env');fs.writeFileSync(f,'KEY=secret\nCHAT_ACCEPTED=false\n# CHAT_ACCEPTED=note',{mode:0o600});
 setFlags(f,['CHAT_ACCEPTED','IMAGES_ACCEPTED'],'true');a.equal(fs.readFileSync(f,'utf8'),'KEY=secret\nCHAT_ACCEPTED=true\n# CHAT_ACCEPTED=note\nIMAGES_ACCEPTED=true\n');a.equal(fs.statSync(f).mode&0o777,0o600);
 fs.appendFileSync(f,'CHAT_ACCEPTED=false\n');const before=fs.readFileSync(f,'utf8');a.throws(()=>setFlags(f,['CHAT_ACCEPTED'],'true'),/appears 2 times/);a.equal(fs.readFileSync(f,'utf8'),before);
 const need=missing(configuration({}),{chat:[],images:[]});a.ok(need.payments.some(x=>x.startsWith('PAYMENT_ROUTER')));a.deepEqual(missing(c,models).chat,[]);
});

test('command line: opening is refused without a passed test, and on-chain features need real records',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lf-cli-')),env=path.join(dir,'.env'),mf=path.join(dir,'models.json');fs.writeFileSync(mf,JSON.stringify(models));
 const x='0x'+'1'.repeat(40);fs.writeFileSync(env,`DATA_DIR=${dir}\nMODELS_FILE=${mf}\nINFERHUB_API_KEY=private-value\nCHAT_ACCEPTED=false\nSETTLEMENT_TOKEN=${x}\nTREASURY_ADDRESS=${x}\nPAYMENT_ROUTER_ADDRESS=${x}\n`);
 const run=(...z)=>{const r=spawnSync(process.execPath,['scripts/activate.mjs',...z,'--env',env],{encoding:'utf8',env:{PATH:process.env.PATH}});return {code:r.status,text:r.stdout+r.stderr}};
 const st=run('status');a.equal(st.code,0,st.text);a.match(st.text,/chat +READY TO TEST/);a.doesNotMatch(st.text,/private-value/);
 a.match(run('open','chat').text,/Run "test chat" first/);
 fs.writeFileSync(path.join(dir,'acceptance.json'),JSON.stringify({chat:{ok:true,setup:JSON.stringify(models.chat[0])}}));a.equal(run('open','chat').code,0);a.match(fs.readFileSync(env,'utf8'),/^CHAT_ACCEPTED=true$/m);a.match(run('status').text,/chat +OPEN/);
 a.equal(run('close','chat').code,0);a.match(fs.readFileSync(env,'utf8'),/^CHAT_ACCEPTED=false$/m);
 const s=store(path.join(dir,'lansford.sqlite'));a.equal(record('payments',s.db),false);a.match(run('open','payments').text,/No completed real payments test/);
 s.credit({chain:4663,tx:'0x1',logindex:0,owner:x,amount:5,kind:'topup'});s.close();a.equal(run('open','payments').code,0);a.match(fs.readFileSync(env,'utf8'),/^SETTLEMENT_ACCEPTED=true$/m);
});

test('private test wallets see configured features first; a refused request returns credits at once',async()=>{
 const mine='0x'+'a'.repeat(40),other='0x'+'b'.repeat(40),dir=fs.mkdtempSync(path.join(os.tmpdir(),'lf-t-')),conf={...c,data:dir,testers:[mine]};let status=429;
 const app=application(conf,{models,vaults,chain:{readiness:async()=>({ok:true}),position:async()=>null},providers:{infer:(...z)=>upstream(status)(...z)}}),s=app.store;await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
 const as=(ses,u,b,key='request-one')=>fetch(base+u,{method:b?'POST':'GET',headers:{Origin:conf.site,'Content-Type':'application/json',Cookie:'lf_session='+ses.token,'X-CSRF-Token':ses.csrf,'Idempotency-Key':key},...(b?{body:JSON.stringify(b)}:{})});
 try{
  const m=s.session(mine),o=s.session(other);for(const x of [mine,other])s.credit({chain:1,tx:x,logindex:0,owner:x,amount:1000000,kind:'topup'});
  a.deepEqual((({ready,testing})=>({ready,testing}))((await (await as(m,'/api/readiness')).json()).chat),{ready:true,testing:true});a.equal((await (await as(o,'/api/readiness')).json()).chat.ready,false);a.equal((await (await fetch(base+'/api/status')).json()).features.find(f=>f.id==='chat').current,'Planned');
  const ask={model:'m',messages:[{role:'user',content:'hi'}]};a.equal((await as(o,'/api/chat',ask)).status,503);a.equal((await as(o,'/api/cards',{name:'x',ceiling:5})).status,503);a.equal((await as(m,'/api/cards',{name:'x',ceiling:5})).status,201);
  let r=await as(m,'/api/chat',ask);a.equal(r.status,503);a.match((await r.json()).error,/No credits were used/);a.equal(s.account(mine).balance,1000000);
  r=await as(m,'/api/chat',ask);a.equal(r.status,503);a.match((await r.json()).error,/No credits/);
  status=500;r=await as(m,'/api/chat',ask,'request-two');a.equal(r.status,502);a.ok(s.account(mine).balance<1000000);
 }finally{await new Promise(r=>{app.server.close(r);app.server.closeAllConnections()});app.close()}
 a.equal(currentLabel({id:'x',status:'Planned',built:true},{x:{ready:true}}),'Beta');a.equal(currentLabel({id:'x',status:'Planned',built:true},{x:{ready:false}}),'Planned');
});

test('deployment dry run checks token, vault and simulated creation without sending anything',async()=>{
 const g=ganache.provider({logging:{quiet:true},chain:{chainId:4663,hardfork:'shanghai'}}),p=new BrowserProvider(g),me=await p.getSigner(0),addr=(await me.getAddress()).toLowerCase(),out=compile({'Mock.sol':{content:v2Vault}}),deploy=async(n,z=[])=>{const k=out['Mock.sol'][n],x=await new ContractFactory(k.abi,k.evm.bytecode.object,me).deploy(...z);await x.waitForDeployment();return x.target.toLowerCase()};
 try{
  const token=await deploy('Asset'),vault=await deploy('VaultV2Like',[token]),conf={chainId:4663,token,treasury:addr,upstream:vault,decimals:6},nonce=await p.getTransactionCount(addr);
  a.throws(()=>plan({...conf,upstream:''}),/--only payments/);a.equal(plan({...conf,upstream:''},'payments').length,1);
  const r=await preflight(conf,p,plan(conf),addr);a.ok(r.lines.some(x=>/LansfordFactory: simulated/.test(x)));a.ok(r.cost>0n);a.equal(await p.getTransactionCount(addr),nonce);
  await a.rejects(preflight({...conf,decimals:18},p,plan(conf),addr),/decimals/);await a.rejects(preflight({...conf,chainId:1},p,plan(conf),addr),/Wrong chain/);
 }finally{p.destroy();await g.disconnect()}
});

test('deployment needs treasury proof, records the contract, updates the env file and never runs twice',async()=>{
 const g=ganache.provider({logging:{quiet:true},wallet:{totalAccounts:3},chain:{chainId:4663,hardfork:'shanghai'},miner:{blockTime:0}}),p=new BrowserProvider(g),me=await p.getSigner(0),treasury=(await (await p.getSigner(1)).getAddress()).toLowerCase(),art=compile({'Mock.sol':{content:v2Vault}})['Mock.sol'].Asset,token=await new ContractFactory(art.abi,art.evm.bytecode.object,me).deploy();await token.waitForDeployment();
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lf-d-')),envFile=path.join(dir,'.env'),key=path.join(dir,'deploy.env');fs.writeFileSync(envFile,'PAYMENT_ROUTER_ADDRESS=\n',{mode:0o600});
 const w=newWallet(key);a.equal(w.created,true);a.equal(newWallet(key).address,w.address);a.equal(fs.statSync(key).mode&0o777,0o600);
 const signer=new EthWallet(fs.readFileSync(key,'utf8').trim().split('=')[1],p),c2={chainId:4663,token:token.target.toLowerCase(),treasury,upstream:'',decimals:6,confirmations:1,data:dir,site:'https://lansford.live'},parts=plan(c2,'payments'),go=(z=c2)=>release({c:z,p,parts,signer,envFile,log(){}});
 try{
  await a.rejects(go(),/sign in at https:\/\/lansford.live with the treasury wallet/);const s=store(path.join(dir,'lansford.sqlite'));s.session(treasury);s.close();
  await a.rejects(go(),/needs at least/);a.equal(await p.getTransactionCount(w.address),0);
  await (await me.sendTransaction({to:w.address,value:10n**17n})).wait();
  // Seen on Robinhood Chain: the quote equals the base fee, which rises 0.03% before the send.
  p.getFeeData=async()=>({gasPrice:BigInt(await p.send('eth_getBlockByNumber',['latest',false]).then(b=>b.baseFeePerGas))*8n/10n});
  await a.rejects(me.sendTransaction({to:treasury,value:1n,type:0,gasPrice:(await p.getFeeData()).gasPrice}),/base fee|baseFee|less than/i);
  const d=await go(),addr=d.LansfordPayments.address;a.equal(d.LansfordPayments.state,'confirmed');a.equal(fs.readFileSync(envFile,'utf8'),`PAYMENT_ROUTER_ADDRESS=${addr}\n`);a.notEqual(await p.getCode(addr),'0x');
  const sent=await p.getTransaction(d.LansfordPayments.tx),block=await p.getBlock(sent.blockNumber);a.ok(sent.gasPrice>=block.baseFeePerGas*15n/10n,'price leaves room for a rising base fee');
  await a.rejects(go({...c2,paymentRouter:addr}),/already set/);a.equal(await p.getTransactionCount(w.address),1);
 }finally{p.destroy();await g.disconnect()}
 const {input,compiler}=standardInput();a.match(compiler,/^v0\.8\.30\+commit\.[0-9a-f]{8}$/);const rebuilt=JSON.parse(solc.compile(JSON.stringify(input)));a.equal(rebuilt.contracts['Lansford.sol'].LansfordPayments.evm.bytecode.object,compile()['Lansford.sol'].LansfordPayments.evm.bytecode.object);
});

test('chain reads are limited to Lansford contracts and explain a refused transaction',async()=>{
 const {chainAdapter,erc20ABI}=await import('../server/chain.mjs'),{Interface}=await import('ethers');
 const g=ganache.provider({logging:{quiet:true},chain:{chainId:4663,hardfork:'shanghai'}}),p=new BrowserProvider(g),me=await p.getSigner(0),owner=(await me.getAddress()).toLowerCase(),out=compile({'Mock.sol':{content:v2Vault}}),k=out['Mock.sol'].Asset,x=await new ContractFactory(k.abi,k.evm.bytecode.object,me).deploy();
 try{
  await x.waitForDeployment();const token=x.target.toLowerCase(),chain=chainAdapter({chainId:4663,token,decimals:6,treasury:owner},p),i=new Interface([...erc20ABI,'function transfer(address,uint256) returns(bool)']);
  const read=await chain.inspect(owner,{kind:'call',to:token,data:i.encodeFunctionData('allowance',[owner,'0x'+'1'.repeat(40)])});a.equal(BigInt(read.result),0n);
  a.ok(BigInt((await chain.inspect(owner,{kind:'gas',to:token,data:i.encodeFunctionData('approve',['0x'+'1'.repeat(40),5])})).result)>0n);
  await a.rejects(chain.inspect(owner,{kind:'gas',to:token,data:i.encodeFunctionData('transfer',['0x'+'1'.repeat(40),5])}),e=>e.status===409);
  await a.rejects(chain.inspect(owner,{kind:'call',to:'0x'+'2'.repeat(40),data:'0x12345678'}),e=>e.status===403);
  await a.rejects(chain.inspect(owner,{kind:'eth_sendRawTransaction',to:token,data:'0x12345678'}),/Unknown/);
  const r=await chain.inspect(owner,{kind:'receipt',tx:x.deploymentTransaction().hash});a.equal(r.status,1);a.ok(r.confirmations>=1);
  a.equal((await chain.inspect(owner,{kind:'receipt',tx:'0x'+'9'.repeat(64)})).status,null);
 }finally{p.destroy();await g.disconnect()}
});

test('an answer past max_tokens is delivered and never costs more than the reservation; held credits can be released',async()=>{
 const mine='0x'+'c'.repeat(40),dir=fs.mkdtempSync(path.join(os.tmpdir(),'lf-over-')),conf={...c,data:dir,testers:[mine]};let reply={choices:[{message:{content:'long answer'}}],usage:{prompt_tokens:148,completion_tokens:900000}};
 const app=application(conf,{models,vaults,chain:{readiness:async()=>({ok:true}),position:async()=>null},providers:{infer:async()=>reply}}),s=app.store;await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const m=s.session(mine),ask=key=>fetch('http://127.0.0.1:'+app.server.address().port+'/api/chat',{method:'POST',headers:{Origin:conf.site,'Content-Type':'application/json',Cookie:'lf_session='+m.token,'X-CSRF-Token':m.csrf,'Idempotency-Key':key},body:JSON.stringify({model:'m',messages:[{role:'user',content:'hi'}]})});
 try{
  s.credit({chain:1,tx:mine,logindex:0,owner:mine,amount:50000000,kind:'topup'});
  let r=await ask('request-long'),d=await r.json();a.equal(r.status,200);a.equal(d.choices[0].message.content,'long answer');const row=s.get('SELECT * FROM requests');a.equal(row.state,'settled');a.equal(row.cost,row.reserved);a.equal(d.lansford.costMicros,row.reserved);a.equal(s.account(mine).balance,50000000-row.reserved);
  const before=s.account(mine).balance;reply={choices:[{message:{content:null}}],usage:{prompt_tokens:1,completion_tokens:1}};r=await ask('request-empty');a.equal(r.status,502);a.match((await r.json()).error,/No credits were used/);a.equal(s.account(mine).balance,before);
  reply={choices:[{message:{content:'x'}}]};r=await ask('request-nousage');a.equal(r.status,409);a.ok(s.account(mine).balance<before);
  const env=path.join(dir,'env');fs.writeFileSync(env,'DATA_DIR='+dir+'\n');const release=()=>spawnSync(process.execPath,['scripts/activate.mjs','release','all','--env',env],{encoding:'utf8',env:{PATH:process.env.PATH}});
  a.match(release().stdout,/Nothing to release/);s.run("UPDATE requests SET created=created-600000");const out=release();a.match(out.stdout,/returned/,out.stderr);a.equal(s.account(mine).balance,before);
 }finally{await new Promise(r=>app.server.close(r));app.close()}
});
