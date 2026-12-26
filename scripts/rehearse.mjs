// Full dress rehearsal of the yield contracts on a private copy of mainnet. Uses the real vault and the real USDG code, but no real funds:
// nothing is signed, nothing is sent to the network and no key is read.
import fs from 'node:fs';import http from 'node:http';import net from 'node:net';import path from 'node:path';import {spawn,spawnSync} from 'node:child_process';import {pathToFileURL} from 'node:url';
import {JsonRpcProvider,Contract,ContractFactory,formatUnits,parseUnits,ZeroAddress} from 'ethers';
import {configuration} from '../server/config.mjs';import {chainAdapter,erc20ABI} from '../server/chain.mjs';import {compile} from './compile.mjs';
const ANVIL='1.7.1';

/** Waits by asking for the receipt itself. The library waits for a next block, and the private copy only makes one per transaction, so it could wait forever. */
export async function mined(p,sent,limit=180000){const {hash}=await sent;for(const end=Date.now()+limit;Date.now()<end;await new Promise(r=>setTimeout(r,150))){const r=await p.getTransactionReceipt(hash);if(r){if(r.status!==1)throw Error('A transaction failed on the private copy');return r}}throw Error('A transaction was not completed on the private copy')}

/** The same steps a person takes, checked one by one. `grow` lets time pass so the vault earns something. */
export async function rehearse({p,c,user,stranger,amount,grow,log=console.log}){
 const steps=[],check=(ok,label)=>{steps.push({ok:Boolean(ok),label});log((ok?'  ok    ':'  FAIL  ')+label);if(!ok)throw Object.assign(Error('Stopped at: '+label),{rehearsal:true})};
 const refused=async(call,label)=>{let no=false;try{await call()}catch{no=true}check(no,label)};
 const art=compile()['Lansford.sol'],u=n=>formatUnits(n,c.decimals),owner=await user.getAddress(),token=new Contract(c.token,erc20ABI,user),vault=new Contract(c.upstream,['function balanceOf(address) view returns(uint256)','function convertToAssets(uint256) view returns(uint256)','function previewRedeem(uint256) view returns(uint256)'],p);
 const done=tx=>mined(p,tx);
 const factory=await new ContractFactory(art.LansfordFactory.abi,art.LansfordFactory.evm.bytecode.object,user).deploy(c.token,c.upstream,c.treasury);await mined(p,factory.deploymentTransaction());check(true,'Factory accepts this vault, token and treasury');
 await done(factory.createAccount());const address=await factory.accounts(owner);check(address!==ZeroAddress,'A personal account contract is created');
 const account=new Contract(address,art.LansfordAccount.abi,user),start=await token.balanceOf(owner);
 await done(token.approve(address,amount));await done(account.deposit(amount,0n));let q=await account.position();
 check(q.shares>0n&&q.basis===amount&&q.assets>=amount-2n,`Deposit of ${u(amount)} is held as vault shares, worth ${u(q.assets)}`);
 check(await token.allowance(address,c.upstream)===0n&&await token.allowance(owner,address)===0n,'No token approval is left behind');
 const other=account.connect(stranger);await refused(()=>other.redeem.staticCall(1n,0n),'A stranger cannot withdraw');await refused(()=>other.harvest.staticCall(1n),'A stranger cannot convert the yield');await refused(()=>other.withdrawShares.staticCall(1n),'A stranger cannot take the shares');
 await grow({vault:c.upstream,token,user});q=await account.position();check(q.yieldAssets>0n,`After time passes the position has earned ${u(q.yieldAssets)}`);
 await refused(()=>account.harvest.staticCall(q.yieldAssets+parseUnits('1',c.decimals)),'Converting more than the yield is refused, so principal is safe from conversion');
 const before=await token.balanceOf(c.treasury),take=q.yieldAssets,receipt=await done(account.harvest(take)),after=await account.position();
 check(await token.balanceOf(c.treasury)-before===take,`Exactly ${u(take)} reaches the treasury`);check(after.basis===amount&&after.assets>=amount-3n,`Principal is untouched: ${u(after.assets)} of ${u(amount)}`);
 for(let i=0;i<=c.confirmations;i++)await p.send('evm_mine',[]);await new Promise(r=>setTimeout(r,600));
 const proof=await chainAdapter({...c,factory:(await factory.getAddress()).toLowerCase(),settlementAccepted:true},p).harvest(receipt.hash,owner.toLowerCase());check(proof.kind==='yield'&&proof.owner===owner.toLowerCase()&&BigInt(proof.amount)===(c.decimals>=6?take/10n**BigInt(c.decimals-6):take*10n**BigInt(6-c.decimals)),'The Lansford server recognizes the conversion and credits the same amount');
 const half=after.shares/2n;await done(account.redeem(half,0n));check((await account.position()).shares===after.shares-half,'A partial withdrawal works');
 const some=(after.shares-half)/2n;await done(account.withdrawShares(some));check(await vault.balanceOf(owner)===some,'Shares can leave without waiting for vault liquidity');
 await done(account.redeem((await account.position()).shares,0n));const end=await account.position();check(end.shares===0n&&end.basis===0n,'A full withdrawal empties the account');
 const back=await token.balanceOf(owner)+await vault.convertToAssets(some);check(back>=start-5n,`Everything came back: ${u(back)} of ${u(start)}`);
 return steps;
}

/** Stands between the private copy and the RPC: keeps the pace gentle, retries a busy RPC, remembers answers and knows what is being waited for. */
export async function mirror(rpc,{tries=8,timeout=15000,parallel=4,pause=400}={}){
 const cache=new Map(),flying=new Map(),queue=[],stats={asked:0,retries:0,last:'',error:'',moved:Date.now()};let busy=0,fail;const failed=new Promise((_,x)=>fail=x);failed.catch(()=>{});
 // The RPC address can hold a key, so it is removed from anything that is printed.
 const clean=t=>String(t).split(rpc).join('[rpc]').replace(/https?:\/\/\S+/g,'[rpc]').slice(0,200);
 const slot=async()=>{if(busy>=parallel)await new Promise(r=>queue.push(r));else busy++},free=()=>{const next=queue.shift();if(next)next();else busy--};
 const ask=async(method,params)=>{
  await slot();const id=++stats.asked;flying.set(id,{method,since:Date.now()});stats.last=method;
  try{for(let i=0;;i++){let why;try{
     const res=await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(timeout)}),text=await res.text();let j;try{j=JSON.parse(text)}catch{}
     const slow=res.status===429||res.status>=500||/rate.?limit|too many|capacity|throttl/i.test(j?.error?.message||'');
     if(j&&!slow){stats.moved=Date.now();if(j.error){stats.error=clean(`${method}: ${j.error.message}`);if(/historical state|missing trie node|state (is )?not available|pruned/i.test(j.error.message||''))fail(Error('The RPC already dropped the block this copy was taken from. '+stats.error))}return j.error?{error:j.error}:{result:j.result}}
     why=`${method}: HTTP ${res.status} ${j?.error?.message||(j?'':'answer is not JSON')}`;
    }catch(e){why=`${method}: ${e.name==='TimeoutError'?`no answer in ${timeout/1000} s`:e.cause?.code||e.message}`}
    stats.error=clean(why);if(i+1>=tries){fail(Error(`The RPC failed ${tries} times. ${stats.error}`));return {error:{code:-32000,message:stats.error}}}
    stats.retries++;await new Promise(r=>setTimeout(r,Math.min(8000,pause*2**i)));
   }}finally{flying.delete(id);free()}};
 const one=async q=>{const k=JSON.stringify([q.method,q.params]),keep=!['eth_blockNumber','eth_gasPrice'].includes(q.method);let a=keep&&cache.get(k);if(!a){a=ask(q.method,q.params||[]);if(keep)cache.set(k,a)}return {jsonrpc:'2.0',id:q.id,...await a}};
 const server=http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',async()=>{try{const j=JSON.parse(b),out=Array.isArray(j)?await Promise.all(j.map(one)):await one(j);r.setHeader('content-type','application/json');r.end(JSON.stringify(out))}catch{r.statusCode=400;r.end()}})});
 await new Promise((r,x)=>{server.once('error',x);server.listen(0,'127.0.0.1',r)});
 return {url:'http://127.0.0.1:'+server.address().port,stats,failed,waiting:()=>[...flying.values()].map(f=>`${f.method} ${Math.round((Date.now()-f.since)/1000)}s`),stop:()=>{server.closeAllConnections();server.close()}};
}
/** Says what is happening while a step is slow, and gives up when nothing has moved for a while. */
export function watch({p,m,log=console.log,every=15000,quiet=120000}){
 const calls=new Map(),send=p.send.bind(p);let n=0,moved=Date.now(),fail;const stuck=new Promise((_,x)=>fail=x);stuck.catch(()=>{});
 // Asking again and again for a receipt that is not there is not progress.
 p.send=async(method,params)=>{const id=++n;calls.set(id,method);try{const a=await send(method,params);if(a!==null&&method!=='eth_blockNumber')moved=Date.now();return a}finally{calls.delete(id)}};
 let seen=Date.now();const t=setInterval(async()=>{const last=Math.max(moved,m.stats.moved),idle=Date.now()-last;if(Date.now()-seen<every)return;seen=Date.now();
  let pool='?';try{const x=await Promise.race([send('txpool_status',[]),new Promise((_,x)=>setTimeout(x,3000))]);pool=Number(x.pending)+Number(x.queued)}catch{pool='copy not answering'}
  const text=`waiting ${Math.round(idle/1000)}s · RPC reads ${m.stats.asked}, retries ${m.stats.retries} · now: ${m.waiting().join(', ')||'no RPC read'} · local calls: ${[...new Set(calls.values())].join(', ')||'none'} · unmined: ${pool}${m.stats.error?' · last RPC error: '+m.stats.error:''}`;
  log('  ...   '+text);if(idle>=quiet)fail(Error(`Nothing moved for ${Math.round(quiet/1000)} seconds. ${text}`))},Math.min(1000,every));
 return {stuck,stop:()=>clearInterval(t)};
}
async function anvil(dir,rpc,chainId){
 const find=()=>{const f=path.join(dir,'node_modules/@foundry-rs',`anvil-${process.platform}-${process.arch==='x64'?'amd64':process.arch}`,'bin/anvil');return fs.existsSync(f)?f:null};
 if(!find()){console.log('Installing the local test chain once (about 45 MB)…');fs.mkdirSync(dir,{recursive:true});const r=spawnSync('npm',['install','--prefix',dir,'--no-audit','--no-fund','@foundry-rs/anvil@'+ANVIL],{encoding:'utf8'});if(r.status!==0||!find())throw Error('The local test chain could not be installed: '+String(r.stderr||r.error||'').slice(-300))}
 const port=await new Promise((r,x)=>{const s=net.createServer();s.once('error',x);s.listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>r(n))})});fs.chmodSync(find(),0o755);
 let out='';const child=spawn(find(),[...(rpc?['--fork-url',rpc,'--retries','2','--timeout','180000','--no-rate-limit','--no-storage-caching']:[]),'--chain-id',String(chainId),'--port',String(port),'--host','127.0.0.1'],{stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);
 const p=new JsonRpcProvider('http://127.0.0.1:'+port,chainId,{staticNetwork:true,polling:true,pollingInterval:200,batchMaxCount:1,cacheTimeout:-1});
 for(let i=0;i<120;i++){if(child.exitCode!==null)break;try{await p.send('eth_blockNumber',[]);return {p,stop:()=>{p.destroy();child.kill()}}}catch{await new Promise(r=>setTimeout(r,500))}}
 p.destroy();child.kill();throw Error('The copy of mainnet did not start: '+out.slice(-400));
}
/** An unlocked account on the private copy. It never exists on mainnet. */
export async function actor(p,address){await p.send('anvil_impersonateAccount',[address]);await p.send('anvil_setBalance',[address,'0xde0b6b3a7640000']);return p.getSigner(address)}

async function main(){
 const args=process.argv.slice(2),i=args.indexOf('--env'),envFile=i>=0?args[i+1]:'/project/lansford/shared/.env';if(fs.existsSync(envFile))process.loadEnvFile(envFile);
 const c=configuration();if(!c.token||!c.treasury)throw Error('Set SETTLEMENT_TOKEN and TREASURY_ADDRESS');if(!c.upstream)throw Error('Choose the vault first: node scripts/activate.mjs vault <address>');
 console.log(`Rehearsing with vault ${c.upstream} on a private copy of mainnet. No real funds move.\n`);
 const m=await mirror(c.rpc);let node,w;
 try{
  node=await Promise.race([anvil(path.join(path.dirname(envFile),'tools'),m.url,c.chainId),m.failed]);const {p}=node;w=watch({p,m});
  const run=async()=>{
  const user=await actor(p,'0x00000000000000000000000000000000001a9001'),stranger=await actor(p,'0x00000000000000000000000000000000001a9002'),name=await new Contract(c.upstream,['function name() view returns(string)'],p).name(),me=await user.getAddress(),token=new Contract(c.token,[...erc20ABI,'function transfer(address,uint256) returns(bool)'],p);
  console.log(`Vault: ${name}`);let amount=parseUnits('100',c.decimals);
  // Give the pretend person tokens on the copy. If the token layout is unusual, borrow what the treasury holds, still only on the copy.
  try{await p.send('anvil_dealERC20',[me,c.token,'0x'+amount.toString(16)])}catch{}
  if(await token.balanceOf(me)<amount){amount=await token.balanceOf(c.treasury);if(amount===0n)throw Error('The treasury holds no tokens to rehearse with');await mined(p,token.connect(await actor(p,c.treasury)).transfer(me,amount))}
  await rehearse({p,c,user,stranger,amount,grow:async()=>{await p.send('evm_increaseTime',[30*86400]);await p.send('evm_mine',[])}});
  };await Promise.race([run(),m.failed,w.stuck]);
  const file=path.join(c.data,'rehearsal.json');fs.writeFileSync(file,JSON.stringify({ok:true,at:new Date().toISOString(),vault:c.upstream,token:c.token,treasury:c.treasury},null,2),{mode:0o600});
  console.log('\nPASSED with the real vault. This is a functional test, not an audit.');
 }finally{w?.stop();node?.stop();m.stop()}
}
export {anvil};
if(process.argv[1]&&import.meta.url===pathToFileURL(fs.realpathSync(process.argv[1])).href)main().then(()=>process.exit(0),e=>{console.error('\nNOT PASSED. '+(e.shortMessage||e.message));process.exit(1)});
