'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {SnowCase}=require('../pages/qiaoarchitecture/snow-case-engine');
const {DATA}=require('../pages/qiaoarchitecture/snow-case-data');
const {SCRIPT_DATA}=require('../pages/qiaoarchitecture/snow-script');
const {TimeSystem}=require('../pages/qiaoarchitecture/snow-time');
const {NPCManager}=require('../pages/qiaoarchitecture/snow-npcs');
const {Interactables}=require('../pages/qiaoarchitecture/snow-interactables');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {createGameWorld}=require('../utils/qiao-game-world');
test('interrupted transitions remain continuous; dawn uses its own sky',()=>{
 const t=new TimeSystem('DAY');t.set('NIGHT');const a=t.tick(.6);assert.ok(Math.abs(a.night-.5)<1e-6);
 t.set('DAY');assert.equal(t.tick(0).night,a.night);t.tick(1.2);assert.equal(t.value.windowEmission,0);
 const sky=t.value.skyLow;t.set('DAWN');assert.equal(t.tick(.6).dawn,.5);
 const half=t.value.skyLow;t.set('NIGHT');assert.equal(t.tick(0).dawn,.5);assert.deepEqual(t.value.skyLow,half);
 t.set('DAWN');t.tick(1.2);assert.equal(t.value.dawn,1);assert.notDeepEqual(t.value.skyLow,sky);
});
test('either roof proof may be presented, every successful round requires an owned record, and legacy verdicts survive',()=>{
 for(const proof of ['SN_ROOF','SN_WITNESS']){
  const g=new SnowCase();g.started=true;g.accuse('SN_QIAN');assert.equal(g.present(proof).ok,false);
  for(const id of [proof,'SN_ABACUS','SN_BILL']){g.unlock(id);assert.equal(g.present(id).ok,true);}
  assert.equal(new SnowCase(g.snapshot()).complete,true);
  const invalid={...g.snapshot(),clues:['SN_BILL'],presented:['SN_WITNESS','SN_ABACUS','SN_BILL']};
  assert.equal(new SnowCase(invalid).complete,false);
 }
 const old={version:1,caseId:DATA.id,started:true,complete:true,clues:DATA.clueOrder,answers:{path:'roof',blind:'screen',killer:'SN_QIAN'}};
 assert.equal(new SnowCase(old).complete,true);assert.equal(new SnowCase(old).phase,'DAWN');
});
test('workshop and screen allow either order, including a save between the two',()=>{
 const g=new SnowCase();g.started=true;g.inspect('SN_SCREEN');
 const b=new SnowCase(g.snapshot());assert.ok(b.inspect('SN_WORKSHOP').gained);
});
test('night routes clear actual walls, light alerts interrupt, and an unlit witness needs three continuous seconds',()=>{
 const world=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(world),npc=new NPCManager(world);
 npc.setPhase('NIGHT');const ctx={player:{x:30.65,y:.05,z:13.15},mode:'ground',lit:()=>false,lantern:false};
 const events=new Set();for(let i=0;i<3000;i++){
  for(const event of npc.tick(.05,ctx)){events.add(event);if(event==='witness')assert.ok(npc.observe>=3);}
  for(const a of npc.actors)if(a.visible&&a.y<3)assert.ok(game.canStand(a.x,a.z,a.y),a.id+' '+a.index);
 }
 assert.ok(events.has('witness'));assert.ok(events.has('cross'));
 const q=npc.get('SN_QIAN');Object.assign(q,q.route[4],{index:4,returning:false,alert:0,visible:true});ctx.player={x:q.x+.7,y:q.y,z:q.z};ctx.lantern=true;
 assert.ok(npc.tick(.05,ctx).includes('alert'));assert.equal(npc.observe,0);
 npc.setPhase('DAY');assert.equal(npc.get('SN_GUARD'),undefined);
});
test('door animation and collision agree; a player standing on the sill cannot be shut inside a leaf',()=>{
 const world=createGameWorld({renderDetail:'clear'}),g=new SnowCase(),items=new Interactables(world,g);
 const d=SCRIPT_DATA.objects.find(o=>o.id==='MAIN_DOOR'),p={...d.position,z:d.position.z+1};
 assert.equal(items.toggleDoor(d.id,d.position),false);
 assert.equal(items.toggleDoor(d.id,p),true);const a=new QiaoAdventure(world);assert.equal(a.canStand(d.position.x,d.position.z,.05),false);
 items.toggleDoor(d.id,p);items.tick(.5,[]);assert.equal(a.canStand(d.position.x,d.position.z,.05),true);items.destroy();
});
