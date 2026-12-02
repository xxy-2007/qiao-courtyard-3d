'use strict';
// A compact fictional 1911 investigator, authored for the in-app courtyard.
// It deliberately uses one opaque, vertex-colour draw and no skinning shader,
// external model download, texture atlas or per-character material switches.
const TAU=Math.PI*2,POSES=16;
const {createMotionState,stepMotionState,solvePlayerPose}=require('./qiao-player-motion');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(v)?v:f;
const C={coat:[.16,.215,.235],seam:[.285,.33,.335],trouser:[.12,.145,.155],shoe:[.085,.09,.085],
 skin:[.72,.52,.36],hair:[.095,.105,.10],scarf:[.76,.66,.43],brass:[.63,.48,.25],bag:[.31,.20,.12]};
const cache=[];let idle;
const FALLBACK_REST={sole:.055,crown:1.64};

// A single uniform scale, applied after posing. The world anchor is the floor
// under the feet, including when the scene is on a raised floor or a roof.
function fitPlayerHeight(height,rest,defaultScale=1){
 if(!(height>0&&Number.isFinite(height)&&rest&&rest.crown>rest.sole))return {scale:defaultScale,sole:0};
 return {scale:height/(rest.crown-rest.sole),sole:rest.sole};
}

function localMesh(phase,stride){
 const out=[],swing=Math.sin(phase)*.43*stride,bob=Math.abs(Math.sin(phase))*.018*stride;
 const turn=(p,pivot,angle)=>{const y=p[1]-pivot[1],z=p[2]-pivot[2],c=Math.cos(angle),s=Math.sin(angle);
  return[p[0],pivot[1]+y*c-z*s,pivot[2]+y*s+z*c];};
 function tri(a,b,c,color){
  const u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
  [a,b,c].forEach(p=>out.push(p[0],p[1]+bob,p[2],n[0]/l,n[1]/l,n[2]/l,...color));
 }
 const quad=(a,b,c,d,color)=>{tri(a,b,c,color);tri(a,c,d,color);};
 function box(x,y,z,w,h,d,color,pivot,angle){
  const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
  const p=(i,j,k)=>pivot?turn([i,j,k],pivot,angle):[i,j,k];
  quad(p(a,y,e),p(b,y,e),p(b,t,e),p(a,t,e),color);
  quad(p(b,y,c),p(a,y,c),p(a,t,c),p(b,t,c),color);
  quad(p(b,y,e),p(b,y,c),p(b,t,c),p(b,t,e),color);
  quad(p(a,y,c),p(a,y,e),p(a,t,e),p(a,t,c),color);
  quad(p(a,t,e),p(b,t,e),p(b,t,c),p(a,t,c),color);
  quad(p(a,y,c),p(b,y,c),p(b,y,e),p(a,y,e),color);
 }
 // Elliptical rings with bevelled shoulders make a clear long-coat silhouette
 // while retaining fewer than 400 triangles including hands, face and satchel.
 function rings(rows,color,segments){
  segments=segments||8;const rowsPoints=rows.map(r=>Array.from({length:segments},(_,i)=>{
   const a=i*TAU/segments+Math.PI/8;return[Math.sin(a)*r[1],r[0],Math.cos(a)*r[2]];}));
  for(let j=0;j<rowsPoints.length-1;j++)for(let i=0;i<segments;i++){
   const n=(i+1)%segments;quad(rowsPoints[j][i],rowsPoints[j][n],rowsPoints[j+1][n],rowsPoints[j+1][i],color);
  }
  for(let i=0;i<segments;i++){
   const n=(i+1)%segments;tri([0,rows[0][0],0],rowsPoints[0][n],rowsPoints[0][i],color);
   const last=rowsPoints.length-1;tri([0,rows[last][0],0],rowsPoints[last][i],rowsPoints[last][n],color);
  }
 }
 [-1,1].forEach(side=>{
  const x=side*.105,hip=[x,.78,0],legAngle=swing*side;
  box(x,.15,0,.155,.64,.17,C.trouser,hip,legAngle);
  box(x,FALLBACK_REST.sole,-.055,.17,.13,.29,C.shoe,hip,legAngle);
 });
 rings([[.65,.255,.16],[1.17,.215,.145],[1.30,.18,.13]],C.coat);
 // Offset overlap and small brass fasteners read as clothing at close range.
 box(.018,.74,-.155,.024,.46,.012,C.seam);
 for(let i=0;i<3;i++)box(.048,1.04-i*.115,-.156,.024,.024,.016,C.brass);
 [-1,1].forEach(side=>{
  const x=side*.255,shoulder=[x,1.22,0],angle=-swing*side*.70;
  box(x,.78,0,.12,.43,.15,C.coat,shoulder,angle);
  box(x,.70,-.008,.10,.10,.11,C.skin,shoulder,angle);
 });
 rings([[1.30,.09,.09],[1.36,.085,.08]],C.scarf,8);
 rings([[1.36,.105,.09],[1.47,.13,.115],[1.57,.115,.10]],C.skin,8);
 rings([[1.53,.12,.10],[1.61,.115,.10],[FALLBACK_REST.crown,.085,.075]],C.hair,8);
 // A small nose faces local -Z. World yaw is applied below with the same
 // convention as movement: [sin(yaw), 0, -cos(yaw)].
 box(0,1.435,-.119,.035,.045,.027,C.skin);
 box(-.20,.80,.105,.13,.23,.16,C.bag);
 box(-.20,.995,.105,.14,.045,.17,C.scarf);
 return new Float32Array(out);
}
function poseAt(index){
 index=((index%POSES)+POSES)%POSES;
 if(!cache[index])cache[index]=localMesh(index*TAU/POSES,1);
 return cache[index];
}
function createPlayerAnimation(player){
 return createMotionState(player);
}
function stepPlayerAnimation(previous,player,deltaSeconds){
 return stepMotionState(previous,player,deltaSeconds);
}
function createPlayerAvatarMesh(player,animation,reuse,scale=1,sole=0){
 const p=player||{},a=animation||createPlayerAnimation(p);if(!idle)idle=localMesh(0,0);
 const f=((finite(a.phase,0)%TAU)+TAU)%TAU/TAU*POSES,index=Math.floor(f),blend=f-index;
 const first=poseAt(index),second=poseAt(index+1),stride=clamp(finite(a.stride,0),0,1);
 const out=reuse instanceof Float32Array&&reuse.length===idle.length?reuse:new Float32Array(idle.length);
 const yaw=finite(a.renderYaw,finite(a.facingYaw,finite(p.yaw,0))),cos=Math.cos(yaw),sin=Math.sin(yaw),x=finite(p.x,0),y=finite(p.y,0),z=finite(p.z,0),renderScale=Number.isFinite(scale)&&scale>0?scale:1;
 const cross=a.thresholdStep?solvePlayerPose({...a,rigScale:renderScale}):null;
 for(let i=0;i<out.length;i+=9){
  const value=k=>idle[i+k]+(first[i+k]+(second[i+k]-first[i+k])*blend-idle[i+k])*stride;
  let px=value(0),py=value(1),pz=value(2),nx=value(3),ny=value(4),nz=value(5);
  if(cross&&i<144*9){
   // The two leg-and-shoe pairs are the first four boxes of the fallback mesh.
   const angles=idle[i]<0?cross.leftLeg:cross.rightLeg,h=idle[i+1];
   py=h;pz=idle[i+2];ny=idle[i+4];nz=idle[i+5];
   for(const [pivot,angle] of [[.115,h<.19?angles[2]:0],[.45,h<.46?angles[1]:0],[.84,angles[0]]]){
    const c=Math.cos(angle),s=Math.sin(angle),dy=py-pivot;
    [py,pz]=[pivot+dy*c-pz*s,dy*s+pz*c];[ny,nz]=[ny*c-nz*s,ny*s+nz*c];
   }
  }
  if(cross)py+=cross.body[0];
  const nl=Math.hypot(nx,ny,nz)||1;
  out[i]=x+(cos*px-sin*pz)*renderScale;out[i+1]=y+(py-sole)*renderScale;out[i+2]=z+(sin*px+cos*pz)*renderScale;
  out[i+3]=(cos*nx-sin*nz)/nl;out[i+4]=ny/nl;out[i+5]=(sin*nx+cos*nz)/nl;
  out[i+6]=idle[i+6];out[i+7]=idle[i+7];out[i+8]=idle[i+8];
 }
 return out;
}
module.exports={createPlayerAnimation,stepPlayerAnimation,createPlayerAvatarMesh,fitPlayerHeight,FALLBACK_REST};
