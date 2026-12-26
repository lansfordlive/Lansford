import {ReactNode,useEffect,useRef} from 'react';
import {clamp,scrollProgress,timeline} from './motion';

const chapters=[
 {title:<>A new purpose<br/>for your yield.</>,text:'Put realized yield to work across AI models, agents, and compute. One workspace. Your limits.'},
 {title:<>Give your yield<br/>a job.</>,text:'Compare vaults. Sign your own deposit. Convert available realized yield into service credits after settlement is verified.'},
 {title:<>Power the work.<br/>Set the limits.</>,text:'Use AI models, give agents a daily spending ceiling, or choose a GPU session. Your credit balance, under your control.'}
];

export default function Hero({children,note}:{children:ReactNode;note?:ReactNode}){
 const root=useRef<HTMLElement>(null);
 useEffect(()=>{
  const el=root.current;if(!el)return;
  const panels=Array.from(el.querySelectorAll<HTMLElement>('.hero-chapter'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let target=0,raf=0,shown=-1;
  const measure=()=>{const sticky=el.querySelector<HTMLElement>('.hero')!;target=scrollProgress(el.getBoundingClientRect().top,el.offsetHeight,sticky.offsetHeight,parseFloat(getComputedStyle(sticky).top)||0)};
  // The page scroll is already eased, so the scene follows it directly. A second easing here felt late.
  const paint=()=>{
   const current=target;if(current===shown){raf=requestAnimationFrame(paint);return}shown=current;
   const {weights,active,index,mix}=timeline(current);
   panels.forEach((panel,i)=>{const seen=clamp(weights[i]*1.7-.7);panel.style.opacity=String(seen);panel.style.transform=`translate3d(0,${((i-index-mix)*56).toFixed(2)}px,0)`;panel.style.visibility=seen>.01?'visible':'hidden';panel.style.pointerEvents=i===active?'auto':'none';panel.setAttribute('aria-hidden',String(!reduced.matches&&i!==active))});
   el.style.setProperty('--chapter-progress',String(current));el.dataset.chapter=String(active+1);raf=requestAnimationFrame(paint);
  };
  measure();raf=requestAnimationFrame(paint);window.addEventListener('scroll',measure,{passive:true});window.addEventListener('resize',measure);
  const ro=new ResizeObserver(measure);ro.observe(el);
  return()=>{cancelAnimationFrame(raf);window.removeEventListener('scroll',measure);window.removeEventListener('resize',measure);ro.disconnect()};
 },[]);
 return <section className="hero-journey" ref={root} aria-label="From yield to AI and compute" data-chapter="1"><div className="hero">
  <div className="chapter-copy-area"><div className="chapter-stage-window">{chapters.map((chapter,i)=><div className="hero-copy hero-chapter" key={i} aria-hidden={i!==0}>{i===0?<h1>{chapter.title}</h1>:<h2>{chapter.title}</h2>}<p>{chapter.text}</p></div>)}</div><div className="hero-actions">{children}</div>{note}</div>
  <div className="hero-scene-slot" aria-hidden="true"/>

 </div></section>;
}
