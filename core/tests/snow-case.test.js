'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DATA } = require('../pages/qiaoarchitecture/snow-case-data');
const { SnowCase, ALL_TARGETS, BY_ID, dialIndex } = require('../pages/qiaoarchitecture/snow-case-engine');
const { attachSnowCase, nearTarget } = require('../pages/qiaoarchitecture/snow-case-page');
const { createExploration } = require('../pages/qiaoarchitecture/jiangxin-exploration');
const { createGameWorld } = require('../utils/qiao-game-world');
const { QiaoAdventure } = require('../utils/qiao-adventure');
const { CONFIG } = require('../pages/qiaoarchitecture/qiaoArchitectureConfig');
const { planGroundRoute, nearestRoofPoint } = require('../pages/qiaoarchitecture/architecture-controller');

test('case independently verifies two workshop locations, two original instruments and three distinct deductions',()=>{
  const g = new SnowCase();
  assert.equal(g.inspect('SN_THRESHOLD'),null);
  g.started = true;
  g.phase='NIGHT';assert.equal(g.inspect('SN_THRESHOLD').gained,undefined);
  g.lantern = true;
  assert.equal(g.inspect('SN_THRESHOLD').gained,true);
  assert.equal(g.inspect('SN_WORKSHOP').gained,undefined);
  assert.equal(g.next().id,'SN_SCREEN');
  assert.equal(g.inspect('SN_SCREEN').gained,true);
  assert.ok(g.inspect('SN_ROOF').message);g.ash='spent';assert.equal(g.inspect('SN_ROOF').gained,true);

  assert.equal(g.inspect('SN_ABACUS').panel,'abacus');
  assert.equal(g.submitPuzzle('abacus',true).ok,false);
  assert.ok(g.setDigit(0,1));
  assert.equal(g.submitPuzzle('abacus',false).gained,false);
  assert.equal(g.clues.has('SN_ABACUS'),false);
  assert.equal(g.submitPuzzle('abacus',true).gained,true);

  assert.equal(g.submitPuzzle('dial',true).ok,false);
  assert.ok(g.rotate(-Math.PI*2*5/8));
  assert.equal(DATA.dial.characters[dialIndex(g.angle)],'财');
  assert.equal(g.submitPuzzle('dial',false).gained,false);
  assert.equal(g.present('SN_ROOF').ok,false);
  assert.equal(g.submitPuzzle('dial',true).gained,true);
  assert.equal(g.clues.size,5);
  assert.equal(g.question('SN_QIAN'),false);
  assert.equal(g.inspect('SN_QIAN').panel,'npc');
  assert.ok(g.question('SN_QIAN'));
  assert.match(g.record('SN_QIAN').contradiction,/靴印/);

  assert.match(g.accuse('SN_CUI'),/兑付/);
  g.accuse('SN_QIAN');assert.equal(g.present('SN_BILL').ok,false);
  for(const id of ['SN_ROOF','SN_ABACUS','SN_BILL'])assert.equal(g.present(id).ok,true);
  assert.equal(g.complete,true);
  const restored = new SnowCase(g.snapshot());
  assert.equal(restored.complete,true);
  assert.deepEqual([...restored.clues],[...g.clues]);
  assert.equal(restored.record('SN_QIAN').refuted,true);
});

test('restoring unrelated/malformed saves cannot satisfy the verdict or reveal unstated testimony',()=>{
  assert.equal(new SnowCase({version:1,started:true,complete:true,clues:DATA.clueOrder}).started,false);
  const g = new SnowCase({caseId:DATA.id,version:1,started:true,clues:['SN_BILL','a'],heard:['SN_QIAN'],refuted:['SN_QIAN'],answers:{killer:'random'},digits:[0,1,2,3,12],angle:Infinity,complete:true});
  assert.equal(g.clues.size,1);assert.equal(g.refuted.size,0);
  assert.equal(g.complete,false);assert.equal(g.record('SN_CUI').testimony,'');
  assert.deepEqual(g.digits,[0,0,0,0,0]);assert.equal(g.angle,0);
  assert.match(g.record('SN_ABACUS').evidence,/先用五档/);
});

test('each ground target uses a reachable approach in the actual model; nearby evidence is floor and room specific',()=>{
  const w=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(w);
  const page={viewer:{game},controller:{mode:'ground'}};
  for(const t of ALL_TARGETS){
    if(t.mode==='roof'){
      const top=nearestRoofPoint(t.approach,CONFIG.roofRoute);
      assert.equal(top.distance,0);Object.assign(game.player,t.approach);
      assert.equal(nearTarget(page,t),null);
      page.controller.mode='roof';assert.equal(nearTarget(page,t).id,t.id);
      page.controller.mode='ground';continue;
    }
    const p=t.approach;
    assert.ok(game.canStand(p.x,p.z,game.floorAt(p.x,p.z)),t.id);
    const plan=planGroundRoute(w,DATA.spawn,p);assert.equal(plan.active,true,t.id);
    Object.assign(game.player,p);game.updateLocation();assert.equal(nearTarget(page,t).id,t.id);
  }
  const t=BY_ID.get('SN_BILL');Object.assign(game.player,t.approach);game.room=null;
  assert.equal(nearTarget(page,t),null);
});

test('stationary autosave preserves puzzle edits, traveled distance and failed writes, then skips idle writes', t => {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  const writes = [];
  let failNextWrite = false;
  const previousWx = global.wx;
  t.after(() => { if (previousWx === undefined) delete global.wx; else global.wx = previousWx; });
  global.wx = {setStorageSync(key, snapshot) {
    assert.equal(key, DATA.storageKey);
    if (failNextWrite) { failNextWrite = false; throw new Error('storage busy'); }
    writes.push(snapshot);
  }};
  const page = attachSnowCase({data:{}, clearInput(){}, notice(){}, setData(patch) { Object.assign(this.data,patch); }});
  const player = {x:0, y:.05, z:0, yaw:0};
  Object.assign(page, {
    _alive:true, _visible:true, _lastUI:0,
    snState:new SnowCase(), snowScene:{}, snowExploration:createExploration({}),
    viewer:{game:{player}, pause(){ this.paused=true; }, resume(){ this.paused=false; }},
    controller:{mode:'ground', roofArc:0},
    snRefreshField(){ this.snowExploration.visit(player,{mode:'ground'}); }
  });
  Object.assign(page.data, {snowCase:true, ready:true});
  page.snState.started = true;
  for (const id of DATA.clueOrder) page.snState.unlock(id);
  const tick = () => { now += 5100; page.onFrame(); };
  const event = dataset => ({currentTarget:{dataset}});
  const question = DATA.questions[0];
  page.save();
  tick();
  assert.equal(writes.length, 1);
  for (const [panel, change, check] of [
    ['abacus', () => page.snAbacusSet(event({column:2, value:4})), save => assert.equal(save.digits[2],4)],
    ['dial', () => page.snDialRotate({detail:{angle:.04}}), save => assert.equal(save.angle,page.snState.angle)]
  ]) {
    page.snPanelOpen(panel); change(); page.snClose();
    const count = writes.length;
    tick();
    assert.equal(writes.length,count+1,panel);
    check(writes.at(-1));
    tick();
    assert.equal(writes.length,count+1,panel+' idle');
  }
  player.x=.25; page.snRefreshField();
  player.x=0; page.snRefreshField();
  page.save();
  const revision = page.snowExploration.revision;
  player.x=.25; page.snRefreshField();
  player.x=0; page.snRefreshField();
  assert.equal(page.snowExploration.revision,revision);
  const oldDistance=writes.at(-1).exploration.distance;
  tick();
  assert.equal(writes.at(-1).exploration.distance,oldDistance+.5);

  const count = writes.length;
  failNextWrite = true;
  page.snToggleSound();
  assert.equal(writes.length,count);
  tick();
  assert.equal(writes.length,count+1);
  assert.equal(writes.at(-1).sound,false);
  tick();
  assert.equal(writes.length,count+1);
});

test('snow-cipher begins in front of the screen wall with locked main gate and blocks roof/overview before admission',()=>{
  const {nativeCanvas}=require('./helpers/native-canvas-mock.cjs');
  const w=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(w),canvas=nativeCanvas();
  assert.ok(DATA.spawn.x>34&&DATA.spawn.z===11.2);
  const page=attachSnowCase({data:{ready:true},setData(p){Object.assign(this.data,p);},clearInput(){},notice(){},onLoad(){},onShow(){},refresh(){},renderExtras(){return{};},closePanels(){},onCanvasTouchStart(){},onCanvasTouchEnd(){},onPlayerTools(){},onClosePlayerTools(){},save(){},disposeScene(){}});
  page._detectiveId='female';
  const idMat=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  page.viewer={gl:canvas.gl,canvas,model:w,game,cssWidth:844,cssHeight:390,cameraFrame:()=>({viewProjection:idMat}),setVisualPreset(){},setRoomLight(){},setInvestigationLantern(){},setHeldInvestigationTool(){},localLightsSelected:null};
  page.game={setMode(){}};
  page.controller={mode:'ground',roofArc:0,focus:null,clearFocus(){},setMode(m){this.mode=m;}};
  page.onLoad({case:DATA.id});
  page.snEnsureScene();
  page.snBegin();
  assert.equal(page.data.snPanel,'');
  assert.equal(page.snState.admitted,false);
  assert.equal(game.canStand(28.58,11.2,.05),false);
  page.snSetMode('roof');
  assert.equal(page.controller.mode,'ground','roof mode blocked before verification');
  Object.assign(game.player,{x:29.8,y:.05,z:11.2});
  page.snInteract('SN_ENTRY_GATE');
  assert.equal(page.data.snPanel,'entry');
  page.snEntrySelect({currentTarget:{dataset:{field:'name',id:'female'}}});
  page.snEntrySelect({currentTarget:{dataset:{field:'card',id:'card2'}}});
  page.snEntrySelect({currentTarget:{dataset:{field:'reason',id:'case'}}});
  page.snEntrySubmit();
  assert.equal(page.snState.admitted,true);
  assert.equal(page.data.snPanel,'');
  assert.equal(game.canStand(28.58,11.2,.05),true);
  page.snSetMode('roof');
  assert.equal(page.controller.mode,'roof');
  page.investigation.destroy();
  assert.equal(w.colliders.filter(c=>c.kind==='case-door').length,0);
});

test('four-halls & garden lore spots resolve walkable targets, persist safely, and track via snVisitLore',()=>{
  const {Investigation}=require('../pages/qiaoarchitecture/snow-investigation');
  const {resolveLoreTargets,LORE_SITES}=require('../pages/qiaoarchitecture/courtyard-lore');
  const w=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(w);
  const loreTargets=resolveLoreTargets(w);
  assert.equal(loreTargets.length,LORE_SITES.length);
  for(const site of loreTargets){
    assert.ok(game.canStand(site.approach.x,site.approach.z,site.approach.y),site.id+' should be standable');
    const route=planGroundRoute(w,{x:26,y:.05,z:11.2},site.approach);
    assert.equal(route.active,true,site.id+' should be reachable on ground');
  }

  const state=new SnowCase();state.started=true;
  const {nativeCanvas}=require('./helpers/native-canvas-mock.cjs');
  const canvas=nativeCanvas(),idMat=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const walks=[],notices=[];
  const page=attachSnowCase({
    data:{ready:true},
    setData(p){Object.assign(this.data,p);},clearInput(){},
    notice(m){notices.push(m);},onLoad(){},onShow(){},refresh(){},renderExtras(){return{};},
    closePanels(){},onCanvasTouchStart(){},onCanvasTouchEnd(){},onPlayerTools(){},onClosePlayerTools(){},
    save(){},disposeScene(){}
  });
  page.viewer={gl:canvas.gl,canvas,model:w,game,cssWidth:844,cssHeight:390,cameraFrame:()=>({viewProjection:idMat}),setVisualPreset(){},setRoomLight(){},setInvestigationLantern(){},setHeldInvestigationTool(){},localLightsSelected:null};
  page.game={setMode(){}};
  page.controller={mode:'ground',roofArc:0,focus:null,clearFocus(){},setMode(m){this.mode=m;},walkTo(pt){walks.push(pt);return true;}};
  page.onLoad({case:DATA.id});page.snEnsureScene();page.snBegin();
  assert.equal(page.investigation.targets().some(t=>t.kind==='lore'),false,'lore hidden before admittance');

  page.snState.admitted=true;
  const targets=page.investigation.targets().filter(t=>t.kind==='lore');
  assert.equal(targets.length,LORE_SITES.length);
  const mirror=targets.find(t=>t.id==='LORE_DEXING_MIRROR');
  Object.assign(game.player,mirror.approach);game.updateLocation();
  page.snInteract('LORE_DEXING_MIRROR');
  assert.equal(page.data.snPanel,'lore');
  assert.equal(page.data.snLoreCount,1);
  assert.equal(page.snState.lore.has('LORE_DEXING_MIRROR'),true);
  assert.equal(page.snState.complete,false,'lore exploration stays optional and separate from case verdict');

  const restored=new SnowCase(page.snState.snapshot());
  assert.equal(restored.lore.has('LORE_DEXING_MIRROR'),true);
  page.snVisitLore('LORE_GARDEN_PAVILION');
  assert.ok(walks.length===1);
  assert.match(notices.at(-1),/花园 · 六角亭/);
  page.investigation.destroy();
});
