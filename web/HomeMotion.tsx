import {ReactNode,useEffect,useRef} from 'react';
import Orb,{OrbPose} from './Orb';
import {clamp,heroOrb,sceneTravel,scrollProgress,smooth} from './motion';

// One orb follows the document: it bursts in the hero, then gathers again at each content slot.
export default function HomeMotion({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null),orb=useRef<OrbPose>({x:0,y:0,radius:1,opacity:0,burst:0,ring:0,glass:1,quiet:[0,0,0,0]});
 useEffect(()=>{
  const el=root.current;if(!el)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),hero=el.querySelector<HTMLElement>('.hero-journey')!,sticky=el.querySelector<HTMLElement>('.hero')!,heroSlot=el.querySelector<HTMLElement>('.hero-scene-slot')!,copy=el.querySelector<HTMLElement>('.chapter-copy-area')!;
  const slots=Array.from(el.querySelectorAll<HTMLElement>('.content-scene-slot'));
  const readingAreas=Array.from(el.querySelectorAll<HTMLElement>('.stats-list,.faq-list,.flow-intro>div:first-child,.agent-stage,.gallery,.how-it-works,.product-rail,.stats-section h2,.stats-section p,.faq-scene h2,.cta-copy'));
  const fit=(width:number,height:number)=>Math.min(width,height)*.315;
  let raf=0,last=0,visibility=1;
  const paint=(now:number)=>{
   raf=requestAnimationFrame(paint);if(document.hidden)return;
   const dt=last?Math.min(120,now-last):16;last=now;
   const vh=innerHeight,vw=innerWidth,sy=scrollY,h=heroSlot.getBoundingClientRect(),cx=h.left+h.width/2,cy=h.top+h.height/2,o=orb.current;
   const q=copy.getBoundingClientRect();o.quiet=[q.left,q.top,Math.min(q.right,q.left+500),q.bottom];
   if(reduced.matches){Object.assign(o,{x:cx,y:cy,radius:fit(h.width,h.height),opacity:h.bottom>0&&h.top<vh?1:0,burst:0,ring:0,glass:1});return}
   const offset=parseFloat(getComputedStyle(sticky).top)||0,top=hero.getBoundingClientRect().top,heroEnd=sy+top+hero.offsetHeight-sticky.offsetHeight-offset;
   if(sy<=heroEnd){
    const s=heroOrb(scrollProgress(top,hero.offsetHeight,sticky.offsetHeight,offset));
    visibility=1;Object.assign(o,{x:cx+(vw/2-cx)*s.burst*.22,y:cy,radius:fit(h.width,h.height),opacity:s.shards,burst:s.burst,ring:0,glass:1-smooth(s.burst/.3)});return;
   }
   const anchors=slots.map(slot=>{const r=slot.getBoundingClientRect();return {scroll:sy+r.top+r.height/2-vh*.52,x:r.left+r.width/2,y:vh*.52,width:fit(r.width,r.height),height:0,shape:Number(slot.dataset.shape)||0,opacity:1}}).sort((a,b)=>a.scroll-b.scroll);
   const first=anchors[0],end=anchors[anchors.length-1];
   if(sy<first.scroll){
    // Scattered after the hero, whole again when the first slot arrives.
    const from=cx+(vw/2-cx)*.22,t=clamp((sy-heroEnd)/Math.max(1,first.scroll-heroEnd)),b=1-smooth(t*1.06),a=heroOrb(1).shards;
    Object.assign(o,{x:from+(first.x-from)*smooth(t),y:first.y,radius:first.width,opacity:a+(1-a)*smooth(t*1.25-.2),burst:b,ring:first.shape,glass:0});visibility=1;return;
   }
   const pose=sceneTravel(sy,[...anchors,{...end,scroll:Math.max(end.scroll+1,sy+el.getBoundingClientRect().bottom-vh*.5),opacity:0}],vw,vh),r=pose.width*1.3;
   // Soften the orb whenever it passes over copy.
   const covered=readingAreas.some(node=>{const n=node.getBoundingClientRect();return n.top<vh&&n.bottom>offset&&pose.x-r<n.right&&pose.x+r>n.left&&pose.y-r<n.bottom&&pose.y+r>n.top});
   visibility+=((covered?.07:1)-visibility)*(1-Math.exp(-dt/90));
   Object.assign(o,{x:pose.x,y:pose.y,radius:pose.width,opacity:clamp(pose.opacity)*visibility,burst:0,ring:clamp(pose.shape),glass:0});
  };
  raf=requestAnimationFrame(paint);return()=>cancelAnimationFrame(raf);
 },[]);
 return <div className="home-experience" ref={root}><Orb pose={orb}/>{children}</div>;
}

export function useSectionReveals(path:string){
 useEffect(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let observer:IntersectionObserver|undefined;
  const nodes=Array.from(document.querySelectorAll<HTMLElement>('.section,.bottom-cta,.page-top,.page>.panel,.page>.table-wrap,.agent-overview,.workspace-shortcuts,.prose>section,footer'));
  const show=()=>nodes.forEach(node=>node.classList.add('is-revealed'));
  const setup=()=>{observer?.disconnect();if(reduced.matches){show();return}
   observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('is-revealed');observer!.unobserve(entry.target)}},{threshold:0,rootMargin:'0px 0px -65px 0px'});
   nodes.forEach((node,i)=>{node.classList.add('scroll-reveal');node.style.setProperty('--reveal-order',String(i%3));observer!.observe(node)});
  };
  setup();reduced.addEventListener('change',setup);return()=>{observer?.disconnect();reduced.removeEventListener('change',setup);nodes.forEach(node=>{node.classList.remove('scroll-reveal','is-revealed');node.style.removeProperty('--reveal-order')})};
 },[path]);
}
