'use strict';

// The diorama lens stays at its requested radius. The current renderer preserves
// foreground architecture and highlights hidden actors; the legacy cut helper
// below remains available for explicitly selected teaching views.
const TAU=Math.PI*2,DEG=Math.PI/180;
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const mix=(from,to,t)=>from+(to-from)*t;
const wrap=angle=>((angle+Math.PI)%TAU+TAU)%TAU-Math.PI;
const angleDelta=(from,to)=>wrap(to-from);
const validPoint=point=>Array.isArray(point)&&point.length>=3&&point.slice(0,3).every(Number.isFinite);

function settingsFor(options){
 const o=options||{};
 return {azimuth:wrap(finite(o.azimuth,Math.PI/4)),
  elevation:clamp(finite(o.elevation,40*DEG),35*DEG,45*DEG),
  distance:clamp(finite(o.distance,18),10,50),
  targetHeight:clamp(finite(o.targetHeight,.65),0,2),
  followRate:clamp(finite(o.followRate,10),1,30),
  rotationRate:clamp(finite(o.rotationRate,8),1,30),
  zoomRate:clamp(finite(o.zoomRate,8),1,30),
  reducedMotion:!!o.reducedMotion,focus:validPoint(o.focus)?o.focus.slice(0,3):null};
}
function anchorFor(player,settings){
 if(settings.focus)return settings.focus;
 const p=player||{};
 return [finite(p.x,0),finite(p.y,0)+settings.targetHeight,finite(p.z,0)];
}
function frameFor(target,settings,settled){
 const horizontal=Math.cos(settings.elevation),vertical=Math.sin(settings.elevation);
 const offset=[Math.sin(settings.azimuth)*horizontal,vertical,Math.cos(settings.azimuth)*horizontal];
 return {eye:target.map((value,index)=>value+offset[index]*settings.distance),
  target,forward:offset.map(value=>-value),azimuth:settings.azimuth,
  elevation:settings.elevation,distance:settings.distance,settled};
}

function createIsometricCamera(player,options){
 const settings=settingsFor(options);
 return frameFor(anchorFor(player,settings),settings,true);
}

function stepIsometricCamera(previous,player,deltaSeconds,options){
 if(!previous||!validPoint(previous.target))return createIsometricCamera(player,options);
 const settings=settingsFor(options),anchor=anchorFor(player,settings);
 const dt=clamp(finite(deltaSeconds,0),0,.25),snap=settings.reducedMotion;
 const follow=snap?1:1-Math.exp(-settings.followRate*dt);
 const rotation=snap?1:1-Math.exp(-settings.rotationRate*dt);
 const zoom=snap?1:1-Math.exp(-settings.zoomRate*dt);
 const requestedAzimuth=settings.azimuth,requestedElevation=settings.elevation,requestedDistance=settings.distance;
 const previousAzimuth=wrap(finite(previous.azimuth,settings.azimuth));
 settings.azimuth=wrap(previousAzimuth+angleDelta(previousAzimuth,settings.azimuth)*rotation);
 settings.elevation=mix(clamp(finite(previous.elevation,settings.elevation),35*DEG,45*DEG),settings.elevation,rotation);
 settings.distance=mix(clamp(finite(previous.distance,settings.distance),10,50),settings.distance,zoom);
 // A room shortcut or restored save must not drag the camera through every
 // intervening courtyard. Ordinary walking retains the damped follow motion.
 const warped=Math.hypot(...anchor.map((value,index)=>value-previous.target[index]))>30;
 let target=warped||snap?anchor:previous.target.map((value,index)=>mix(value,anchor[index],follow));
 const targetError=Math.hypot(...anchor.map((value,index)=>value-target[index]));
 const angleError=Math.abs(angleDelta(settings.azimuth,requestedAzimuth));
 const elevationError=Math.abs(settings.elevation-requestedElevation);
 const zoomError=Math.abs(settings.distance-requestedDistance);
 const settled=targetError<.0005&&angleError<.00005&&elevationError<.00005&&zoomError<.0005;
 if(settled){target=anchor;settings.azimuth=requestedAzimuth;settings.elevation=requestedElevation;settings.distance=requestedDistance;}
 return frameFor(target,settings,settled);
}

function buildIsometricCutaway(player,frame,room){
 const p=player||{},x=finite(p.x,0),y=finite(p.y,0),z=finite(p.z,0);
 const eye=frame&&validPoint(frame.eye)?frame.eye:[x+10,y+10,z+10];
 // Clip the camera-facing corridor only. Retaining the low walls keeps the
 // room legible as a miniature slice and avoids erasing the ground/furniture.
 let minX=Math.min(x,eye[0])-1,maxX=Math.max(x,eye[0])+1;
 let minZ=Math.min(z,eye[2])-1,maxZ=Math.max(z,eye[2])+1;
 const bounds=room&&room.bounds;
 if(bounds&&[bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ].every(Number.isFinite)&&
  bounds.minX<=bounds.maxX&&bounds.minZ<=bounds.maxZ&&
  x>=bounds.minX-1&&x<=bounds.maxX+1&&z>=bounds.minZ-1&&z<=bounds.maxZ+1){
  minX=Math.min(minX,bounds.minX-.3);maxX=Math.max(maxX,bounds.maxX+.3);
  minZ=Math.min(minZ,bounds.minZ-.3);maxZ=Math.max(maxZ,bounds.maxZ+.3);
 }
 return {min:[minX,Math.min(y+1.05,29.95),minZ],max:[maxX,30,maxZ]};
}

module.exports={createIsometricCamera,stepIsometricCamera,buildIsometricCutaway};
