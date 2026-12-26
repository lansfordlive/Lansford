import {CSSProperties,useEffect,useRef,useState} from 'react';
import {Pause,Play} from 'lucide-react';
import BrandMark from './BrandMark';
export type Kind='research'|'coding'|'creative';
const kinds:{id:Kind;name:string;art:string;work:[string,number][]}[]=[
 {id:'research',name:'Research',art:'model-orrery',work:[['Summarize 12 papers',.42],['Compare sources',.18],['Chat',.06],['Draft a brief',.31],['Check citations',.22]]},
 {id:'coding',name:'Coding',art:'agent-maze',work:[['Review a pull request',.36],['Write tests',.27],['Explain an error',.09],['GPU build, 20 min',.58],['Refactor a module',.33]]},
 {id:'creative',name:'Creative',art:'vault-field',work:[['Product image',.24],['Three variations',.52],['Caption set',.07],['Poster concept',.29],['Image edit',.21]]}
];
const usd=(v:number)=>'$'+v.toFixed(2);

/** The card itself. The engraving lights up around the pointer. */
export function AgentCard({kind='research',limit,className='',paused=false}:{kind?:Kind;limit?:string;className?:string;paused?:boolean}){
 const k=kinds.find(x=>x.id===kind)!,art={'--art':`url(/assets/${k.art}.webp)`} as CSSProperties;
 return <div className={`agent-card ${kind} ${paused?'is-paused':''} ${className}`} style={art}><div className="agent-card-art"/><div className="agent-card-light"/><div className="agent-card-shine"/>
  <div className="agent-card-row"><span className="agent-card-name">{k.name}<small>Agent Card</small></span><BrandMark/></div>
  <div className="agent-card-row end"><span className="agent-card-key">lf_ •••• •••• ••••</span><span className="agent-card-limit">{paused?'Paused':limit||'You set the limit'}</span></div></div>;
}

/** Pointer tilt shared by every card. */
export function Tilt({children,className=''}:{children:React.ReactNode;className?:string}){
 const ref=useRef<HTMLDivElement>(null),set=(x:number,y:number)=>{const s=ref.current?.style;if(!s)return;s.setProperty('--tx',((y-.5)*-18).toFixed(2)+'deg');s.setProperty('--ty',((x-.5)*24).toFixed(2)+'deg');s.setProperty('--lx',(x*100).toFixed(1)+'%');s.setProperty('--ly',(y*100).toFixed(1)+'%')};
 return <div ref={ref} className={'tilt '+className} onPointerMove={e=>{if(e.pointerType==='touch'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=e.currentTarget.getBoundingClientRect();set(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)))}} onPointerLeave={()=>set(.5,.5)}>{children}</div>;
}

const TICKS=84;
/** An example of a daily limit at work. Every number here is illustrative and labelled as such. */
export default function AgentStage({link}:{link:React.ReactNode}){
 const [active,setActive]=useState(0),[limit,setLimit]=useState(2),[paused,setPaused]=useState(false),[spent,setSpent]=useState(.6),[event,setEvent]=useState<{id:number;text:string;cost:number;blocked:boolean}|null>(null),[visible,setVisible]=useState(false);
 const root=useRef<HTMLElement>(null),step=useRef(0),spentRef=useRef(.6),kind=kinds[active],stopped=Boolean(event?.blocked);
 useEffect(()=>{const el=root.current;if(!el)return;const o=new IntersectionObserver(([e])=>setVisible(e.isIntersecting),{threshold:.3});o.observe(el);return()=>o.disconnect()},[]);
 const reset=(value=0)=>{spentRef.current=value;setSpent(value);setEvent(null)};
 useEffect(()=>{
  if(!visible||paused||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  let timer=0;const tick=()=>{const n=step.current++,[text,cost]=kind.work[n%kind.work.length],over=spentRef.current+cost>limit;
   if(over){setEvent({id:n,text,cost,blocked:true});timer=window.setTimeout(()=>{reset();timer=window.setTimeout(tick,900)},3200);return}
   spentRef.current+=cost;setSpent(spentRef.current);setEvent({id:n,text,cost,blocked:false});timer=window.setTimeout(tick,1500)};
  timer=window.setTimeout(tick,700);return()=>clearTimeout(timer);
 },[visible,paused,limit,active]);
 const lit=Math.round(Math.min(1,spent/limit)*TICKS);
 return <section className="section agent-stage" ref={root}><div className="agent-stage-copy"><h2>A budget for<br/>every possibility.</h2><p>Give every agent its own card. It works freely up to the limit you set, and stops there.</p>
   <div className="agent-tabs" role="group" aria-label="Example agents">{kinds.map((k,i)=><button key={k.id} aria-pressed={i===active} onClick={()=>{setActive(i);reset()}}>{k.name}</button>)}</div>
   <label className="agent-range"><span>Daily limit<b>{usd(limit)}</b></span><input type="range" min="1" max="5" step="0.5" value={limit} style={{'--fill':(limit-1)/4*100+'%'} as CSSProperties} onChange={e=>{setLimit(Number(e.target.value));reset()}}/></label>
   <div className="agent-stage-actions">{link}<button className="button secondary" onClick={()=>setPaused(!paused)}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Resume agent':'Pause agent'}</button></div></div>
  <div className={'agent-dial '+(stopped?'is-stopped ':'')+(paused?'is-paused':'')}>
   <svg viewBox="0 0 600 600" aria-hidden="true">{Array.from({length:TICKS},(_,i)=>{const a=(i/TICKS)*Math.PI*2-Math.PI/2,on=i<lit,r=on?289:281;return <line key={i} className={on?'on':''} x1={300+Math.cos(a)*266} y1={300+Math.sin(a)*266} x2={300+Math.cos(a)*r} y2={300+Math.sin(a)*r} style={{transitionDelay:(i%12)*12+'ms'}}/>})}<circle cx="300" cy="300" r="246"/></svg>
   <Tilt className="agent-deck">{kinds.map((k,i)=>{const pos=(i-active+kinds.length)%kinds.length;return <div key={k.id} className={'agent-slot p'+pos} aria-hidden={pos!==0}><AgentCard kind={k.id} paused={paused&&pos===0} limit={usd(limit)+' / day'}/></div>})}</Tilt>
   <div className="agent-meter"><b>{usd(spent)}</b><span>of {usd(limit)} used today</span></div>
   {event&&!paused&&<div key={event.id} className={'agent-event '+(event.blocked?'blocked':'')}><span>{event.text}</span><b>{event.blocked?'Stopped at limit':'−'+usd(event.cost)}</b></div>}
   <span className="example-tag">Example</span>
  </div></section>;
}
