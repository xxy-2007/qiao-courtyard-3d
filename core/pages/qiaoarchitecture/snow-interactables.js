'use strict';
const {SCRIPT_DATA}=require('./snow-script');
const {ENTRY_GATE_SPEC}=require('./entry-check');

const clamp=n=>Math.max(0,Math.min(1,n));
const swing=85*Math.PI/180;
const roomLampPrefix='room-lamp:';
function savedRoomLamps(lamps){
 const overrides={};
 for(const [key,value] of Object.entries(lamps||{})){
  if(/^room-lamp:[a-z0-9-]{1,80}$/.test(key)&&typeof value==='boolean')overrides[key]=value;
 }
 return overrides;
}
function leafAngle(d,fraction){return d.angle+fraction*swing;}
function placeLeaf(box,d,fraction){
 const angle=leafAngle(d,fraction);
 const s=box.leaf, endX=s.x+s.length*(s.ux=Math.cos(angle)),endZ=s.z+s.length*(s.uz=-Math.sin(angle));
 box.minX=Math.min(s.x,endX)-s.halfThickness;box.maxX=Math.max(s.x,endX)+s.halfThickness;
 box.minZ=Math.min(s.z,endZ)-s.halfThickness;box.maxZ=Math.max(s.z,endZ)+s.halfThickness;
}
function sweepHits(item,from,to,p,radius){
 const b=item.blocker,s=b.leaf;
 if(!p||p.y>b.maxY||p.y+1.72<b.minY)return false;
 const dx=p.x-s.x,dz=p.z-s.z,distance=Math.hypot(dx,dz),r=radius+s.halfThickness;
 if(distance>s.length+r)return false;
 const start=leafAngle(item.d,Math.min(from,to)),end=leafAngle(item.d,Math.max(from,to));
 const angle=start+Math.atan2(Math.sin(Math.atan2(-dz,dx)-start),Math.cos(Math.atan2(-dz,dx)-start));
 const nearest=Math.max(start,Math.min(end,angle)),ux=Math.cos(nearest),uz=-Math.sin(nearest);
 const t=Math.max(0,Math.min(s.length,dx*ux+dz*uz));
 return Math.hypot(dx-t*ux,dz-t*uz)<r;
}
class Interactables{
 constructor(world,ledger,objects=SCRIPT_DATA.objects){
  this.objects=objects;
  this.world=world;this.ledger=ledger;this.doors=new Map();this.lamps=objects.filter(o=>o.id.startsWith('LAMP'));
  for(const d of objects.filter(o=>o.hinge)){
   const open=ledger.doors[d.id]!==false;
   const p=d.position,alongX=d.angle===0,w=.74;
   const blocker={minX:p.x-(alongX?w:.055),maxX:p.x+(alongX?w:.055),minZ:p.z-(alongX?.055:w),maxZ:p.z+(alongX?.055:w),minY:.05,maxY:2.29,kind:'case-door'};
   this.doors.set(d.id,{d,open,fraction:open?1:0,blocker,blocked:false});
   if(d.leafWidth){
    blocker.leaf={x:d.hinge.x,z:d.hinge.z,length:d.leafWidth,halfThickness:.05};
    blocker.minY=d.hinge.y+(d.sillHeight||0);blocker.maxY=d.hinge.y+2.15;
    placeLeaf(blocker,d,open?1:0);this.block(this.doors.get(d.id),true);
   }else if(!open)this.block(this.doors.get(d.id),true);
  }
  this.mainSill=world.thresholds&&this.doors.get('MAIN_DOOR');
  if(world.thresholds){
   world.closedSills=new Set();
   if(this.mainSill&&this.mainSill.fraction<.75)world.closedSills.add('zz-home-3-main');
   if(!ledger.admitted)world.closedSills.add('zaizhong-entry');
  }
  this.drawer=ledger.clues.has('SN_ABACUS')?1:0;
  this.entryGateCollider={...ENTRY_GATE_SPEC.collider};
  this.entryGateBlocked=false;
  this.entryGateFraction=ledger&&ledger.admitted?1:0;
  this.syncEntryGate();
 }
 syncEntryGate(){
  if(!this.world||!Array.isArray(this.world.colliders))return;
  const shouldBlock=!(this.ledger&&this.ledger.admitted);
  if(shouldBlock===this.entryGateBlocked)return;
  this.entryGateBlocked=shouldBlock;
  if(shouldBlock)this.world.colliders.push(this.entryGateCollider);
  else{const i=this.world.colliders.indexOf(this.entryGateCollider);if(i>=0)this.world.colliders.splice(i,1);}
 }
 block(item,blocked){
  if(item.blocked===blocked)return;item.blocked=blocked;
  if(blocked)this.world.colliders.push(item.blocker);
  else{const i=this.world.colliders.indexOf(item.blocker);if(i>=0)this.world.colliders.splice(i,1);}
 }
 straddles(item,p){
  const b=item.blocker;return p&&p.y<2&&p.x>b.minX-.35&&p.x<b.maxX+.35&&p.z>b.minZ-.35&&p.z<b.maxZ+.35;
 }
 toggleDoor(id,player){
  const item=this.doors.get(id);if(!item)return false;
  if(item.blocker.leaf){
   if(sweepHits(item,item.fraction,item.open?0:1,player,this.world.walkerRadius||.2))return false;
  }else if(item.open&&this.straddles(item,player))return false;
  item.open=!item.open;this.ledger.doors[id]=item.open;
  if(!item.open)this.block(item,true);
  return true;
 }
 tick(dt,actors,player){
  this.syncEntryGate();
  this.entryGateFraction=clamp(this.entryGateFraction+dt*(this.ledger&&this.ledger.admitted?2.6:-2.6));
  if(this.world.closedSills){
   if(this.entryGateFraction<.85)this.world.closedSills.add('zaizhong-entry');
   else this.world.closedSills.delete('zaizhong-entry');
  }
  for(const item of this.doors.values()){
   if(item.blocker.leaf){
    const next=clamp(item.fraction+dt*(item.open?2.6:-2.6));
    if(next===item.fraction)continue;
    if(sweepHits(item,item.fraction,next,player,this.world.walkerRadius||.2)||
      actors.some(a=>a.visible&&sweepHits(item,item.fraction,next,a,.28)))continue;
    placeLeaf(item.blocker,item.d,next);item.fraction=next;continue;
   }
   if(!item.open&&actors.some(a=>a.visible&&this.straddles(item,a))){item.open=true;this.ledger.doors[item.d.id]=true;}
   item.fraction=clamp(item.fraction+dt*(item.open?2.6:-2.6));
   if(item.open&&item.fraction>.86)this.block(item,false);
  }
  if(this.mainSill){
   if(this.mainSill.fraction<.75)this.world.closedSills.add('zz-home-3-main');
   else this.world.closedSills.delete('zz-home-3-main');
  }
  this.drawer=Math.min(this.ledger.clues.has('SN_ABACUS')?1:0,this.drawer+dt*2.1);
 }
 illuminated(p){return this.lamps.some(l=>this.ledger.lamps[l.id]!==false&&Math.hypot(p.x-l.position.x,p.z-l.position.z)<3);}
 targets(phase){
  return this.objects.filter(o=>{
   if(o.id==='CENSER')return phase==='DAY';
   if(o.id==='WINDOW'||o.id==='SCREEN_HIDE'||o.id.startsWith('LAMP'))return phase==='NIGHT';
   return true;
  }).map(o=>{
   const door=this.doors.get(o.id);let verb=o.verb;
   if(door)verb=door.open?'关门':'开门';
   else if(o.id.startsWith('LAMP'))verb=this.ledger.lamps[o.id]===false?'开灯':o.extinguishVerb||'关灯';
   else if(o.id==='ASH_SITE')verb=this.ledger.ash==='spent'?'看脚印':this.ledger.ash==='laid'?'查看香灰':'撒香灰';
   return {...o,verb};
  });
 }
 destroy(){if(this.world.thresholds)delete this.world.closedSills;for(const item of this.doors.values())this.block(item,false);if(this.entryGateBlocked&&this.world&&Array.isArray(this.world.colliders)){const i=this.world.colliders.indexOf(this.entryGateCollider);if(i>=0)this.world.colliders.splice(i,1);this.entryGateBlocked=false;}}
}
module.exports={Interactables,leafAngle,roomLampPrefix,savedRoomLamps};
