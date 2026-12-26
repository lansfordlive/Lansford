import test from 'node:test';
import a from 'node:assert/strict';
import {heroOrb,timeline,scrollProgress,scenePose,sceneTravel} from '../web/motion.ts';
test('scroll chapter timeline clamps and reverses with the document position',()=>{
 a.equal(scrollProgress(89,2400,800,89),0);
 a.equal(scrollProgress(-711,2400,800,89),.5);
 a.equal(scrollProgress(-1511,2400,800,89),1);
 a.equal(scrollProgress(-4000,2400,800,89),1);
 a.equal(scrollProgress(200,2400,800,89),0);
 a.equal(scrollProgress(0,800,800,89),1);
});
test('the shared scene reaches every content anchor and reverses without drift',()=>{
 const points=[
  {scroll:1600,x:600,y:89,width:800,height:700,shape:1,opacity:1},
  {scroll:2800,x:720,y:240,width:520,height:470,shape:.5,opacity:1},
  {scroll:3800,x:650,y:220,width:650,height:520,shape:1,opacity:1},
  {scroll:4600,x:100,y:320,width:390,height:310,shape:.12,opacity:1},
  {scroll:5700,x:140,y:300,width:420,height:330,shape:.7,opacity:1},
  {scroll:6500,x:720,y:260,width:520,height:430,shape:1,opacity:1},
  {scroll:6800,x:720,y:260,width:520,height:430,shape:1,opacity:0}
 ];
 for(const point of points){const pose=sceneTravel(point.scroll,points,1363,936);for(const k of ['x','y','width','height','shape','opacity'])a.ok(Math.abs(pose[k]-point[k])<.000001,k)}
 for(let y=0;y<7500;y+=37){const p=sceneTravel(y,points,1363,936);for(const k of ['x','y','width','height','shape','opacity'])a.ok(Number.isFinite(p[k]),k);a.ok(p.width>0&&p.height>0);a.ok(p.shape>=0&&p.shape<=1);a.ok(p.opacity>=0&&p.opacity<=1)}
 a.deepEqual(sceneTravel(3250,points,1363,936),sceneTravel(3250,[...points].reverse(),1363,936));
 a.equal(scenePose(-1,points).shape,1);a.equal(scenePose(8000,points).opacity,0);
 const route=sceneTravel(3300,points,1363,936);a.ok(route.x>scenePose(3300,points).x+400,'right-side travel stays outside reading columns');
});

test('chapter copy keeps its timing while the orb bursts once',()=>{
 for(const [p,active] of [[0,0],[.5,1],[1,2],[.5,1],[0,0]]){const c=timeline(p);a.equal(c.active,active);a.equal(c.weights[active],1);a.equal(c.weights.filter(w=>w>0).length,1)}
 const start=heroOrb(0),end=heroOrb(1);a.deepEqual([start.burst,start.shards],[0,1]);a.equal(end.burst,1);a.ok(end.shards>.2&&end.shards<.5);
 let last=-1;for(let i=0;i<=200;i++){const s=heroOrb(i/200);a.ok(s.burst>=last,'burst only grows with the scroll');last=s.burst;a.ok(timeline(i/200).weights.some(w=>w>=.5),'copy never becomes blank')}
 a.deepEqual(heroOrb(-1),start);a.deepEqual(heroOrb(2),end);
});
