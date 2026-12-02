'use strict';
const {QiaoAdventure,circleHits}=require('./qiao-adventure');
const {findStoryRoute}=require('./qiao-story-sites');
const {bypass,BODY_RADIUS}=require('./qiao-character-space');
const finite=(v,f)=>Number.isFinite(v)?v:f;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TAU=Math.PI*2;
const angleDelta=(a,b)=>((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;
const routeWorldCache=new WeakMap();

// Use CSS-pixel input, the same vertical FOV as the actual perspective camera,
// and the visible camera frame. No DOM state or internal viewer globals needed.
function projectScreenGround(frame,viewport,x,y,floorY){
 const v=viewport||{},width=finite(v.width,0),height=finite(v.height,0);
 if(!frame||!Array.isArray(frame.eye)||!Array.isArray(frame.forward)||width<=0||height<=0||
  !Number.isFinite(x)||!Number.isFinite(y)||x<0||x>width||y<0||y>height)return null;
 const eye=frame.eye,f=frame.forward,l=Math.hypot(...f),horizontal=Math.hypot(f[0],f[2]);
 if(l<1e-6||horizontal<1e-6||!eye.every(Number.isFinite)||!f.every(Number.isFinite))return null;
 const forward=f.map(n=>n/l),right=[-f[2]/horizontal,0,f[0]/horizontal];
 const up=[-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]];
 const tangent=Math.tan(clamp(finite(v.fov,48),25,95)*Math.PI/360);
 const sx=(x/width*2-1)*width/height*tangent,sy=(1-y/height*2)*tangent;
 const ray=forward.map((n,i)=>n+right[i]*sx+up[i]*sy),length=Math.hypot(...ray);
 for(let i=0;i<3;i++)ray[i]/=length;
 if(ray[1]>-.02)return null;
 const floor=finite(floorY,.05),distance=(floor-eye[1])/ray[1];
 if(!Number.isFinite(distance)||distance<.2||distance>35)return null;
 return{x:eye[0]+ray[0]*distance,y:floor,z:eye[2]+ray[2]*distance,distance};
}
function emptyState(status){return{active:false,status,points:[],index:0,destination:null,blockedSeconds:0,moved:false,arrived:false};}
function insideObstacle(world,p,floor){
 return(world.colliders||[]).some(c=>{const b=c.bounds||c;return finite(c.maxY,4)>floor+.14&&finite(c.minY,0)<floor+1.65&&
  (c.leaf?circleHits(p.x,p.z,0,c):p.x>b.minX+.001&&p.x<b.maxX-.001&&p.z>b.minZ+.001&&p.z<b.maxZ-.001);});
}
function segmentWalkable(game,a,b){
 const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.075));
 for(let i=1;i<=n;i++){
  const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
  if(!game.canStand(x,z,game.floorAt(x,z)))return false;
 }
 return true;
}
function routeWorld(world){
 const colliders=world.colliders||[];let layout=colliders.length|0;
 for(const collider of colliders){const b=collider.bounds||collider;
  for(const value of[b.minX,b.maxX,b.minZ,b.maxZ,finite(collider.minY,0),finite(collider.maxY,4)])layout=Math.imul(layout^Math.round(value*1000),16777619);
 }
 const previous=routeWorldCache.get(world);
 if(!previous){routeWorldCache.set(world,{layout,world});return world;}
 if(previous.layout===layout)return previous.world;
 // Story doors are removed/reinserted when they open. The fingerprint also
 // covers a closed door replaced or moved without changing the array length.
 // Give the shared WeakMap grid cache a fresh key after such a layout change.
 const fresh={...world};routeWorldCache.set(world,{layout,world:fresh});return fresh;
}
function chooseDestination(world,player,point,maxDistance=35){
 if(!world||!world.walkBounds||!player||!point||!Number.isFinite(player.x)||!Number.isFinite(player.z)||!Number.isFinite(point.x)||!Number.isFinite(point.z))return emptyState('invalid');
 const b=world.walkBounds;
 if(point.x<b.minX+.22||point.x>b.maxX-.22||point.z<b.minZ+.22||point.z>b.maxZ-.22||
  Math.hypot(point.x-player.x,point.z-player.z)>maxDistance)return emptyState('outside');
 const game=new QiaoAdventure(world),floor=game.floorAt(point.x,point.z);
 // A tap on water, a wall, a tree trunk or furniture is not a command to walk
 // through it. Only small clearance errors beside an otherwise open floor get
 // the neighbour correction below.
 if(insideObstacle(world,point,floor))return emptyState('blocked');
 let destination={x:point.x,y:floor,z:point.z};
 if(!game.canStand(destination.x,destination.z,floor)){
  destination=null;
  for(const radius of[.24,.40]){
   for(let i=0;i<8&&!destination;i++){
    const angle=i*TAU/8,x=point.x+Math.cos(angle)*radius,z=point.z+Math.sin(angle)*radius,y=game.floorAt(x,z);
    if(game.canStand(x,z,y)&&!insideObstacle(world,{x,z},y))destination={x,y,z};
   }
   if(destination)break;
  }
  if(!destination)return emptyState('blocked');
 }
 const origin={x:player.x,y:finite(player.y,.05),z:player.z};
 let points;
 // Clear courtyards avoid a full navigation-grid search and stay responsive.
 if(segmentWalkable(game,origin,destination))points=[origin,destination];
 else points=findStoryRoute(routeWorld(world),player,{...destination,radius:.5});
 if(!points.length)return emptyState('unreachable');
 // The shared grid appends an exact destination after its final grid cell.
 // Validate those endpoint joins as well, so a thin wall can never be skipped.
 for(let i=1;i<points.length;i++)if(!segmentWalkable(game,points[i-1],points[i]))return emptyState('unreachable');
 return{active:true,status:'walking',points,index:1,destination,blockedSeconds:0,moved:false,arrived:false};
}
function followRoute(game,state,deltaSeconds){
 if(!game||!state||!state.active||!Array.isArray(state.points))return state||emptyState('idle');
 if(game.suspended||game.walking===false)return{...state,moved:false};
 if(game.thresholdCrossing||state.status==='threshold')return state;
 const dt=clamp(finite(deltaSeconds,0),0,.06),speed=game.slow?1.5:3.2;
 let remaining=speed*dt,index=state.index||1,totalMoved=0,turnTime=dt;
 const p=game.player;
 if(game.stop)game.stop();
 for(let safety=0;safety<8&&index<state.points.length&&remaining>.00001;safety++){
  const goal=state.points[index],dx=goal.x-p.x,dz=goal.z-p.z,distance=Math.hypot(dx,dz);
  if(distance<.0001){index++;continue;}
  if(!state.freeLook){
   const desiredYaw=Math.atan2(dx,-dz),turn=1-Math.exp(-15*turnTime);
   p.yaw+=angleDelta(p.yaw,desiredYaw)*turn;turnTime=0;
  }
  const travel=Math.min(distance,remaining),oldX=p.x,oldZ=p.z;
  game.moveBy(dx/distance*travel,dz/distance*travel);
  const moved=Math.hypot(p.x-oldX,p.z-oldZ);totalMoved+=moved;remaining-=travel;
  if(game.blockedThreshold){
   if(totalMoved){game.steps+=totalMoved;game.updateLocation();}
   return {...state,index,status:'threshold',thresholdId:game.blockedThreshold.id,moved:totalMoved>0,blockedSeconds:0};
  }
  if(moved<travel*.95 && game.characterBodies?.length){
   const obstacle=game.bodyAt(oldX+dx/distance*travel,oldZ+dz/distance*travel,p.y,{x:oldX,z:oldZ});
   if(obstacle){
    let rejoin=index;
    const clearance=game.radius+BODY_RADIUS;
    while(rejoin<state.points.length-1 && game.bodyAt(state.points[rejoin].x,state.points[rejoin].z,p.y))rejoin++;
    const target=state.points[rejoin];
    if(rejoin===state.points.length-1&&Math.hypot(p.x-target.x,p.z-target.z)<clearance+.15){
     index=state.points.length;break;
    }
    if(!state.blockedSeconds || state.blockedSeconds<.25 && state.blockedSeconds+dt>=.25){
     const via=bypass(p,target,obstacle,clearance,(a,b)=>segmentWalkable(game,a,b));
     if(via){
      state={...state,points:[...state.points.slice(0,index),...via,...state.points.slice(rejoin)]};
      break;
     }
    }
   }
  }
  if(moved<travel*.15)break;
  if(Math.hypot(goal.x-p.x,goal.z-p.z)<.0001)index++;
 }
 if(totalMoved&&Number.isFinite(game.steps))game.steps+=totalMoved;
 if(totalMoved&&game.updateLocation)game.updateLocation();
 const blockedSeconds=totalMoved>.002?0:finite(state.blockedSeconds,0)+dt,arrived=index>=state.points.length;
 const blocked=!arrived&&blockedSeconds>.45;
 return{...state,index,active:!arrived&&!blocked,status:arrived?'arrived':blocked?'blocked':'walking',
  blockedSeconds,moved:totalMoved>0,arrived};
}
module.exports={projectScreenGround,chooseDestination,followRoute};
