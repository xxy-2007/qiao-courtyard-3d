'use strict';
const {SCRIPT_DATA}=require('./snow-script');
const {segmentHits,circleHits,QiaoAdventure}=require('../../utils/qiao-adventure');
const {BODY_RADIUS,touches,blocker,freeNeighbour,bypass}=require('../../utils/qiao-character-space');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function facing(actor,p,range=12){
 return distance(actor,p)<range&&Math.abs(angleDifference(Math.atan2(p.x-actor.x,p.z-actor.z),actor.yaw))<.57;
}
class NPCManager{
 constructor(world,script=SCRIPT_DATA,game){this.script=script;this.missing=script.id==='missing-cipher';this.arch=script.id==='architect-murder';this.walls=world.colliders;this.game=game||(world.walkBounds?new QiaoAdventure(world):null);this.phase='';this.actors=[];this.bodies=[];this.observe=0;}
 setPhase(phase){
  if(this.phase===phase)return;
  this.phase=phase;this.observe=0;this.patrolAge=Infinity;
  this.actors=this.script.actors.filter(d=>d[phase==='DAWN'?'DAY':phase]).map(d=>{
   const schedulePhase=phase==='DAWN'?'DAY':phase,stops=d[schedulePhase];
   const legs=this.script.patrolTurns?.[d.id]?.[schedulePhase];
   const route=legs?stops.flatMap((stop,i)=>[stop,...legs[i].map(([x,z])=>({x,y:.05,z,wait:0,action:''}))]):stops;
   return {id:d.id,label:d.label,color:d.color,route,speed:d.speed,index:0,...route[0],yaw:0,steps:0,visible:true,bob:0,alert:0,returning:false};
  });
  this.bodies.length=0;
  if(this.keeper)this.bodies.push(this.keeper);
  for(const a of this.actors){
   const clear=(x,z,y)=>!this.obstacle(a,x,z,y,this.game?.player);
   if(this.game&&!clear(a.x,a.z,a.y)){
    const safe=freeNeighbour(this.game,a,clear,BODY_RADIUS);
    if(safe){a.rejoin=true;Object.assign(a,safe);}
    else a.visible=false;
   }
   this.bodies.push(a);
  }
 }
 obstacle(actor,x,z,y,player,from){
  const g=this.game, clearance=BODY_RADIUS+(g?.radius||.35);
  if(touches(player,x,z,y,clearance,from))return player;
  if(g?.reservedGround&&touches(g.reservedGround,x,z,y,clearance,from))return g.reservedGround;
  const cross=g?.thresholdCrossing;
  if(cross && touches({x,y,z},cross.x+cross.t.nx*cross.travel,cross.z+cross.t.nz*cross.travel,cross.t.y,clearance,cross))return player;
  return blocker(this.bodies,x,z,y,BODY_RADIUS,actor,from);
 }
 clearStep(actor,from,to,player){
  if(this.obstacle(actor,to.x,to.z,to.y,player,from))return false;
  const n=Math.max(1,Math.ceil(distance(from,to)/.12));
  for(let i=1;i<=n;i++)if(!this.game.canStandOnMap(from.x+(to.x-from.x)*i/n,from.z+(to.z-from.z)*i/n,to.y,BODY_RADIUS))return false;
  return true;
 }
 get(id){return this.actors.find(a=>a.id===id);}
 clearSight(a,b){
  const from=[a.x,a.y+1.15,a.z],to=[b.x,b.y+1.15,b.z];
  return !this.walls.some(w=>w.kind==='wall'&&segmentHits(from,to,w));
 }
 tick(dt,context){
  const events=[],guard=this.get('SN_GUARD'),q=this.get('SN_QIAN');
  if(this.missing&&guard){
   this.patrolAge+=dt;
   if(guard.x>19&&guard.x<24.1&&Math.sin(guard.yaw)<-.6)this.patrolAge=0;
  }
  for(const a of this.actors){
   const node=a.route[a.index],next=a.route[(a.index+1)%a.route.length];
   if(a.alert>0){a.alert=Math.max(0,a.alert-dt);a.bob=0;
    if(!a.alert){a.returning=true;a.rejoin=true;a.wait=0;}continue;}
   if(a.wait>0){a.wait-=dt;a.bob=0;continue;}
   if(a===q&&!a.returning&&node.action==='screen'&&guard&&(facing(guard,a,15)||(this.missing&&this.patrolAge>15)))continue;
   // Once alarmed, retrace the same walkable segments back to the guest room.
   const index=a.rejoin?a.index:(a.index+(a.returning?-1:1)+a.route.length)%a.route.length;
   const scheduled=(a.rejoin||a.returning)?a.route[index]:next,to=a.detour?.[0]||scheduled;
   if(Math.abs(to.y-a.y)>2){
    if(this.obstacle(a,to.x,to.z,to.y,context?.player)){a.bob=0;continue;}
    a.visible=false;Object.assign(a,{x:to.x,y:to.y,z:to.z});
   }
   const dx=to.x-a.x,dz=to.z-a.z,d=Math.hypot(dx,dz),step=a.speed*dt;
   const fraction=d?Math.min(1,step/d):1;
   const obstacle=this.obstacle(a,a.x+dx*fraction,a.z+dz*fraction,to.y,context?.player,a);
   if(obstacle){
    a.bob=0;a.retryIn=(a.retryIn||0)-dt;
    if(a.retryIn<=0&&this.game&&a.y<3){
     a.retryIn=.32;
     const via=bypass(a,to,obstacle,BODY_RADIUS+Math.max(BODY_RADIUS,this.game.radius),
      (from,end)=>this.clearStep(a,from,end,context?.player));
     if(via)a.detour=via.concat(a.detour||[]);
    }
    continue;
   }
   if(this.arch && context && d>0){
    const travel=Math.min(1,step/d),x=a.x+dx*travel,z=a.z+dz*travel;
    const blocked=context.gate&&circleHits(x,z,this.script.walkerRadius,context.gate);
    let doorBlocked=blocked;
    if(context.doors)for(const door of context.doors.values())if(door.blocked && circleHits(x,z,this.script.walkerRadius,door.blocker)){doorBlocked=true;break;}
    if(doorBlocked){a.bob=0;continue;}
   }
   if(d<=step&&a.detour?.length){Object.assign(a,to);a.detour.shift();a.visible=true;continue;}
   if(d<=step){a.rejoin=false;a.index=index;a.x=to.x;a.y=to.y;a.z=to.z;a.wait=to.wait;a.action=to.action;
    if(to.action==='tracks')events.push('cross');
    if(a.returning&&index===0){a.returning=false;a.wait=6;}
   }else{
    a.visible=true;a.yaw+=angleDifference(Math.atan2(dx,dz),a.yaw)*Math.min(1,dt*7);
    a.x+=dx/d*step;a.z+=dz/d*step;a.steps+=step*7;a.bob=Math.abs(Math.sin(a.steps))*.033;
   }
  }
  if(this.phase!=='NIGHT'||!q||this.arch)return events;
  const hideObj=this.script.objects.find(o=>o.id==='SCREEN_HIDE');if(!hideObj)return events;
  const p=context.player,hide=hideObj.position;
  const secret=!q.returning&&!q.alert&&q.index>0&&q.index<q.route.length-1&&q.visible;
  const near=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
  if(secret&&context.mode!=='overview'&&context.lantern&&near<4.5&&this.clearSight(p,q)){
   q.yaw=Math.atan2(p.x-q.x,p.z-q.z);q.detour=null;q.alert=2.4;
   events.push('alert');this.observe=0;return events;
  }
  const shadow=(context.mode==='ground'&&distance(p,hide)<3.3&&!context.lit(p))||(!this.missing&&context.mode==='roof');
  const evidenceLocation=this.missing?q.action==='screen'&&this.patrolAge<=15:q.action==='screen'||q.y>4;
  if(secret&&shadow&&evidenceLocation&&!context.lantern&&near<10&&this.clearSight(p,q)&&!(guard&&facing(guard,p)&&this.clearSight(guard,p))){
   this.observe+=dt;if(this.observe>=3&&!context.witness)events.push('witness');
  }else this.observe=0;
  return events;
 }
 targets(){return this.actors.filter(a=>a.visible&&(this.arch|| (this.missing?a.id==='SN_GUARD'||this.phase!=='NIGHT'||a.id==='SN_QIAN':a.id!=='SN_GUARD'&&(this.phase!=='NIGHT'||a.id==='SN_QIAN')))).map(a=>({
  id:a.id,label:a.label,kind:'npc',prop:'npc',mode:a.y>3?'roof':'ground',position:a,approach:a,radius:2.1,verb:'询问'
 }));}
}
module.exports={NPCManager,facing};
