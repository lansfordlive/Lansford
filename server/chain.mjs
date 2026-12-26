import {JsonRpcProvider,FetchRequest,Contract,Interface,formatUnits} from 'ethers';
import {assert,AppError} from './store.mjs';
export const accountABI=['function owner() view returns(address)','function position() view returns(uint256 shares,uint256 assets,uint256 basis,uint256 yieldAssets)','function deposit(uint256 assets,uint256 minShares)','function redeem(uint256 shares,uint256 minAssets)','function harvest(uint256 assets)','event YieldHarvested(address indexed owner,address indexed vault,address indexed treasury,uint256 assets)'];
export const factoryABI=['function accounts(address) view returns(address)','function createAccount() returns(address)','function asset() view returns(address)','function vault() view returns(address)','function treasury() view returns(address)'];
export const paymentABI=['function asset() view returns(address)','function treasury() view returns(address)','function fund(bytes32 paymentId,address beneficiary,uint256 assets)','event CreditsFunded(bytes32 indexed paymentId,address indexed payer,address indexed beneficiary,uint256 assets)'];
export const erc20ABI=['function balanceOf(address) view returns(uint256)','function decimals() view returns(uint8)','function approve(address,uint256) returns(bool)','function allowance(address,address) view returns(uint256)'];
export const vaultABI=['function asset() view returns(address)','function previewDeposit(uint256) view returns(uint256)','function previewRedeem(uint256) view returns(uint256)'];
export function chainAdapter(c,transport=null){
 const rpcRequest=new FetchRequest(c.rpc);rpcRequest.timeout=8000;
 const provider=transport||new JsonRpcProvider(rpcRequest,undefined,{batchMaxCount:1});
 const ensureNetwork=async()=>assert(Number((await provider.getNetwork()).chainId)===c.chainId,'RPC reports the wrong chain',503);
 const unitsToMicros=assets=>{const n=c.decimals>=6?assets/(10n**BigInt(c.decimals-6)):assets*10n**BigInt(6-c.decimals);assert(n>0n&&n<=BigInt(Number.MAX_SAFE_INTEGER),'Amount is outside supported credit range');return Number(n)};
 const readiness=async()=>{
  if(!c.token||!c.treasury)return {ok:false,reason:'Settlement token and treasury are not configured'};
  try{await ensureNetwork();assert(await provider.getCode(c.token)!=='0x','Token has no bytecode');assert(Number(await new Contract(c.token,erc20ABI,provider).decimals())===c.decimals,'Token decimals mismatch');
   for(const [address,abi]of [[c.factory,factoryABI],[c.paymentRouter,paymentABI]])if(address){assert(await provider.getCode(address)!=='0x','Contract has no bytecode');const contract=new Contract(address,abi,provider);assert((await contract.asset()).toLowerCase()===c.token,'Contract asset mismatch');assert((await contract.treasury()).toLowerCase()===c.treasury,'Contract treasury mismatch');if(address===c.factory)assert((await contract.vault()).toLowerCase()===c.upstream,'Upstream vault mismatch')}
   return {ok:true,block:await provider.getBlockNumber()};
  }catch{return {ok:false,reason:'Chain or settlement contract verification failed'}}
 };
 async function position(owner){if(!c.factory)return null;await ensureNetwork();const address=await new Contract(c.factory,factoryABI,provider).accounts(owner);if(/^0x0{40}$/i.test(address))return null;const r=await new Contract(address,accountABI,provider).position();return {address,shares:r.shares.toString(),assets:formatUnits(r.assets,c.decimals),principal:formatUnits(r.basis,c.decimals),yield:formatUnits(r.yieldAssets,c.decimals)}}
 async function receipt(tx){assert(/^0x[a-fA-F0-9]{64}$/.test(tx),'Invalid transaction hash');await ensureNetwork();const r=await provider.getTransactionReceipt(tx);assert(r&&r.status===1,'Transaction is not confirmed successfully',409);assert(await r.confirmations()>=c.confirmations,`Wait for ${c.confirmations} confirmations`,409);return r}
 async function payment(tx,order,owner,tester=false){assert((c.settlementAccepted||tester)&&c.paymentRouter,'Settlement route unavailable',503);const r=await receipt(tx);const iface=new Interface(paymentABI);for(const log of r.logs){if(log.address.toLowerCase()!==c.paymentRouter)continue;let e;try{e=iface.parseLog(log)}catch{continue}if(e?.name!=='CreditsFunded'||e.args.paymentId!==order.id)continue;assert(e.args.beneficiary.toLowerCase()===owner&&e.args.payer.toLowerCase()===owner,'Wallet does not match payment');const amount=unitsToMicros(e.args.assets);assert(amount===order.amount,'Payment amount does not match order');return {chain:c.chainId,tx:r.hash.toLowerCase(),logindex:log.index,owner,amount,kind:'topup'}}throw new AppError('No matching Lansford top-up was found in that transaction',404)}
 async function harvest(tx,owner,tester=false){assert((c.settlementAccepted||tester)&&c.factory,'Yield route unavailable',503);const r=await receipt(tx),address=(await new Contract(c.factory,factoryABI,provider).accounts(owner)).toLowerCase(),iface=new Interface(accountABI);for(const log of r.logs){if(log.address.toLowerCase()!==address)continue;let e;try{e=iface.parseLog(log)}catch{continue}if(e?.name==='YieldHarvested'){assert(e.args.owner.toLowerCase()===owner&&e.args.vault.toLowerCase()===c.upstream&&e.args.treasury.toLowerCase()===c.treasury,'Invalid harvest route');return {chain:c.chainId,tx:r.hash.toLowerCase(),logindex:log.index,owner,amount:unitsToMicros(e.args.assets),kind:'yield'}}}throw new AppError('No matching Lansford funding was found in that transaction',404)}
 /** One transaction hash is enough: find out whether it is a top-up (and for which order) or a yield conversion. */
 async function funding(tx,owner,findOrder,tester=false){
  const r=await receipt(tx),iface=new Interface(paymentABI);
  for(const log of r.logs){if(!c.paymentRouter||log.address.toLowerCase()!==c.paymentRouter)continue;let e;try{e=iface.parseLog(log)}catch{continue}
   if(e?.name!=='CreditsFunded')continue;const order=findOrder(e.args.paymentId);assert(order,'This top-up belongs to another account or has no matching order',404);return {proof:await payment(tx,order,owner,tester),order};}
  return {proof:await harvest(tx,owner,tester),order:null};
 }
 /** Reads for the website, limited to Lansford's own contracts and the signed-in owner. It cannot sign or send anything. */
 async function inspect(owner,{kind,to,data,tx}){
  if(kind==='receipt'){assert(/^0x[a-fA-F0-9]{64}$/.test(tx||''),'Invalid transaction hash');const r=await provider.send('eth_getTransactionReceipt',[tx]);return r?.blockNumber?{status:Number(r.status),confirmations:Math.max(0,Number(await provider.send('eth_blockNumber',[]))-Number(r.blockNumber)+1)}:{status:null,confirmations:0}}
  assert(['call','gas'].includes(kind),'Unknown chain read');assert(/^0x[a-fA-F0-9]{40}$/.test(to||'')&&/^0x([a-fA-F0-9]{2}){4,1024}$/.test(data||''),'Invalid chain read');to=to.toLowerCase();
  if(![c.token,c.paymentRouter,c.factory,c.upstream].filter(Boolean).includes(to)){const own=c.factory?String(await new Contract(c.factory,factoryABI,provider).accounts(owner)).toLowerCase():'';assert(own===to,'That contract is not part of Lansford',403)}
  try{return {result:await provider.send(kind==='gas'?'eth_estimateGas':'eth_call',kind==='gas'?[{from:owner,to,data}]:[{from:owner,to,data},'latest'])}}
  catch(e){const inner=e?.info?.error||e?.error||{},text=[e?.reason,inner.message,e?.shortMessage].filter(Boolean).join(' ');if(e?.code==='CALL_EXCEPTION'||/revert|exceeds|insufficient/i.test(text))throw new AppError('The network would refuse this transaction'+(e?.reason?': '+String(e.reason).slice(0,120):'. Check your balance and the amount')+'.',409);throw new AppError('Robinhood Chain could not be read right now',503)}
 }
 return {provider,inspect,position,payment,harvest,funding,readiness,unitsToMicros};
}
