import {useEffect,useRef} from 'react';
/** Site background: slow horizontal contour lines that part and light up around the pointer. */
export default function FlowField(){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const GAP=27,STEP=16,REACH_X=210,REACH_Y=120,LIFT=30;
  let w=0,h=0,raf=0,last=0,x=0,y=0,tx=0,ty=0,power=0,target=0;
  const size=()=>{const ratio=Math.min(devicePixelRatio||1,1.5);w=innerWidth;h=innerHeight;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);draw(last)};
  function line(base:number,index:number,t:number){
   ctx!.beginPath();
   for(let px=-STEP;px<=w+STEP;px+=STEP){
    let py=base+Math.sin(px*.0042+t*.22+index*.55)*5+Math.sin(px*.0017-t*.13+index*.21)*7;
    if(power>.004){const dx=(px-x)/REACH_X,dy=(py-y)/REACH_Y;py+=dy*Math.exp(-(dx*dx+dy*dy)*.9)*LIFT*2.2*power}
    if(px<0)ctx!.moveTo(px,py);else ctx!.lineTo(px,py);
   }
   ctx!.stroke();
  }
  function draw(now:number){
   const t=reduced.matches?0:now*.001,shift=reduced.matches?0:(scrollY*.06)%GAP,first=Math.floor(scrollY*.06/GAP);
   ctx!.clearRect(0,0,w,h);ctx!.lineWidth=1;ctx!.strokeStyle='rgba(152,184,208,.105)';
   const rows=Math.ceil(h/GAP)+2;
   for(let i=-1;i<rows;i++)line(i*GAP-shift,i+first,t);
   if(power<=.004)return;
   const glow=ctx!.createRadialGradient(x,y,0,x,y,330);glow.addColorStop(0,`rgba(104,146,178,${.13*power})`);glow.addColorStop(1,'rgba(104,146,178,0)');ctx!.fillStyle=glow;ctx!.fillRect(x-330,y-330,660,660);
   const light=ctx!.createRadialGradient(x,y,20,x,y,350);light.addColorStop(0,`rgba(214,234,248,${.62*power})`);light.addColorStop(.45,`rgba(140,180,210,${.34*power})`);light.addColorStop(1,'rgba(140,180,210,0)');
   ctx!.strokeStyle=light;ctx!.lineWidth=1.25;
   for(let i=-1;i<rows;i++){const base=i*GAP-shift;if(Math.abs(base-y)<330)line(base,i+first,t)}
  }
  const frame=(now:number)=>{
   const dt=last?Math.min(80,now-last):16;last=now;
   if(!document.hidden){const follow=1-Math.exp(-dt/85),fade=1-Math.exp(-dt/240);x+=(tx-x)*follow;y+=(ty-y)*follow;power+=(target-power)*fade;draw(now)}
   raf=requestAnimationFrame(frame);
  };
  const move=(e:PointerEvent)=>{tx=e.clientX;ty=e.clientY;if(power<.02){x=tx;y=ty}target=1};
  const leave=()=>{target=0};
  const up=(e:PointerEvent)=>{if(e.pointerType!=='mouse')target=0};
  const start=()=>{cancelAnimationFrame(raf);if(reduced.matches){power=target=0;draw(0)}else raf=requestAnimationFrame(frame)};
  size();start();
  addEventListener('resize',size);addEventListener('pointermove',move,{passive:true});addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',leave,{passive:true});document.documentElement.addEventListener('pointerleave',leave);reduced.addEventListener('change',start);
  return()=>{cancelAnimationFrame(raf);removeEventListener('resize',size);removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',leave);document.documentElement.removeEventListener('pointerleave',leave);reduced.removeEventListener('change',start)};
 },[]);
 return <canvas className="flow-field" ref={ref} aria-hidden="true"/>;
}
