'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {followRoute}=require('../utils/qiao-cinematic-navigation');
const {NPCManager}=require('../pages/qiaoarchitecture/snow-npcs');
const pt=(x,z,y=.05)=>({x,y,z});
function fixture(){
 const world={walkerRadius:.35,walkBounds:{minX:-8,minZ:-8,maxX:8,maxZ:8},spawn:pt(-3,0),rooms:[],colliders:[],exit:pt(7,7)};
 const g=new QiaoAdventure(world);g.start();return g;
}
test('walking and guided movement respect occupied space, but allow a different floor',()=>{
 const g=fixture(),npc=pt(0,0);g.characterBodies=[npc];g.moveBy(8,0);
 assert.ok(g.player.x<=-.71+1e-6);
 assert.ok(!g.canStand(0,0,.05)&&g.canStand(0,0,4.7));
 Object.assign(g.player,pt(-3,0));
 let route={points:[pt(-3,0),pt(3,0)],index:1,active:true};
 for(let i=0;i<180&&route.active;i++){
  route=followRoute(g,route,.05);assert.ok(Math.hypot(g.player.x,g.player.z)>=.71-1e-6);
 }
 assert.equal(route.status,'arrived');assert.equal(g.player.x,3);
});
test('patrol walks around a stationary player and phase changes avoid occupied starts',()=>{
 const g=fixture();Object.assign(g.player,pt(0,0));
 const stops=[pt(-2,0),pt(2,0)],script={actors:[{id:'walker',speed:1.4,DAY:stops,NIGHT:[pt(0,0),pt(2,0)]}]};
 const manager=new NPCManager(g.world,script,g);g.characterBodies=manager.bodies;manager.setPhase('DAY');
 const a=manager.get('walker');let passed=false;
 for(let i=0;i<180;i++){
  manager.tick(.05,{player:g.player});assert.ok(Math.hypot(a.x,a.z)>=.71-1e-6);
  if(a.x>1.8)passed=true;
 }
 assert.ok(passed);manager.setPhase('NIGHT');assert.ok(g.canStand(g.player.x,g.player.z,g.player.y));
});
test('opposing patrols pass without occupying the same space',()=>{
 const g=fixture(),lane=[pt(-2,0),pt(2,0)];
 const m=new NPCManager(g.world,{actors:[{id:'east',speed:1.5,DAY:lane},{id:'west',speed:1.4,DAY:lane.slice().reverse()}]},g);
 m.setPhase('DAY');const [east,west]=m.actors;let passed=false;
 for(let i=0;i<160;i++){
  m.tick(.05,{player:g.player});
  assert.ok(Math.hypot(east.x-west.x,east.z-west.z)>=.72-1e-6);
  if(east.x>1&&west.x< -1)passed=true;
 }
 assert.ok(passed);
});
test('crossing a sill checks its landing and reserves the stride while crossing',()=>{
 const g=fixture();g.world.thresholds=[{id:'east',x:0,y:.05,z:0,nx:1,nz:0,width:1.8,height:.3,depth:.2}];
 Object.assign(g.player,pt(-.74,0));
 const route=[pt(.94,1),pt(.94,0)],manager=new NPCManager(g.world,{actors:[{id:'walker',speed:2,DAY:route}]},g);
 manager.setPhase('DAY');g.characterBodies=manager.bodies;const npc=manager.get('walker');
 Object.assign(npc,pt(.94,0));assert.equal(g.crossThreshold('east'),false);
 Object.assign(npc,route[0]);assert.equal(g.crossThreshold('east'),true);
 for(let i=0;i<18;i++){
  manager.tick(.05,{player:g.player});g.tick(.05);
  assert.ok(Math.hypot(npc.x-g.player.x,npc.z-g.player.z)>=.71-1e-6);
 }
 assert.ok(g.player.x>.90);
});
