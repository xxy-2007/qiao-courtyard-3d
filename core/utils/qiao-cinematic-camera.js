'use strict';
// A fixed-lens, three-quarter follow camera. This module has no rendering or
// platform dependencies; it is also used by the camera regression checks.
const TAU=Math.PI*2;
const finite=(v,f)=>Number.isFinite(v)?v:f;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const angleDelta=(a,b)=>((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;

function cameraSettings(options){
 const o=options||{};
 return {azimuth:finite(o.azimuth,.70),elevation:clamp(finite(o.elevation,.76),.47,1.12),
  distance:clamp(finite(o.distance,8.8),3.2,14),targetHeight:clamp(finite(o.targetHeight,.92),.5,1.55),
  followRate:clamp(finite(o.followRate,9),2,24),reducedMotion:!!o.reducedMotion};
}
function anchorFor(player,settings){
 const p=player||{};return[finite(p.x,0),finite(p.y,0)+settings.targetHeight,finite(p.z,0)];
}
function desiredEye(target,settings){
 const horizontal=Math.cos(settings.elevation)*settings.distance;
 return[target[0]+Math.sin(settings.azimuth)*horizontal,target[1]+Math.sin(settings.elevation)*settings.distance,
  target[2]+Math.cos(settings.azimuth)*horizontal];
}
// Entry distance along a segment, with a small camera-body clearance. An
// obstacle containing the anchor is ignored: a low prop must not collapse the
// camera to the player's face. The walk collision system handles the player.
function boxEntry(start,end,box,margin){
 const mins=[finite(box.minX,Infinity)-margin,finite(box.minY,0)-margin,finite(box.minZ,Infinity)-margin];
 const maxs=[finite(box.maxX,-Infinity)+margin,finite(box.maxY,4)+margin,finite(box.maxZ,-Infinity)+margin];
 if(mins.some((v,i)=>v>maxs[i]))return 1;
 if(start.every((v,i)=>v>=mins[i]&&v<=maxs[i]))return 1;
 let low=0,high=1;
 for(let axis=0;axis<3;axis++){
  const d=end[axis]-start[axis];
  if(Math.abs(d)<1e-8){if(start[axis]<mins[axis]||start[axis]>maxs[axis])return 1;continue;}
  const a=(mins[axis]-start[axis])/d,b=(maxs[axis]-start[axis])/d;
  low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));if(low>high)return 1;
 }
 return low;
}
function cameraClearance(anchor,desired,colliders){
 let fraction=1;const obstacles=Array.isArray(colliders)?colliders:[];
 const minX=Math.min(anchor[0],desired[0])-.18,maxX=Math.max(anchor[0],desired[0])+.18;
 const minZ=Math.min(anchor[2],desired[2])-.18,maxZ=Math.max(anchor[2],desired[2])+.18;
 for(let i=0;i<obstacles.length;i++){
  const c=obstacles[i];if(!c||c.kind==='garden-water'||finite(c.maxY,4)<anchor[1]+.02||
   c.maxX<minX||c.minX>maxX||c.maxZ<minZ||c.minZ>maxZ)continue;
  fraction=Math.min(fraction,boxEntry(anchor,desired,c,.16));
 }
 const length=Math.hypot(desired[0]-anchor[0],desired[1]-anchor[1],desired[2]-anchor[2])||1;
 return fraction<1?clamp(fraction-.08/length,.035,1):1;
}
function selectCameraObstacles(colliders,player,radius){
 const p=player||{},r=clamp(finite(radius,18),4,32),x=finite(p.x,0),z=finite(p.z,0),y=finite(p.y,0);
 return (Array.isArray(colliders)?colliders:[]).filter(c=>c&&c.kind!=='garden-water'&&
  finite(c.maxY,4)>y+.9&&c.minX<x+r&&c.maxX>x-r&&c.minZ<z+r&&c.maxZ>z-r);
}
function finishState(eye,target,settings,clearance,settled){
 const length=Math.hypot(target[0]-eye[0],target[1]-eye[1],target[2]-eye[2])||1;
 return{eye,target,forward:target.map((v,i)=>(v-eye[i])/length),azimuth:settings.azimuth,
  elevation:settings.elevation,distance:settings.distance,clearance,occluded:clearance<.985,settled};
}
function createChaseCamera(player,options,colliders){
 const settings=cameraSettings(options),target=anchorFor(player,settings),desired=desiredEye(target,settings);
 const clearance=colliders?cameraClearance(target,desired,colliders):1;
 const eye=target.map((v,i)=>mix(v,desired[i],clearance));
 return finishState(eye,target,settings,clearance,true);
}
function stepChaseCamera(previous,player,colliders,deltaSeconds,options){
 if(!previous)return createChaseCamera(player,options,colliders);
 const settings=cameraSettings(options),dt=clamp(finite(deltaSeconds,0),0,.10);
 const requestedAzimuth=settings.azimuth,requestedElevation=settings.elevation,requestedDistance=settings.distance;
 const anchor=anchorFor(player,settings),snap=settings.reducedMotion;
 const t=snap?1:1-Math.exp(-settings.followRate*dt);
 settings.azimuth=finite(previous.azimuth,settings.azimuth)+angleDelta(finite(previous.azimuth,settings.azimuth),settings.azimuth)*t;
 settings.elevation=mix(finite(previous.elevation,settings.elevation),settings.elevation,t);
 settings.distance=mix(finite(previous.distance,settings.distance),settings.distance,t);
 let target=previous.target.map((v,i)=>mix(v,anchor[i],t));
 // A warp, room shortcut or load should not sweep a camera through the whole
 // courtyard. Only ordinary walking has a follow lag.
 if(Math.hypot(...anchor.map((v,i)=>v-previous.target[i]))>12)target=anchor;
 const desired=desiredEye(target,settings),allowed=cameraClearance(target,desired,colliders);
 // Wall entry is immediate. Returning to the wide shot is damped, preventing
 // the common rapid zoom-in/zoom-out at a doorway edge.
 const prior=finite(previous.clearance,1);
 const clearance=allowed<prior||snap?allowed:mix(prior,allowed,1-Math.exp(-5*dt));
 const eye=target.map((v,i)=>mix(v,desired[i],clearance));
 const error=Math.hypot(...anchor.map((v,i)=>v-target[i]));
 const viewError=Math.abs(angleDelta(settings.azimuth,requestedAzimuth))+Math.abs(settings.elevation-requestedElevation)+
  Math.abs(settings.distance-requestedDistance);
 return finishState(eye,target,settings,clearance,error<.002&&viewError<.002&&Math.abs(allowed-clearance)<.002);
}
module.exports={createChaseCamera,stepChaseCamera,cameraClearance,selectCameraObstacles};
