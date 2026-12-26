import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
/** Shows a finished 3D file. Drag to turn it, scroll or pinch to zoom. */
export default function ModelViewer({url}:{url:string}){
 const host=useRef<HTMLDivElement>(null),[state,setState]=useState('Loading the model…');
 useEffect(()=>{
  const el=host.current;if(!el)return;let renderer:THREE.WebGLRenderer;setState('Loading the model…');
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true})}catch{setState('This browser cannot show 3D. Download the file to open it in another app.');return}
  let alive=true,raf=0;renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.domElement.setAttribute('aria-label','Your 3D model. Drag to turn it.');renderer.domElement.setAttribute('role','img');el.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.01,100),controls=new OrbitControls(camera,renderer.domElement),room=new THREE.PMREMGenerator(renderer),env=room.fromScene(new RoomEnvironment(),.04);scene.environment=env.texture;
  controls.enableDamping=true;controls.enablePan=false;controls.autoRotate=!matchMedia('(prefers-reduced-motion: reduce)').matches;controls.autoRotateSpeed=1.4;
  const size=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()},watch=new ResizeObserver(size);watch.observe(el);size();
  new GLTFLoader().load(url,g=>{if(!alive)return;const box=new THREE.Box3().setFromObject(g.scene),center=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2||1;g.scene.position.sub(center);const root=new THREE.Group();root.add(g.scene);root.scale.setScalar(1/r);scene.add(root);camera.position.set(2.2,1.3,2.9);controls.minDistance=1.6;controls.maxDistance=7;controls.update();setState('')},undefined,()=>alive&&setState('The preview could not open this file. You can still download it.'));
  const draw=()=>{raf=requestAnimationFrame(draw);controls.update();renderer.render(scene,camera)};draw();
  return()=>{alive=false;cancelAnimationFrame(raf);watch.disconnect();controls.dispose();scene.traverse((o:any)=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){for(const v of Object.values(m))if((v as any)?.isTexture)(v as THREE.Texture).dispose();m.dispose()}});env.dispose();room.dispose();renderer.dispose();renderer.domElement.remove()};
 },[url]);
 // The canvas has its own element that React never fills, so a changing message cannot remove it.
 return <div className="model-viewer"><div className="model-canvas" ref={host}/>{state?<p role="status">{state}</p>:null}</div>;
}
