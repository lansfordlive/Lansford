// Vault discovery and plain facts from the public Morpho Read API. Missing fields stay null.
import {assert} from './store.mjs';
import {fetchJSON} from './http.mjs';

const API='https://api.morpho.org';
const YEAR=31536000;
const wad=v=>v==null?null:Number(BigInt(v))/1e18;
const data=result=>result.status==='fulfilled'?result.value.data??null:null;
const finite=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
export const tokens=(raw,decimals)=>raw==null||decimals==null?null:Number(BigInt(raw))/10**decimals;

// Market parameters are ABI-encoded in the cap: ("this/marketParams", adapter, (loan, collateral, oracle, irm, lltv)).
export function decodeMarketCap(capData){
 const words=String(capData||'').replace(/^0x/,'').match(/.{64}/g)||[];
 if(words.length<8)return null;
 return {collateral:'0x'+words[3].slice(24),lltv:Number(BigInt('0x'+words[6]))/1e18};
}

export function marketsOf(allocations,total){
 const merged=new Map();
 for(const adapter of allocations?.allocations||[])for(const cap of adapter.caps||[]){
  if(cap.cap_type!=='market_v1')continue;
  const amount=BigInt(cap.expected_supply_assets??cap.allocated_assets??0);if(amount<=0n)continue;
  const market=decodeMarketCap(cap.cap_data);if(!market)continue;
  const old=merged.get(cap.market_id);
  merged.set(cap.market_id,{marketId:cap.market_id,...market,assets:String(BigInt(old?.assets||0)+amount)});
 }
 const all=total?Number(BigInt(total)):0;
 return [...merged.values()].map(m=>({...m,share:all?Number(BigInt(m.assets))/all:null})).sort((a,b)=>Number(BigInt(b.assets)-BigInt(a.assets)));
}

export function governanceOf(config){
 const list=config?.governance?.timelocks;if(!Array.isArray(list))return null;
 const item=name=>list.find(x=>x.function_name===name);
 const instant=name=>{const x=item(name);return x?!x.is_abdicated&&Number(x.timelock_seconds)===0:null};
 const seconds=name=>{const x=item(name);return x?Number(x.timelock_seconds):null};
 return {
  feesChangeInstantly:instant('setPerformanceFee')||instant('setManagementFee')||false,
  accessRulesChangeInstantly:['setReceiveAssetsGate','setSendAssetsGate','setSendSharesGate','setReceiveSharesGate'].some(instant),
  newMarketDelaySeconds:seconds('increaseAbsoluteCap'),
  accessGateActive:Object.values(config.gates||{}).some(Boolean)
 };
}

const pct=v=>v==null?null:(v*100>=10?(v*100).toFixed(0):v*100>=0.1?(v*100).toFixed(1):v>0?'under 0.1':'0')+'%';
/** Deterministic observations. They describe data; they are neither a score nor advice. */
export function signalsOf(v){
 const out=[],add=(level,text)=>out.push({level,text});
 if(v.liquidityRatio!=null){
  if(v.liquidityRatio<.05)add('caution',`Only ${pct(v.liquidityRatio)} of assets could be withdrawn normally at the last update. Large exits may have to wait or use another route.`);
  else if(v.liquidityRatio<.2)add('watch',`${pct(v.liquidityRatio)} of assets could be withdrawn normally at the last update.`);
 }else add('watch','Withdrawal liquidity is not available from the source right now.');
 const top=v.markets?.length?Object.entries(v.markets.reduce((a,m)=>{const k=m.collateralSymbol||m.collateral;a[k]=(a[k]||0)+(m.share||0);return a},{})).sort((a,b)=>b[1]-a[1])[0]:null;
 if(top&&top[1]>=.5)add('watch',`${pct(top[1])} of assets are lent against one collateral: ${top[0]}.`);
 if(v.governance?.accessGateActive)add('caution','An access rule currently controls who can deposit, withdraw or transfer shares.');
 if(v.governance?.accessRulesChangeInstantly)add('watch','At least one access rule for deposits, withdrawals or transfers can change without a waiting period.');
 if(v.governance?.feesChangeInstantly)add('watch','Fees can be raised without a waiting period.');
 if(v.tvl!=null&&v.tvl<100000)add('watch','Small vault: total assets are under 100,000 tokens, so single deposits or withdrawals move it more.');
 return out;
}

const symbols=new Map(),details=new Map();
async function symbolOf(chainId,address,get){
 const key=chainId+':'+address.toLowerCase();if(symbols.has(key))return symbols.get(key);
 try{const r=await get(`${API}/v0/tokens/${key}`),symbol=typeof r.data?.symbol==='string'?r.data.symbol.slice(0,24):null;if(symbol)symbols.set(key,symbol);return symbol}catch{return null}
}

export async function vaultDirectory(c,get=fetchJSON){
 const rows=[],errors=[];
 async function detail(version,selector){
  const key=version+':'+selector,old=details.get(key);if(old&&Date.now()-old.time<600000)return old.value;
  const root=`${API}/v0/vaults-v${version}/${selector}`;
  const [config,allocations,exits]=await Promise.allSettled([get(root),version===2?get(root+'/allocations'):Promise.reject(Error('V2 only')),version===2?get(root+'/withdrawal-options'):Promise.reject(Error('V2 only'))]);
  const value={config:data(config),allocations:data(allocations),exits:data(exits)};
  if(value.config&&(version===1||value.allocations))details.set(key,{time:Date.now(),value});
  return value;
 }
 async function row(v,version){
  const selector=`${c.chainId}:${v.vault_address}`,live=`${API}/v1/vaults-v${version}/${selector}`,average=w=>get(`${live}/apy-averages?lookback=${w}`);
  const [state,week,recent,more]=await Promise.allSettled([get(version===2?`${live}/state`:`${API}/v0/vaults-v1/${selector}/state`),average('seven_days'),average('six_hours'),detail(version,selector)]);
  const s=data(state),d=more.status==='fulfilled'?more.value:{},config=d.config||null,decimals=config?.asset?.decimals??null;
  const markets=marketsOf(d.allocations,s?.total_assets);
  await Promise.all(markets.slice(0,8).map(async m=>{m.collateralSymbol=await symbolOf(c.chainId,m.collateral,get)}));
  // Null means the source lists no fee. It is shown as "None listed", never as a verified 0%.
  const performanceFee=wad(v.performance_fee_wad),perSecond=wad(v.management_fee_wad),managementFee=perSecond==null?null:perSecond*YEAR;
  const total=s?.total_assets??null,free=s?.withdrawable_assets??null;
  const penalties=d.exits?.adapter_penalties||[];
  const result={address:v.vault_address,version,name:String(v.name||v.symbol||'Unnamed vault').slice(0,80),asset:v.asset_address,assetSymbol:config?.asset?.symbol??null,assetDecimals:decimals,curator:v.curator??null,
   performanceFee,managementFee,apy:finite(data(week)?.apy),apyRecent:finite(data(recent)?.apy),apyWindow:'7 days, excluding rewards',
   totalAssets:total,withdrawable:free,tvl:tokens(total,decimals),liquidity:tokens(free,decimals),liquidityRatio:total&&free!=null&&BigInt(total)>0n?Number(BigInt(free))/Number(BigInt(total)):null,
   markets,forcedExit:penalties.length?{assets:tokens(String(penalties.reduce((a,p)=>a+BigInt(p.force_deallocatable_assets||0),0n)),decimals),maxPenalty:Math.max(...penalties.map(p=>wad(p.penalty_rate_wad)??0))}:null,
   governance:governanceOf(config),indexedBlock:s?.last_indexed_block??null,eligible:Boolean(c.upstream&&v.vault_address.toLowerCase()===c.upstream),
   source:`https://app.morpho.org/robinhood-chain/vault/${v.vault_address}`,dataReason:s?null:'Current vault state unavailable'};
  result.signals=signalsOf(result);rows.push(result);
 }
 await Promise.all([1,2].map(async version=>{try{
  const list=[];let cursor=null;
  for(let page=0;page<4;page++){const r=await get(`${API}/v0/vaults-v${version}?chain_ids=${c.chainId}&limit=50${cursor?'&cursor='+encodeURIComponent(cursor):''}`);assert(Array.isArray(r.data),'Invalid Morpho discovery');list.push(...r.data);cursor=r.cursor;if(!cursor)break}
  const relevant=list.filter(v=>Number(v.chain_id)===c.chainId&&(!c.token||v.asset_address?.toLowerCase()===c.token));
  for(let i=0;i<relevant.length;i+=6)await Promise.all(relevant.slice(i,i+6).map(v=>row(v,version)));
 }catch{errors.push(`Morpho V${version} unavailable`)}}));
 rows.sort((a,b)=>(b.apy??-Infinity)-(a.apy??-Infinity));
 return {items:rows,asOf:new Date().toISOString(),source:'Morpho Read API',reason:rows.length?null:errors.join('; ')||'No vaults found for the configured asset',errors};
}
