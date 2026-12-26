import * as THREE from 'three';
/** Light around the hero orb: a prismatic rim on its outline, and long hairline arcs that sweep past it. */
const turnGLSL=/* glsl */`
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
`;
const rimVertex=/* glsl */`
precision highp float;
attribute float aInk;uniform float uTime,uRadius,uDepth;uniform vec2 uCenter,uTilt;varying vec3 vNormal,vPos;varying float vInk;
${turnGLSL}
float wave(vec3 p,float t){return sin(p.x*3.1+t)*sin(p.y*2.7-t*.8)+sin(p.z*3.7+p.x*1.9+t*.6)*.6;}
// The same surface as the shards, so the light sits exactly on the orb's outline.
vec3 surface(vec3 d){float swell=wave(d*1.15,uTime*.55),ridge=pow(abs(sin(d.y*7.5+swell*1.7-uTime*.5)),5.);return d*(1.+swell*.034+ridge*.062);}
void main(){
 vec3 d=normalize(position),side=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),up=cross(d,side);const float e=.03;
 vec3 p=surface(d),n=normalize(cross(surface(normalize(d+side*e))-p,surface(normalize(d+up*e))-p));n*=sign(dot(n,d)+1e-4);
 mat3 turn=rz(-.38)*rx(.42+uTilt.y)*ry(uTime*.13+uTilt.x);p=turn*p;n=normalize(turn*mix(n,d,.45));
 // Each ink lands a little further out, along one direction, as light does through a prism.
 float k=aInk-1.;vec3 q=p*uRadius*(1.016+k*.015);q.xy+=vec2(.8,.6)*k*uRadius*.012;
 vNormal=n;vPos=p;vInk=aInk;gl_Position=projectionMatrix*vec4(uCenter+q.xy,q.z-uDepth,1.);
}`;
const rimFragment=/* glsl */`
precision highp float;uniform float uGlass,uTime;varying vec3 vNormal,vPos;varying float vInk;
void main(){
 float edge=1.-clamp(normalize(vNormal).z,0.,1.),line=pow(edge,4.2),glow=pow(edge,2.)*.24;
 // Bright arcs travel slowly along the outline.
 float a=atan(vPos.y,vPos.x),sweep=.6+.5*pow(.5+.5*sin(a*2.-uTime*.35+.9),1.6);
 vec3 ink=vInk<.5?vec3(.02,.58,.42):vInk<1.5?vec3(.10,.34,.58):vec3(.56,.18,.66);
 float v=(line*1.6+glow)*sweep;gl_FragColor=vec4(ink*v*uGlass,v*.12*uGlass);
}`;

const arcVertex=/* glsl */`
precision highp float;
attribute vec2 aArc;uniform float uTime,uRadius,uDepth,uStep,uBreak;uniform vec2 uCenter,uTilt;uniform vec4 uQuiet;varying float vA;
${turnGLSL}
float pick(float n){return fract(sin(n*91.345)*47453.5);}
vec3 arc(float k,float u){
 // Wide ellipses around the orb. Each plane turns in space at its own pace, so a line keeps changing its angle and curve,
 // while the visible part also travels along the ellipse.
 float t=uTime,way=pick(k+6.)>.5?1.:-1.,a=(pick(k)+u*(.24+pick(k+3.)*.24)+t*way*(.018+pick(k+5.)*.022))*6.2831853;
 float r=1.28+pick(k+1.)*.95+.1*sin(t*.4+k*2.);
 vec3 p=vec3(cos(a)*r,sin(a)*r*(.62+pick(k+2.)*.38),sin(a*2.+k)*.1);
 mat3 plane=rz(pick(k+4.)*6.28+t*way*(.05+pick(k+8.)*.07))*rx(.5+pick(k+7.)*1.1+uTilt.y+t*(.11+pick(k+9.)*.12)*(pick(k+10.)>.5?1.:-1.))*ry(uTilt.x+t*way*(.06+pick(k+11.)*.1));
 return plane*(p*(1.+uBreak*1.4));
}
void main(){
 vec3 a=arc(aArc.x,aArc.y),b=arc(aArc.x,aArc.y+uStep);vec2 d=normalize((b-a).xy+vec2(1e-5)),q=mix(a,b,position.x).xy*uRadius+vec2(-d.y,d.x)*position.y*1.25;
 float taper=sin(aArc.y*3.14159265);float depth=.55+.45*smoothstep(-1.2,1.,a.z);vA=taper*(.26+.5*pick(aArc.x+8.))*depth*(1.-uBreak);
 vec2 seen=uCenter+q,inside=smoothstep(uQuiet.xy-90.,uQuiet.xy,seen)*(1.-smoothstep(uQuiet.zw,uQuiet.zw+110.,seen));vA*=1.-inside.x*inside.y;
 gl_Position=projectionMatrix*vec4(uCenter+q,min(mix(a,b,position.x).z*uRadius,uDepth*.7)-uDepth,1.);
}`;
const arcFragment=/* glsl */`precision mediump float;uniform float uGlass;varying float vA;void main(){gl_FragColor=vec4(vec3(.72,.88,1.)*vA*uGlass,0.);}`;

export function heroLight(uniforms:Record<string,THREE.IUniform>,small:boolean){
 const add={transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor} as const;
 const ball=new THREE.SphereGeometry(1,small?110:180,small?72:120),shell=new THREE.InstancedBufferGeometry();shell.index=ball.index;shell.setAttribute('position',ball.getAttribute('position'));
 shell.setAttribute('aInk',new THREE.InstancedBufferAttribute(new Float32Array([0,1,2]),1));shell.instanceCount=3;
 const arcs=14,parts=90,line=new Float32Array(arcs*parts*2);for(let i=0;i<arcs*parts;i++)line.set([Math.floor(i/parts)+1,(i%parts)/parts],i*2);
 const wire=new THREE.InstancedBufferGeometry();wire.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,-.5,0,1,-.5,0,1,.5,0,0,.5,0]),3));wire.setIndex([0,1,2,0,2,3]);wire.setAttribute('aArc',new THREE.InstancedBufferAttribute(line,2));wire.instanceCount=arcs*parts;
 const shellMaterial=new THREE.ShaderMaterial({vertexShader:rimVertex,fragmentShader:rimFragment,uniforms,...add,side:THREE.FrontSide}),arcMaterial=new THREE.ShaderMaterial({vertexShader:arcVertex,fragmentShader:arcFragment,uniforms:{...uniforms,uStep:{value:1/parts}},...add});
 const group=new THREE.Group();for(const m of [new THREE.Mesh(wire,arcMaterial),new THREE.Mesh(shell,shellMaterial)]){m.frustumCulled=false;m.renderOrder=2;group.add(m)}
 return {group,dispose(){ball.dispose();shell.dispose();wire.dispose();shellMaterial.dispose();arcMaterial.dispose()}};
}
