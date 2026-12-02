'use strict';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

const STOP_DISTANCE=.67, BUTTON_REACH=.86, LAND_DISTANCE=.94, STEP_SECONDS=.76;
function distance(t,x,z){return (x-t.x)*t.nx+(z-t.z)*t.nz;}
function blockedSill(game,x,z){
 const p=game.player;
 for(const t of game.world.thresholds||[]){
  if(Math.abs(p.y-t.y)>.18||Math.abs((x-t.x)*t.nz-(z-t.z)*t.nx)>t.width/2+game.radius)continue;
  const next=distance(t,x,z);
  if(Math.abs(next)>=STOP_DISTANCE)continue;
  const previous=distance(t,p.x,p.z);
  // A legacy save inside the approach zone may retreat on its own side.
  if(previous*next<0||Math.abs(next)<Math.abs(previous)-1e-7)return t;
 }
 return null;
}
function nearbySill(game){
 if(game.thresholdCrossing||game.suspended||!game.walking)return null;
 const p=game.player;
 for(const t of game.world.thresholds||[]){
  if(Math.abs(p.y-t.y)>.18||Math.abs((p.x-t.x)*t.nz-(p.z-t.z)*t.nx)>t.width/2)continue;
  const d=distance(t,p.x,p.z);
  if(Math.abs(d)>BUTTON_REACH||game.world.closedSills?.has(t.id))continue;
  const x=p.x-d*t.nx,z=p.z-d*t.nz;
  if(!game.canStand(x,z,game.floorAt(x,z)))continue;
  return t;
 }
 return null;
}
function beginCrossing(game,id){
 const t=nearbySill(game);if(!t||t.id!==id)return false;
 const p=game.player,start=distance(t,p.x,p.z);
 const dir=start===0?(Math.sin(p.yaw)*t.nx-Math.cos(p.yaw)*t.nz>=0?1:-1):-Math.sign(start);
 const travel=dir*LAND_DISTANCE-start,steps=Math.ceil(Math.abs(travel)/.08);
 for(let i=1;i<=steps;i++){
  const x=p.x+t.nx*travel*i/steps,z=p.z+t.nz*travel*i/steps;
  if(!game.canStand(x,z,game.floorAt(x,z)))return false;
 }
 game.thresholdCrossing={t,x:p.x,z:p.z,start,travel,dir,time:0};
 game.blockedThreshold=null;
 return true;
}
function advanceCrossing(game,dt){
 const c=game.thresholdCrossing,p=game.player,t=c.t;
 c.time=Math.min(STEP_SECONDS,c.time+dt);
 const offset=c.travel*smooth(c.time/STEP_SECONDS),x=c.x+t.nx*offset,z=c.z+t.nz*offset;
 const y=game.floorAt(x,z);
 if(game.world.closedSills?.has(t.id)||!game.canStand(x,z,y)){
  // Keep the approach position if a moving door interrupts the action.
  if(game.canStand(c.x,c.z,t.y))Object.assign(p,{x:c.x,z:c.z,y:t.y});
  game.thresholdCrossing=null;game.thresholdStep=null;return;
 }
 Object.assign(p,{x,y,z});
 if(c.time===STEP_SECONDS){game.thresholdCrossing=null;game.thresholdStep=null;return;}
 game.thresholdStep={id:t.id,d:c.start+offset,nx:t.nx,nz:t.nz,height:t.height,depth:t.depth,dir:c.dir};
}
function poseFoot(out,step,side,yaw,scale){
 const blend=smooth((.83-Math.abs(step.d))/.30);
 const heading=Math.sin(yaw)*step.nx-Math.cos(yaw)*step.nz;
 const sideways=Math.cos(yaw)*step.nx+Math.sin(yaw)*step.nz;
 const reach=side*.36*step.dir*heading;
 out[0]+=(reach/scale-out[0])*blend;
 const normalDistance=step.d-out[0]*scale*heading+side*.115*sideways;
 const edge=Math.abs(normalDistance)-step.depth/2-.17;
 const clearance=(step.height+.065)/scale*(1-smooth(edge/.22));
 out[1]=Math.max(out[1],clearance*blend);out[2]*=1-blend;
}
module.exports={blockedSill,nearbySill,beginCrossing,advanceCrossing,poseFoot};
