import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {ArrowDown,Box,Film,Mic} from 'lucide-react';
import {api,type Row} from './api';
const ModelViewer=lazy(()=>import('./ModelViewer'));
export type MediaKind='video'|'voice'|'model3d';
export const mediaTabs:Record<MediaKind,{label:string;icon:typeof Film;noun:string;closed:string;title:string;text:string;ask:string;placeholder:string;working:string;chips:string[]}>={
 video:{label:'Video',icon:Film,noun:'video',closed:'Video is not open yet.',title:'Set the scene.',text:'Describe a shot and get a six-second video with sound.',ask:'Video prompt',placeholder:'Describe the scene, the light and the camera…',working:'Making your video',chips:['A paper boat drifting down a rainy street at dusk.','Slow camera move over calm water under a full moon.','A small robot watering plants in a sunlit greenhouse.']},
 voice:{label:'Voice',icon:Mic,noun:'recording',closed:'Voice is not open yet.',title:'Give the words a voice.',text:'Write up to 1,000 characters and hear them in English.',ask:'Text to speak',placeholder:'Write what the voice should say…',working:'Recording your text',chips:['Welcome back. Here is what changed since yesterday.','Your report is ready. It takes about two minutes to read.','Take a slow breath in, and let it go.']},
 model3d:{label:'3D',icon:Box,noun:'3D model',closed:'3D is not open yet.',title:'Describe an object. Hold it from every side.',text:'You get a textured GLB file for games, design tools and the web.',ask:'3D prompt',placeholder:'Describe one object, its shape and material…',working:'Shaping your model',chips:['A worn leather armchair with wooden legs.','A small brass desk lamp.','A smooth ceramic teapot with a bamboo handle.']}
};
export const isMedia=(t:string):t is MediaKind=>t in mediaTabs;
/** One finished file: image, video, sound or 3D model. */
export function Output({kind,url,open=true}:{kind:string;url:string;open?:boolean}){
 const [show,setShow]=useState(open);
 if(kind==='video')return <video src={url} controls playsInline preload="metadata"/>;
 if(kind==='voice')return <audio src={url} controls preload="metadata"/>;
 if(kind==='model3d')return show?<Suspense fallback={<div className="model-viewer"><p>Loading the model…</p></div>}><ModelViewer url={url}/></Suspense>:<button className="model-open" onClick={()=>setShow(true)}><Box size={26}/>Show 3D model</button>;
 return <img src={url} alt="Your generated image"/>;
}
/** Files being made keep going on the server, so this list also finds them again after a reload. */
export function useJobs(owner:string|null|undefined,done:()=>void){
 const [jobs,setJobs]=useState<Row[]>([]),working=jobs.some(j=>j.state==='working'),before=useRef(false),finish=useRef(done);finish.current=done;
 const load=useCallback(()=>owner?api('/api/media').then(x=>setJobs(x.items)).catch(()=>{}):Promise.resolve(setJobs([])),[owner]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{if(!working)return;const t=setInterval(load,3000);return()=>clearInterval(t)},[working,load]);
 useEffect(()=>{if(before.current&&!working)finish.current();before.current=working},[working]);
 return {jobs,load};
}
export function MediaStage({kind,jobs,onPick}:{kind:MediaKind;jobs:Row[];onPick:(t:string)=>void}){
 const t=mediaTabs[kind],job=jobs.find(j=>j.kind===kind&&(j.state!=='done'||j.url));
 if(job?.state==='working')return <div className="studio-welcome media-working" role="status"><span className="media-pulse"><t.icon size={30}/></span><h2>{t.working}.</h2><p>This can take a few minutes. You can leave this page. The file will wait for you in Saved outputs.</p></div>;
 if(job?.state==='done')return <div className="generated-output"><Output kind={kind} url={job.url} key={job.id}/><a href={job.url} download>Download {t.noun} <ArrowDown size={14}/></a></div>;
 return <div className="studio-welcome">{job?.state==='failed'?<p className="media-failed" role="alert">{job.error}</p>:<img className="studio-mark" src="/assets/logo-mark.png" alt=""/>}<h2>{t.title}</h2><p>{t.text}</p><div className="prompt-chips">{t.chips.map(x=><button key={x} onClick={()=>onPick(x)}>{x}</button>)}</div></div>;
}
