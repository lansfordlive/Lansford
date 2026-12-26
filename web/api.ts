import {BrowserProvider,getAddress,Interface,parseUnits,ZeroAddress} from 'ethers';
export type Row=Record<string,any>;
declare global{interface Window{ethereum?:any}}
let csrf='';
export async function api(url:string,data?:any,method?:string,idem?:string):Promise<any>{const r=await fetch(url,{method:method||(data?'POST':'GET'),headers:{...(data?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':csrf}:{}),...(idem?{'Idempotency-Key':idem}:{})},...(data?{body:JSON.stringify(data)}:{})});const b=await r.json();if(!r.ok)throw Error(b.error||'Request failed');if(b.csrf)csrf=b.csrf;return b}
export const dollars=(v:number|null|undefined)=>v==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4}).format(v/1e6);
export const short=(a:string)=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'—';
export const key=()=>crypto.randomUUID();
export type Provider={id:string;name:string;icon?:string;provider:any};
const found=new Map<string,Provider>();
if(typeof window!=='undefined'){window.addEventListener('eip6963:announceProvider',(e:any)=>{const d=e.detail;if(d?.info?.uuid&&d.provider)found.set(d.info.rdns||d.info.uuid,{id:d.info.rdns||d.info.uuid,name:String(d.info.name||'Wallet').slice(0,40),icon:/^data:image\//.test(d.info.icon||'')?d.info.icon:undefined,provider:d.provider})});window.dispatchEvent(new Event('eip6963:requestProvider'))}
/** Every wallet that announced itself, or the single injected one. */
export function wallets():Provider[]{window.dispatchEvent(new Event('eip6963:requestProvider'));if(found.size)return [...found.values()];return window.ethereum?[{id:'injected',name:'Browser wallet',provider:window.ethereum}]:[]}
let active:any=null;
export const activeProvider=()=>active||window.ethereum||null;
export function useWallet(w:Provider){active=w.provider;try{localStorage.setItem('lansford-wallet',w.id)}catch{}}
export function restoreWallet(){let id:string|null=null;try{id=localStorage.getItem('lansford-wallet')}catch{}const w=wallets().find(x=>x.id===id);if(w)active=w.provider;return w}
const chainSetup=(c:Row)=>({chainId:'0x'+Number(c.chainId).toString(16),chainName:'Robinhood Chain',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:['https://rpc.mainnet.chain.robinhood.com'],blockExplorerUrls:['https://robinhoodchain.blockscout.com']});
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
/** Fail with a clear message when a wallet never answers, so the page cannot wait forever. */
function within<T>(work:Promise<T>,ms:number,message:string):Promise<T>{let t:any;return Promise.race([work,new Promise<never>((_,no)=>{t=setTimeout(()=>no(Error(message)),ms)})]).finally(()=>clearTimeout(t))}
const same=(list:any,owner:string)=>Array.isArray(list)&&list.some(a=>String(a).toLowerCase()===owner);
/** The wallet that holds the signed-in account. With several wallets installed, window.ethereum can be the wrong one. */
export async function walletFor(owner:string):Promise<Provider>{
 let id:string|null=null;try{id=localStorage.getItem('lansford-wallet')}catch{}
 let list=wallets();for(let i=0;i<15&&id&&id!=='injected'&&!list.some(w=>w.id===id);i++){await pause(200);list=wallets()}
 list=[...list].sort((a,b)=>Number(b.id===id)-Number(a.id===id));
 const shared=await Promise.all(list.map(w=>within<any>(w.provider.request({method:'eth_accounts'}),4000,'silent').then(x=>same(x,owner)).catch(()=>false)));
 const pick=list[shared.indexOf(true)]||list.find(w=>w.id===id)||(list.length===1&&(!id||id==='injected'||list[0].id!=='injected')?list[0]:undefined);
 if(!pick){if(!list.length)throw Error('Open Lansford with an Ethereum-compatible wallet browser or install a wallet extension.');throw Error('We could not find the wallet you signed in with. Sign out, then sign in again with that wallet.')}
 useWallet(pick);return pick;
}
/** Move the wallet to the configured chain, offering to add Robinhood Chain when the wallet does not know it. */
export async function useChain(c:Row,eth:any,name='your wallet',notify:(x:string)=>void=()=>{}){
 const want=Number(c.chainId),hex='0x'+want.toString(16),on=async()=>Number(await within<any>(eth.request({method:'eth_chainId'}),15000,`${name} did not answer. Unlock it, reload this page and try again.`))===want;
 if(await on())return;
 notify(`Open ${name} and approve the switch to ${want===4663?'Robinhood Chain':'the right network'}.`);
 // Some wallets change network without ever answering the request, so the network itself is checked too.
 const settle=async(ask:Promise<any>)=>{let over=false;const seen=(async()=>{while(!over){await pause(700);if(!over&&await on().catch(()=>false))return}})();try{await within(Promise.race([ask,seen]),120000,`${name} did not switch network. Choose Robinhood Chain in the wallet, then try again.`)}finally{over=true}};
 const move=()=>settle(eth.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]}));
 try{await move()}
 catch(e:any){const code=e?.code??e?.data?.originalError?.code;if(code===4001)throw Error('Network change was declined in the wallet.');if(code===-32002)throw Error(`${name} already has an open request. Open the wallet to finish it, then try again.`);if(await on())return;if(String(e?.message).includes('did not'))throw e;if(want!==4663)throw Error('Add the configured network to your wallet first.');await settle(eth.request({method:'wallet_addEthereumChain',params:[chainSetup(c)]}));if(!await on())await move()}
}
/** The wallet for a transaction: right wallet, right account, right network, with a message for every step that waits. */
export async function signer(c:Row,owner:string,notify:(x:string)=>void){
 const w=await walletFor(owner),name=w.id==='injected'?'your wallet':w.name,eth=w.provider,label=name[0].toUpperCase()+name.slice(1);
 let list=await within<any>(eth.request({method:'eth_accounts'}),15000,`${label} did not answer. Unlock it, reload this page and try again.`);
 if(!same(list,owner)){notify(`Open ${name}, unlock it and allow this site to connect.`);list=await within<any>(eth.request({method:'eth_requestAccounts'}),120000,`${label} did not connect. Open it from your browser toolbar, unlock it and try again.`)}
 if(!same(list,owner))throw Error(`Choose the account ${short(owner)} in ${name}, then try again.`);
 await useChain(c,eth,name,notify);
 return {eth,name};
}
/** Signing in only signs text, so it works from any network. */
/** onSign runs once an account is shared and the message is about to be shown. */
export async function login(onSign?:()=>void){const eth=activeProvider();if(!eth)throw Error('Open Lansford with an Ethereum-compatible wallet browser or install a wallet extension.');await eth.request({method:'eth_requestAccounts'});const s=await new BrowserProvider(eth).getSigner(),address=await s.getAddress(),ch=await api('/api/auth/challenge',{address});onSign?.();const signature=await s.signMessage(ch.message);await api('/api/auth/verify',{id:ch.id,signature});return api('/api/me')}
export const accountABI=['function position() view returns(uint256 shares,uint256 assets,uint256 basis,uint256 yieldAssets)','function deposit(uint256,uint256)','function redeem(uint256,uint256)','function harvest(uint256)'];
export const factoryABI=['function createAccount() returns(address)','function accounts(address) view returns(address)'];
/** Chain reads go through the Lansford server. Some wallets never answer reads for this network, so the wallet only signs and sends. */
const chainRead=(kind:'call'|'gas'|'receipt',input:Row)=>within(api('/api/chain',{kind,...input}),25000,'Robinhood Chain could not be read right now. Nothing was sent. Try again in a moment.');
const at=(address:string,abi:string[])=>{const i=new Interface(abi);return {address,read:async(fn:string,...args:any[]):Promise<any>=>{const r=await chainRead('call',{to:address,data:i.encodeFunctionData(fn,args)}),out=i.decodeFunctionResult(fn,r.result);return out.length===1?out[0]:out},data:(fn:string,...args:any[])=>i.encodeFunctionData(fn,args)}};
export async function walletAction(c:Row,owner:string,action:string,amount:string,notify:(x:string)=>void){
 notify('Checking your wallet…');const {eth,name}=await signer(c,owner,notify),account=getAddress(owner);
 const token=at(c.token,['function approve(address,uint256) returns(bool)','function allowance(address,address) view returns(uint256)']);
 /** Estimate on the server, sign in the wallet, then follow the transaction on the server. */
 const send=async(to:string,data:string,ask:string,onHash?:(hash:string)=>void)=>{
  const {result}=await chainRead('gas',{to,data});await useChain(c,eth,name,notify);notify(ask);
  const hash:string=await eth.request({method:'eth_sendTransaction',params:[{from:account,to:getAddress(to),data,value:'0x0',gas:'0x'+(BigInt(result)*13n/10n).toString(16)}]});
  if(!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error('The wallet did not return a transaction hash. Check its history before you try again.');
  onHash?.(hash);notify('Transaction submitted. Waiting for chain confirmations…');
  for(const end=Date.now()+300000;Date.now()<end;await pause(2000)){const r=await chainRead('receipt',{tx:hash}).catch(()=>null);if(r?.status===0)throw Error('Transaction did not succeed');if(r?.status===1&&r.confirmations>=c.confirmations)return hash}
  throw Error('Still waiting for the network. Do not send it again. Check the transaction in your wallet, then use the recovery options on the Balance page.');
 };
 const approve=async(to:string,n:bigint)=>{if(await token.read('allowance',account,to)<n)await send(c.token,token.data('approve',to,n),'Approve the exact token amount in your wallet.')};
 if(action==='topup'){const micros=Math.round(Number(amount)*1e6);if(!Number.isSafeInteger(micros)||micros<=0)throw Error('Enter a positive credit amount');if(c.maxTopup&&(micros<c.minTopup||micros>c.maxTopup))throw Error(`Choose an amount from ${dollars(c.minTopup)} to ${dollars(c.maxTopup)}.`);const n=parseUnits(amount,c.decimals);if(n*1000000n!==BigInt(micros)*10n**BigInt(c.decimals))throw Error('Use no more than 6 decimal places');const order=await api('/api/payments/order',{amount:micros});await approve(c.paymentRouter,n);const router=at(c.paymentRouter,['function fund(bytes32,address,uint256)']);const hash=await send(router.address,router.data('fund',order.id,account,n),'Confirm the payment in your wallet.',h=>localStorage.setItem('lansford-payment',JSON.stringify({id:order.id,tx:h})));await api('/api/payments/claim',{id:order.id,tx:hash});localStorage.removeItem('lansford-payment');return}
 const f=at(c.factory,factoryABI);let address:string=await f.read('accounts',account);if(address===ZeroAddress){if(action!=='deposit')throw Error('Create a position by depositing into the enabled vault first.');await send(f.address,f.data('createAccount'),'Create your owner-specific vault account.');address=await f.read('accounts',account)}const a=at(address,accountABI),v=at(c.upstream,['function previewDeposit(uint256) view returns(uint256)','function previewRedeem(uint256) view returns(uint256)','function previewWithdraw(uint256) view returns(uint256)']);
 if(action==='deposit'){const n=parseUnits(amount,c.decimals);if(n<=0n)throw Error('Enter a positive deposit');if(c.maxDeposit&&n*1000000n>BigInt(c.maxDeposit)*10n**BigInt(c.decimals))throw Error(`During the beta, deposit up to ${dollars(c.maxDeposit)} at a time.`);const preview:bigint=await v.read('previewDeposit',n);await approve(address,n);await send(address,a.data('deposit',n,preview*995n/1000n),'Review your deposit. Minimum shares allows 0.5% slippage.')}
 if(action==='withdraw'){const p=await a.read('position');if(p.shares===0n)throw Error('No position to withdraw');const expected:bigint=await v.read('previewRedeem',p.shares);await send(address,a.data('redeem',p.shares,expected*995n/1000n),'Review withdrawal of your entire share position.')}
 if(action==='withdraw-part'){const n=parseUnits(amount||'0',c.decimals);if(n<=0n)throw Error('Enter an amount to withdraw');const p=await a.read('position');if(p.shares===0n)throw Error('No position to withdraw');if(n>p.assets)throw Error('That is more than your current position.');let shares:bigint=await v.read('previewWithdraw',n);if(shares>p.shares)shares=p.shares;const min=n*995n/1000n;try{await a.read('redeem',shares,min)}catch{throw Error('The vault cannot release that amount right now. Try a smaller amount or wait for withdrawal liquidity.')}await send(address,a.data('redeem',shares,min),'Review your partial withdrawal. Minimum assets allows 0.5% slippage.')}
 if(action==='harvest'){const n=parseUnits(amount,c.decimals);if(n<=0n)throw Error('Enter a positive yield amount');const p=await a.read('position');if(n>p.yieldAssets)throw Error('That is more than the available yield.');try{await a.read('harvest',n)}catch{throw Error('The vault cannot release that amount right now. Try a smaller amount or wait for withdrawal liquidity.')}const hash=await send(address,a.data('harvest',n),'Review conversion of realized yield into nonwithdrawable service credits.',h=>localStorage.setItem('lansford-harvest',h));await api('/api/yield/claim',{tx:hash});localStorage.removeItem('lansford-harvest')}
}
