'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {buildMissingActor,positionGuardLight}=require('../pages/qiaoarchitecture/missing-cast');
const {SCRIPT_DATA}=require('../pages/qiaoarchitecture/missing-script');
const ids=[...SCRIPT_DATA.actors.map(a=>a.id),'rescued'];
test('both packaged detectives and the loading model stand at the same adult scale as the cast',()=>{
 const {decodePlayerMesh}=require('../utils/qiao-imported-player');
 const {decodePackedPlayerMesh}=require('../utils/qiao-player-packed');
 const {createPlayerAvatarMesh,fitPlayerHeight,FALLBACK_REST}=require('../utils/qiao-player-model');
 const h=SCRIPT_DATA.detectiveStandingHeight;
 assert.ok(h>=1.68&&h<=1.76);
 for(const pack of [require('../pages/qiaoarchitecture/player-model-pack'),require('../pages/qiaoarchitecture/detective-female-pack')]){
  const mesh=decodePlayerMesh(decodePackedPlayerMesh(pack.mesh));
  const fit=fitPlayerHeight(h,mesh.rest);
  let bottom=Infinity,top=-Infinity;
  for(const index of mesh.indices){
   const y=(mesh.vertices[index*10+1]-fit.sole)*fit.scale;
   bottom=Math.min(bottom,y);top=Math.max(top,y);
  }
  assert.ok(Math.abs(bottom)<1e-6&&Math.abs(top-h)<1e-6);
 }
 const fallback=fitPlayerHeight(h,FALLBACK_REST);
 for(const floor of [.05,4.7]){
  const vertices=createPlayerAvatarMesh({x:0,y:floor,z:0},null,null,fallback.scale,fallback.sole);
  let lo=Infinity,hi=-Infinity;
  for(let i=1;i<vertices.length;i+=9){lo=Math.min(lo,vertices[i]);hi=Math.max(hi,vertices[i]);}
  assert.ok(Math.abs(lo-floor)<1e-6&&Math.abs(hi-floor-h)<1e-6);
 }
 assert.deepEqual(fitPlayerHeight(undefined,FALLBACK_REST,.82),{scale:.82,sole:0});
});
const subtract=(a,b)=>a.map((n,i)=>n-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
test('every speaking and rescued actor has a distinct, foot-anchored mobile mesh',()=>{
 const heights=new Set(),counts=new Set();
 for(const id of ids){
  const data=buildMissingActor(id);
  assert.equal(data.length%30,0);assert.ok(data.length/30<5000);counts.add(data.length);
  let low=Infinity,high=-Infinity;
  const kinds=new Set();
  for(let i=0;i<data.length;i+=30){
   const triangle=data.subarray(i,i+30);assert.ok(triangle.every(Number.isFinite));
   const point=j=>Array.from(triangle.subarray(j,j+3));
   const face=cross(subtract(point(10),point(0)),subtract(point(20),point(0)));
   assert.ok(Math.hypot(...face)>1e-9);
   for(const start of [0,10,20]){
    const n=point(start+3);
    assert.ok(Math.abs(Math.hypot(...n)-1)<1e-5);
    assert.ok(n.reduce((v,x,j)=>v+x*face[j],0)>0);
    assert.equal(triangle[start+9],triangle[9]);kinds.add(triangle[9]);
    low=Math.min(low,triangle[start+1]);high=Math.max(high,triangle[start+1]);
   }
  }
  assert.equal(low,0);assert.ok(high>1.58&&high<1.84);heights.add(high);
  assert.ok(Math.abs(high-SCRIPT_DATA.detectiveStandingHeight)<.08);
  assert.deepEqual([...kinds].sort(),id==='SN_GUARD'?[-1,-1.5,-2,-3,-4,-5]:[-1,-1.5,-2,-3,-4]);
 }
 assert.equal(counts.size,ids.length);assert.equal(heights.size,ids.length);
});
test('the patrol light stays inside its modelled lantern through turns and footsteps',()=>{
 const v=buildMissingActor('SN_GUARD'),paper=[];
 for(let i=0;i<v.length;i+=10)if(v[i+9]===-5)paper.push(v.slice(i,i+3));
 for(const yaw of [0,Math.PI/2,Math.PI,-.61]){
  const a={x:-3.1,y:.05,z:8.5,bob:.03,yaw},light={};
  positionGuardLight(light,a);
  const c=Math.cos(yaw+Math.PI),s=Math.sin(yaw+Math.PI);
  const world=paper.map(([x,y,z])=>[a.x+c*x+s*z,a.y+a.bob+y,a.z-s*x+c*z]);
  for(const [i,value] of [light.x,light.y,light.z].entries()){
   const axis=world.map(p=>p[i]);assert.ok(value>Math.min(...axis)&&value<Math.max(...axis));
  }
 }
});
