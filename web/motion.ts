export const clamp=(n:number,min=0,max=1)=>Math.max(min,Math.min(max,n));
export const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)};
export function timeline(progress:number){
 const p=clamp(progress)*2,index=Math.min(1,Math.floor(p)),mix=smooth((p-index-.28)/.44);
 return {index,mix,active:Math.round(index+mix),weights:[0,1,2].map(i=>i===index?1-mix:i===index+1?mix:0)};
}
/** The orb over the hero scroll: whole for the first message, burst for the second, drifting shards for the third. */
export function heroOrb(progress:number){
 const p=clamp(progress);return {burst:smooth((p-.06)/.62),shards:1-.62*smooth((p-.3)/.32)};
}
export function scrollProgress(top:number,height:number,viewport:number,offset:number){return clamp((offset-top)/Math.max(1,height-viewport))}

export type SceneAnchor={scroll:number;x:number;y:number;width:number;height:number;shape:number;opacity:number};
export function scenePose(scroll:number,anchors:SceneAnchor[]){
 if(!anchors.length)throw new Error('A scene needs an anchor');
 const points=[...anchors].sort((a,b)=>a.scroll-b.scroll);
 const first=points[0],last=points[points.length-1];
 if(scroll<=first.scroll)return {...first};if(scroll>=last.scroll)return {...last};
 const i=points.findIndex(point=>point.scroll>scroll),a=points[i-1],b=points[i],t=smooth((scroll-a.scroll)/Math.max(1,b.scroll-a.scroll));
 return {scroll,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,width:a.width+(b.width-a.width)*t,height:a.height+(b.height-a.height)*t,shape:a.shape+(b.shape-a.shape)*t,opacity:a.opacity+(b.opacity-a.opacity)*t};
}

// Travel around reading areas while changing docks; come back to each exact slot.
export function sceneTravel(scroll:number,anchors:SceneAnchor[],width:number,height:number){
 const pose=scenePose(scroll,anchors),points=[...anchors].sort((a,b)=>a.scroll-b.scroll);
 const index=points.findIndex(point=>point.scroll>scroll);
 if(index<=0)return pose;
 const a=points[index-1],b=points[index],t=clamp((scroll-a.scroll)/Math.max(1,b.scroll-a.scroll)),arc=Math.sin(Math.PI*t)**2;
 const rightA=a.x+a.width*.5>width*.55,rightB=b.x+b.width*.5>width*.55;
 if(rightA===rightB)pose.x+=arc*width*(rightA?.42:-.36);
 else{pose.y+=arc*height*.57;pose.opacity*=1-arc*.7}
 return pose;
}

