import {ReactNode} from 'react';
import {ArrowUpRight,Cpu,CreditCard,Layers,ListChecks,MessageSquare,Repeat2,Sparkles,Wallet} from 'lucide-react';
type L=(props:{to:string;className?:string;children:ReactNode})=>any;
const rail:[string,string,string,any,string][]=[['Vaults','USDG first','/vaults',Wallet,'ice'],['AI Studio','Models & media','/studio',MessageSquare,'violet'],['Agent Cards','Keys & limits','/agents',CreditCard,'mint'],['GPU marketplace','Dedicated compute','/compute',Cpu,'azure']];
export function ProductRail({Link}:{Link:L}){return <nav className="product-rail" aria-label="Explore products">{rail.map(([name,tag,to,Icon,tone])=><Link key={to} to={to} className={'rail-item '+tone}><span className="rail-icon"><Icon size={20}/></span><span><strong>{name}</strong><small>{tag}</small></span></Link>)}</nav>}
const items:[string,string,ReactNode,string,string,string,string,string][]=[
 ['ice','Vaults & yield',<>Let it grow.<br/>Then let it work.</>,'Compare USDG vaults side by side. Only realized yield is meant to become credits, never your principal.','/vaults','Explore vaults','vault-field','Engraving of an open vault door standing in a grain field beside stacks of coins'],
 ['violet','Models & compute',<>Set your ideas<br/>in motion.</>,'Chat, images and GPU sessions, designed to run from one credit balance.','/studio','Open AI Studio','model-orrery','Engraving of a mechanical orrery with spheres moving on nested rings'],
 ['mint','Agent Cards',<>Free to move.<br/>Never past the wall.</>,'A separate key for each agent, with a daily limit and an optional total budget.','/agents','Meet Agent Cards','agent-maze','Engraving of a round hedge maze with a key at its center and spheres finding their way']
];
export function Gallery({Link}:{Link:L}){return <section className="section gallery"><h2>Grow it. Use it.<br/><span className="muted">Keep it in bounds.</span></h2><div className="gallery-grid">{items.map(([tone,tag,title,text,to,action,art,alt])=><Link key={to} to={to} className={'gallery-card '+tone}><span className="gallery-art"><img src={`/assets/${art}.webp`} width="1120" height="840" loading="lazy" decoding="async" alt={alt}/></span><span className="gallery-tag">{tag}</span><strong>{title}</strong><span className="gallery-text">{text}</span><span className="gallery-action">{action}<ArrowUpRight size={17}/></span></Link>)}</div></section>}

const steps:[string[],string,string,string,any,string][]=[
 [['vaults'],'Compare','See rates, fees and what you could withdraw.','/vaults',Layers,'ice'],
 [['explain'],'Understand','Ask AI what sets the vaults apart.','/vaults',Sparkles,'mint'],
 [['yield','payments'],'Fund','Turn realized yield into credits, or top up.','/app/balance',Repeat2,'azure'],
 [['agents'],'Set a limit','Give each agent its own card and budget.','/agents',CreditCard,'violet'],
 [['chat'],'Use AI','Models and compute from one balance.','/studio',MessageSquare,'azure'],
 [['accounts'],'Check','Follow every charge in your activity.','/app/activity',ListChecks,'mint']
];
/** The whole product in one row. Open steps are lit; the state comes from the running server. */
export function HowItWorks({Link,ready}:{Link:L;ready:Record<string,any>}){
 const known=Boolean(ready.accounts);
 return <section className="section how-it-works"><h2>How it works.</h2><ol>{steps.map(([ids,name,text,to,Icon,tone],i)=>{const open=ids.some(id=>ready[id]?.ready);return <li key={name} className={tone+(open?' is-open':'')}><Link to={to}><span className="how-node"><Icon size={19}/></span><strong><span>{i+1}</span>{name}</strong><small>{text}</small>{known&&<em>{open?'Open':'Not open yet'}</em>}</Link></li>})}</ol></section>;
}
