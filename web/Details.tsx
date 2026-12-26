import AssetMark from './AssetMark';
import {ReactNode,useState} from 'react';
import {ArrowUpRight,RefreshCw} from 'lucide-react';
import {api,dollars,short,Row} from './api';
import status from '../content/status.json';
import updates from '../content/updates.json';
import changelog from '../CHANGELOG.md?raw';

export const pct=(v:number|null|undefined)=>v==null?'—':v>0&&v<.0001?'<0.01%':(v*100).toFixed(2)+'%';
export const feeText=(v:number|null|undefined)=>v==null?'None listed':pct(v);
export const amountText=(v:number|null|undefined)=>v==null?'—':new Intl.NumberFormat('en-US',{notation:v>=1e6?'compact':'standard',maximumFractionDigits:v>=1e6?1:v>=100?0:2}).format(v);
const wait=(seconds:number|null|undefined)=>seconds==null?'Not available':seconds===0?'No waiting period':seconds%86400===0?`${seconds/86400} day${seconds===86400?'':'s'}`:`${Math.round(seconds/3600)} hours`;
const byCollateral=(v:Row):[string,number][]=>Object.entries((v.markets||[]).reduce((a:Record<string,number>,m:Row)=>{const k=m.collateralSymbol||short(m.collateral);a[k]=(a[k]||0)+(m.share||0);return a},{})).sort((a:any,b:any)=>b[1]-a[1]) as [string,number][];

/** Plain-language summary calculated from the same data as the table. No model is involved. */
function breakdown(v:Row):string{
 const c=byCollateral(v).filter(([,s])=>s>=.005),unit=v.assetSymbol||'tokens';
 const source=c.length?`Yield comes from interest paid by borrowers who post ${c.slice(0,3).map(([n,s])=>`${n} (${(s*100).toFixed(0)}%)`).join(', ')}${c.length>3?` and ${c.length-3} more`:''} as collateral.`:'The source did not return the collateral behind this vault.';
 const rate=v.apy==null?'No seven-day rate is available.':`It averaged ${pct(v.apy)} a year over the last seven days${v.apyRecent==null?'':`, and ${pct(v.apyRecent)} over the last six hours`}.`;
 const exit=v.liquidity==null?'Withdrawal liquidity is not available.':`About ${amountText(v.liquidity)} of ${amountText(v.tvl)} ${unit} could be withdrawn normally at the last update, shared by all depositors.`;
 return [source,rate,exit].join(' ');
}

export function VaultCompare({vaults,asOf,signedIn,aiReady}:{vaults:Row[];asOf?:string;signedIn:boolean;aiReady:boolean}){
 const [answer,setAnswer]=useState<Row|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const key=vaults.map(v=>v.address).sort().join(),shown=answer?.key===key?answer:null;
 const explain=async()=>{setBusy(true);setError('');try{setAnswer({...await api('/api/vaults/explain',{addresses:vaults.map(v=>v.address)}),key})}catch(e:any){setError(e.message)}finally{setBusy(false)}};
 const rows:[string,(v:Row)=>ReactNode][]=[
  ['7-day average APY',v=>pct(v.apy)],['6-hour average APY',v=>pct(v.apyRecent)],['Performance fee',v=>feeText(v.performanceFee)],['Management fee / year',v=>feeText(v.managementFee)],
  ['Total assets',v=>`${amountText(v.tvl)} ${v.assetSymbol||''}`],['Withdrawable now',v=>v.liquidity==null?'—':`${amountText(v.liquidity)} (${pct(v.liquidityRatio)})`],
  ['Other exit route',v=>!v.forcedExit?'—':v.forcedExit.assets===0?'None at the last update':`Up to ${amountText(v.forcedExit.assets)} by forced exit on Morpho, penalty ${pct(v.forcedExit.maxPenalty)}`],
  ['Collateral behind the loans',v=>{const c=byCollateral(v);return c.length?<span className="collateral">{c.slice(0,5).map(([n,s])=><span key={n}><b>{n}</b><i><u style={{width:Math.max(1,s*100)+'%'}}/></i>{pct(s)}</span>)}{c.length>5&&<small>+ {c.length-5} smaller</small>}</span>:'—'}],
  ['Highest liquidation LTV',v=>v.markets?.length?pct(Math.max(...v.markets.map((m:Row)=>m.lltv))):'—'],
  ['Waiting period before higher market caps',v=>wait(v.governance?.newMarketDelaySeconds)],['Fees can rise without waiting',v=>v.governance?v.governance.feesChangeInstantly?'Yes':'No':'—'],
  ['Yield route',v=>v.eligible?'Configured':'Not enabled']
 ];
 return <section className="panel compare-panel"><h3>Side by side <span className="muted">/ up to 3 vaults</span></h3>
  <div className="table-wrap"><table><thead><tr><th/>{vaults.map(v=><th key={v.address}><span className="compare-name"><AssetMark symbol={v.assetSymbol} name={v.name}/>{v.name}</span></th>)}</tr></thead><tbody>{rows.map(([label,cell])=><tr key={label}><td>{label}</td>{vaults.map(v=><td key={v.address}>{cell(v)}</td>)}</tr>)}</tbody></table></div>
  <h3 className="breakdown-title">In plain words</h3><div className="breakdown">{vaults.map(v=><article key={v.address}><b>{v.name}</b><p>{breakdown(v)}</p>{v.signals?.length>0&&<ul>{v.signals.map((s:Row)=><li key={s.text} className={s.level}>{s.text}</li>)}</ul>}</article>)}</div>
  <p className="note">Calculated from Morpho data{asOf?` updated ${new Date(asOf).toLocaleString()}`:''}. These notes describe the data; they are not a rating. Smart-contract, oracle and stablecoin risks apply to every vault.</p>
  <div className="ai-explain"><div className="panel-heading"><h3>Explained by AI</h3><button className="button secondary" disabled={!aiReady||!signedIn||busy} onClick={explain}>{busy?'Reading the data…':shown?'Refresh explanation':'Explain the differences'} {busy?<RefreshCw className="spin" size={15}/>:<ArrowUpRight size={15}/>}</button></div>
   {shown?<><div className="ai-answer">{shown.text.split(/\n+/).map((p:string,i:number)=><p key={i}>{p}</p>)}</div>{shown.unmatched?.length>0&&<p className="note caution">Check these figures against the table above, we could not match them: {shown.unmatched.map((x:string)=>x+'%').join(', ')}.</p>}<p className="note">Written by {shown.model} from the data above on {new Date(shown.createdAt).toLocaleString()}. AI can be wrong. This is not advice; you decide and sign.</p></>:<p className="note">{!aiReady?'Not open yet. The breakdown above does not need it.':!signedIn?'Sign in with your wallet to ask. It is free and does not use your credits.':'Free, does not use your credits, and limited per day. Only public vault data is sent.'}</p>}
   {error&&<p className="note caution" role="alert">{error}</p>}</div>
 </section>;
}

const services:Record<string,string>={chat:'AI chat and API',image:'Images',video:'Video',voice:'Voice',model3d:'3D models',gpu:'GPU sessions'};
export function SpendingSummary({summary}:{summary?:Row}){
 if(!summary)return null;
 return <section className="spending"><div className="position-stats">{[['Credits from yield',summary.fromYield],['Credits from top-ups',summary.fromTopup],['Spent on services',summary.spent],['On hold',summary.held]].map(([l,v])=><div key={l}><span>{l}</span><b>{dollars(v)}</b></div>)}</div>
  {summary.agents.length>0&&<div className="spending-tables"><div className="table-wrap"><table><thead><tr><th>Used by</th><th>Requests</th><th>Spent</th><th>On hold</th></tr></thead><tbody>{summary.agents.map((r:Row)=><tr key={r.id||'owner'}><td>{r.name}</td><td>{r.requests}</td><td>{dollars(r.spent)}</td><td>{dollars(r.held)}</td></tr>)}</tbody></table></div><div className="table-wrap"><table><thead><tr><th>Service</th><th>Requests</th><th>Spent</th><th>On hold</th></tr></thead><tbody>{summary.services.map((r:Row)=><tr key={r.kind}><td>{services[r.kind]||r.kind}</td><td>{r.requests}</td><td>{dollars(r.spent)}</td><td>{dollars(r.held)}</td></tr>)}</tbody></table></div></div>}
 </section>;
}

const Out=({to,children}:{to:string;children:ReactNode})=><a href={to} target="_blank" rel="noopener noreferrer">{children} <ArrowUpRight size={12}/></a>;
export function Proof({config}:{config:Row}){
 const explorer=status.chain.explorer,address=(a:string)=>a?<Out to={`${explorer}/address/${a}`}>{short(a)}</Out>:config.version?'Not deployed':'Checking…';
 const claims:[string,ReactNode,string][]=[
  ['Vault rates, fees, collateral and liquidity are live data.',<><Out to="/api/vaults">/api/vaults</Out>, and the Morpho link on each vault row</>,'That a vault is safe, or that a rate will continue. Morpho’s index can lag, and rewards are excluded.'],
  ['The site shows which release is running.',<Out to="/api/build">/api/build</Out>,'That every feature in the release is open. See Status.'],
  ['Totals on the homepage come from stored records.',<Out to="/api/stats">/api/stats</Out>,'The number of active people. One person can sign in with several wallets.'],
  ['A real top-up was credited on mainnet.',config.paymentRouter?<Out to={`${explorer}/address/${config.paymentRouter}?tab=logs`}>Payment contract events</Out>:'Checking…','How many people use top-ups. The first one was 1 USDG from our own test wallet on 25 December 2026, and it paid for our first AI chats.'],
  ['The payment contract source is public.',config.paymentRouter?<Out to={`${explorer}/address/${config.paymentRouter}?tab=contract`}>Verified source</Out>:'Checking…','That the contract was audited. It was not.'],
  ['Real vault yield was converted into credits on mainnet.',<><Out to={`${explorer}/tx/${status.proof.yieldConversion}`}>Conversion</Out>, <Out to={`${explorer}/tx/${status.proof.yieldWithdrawal}`}>full withdrawal</Out></>,'What a deposit will earn, or that a vault cannot lose value. It was our own test wallet with 1 USDG on 25 December 2026 (UTC), and the yield converted was 0.000001 USDG.'],
  ['The yield contract source is public.',config.factory?<Out to={`${explorer}/address/${config.factory}?tab=contract`}>Verified source</Out>:config.version?'Not deployed':'Checking…','That the contract was audited. It was not.'],
  ['Current GPU offers come from Vast.ai.',<Out to="/api/compute/offers">/api/compute/offers</Out>,'That renting is open or an offer will still be available.']
 ];
 return <><section><h2>What you can check now</h2><div className="table-wrap"><table className="proof-table"><thead><tr><th>Claim</th><th>Evidence</th><th>What it does not prove</th></tr></thead><tbody>{claims.map(([a,b,c])=><tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody></table></div></section>
  <section><h2>Contracts</h2><dl className="contract-list"><dt>Yield account factory</dt><dd>{address(config.factory)}</dd><dt>Top-up contract</dt><dd>{address(config.paymentRouter)}</dd><dt>Service treasury</dt><dd>{config.treasury?address(config.treasury):(config.version?'Not configured':'Checking…')}</dd></dl><p>The contracts have automated local tests, including a vault that behaves like Morpho Vault V2. They have not been audited. Never send tokens straight to a contract address: they would not become credits. Always use the Balance page.</p></section>
  <section><h2>Not proven yet</h2><p>There is no completed GPU session to show, so renting is closed. AI chats and images are paid from credits inside Lansford, so they have no public transaction.</p></section></>;
}

export function Changelog(){
 return <>{changelog.split(/^## /m).slice(1).map(block=>{const [version,...rest]=block.trim().split('\n');return <section key={version}><h2>{version}</h2>{rest.join('\n').split(/\n{2,}/).map(x=>x.trim()).filter(Boolean).map((text,i)=>/^- /.test(text)?<ul key={i}>{text.split(/\n- |^- /).filter(Boolean).map(x=><li key={x}>{x}</li>)}</ul>:<p key={i} className={text.length<60?'log-group':undefined}>{text}</p>)}</section>})}</>;
}
export function Updates(){return <>{updates.map(u=><section key={u.version}><h2>{u.version} — {u.title}</h2><p>{u.text}</p></section>)}</>}
