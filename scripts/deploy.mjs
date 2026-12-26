// Deploys the Lansford contracts.
//   new-wallet                          create a deploy-only wallet on this server and print its address
//   --only payments|vault --dry-run     check everything, send nothing
//   --only payments|vault --confirm-mainnet   spend gas and deploy
//   verify                              publish the source of deployed contracts on the block explorer
import {JsonRpcProvider,Wallet,ContractFactory,Contract,formatEther,formatUnits} from 'ethers';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {configuration} from '../server/config.mjs';import {DatabaseSync} from 'node:sqlite';import {compile,standardInput} from './compile.mjs';import {setFlags} from './activate.mjs';
import {erc20ABI,vaultABI} from '../server/chain.mjs';
export function plan(c,only){
 if(only&&!['payments','vault'].includes(only))throw Error('--only accepts payments or vault');if(!c.token||!c.treasury)throw Error('Set SETTLEMENT_TOKEN and TREASURY_ADDRESS');
 const parts=[...(only!=='vault'?[['LansfordPayments',[c.token,c.treasury]]]:[]),...(only!=='payments'?[['LansfordFactory',[c.token,c.upstream,c.treasury]]]:[])];
 if(only!=='payments'&&!c.upstream)throw Error('Set UPSTREAM_VAULT_ADDRESS, or use --only payments');return parts;
}
/** Read-only checks against the live chain, including simulated contract creation. */
export async function preflight(c,p,parts,from){
 if(Number((await p.getNetwork()).chainId)!==c.chainId)throw Error('Wrong chain');
 const lines=[],token=new Contract(c.token,[...erc20ABI,'function symbol() view returns(string)'],p);if(await p.getCode(c.token)==='0x')throw Error('No contract at SETTLEMENT_TOKEN');
 const decimals=Number(await token.decimals());if(decimals!==c.decimals)throw Error(`Token has ${decimals} decimals, configured ${c.decimals}`);lines.push(`Token ${await token.symbol()}, ${decimals} decimals`);
 lines.push(`Treasury ${c.treasury} holds ${formatUnits(await token.balanceOf(c.treasury),decimals)}. It is permanent once deployed: confirm that you control it.`);
 if(parts.some(([n])=>n==='LansfordFactory')){const v=new Contract(c.upstream,[...vaultABI,'function name() view returns(string)','function totalAssets() view returns(uint256)'],p);if((await v.asset()).toLowerCase()!==c.token)throw Error('The vault uses another token');if(await v.previewDeposit(10n**BigInt(decimals))===0n)throw Error('The vault returns no shares for a deposit');lines.push(`Vault ${await v.name()}, total ${formatUnits(await v.totalAssets(),decimals)}`)}
 const art=compile()['Lansford.sol'],price=(await p.getFeeData()).gasPrice??0n;let gas=0n;const limits={};
 for(const [name,args] of parts){const tx=await new ContractFactory(art[name].abi,art[name].evm.bytecode.object).getDeployTransaction(...args),g=await p.estimateGas({...tx,from});gas+=g;limits[name]=g*12n/10n;lines.push(`${name}: simulated, ${g} gas`)}
 lines.push(`Estimated gas cost ${formatEther(gas*price)} ETH at the current price`);// The base fee can rise between this quote and the send, and a legacy price equal to it is then refused.
 // Offer twice the quote. The chain charges its base fee, so this is a ceiling, not the expected cost.
 const offer=price*2n,most=Object.values(limits).reduce((a,b)=>a+b,0n)*offer;return {lines,art,cost:gas*price,limits,offer,most};
}

/** A wallet appears in accounts only after it signed the sign-in message, so this proves someone here controls it. */
export function treasurySigned(c){const f=path.join(c.data,'lansford.sqlite');if(!fs.existsSync(f))return false;const db=new DatabaseSync(f,{readOnly:true});try{return Boolean(db.prepare('SELECT 1 FROM accounts WHERE owner=?').get(c.treasury))}finally{db.close()}}
export function newWallet(file){if(fs.existsSync(file))return {address:new Wallet(readKey(file)).address,created:false};const w=Wallet.createRandom();fs.writeFileSync(file,`DEPLOYER_PRIVATE_KEY=${w.privateKey}\n`,{mode:0o600,flag:'wx'});return {address:w.address,created:true}}
const readKey=file=>{const k=fs.readFileSync(file,'utf8').match(/^DEPLOYER_PRIVATE_KEY=(0x[0-9a-fA-F]{64})\s*$/m)?.[1];if(!k)throw Error('No valid deploy key in '+file);return k};
const names={LansfordPayments:'PAYMENT_ROUTER_ADDRESS',LansfordFactory:'FACTORY_ADDRESS'};

export async function deploy({c,p,parts,signer,envFile,log=console.log}){
 if(!treasurySigned(c))throw Error(`Nothing was sent. First sign in at ${c.site} with the treasury wallet ${c.treasury}. That proves you control it; it cannot be changed after deployment.`);
 const file=path.join(c.data,'deployment.json'),result={...(fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{}),chainId:c.chainId,token:c.token,treasury:c.treasury};
 for(const [name] of parts)if((name==='LansfordPayments'?c.paymentRouter:c.factory))throw Error(`Nothing was sent. ${names[name]} is already set.`);
 const {lines,art,limits,offer,most}=await preflight(c,p,parts,signer.address);log(lines.join('\n'));
 if(await p.getBalance(signer.address)<most)throw Error(`Nothing was sent. Deploy wallet ${signer.address} needs at least ${formatEther(most)} ETH for gas.`);
 for(const [name,a] of parts){
  let x;try{x=await new ContractFactory(art[name].abi,art[name].evm.bytecode.object,signer).deploy(...a,{type:0,gasPrice:offer,gasLimit:limits[name]})}catch(e){const why=e.error?.message||e.info?.error?.message||e.shortMessage||e.message;throw Error(`${name}: the network did not accept the transaction (${String(why).slice(0,200)}). Check the deploy wallet on the explorer before trying again.`)}
  const tx=x.deploymentTransaction().hash;log(`${name}: sent ${tx}, waiting for ${c.confirmations} confirmations…`);
  // Save before waiting, so an interrupted run never loses a contract that is already on chain.
  const address=(await x.getAddress()).toLowerCase(),save=state=>{result[name]={address,tx,state,created:new Date().toISOString(),args:a};fs.writeFileSync(file,JSON.stringify(result,null,2))};save('sent');
  const r=await x.deploymentTransaction().wait(c.confirmations);if(r?.status!==1)throw Error(`${name} failed on chain: ${tx}`);
  const live=new Contract(address,art[name].abi,p);if((await live.asset()).toLowerCase()!==c.token||(await live.treasury()).toLowerCase()!==c.treasury)throw Error(`${name} does not match the configured token and treasury`);
  save('confirmed');setFlags(envFile,[names[name]],address);log(`${name}: ${address}\nSaved as ${names[name]} in the server env file.`);
 }
 return result;
}
async function verify(c){
 const file=path.join(c.data,'deployment.json');if(!fs.existsSync(file))throw Error('No deployment found');const d=JSON.parse(fs.readFileSync(file,'utf8')),{input,compiler}=standardInput(),out=path.join(c.data,'contract-source.json');fs.writeFileSync(out,JSON.stringify(input));
 const {manifest}=await import('../server/config.mjs'),base=manifest.chain.explorer;
 for(const name of Object.keys(names))if(d[name]){const f=new FormData();for(const [k,v] of Object.entries({compiler_version:compiler,contract_name:'Lansford.sol:'+name,autodetect_constructor_args:'true',license_type:'mit'}))f.append(k,v);f.append('files[0]',new Blob([JSON.stringify(input)],{type:'application/json'}),'input.json');
  let note;try{const r=await fetch(`${base}/api/v2/smart-contracts/${d[name].address}/verification/via/standard-input`,{method:'POST',body:f,signal:AbortSignal.timeout(30000)});note=r.ok?'submitted, check the page in a minute':`explorer answered ${r.status}`}catch(e){note='explorer not reachable: '+e.message}
  console.log(`${name}: ${note}\n  ${base}/address/${d[name].address}?tab=contract`)}
 console.log(`If it is not verified, upload ${out} there by hand: Standard JSON input, compiler ${compiler}.`);
}
async function main(){
 const args=process.argv.slice(2),take=k=>{const i=args.indexOf(k);return i>=0?args.splice(i,2)[1]:undefined},envFile=take('--env')||'/project/lansford/shared/.env',only=take('--only');if(fs.existsSync(envFile))process.loadEnvFile(envFile);
 const keyFile=path.join(path.dirname(envFile),'deploy.env');
 if(args[0]==='new-wallet'){const w=newWallet(keyFile);console.log(`${w.created?'Created':'Already exists'}: deploy wallet ${w.address}\nThe key stays in ${keyFile}, readable only by you. Send a little ETH on Robinhood Chain to this address for gas.`);return}
 const c=configuration();if(args[0]==='verify')return verify(c);
 const parts=plan(c,only),p=new JsonRpcProvider(c.rpc);
 if(!args.includes('--confirm-mainnet')){const {lines}=await preflight(c,p,parts,c.treasury);console.log(lines.join('\n'));console.log(`Treasury sign-in proof: ${treasurySigned(c)?'found':'MISSING, sign in at '+c.site+' with that wallet'}`);if(fs.existsSync(keyFile)){const a=new Wallet(readKey(keyFile)).address;console.log(`Deploy wallet ${a} holds ${formatEther(await p.getBalance(a))} ETH`)}console.log('\nChecks finished. Nothing was sent.'+(args.includes('--dry-run')?'':' Add --confirm-mainnet to deploy.'));return}
 if(!fs.existsSync(keyFile)&&!process.env.DEPLOYER_PRIVATE_KEY)throw Error('Run "node scripts/deploy.mjs new-wallet" first');
 if(parts.some(([n])=>n==='LansfordFactory')){const f=path.join(c.data,'rehearsal.json'),r=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};if(!r.ok||r.vault!==c.upstream||r.token!==c.token||r.treasury!==c.treasury)throw Error('Nothing was sent. Run node scripts/rehearse.mjs first: it proves the contracts work with this exact vault.')}
 await deploy({c,p,parts,envFile,signer:new Wallet(process.env.DEPLOYER_PRIVATE_KEY||readKey(keyFile),p)});
 console.log('\nNext: pm2 restart lansford, then test with a wallet listed in TEST_WALLETS. Keep the feature closed until that test works.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(fs.realpathSync(process.argv[1])).href)main().then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)});
