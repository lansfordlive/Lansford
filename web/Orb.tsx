import {RefObject,useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {heroLight} from './light';
/** Where the orb is on screen, in CSS pixels, and what state it is in. Written by HomeMotion every frame. */
export type OrbPose={x:number;y:number;radius:number;opacity:number;burst:number;ring:number;/** 1 while the hero orb is whole; its rim and arcs fade as it bursts. */glass:number;/** Copy to keep readable: left, top, right, bottom. */quiet:[number,number,number,number]};

const vertex=/* glsl */`
precision highp float;
attribute vec3 aDir;attribute vec4 aRand;attribute float aBar;
uniform float uTime,uBurst,uRing,uRadius,uDepth,uSpread,uOpacity,uPush;uniform vec2 uCenter,uPointer,uTilt;uniform vec4 uQuiet;
varying vec3 vColor;varying float vAlpha;
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
float wave(vec3 p,float t){return sin(p.x*3.1+t)*sin(p.y*2.7-t*.8)+sin(p.z*3.7+p.x*1.9+t*.6)*.6;}
void main(){
 float t=uTime,tau=6.2831853;vec3 n,p;float size=.0165+aRand.x*.0075,glint=step(.9,aRand.w);
 if(aBar<0.){
  // Shell: a sphere with travelling ridges. It opens into a ring when uRing rises.
  float swell=wave(aDir*1.15,t*.55),ridge=pow(abs(sin(aDir.y*7.5+swell*1.7-t*.5)),5.);
  vec3 orb=aDir*(1.+swell*.034+ridge*.062);
  float a=aRand.y*tau,b=aRand.z*tau+t*.35;vec3 out1=vec3(cos(a),0.,sin(a));
  vec3 ringN=out1*cos(b)+vec3(0.,sin(b),0.);float tube=.27+.03*sin(a*6.+t);
  float k=smoothstep(aRand.x*.4,.6+aRand.x*.4,uRing);
  p=mix(orb,out1*.98+ringN*tube,k);n=normalize(mix(aDir,ringN,k));
 }else{
  // Level bars around the equator, like a meter that follows the yield.
  float a=aBar*tau,level=.5+.5*sin(aBar*37.7+t*1.5)*sin(aBar*81.7-t*1.1);level=.12+level*level*.88;
  vec3 ray=vec3(cos(a),0.,sin(a));p=ray*(1.2+aRand.x*.36+uRing*.17);n=vec3(0.,1.,0.);
  // Cells above the current level close; during the burst they all fly.
  size=.0165*max(step(aRand.x,level),smoothstep(0.,.25,uBurst));
 }
 mat3 turn=rz(-.38)*rx(.42+uTilt.y)*ry(t*.13+uTilt.x);p=turn*p;n=normalize(turn*n);
 vec3 tangent=normalize(cross(n,abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),bitangent=cross(n,tangent);
 vec3 q=p*uRadius;
 // The surface lifts away from the pointer.
 vec2 away=uCenter+q.xy-uPointer;float near=exp(-dot(away,away)/(uRadius*uRadius*.085))*step(-.1,n.z);q+=n*near*uRadius*.2*uPush;
 // Every shard leaves at its own moment, along its own path, and tumbles.
 float go=smoothstep(aRand.z*.34,.66+aRand.z*.34,uBurst),flight=go*go*.55+go*.45;
 vec3 path=normalize(n+(aRand.xyw-.5)*1.15);path.xy*=rz(go*(aRand.y-.5)*.9)[0].xy+vec2(0.,1.);
 q+=path*uSpread*flight*(.28+aRand.w*.95);q.z=min(q.z,uDepth*.74);
 float spin=aRand.y*tau+go*(aRand.x-.5)*16.,tumble=go*(aRand.w-.5)*11.;
 vec2 corner=rz(spin)[0].xy*position.x+rz(spin)[1].xy*position.y;
 vec3 face=tangent*corner.x+bitangent*corner.y*cos(tumble)+n*corner.y*sin(tumble);
 q+=face*size*uRadius*(1.+near*.5*uPush)*(1.+go*.35);
 vec4 view=vec4(uCenter+q.xy,q.z-uDepth,1.);gl_Position=projectionMatrix*view;
 // Lansford tones: mint, azure and periwinkle, with ice highlights.
 float g=clamp(.5+p.x*.34+p.y*.27,0.,1.);
 vec3 mint=vec3(.36,.80,.78),azure=vec3(.29,.61,.93),peri=vec3(.56,.60,.97),ice=vec3(.90,.96,1.);
 vec3 tone=g<.5?mix(mint,azure,g*2.):mix(azure,peri,g*2.-1.);
 float light=max(dot(n,normalize(vec3(-.45,.7,.62))),0.),front=smoothstep(-.35,.35,n.z);
 tone=mix(tone,ice,max(glint*.85,light*light*light*.62+near*.5*uPush));
 vColor=tone*mix(.17,.42+light*.78,max(front,go*.8));if(aBar>=0.)vColor=mix(tone,ice,.3+aRand.x*.4)*(.42+.58*smoothstep(-.9,.7,p.z));
 vAlpha=uOpacity*(1.-smoothstep(.62,.74,q.z/uDepth)*.6);
 vec2 seen=view.xy*uDepth/-view.z,edge=vec2(70.);vec2 inside=smoothstep(uQuiet.xy-edge,uQuiet.xy+edge*.2,seen)*(1.-smoothstep(uQuiet.zw-edge*.2,uQuiet.zw+edge,seen));
 vAlpha*=1.-.86*inside.x*inside.y;
}`;
const fragment=/* glsl */`precision mediump float;varying vec3 vColor;varying float vAlpha;void main(){gl_FragColor=vec4(vColor,vAlpha);}`;

const COLUMNS=112,CELLS=9;
function shards(count:number){
 const g=new THREE.InstancedBufferGeometry(),dir=new Float32Array(count*3),rand=new Float32Array(count*4),bar=new Float32Array(count);
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,1.15,0,-1,-.6,0,1,-.6,0]),3));
 let seed=1974;const next=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
 const shell=count-COLUMNS*CELLS;
 for(let i=0;i<count;i++){
  const y=1-2*((i%shell)+.5)/shell,r=Math.sqrt(1-y*y),a=i*2.399963;dir.set([Math.cos(a)*r,y,Math.sin(a)*r],i*3);
  const k=i-shell;rand.set([k<0?next():(k%CELLS+.5)/CELLS,next(),next(),next()],i*4);bar[i]=k<0?-1:Math.floor(k/CELLS)/COLUMNS;
 }
 g.setAttribute('aDir',new THREE.InstancedBufferAttribute(dir,3));g.setAttribute('aRand',new THREE.InstancedBufferAttribute(rand,4));g.setAttribute('aBar',new THREE.InstancedBufferAttribute(bar,1));g.instanceCount=count;return g;
}

/** One full-window canvas, three draw calls. All motion happens in the vertex shader. */
export default function Orb({pose}:{pose:RefObject<OrbPose>}){
 const host=useRef<HTMLDivElement>(null),[failed,setFailed]=useState(false);
 // Without WebGL the hero shows a still picture of the orb in its own place, so it scrolls away with the text.
 useEffect(()=>{host.current?.parentElement?.classList.toggle('no-webgl',failed)},[failed]);
 useEffect(()=>{
  const el=host.current;if(!el)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})}catch{setFailed(true);return}
  const small=innerWidth<=760,count=small?7000:14500,FOV=38;renderer.setClearColor(0,0);el.prepend(renderer.domElement);
  const geometry=shards(count),u={uTime:{value:0},uBurst:{value:1},uRing:{value:0},uRadius:{value:200},uDepth:{value:1000},uSpread:{value:900},uOpacity:{value:0},uPush:{value:0},uCenter:{value:new THREE.Vector2()},uPointer:{value:new THREE.Vector2(9999,9999)},uTilt:{value:new THREE.Vector2()},uQuiet:{value:new THREE.Vector4()},uGlass:{value:0},uBreak:{value:0}};
  const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,transparent:true,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(FOV,1,10,20000);mesh.frustumCulled=false;scene.add(mesh);const light=heroLight(u,small);scene.add(light.group);
  let w=1,h=1,raf=0,last=0,start=0,clock=4,lost=false,cleared=true,px=-9999,py=-9999,push=0,over=0;
  // Pixel units: at z = 0 one world unit is one CSS pixel. The camera sits at the origin of the shader's view space.
  let cap=small?1.5:1.75,pace=16,seen=0;
  const size=()=>{w=innerWidth;h=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,cap));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();u.uDepth.value=h/2/Math.tan(FOV*Math.PI/360);u.uSpread.value=Math.max(w,h)*.78};
  size();addEventListener('resize',size);
  const move=(e:PointerEvent)=>{if(e.pointerType==='touch')return;px=e.clientX;py=e.clientY;over=1},leave=()=>{over=0};
  addEventListener('pointermove',move,{passive:true});document.documentElement.addEventListener('pointerleave',leave);
  const onLost=(e:Event)=>{e.preventDefault();lost=true;setFailed(true)},onBack=()=>{lost=false;setFailed(false)};
  renderer.domElement.addEventListener('webglcontextlost',onLost);renderer.domElement.addEventListener('webglcontextrestored',onBack);
  const frame=(now:number)=>{
   raf=requestAnimationFrame(frame);if(document.hidden||lost){last=now;return}
   const dt=last?Math.min(60,now-last):16,p=pose.current;last=now;
   if(p.opacity<.012){if(!cleared){renderer.clear();cleared=true}return}
   if(!start)start=now;const still=reduced.matches;if(!still)clock+=dt*.001;
   // On arrival the shards gather into the orb.
   const gather=still?0:.75*Math.pow(1-Math.min(1,(now-start)/1700),3),ease=1-Math.exp(-dt/130);
   push+=((still?0:over*(1-Math.min(1,p.burst*3)))-push)*ease;
   u.uTime.value=clock;u.uBurst.value=still?0:Math.max(p.burst,gather);u.uRing.value=p.ring;u.uRadius.value=p.radius;u.uOpacity.value=p.opacity*Math.min(1,still?1:(now-start)/500);u.uPush.value=push;const lit=p.glass*(1-Math.min(1,gather*2));u.uGlass.value=lit;u.uBreak.value=1-p.glass;light.group.visible=lit>.005;
   u.uCenter.value.set(p.x-w/2,h/2-p.y);const [l,t2,r2,b2]=p.quiet;u.uQuiet.value.set(l-w/2,h/2-b2,r2-w/2,h/2-t2);u.uPointer.value.set(px-w/2,h/2-py);
   const tx=over&&!still?(px/w-.5)*.55:0,ty=over&&!still?(py/h-.5)*.32:0;u.uTilt.value.x+=(tx-u.uTilt.value.x)*ease*.5;u.uTilt.value.y+=(ty-u.uTilt.value.y)*ease*.5;
   renderer.render(scene,camera);cleared=false;
   // Slow device: draw fewer pixels instead of dropping frames.
   pace+=(dt-pace)*.04;if(++seen>90&&pace>27&&cap>.8){cap=cap>1?1:.75;seen=0;pace=16;size()}
  };
  raf=requestAnimationFrame(frame);
  return()=>{cancelAnimationFrame(raf);removeEventListener('resize',size);removeEventListener('pointermove',move);document.documentElement.removeEventListener('pointerleave',leave);light.dispose();geometry.dispose();material.dispose();renderer.dispose();renderer.domElement.remove()};
 },[pose]);
 return <div className={'orb-stage'} ref={host} aria-hidden="true"/>;
}
