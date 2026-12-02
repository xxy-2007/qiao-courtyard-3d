'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {attachJiangxinPage,nextTarget}=require('../pages/qiaoarchitecture/jiangxin-page');
const {DATA}=require('../pages/qiaoarchitecture/jiangxin-engine');
const {ENTRY_GATE,ENTRY_SPAWN,entryPassed}=require('../pages/qiaoarchitecture/jiangxin-entry-gate');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {nativeCanvas}=require('./helpers/native-canvas-mock.cjs');

function pageFixture(saved){
 const canvas=nativeCanvas(),world={spawn:ENTRY_SPAWN,walkBounds:{minX:-30,maxX:34,minZ:-37,maxZ:30},rooms:[],surfaces:[],treasureSpots:[],colliders:[]};
 const base=attachJiangxinPage({data:{},onLoad(){}}),messages=[];
 Object.assign(base,{
  setData(patch){Object.assign(this.data,patch);},clearInput(){},notice(text){messages.push(text);},refreshJiangxin(){},jxSyncPanelRendering(){},save(){},
  viewer:{gl:canvas.gl,canvas,model:world,game:new QiaoAdventure(world),requestRender(){},setStoryLighting(){}},
  controller:{mode:'ground',callbacks:{},setMode(mode){this.mode=mode;},setXray(){},clearFocus(){},focusAt(){},walkTo(p){this.destination={...p};return true;}},
  game:{setMode(mode){this.mode=mode;},toggleXray(){}},messages
 });
 const previous=global.wx;global.wx={getStorageSync(key){return key===DATA.storageKey?saved:null;}};
 try{base.onLoad({case:'jiangxin-act1'});}finally{global.wx=previous;}
 return base;
}
function finish(p){if(p.jiangxinScene)p.jiangxinScene.destroy();}
test('new investigation begins outside the main arch with the identity form, not the inner court',()=>{
 const p=pageFixture();p.jxEnsureScene();p.jxBegin();
 assert.equal(p.data.jxPanel,'gate');assert.equal(p.data.jxGate.id,ENTRY_GATE.id);
 assert.equal(p.viewer.game.player.x,ENTRY_SPAWN.x);assert.equal(p.viewer.game.player.z,ENTRY_SPAWN.z);
 assert.equal(nextTarget(p.jiangxinGame),ENTRY_GATE.id);
 assert.deepEqual(p.jxTargets().map(t=>t.id).sort(),[ENTRY_GATE.id,'NPC_GUARD'].sort());
 finish(p);
});
test('entry form grants the main and repair-court permits once; other case gates remain locked',()=>{
 const p=pageFixture();p.jxEnsureScene();p.jxBegin();
 p.data.jxIdentity='IDENTITY_TEA';p.data.jxPretext='PRETEXT_TEA';p.jxGateSubmit();assert.equal(entryPassed(p.jiangxinGame),false);
 p.data.jxIdentity='IDENTITY_APPRENTICE';p.data.jxPretext='PRETEXT_BRACKET';p.jxGateSubmit();
 assert.equal(p.data.jxGate.opened,true);assert.equal(entryPassed(p.jiangxinGame),true);
 assert.equal(p.jiangxinGame.gateOpen('GATE_INNER'),true);assert.equal(p.jiangxinGame.gateOpen('GATE_ARCHIVE'),false);assert.equal(p.jiangxinGame.gateOpen('GATE_PATTERN'),false);
 assert.notEqual(nextTarget(p.jiangxinGame),'GATE_INNER');p.jxClose();p.jxSetMode('roof');assert.equal(p.controller.mode,'roof');
 p.jxSetMode('ground');const gate=DATA.gates.find(g=>g.id==='GATE_INNER');Object.assign(p.viewer.game.player,p.jiangxinGame.location(gate.approachLocationId).position);p.jxHandleTarget(gate.id);
 assert.equal(p.data.jxGate.opened,true);assert.match(p.data.jxText,/无需再次盘问/);finish(p);
});
test('legacy interior positions return to the exterior without discarding case journal progress',()=>{
 const saved={version:1,caseId:DATA.caseId,journal:[{type:'START'},{type:'GATE',id:'GATE_INNER',identity:'IDENTITY_APPRENTICE',pretext:'PRETEXT_BRACKET'}],player:{x:14,y:.05,z:5}};
 const p=pageFixture(saved),before=p.jiangxinGame.snapshot();p.jxEnsureScene();
 assert.equal(p.viewer.game.player.x,ENTRY_SPAWN.x);assert.equal(p.viewer.game.player.z,ENTRY_SPAWN.z);
 assert.equal(p.data.jxPanel,'gate');assert.equal(p.data.jxGate.id,ENTRY_GATE.id);assert.deepEqual(p.jiangxinGame.snapshot(),before);finish(p);
});
test('unregistered players cannot use roof mode or direct clue, testimony and final shortcuts',()=>{
 const p=pageFixture();p.jxEnsureScene();p.jxBegin();p.jxClose();p.jxSetMode('roof');assert.equal(p.controller.mode,'ground');p.jxSetMode('overview');assert.equal(p.controller.mode,'ground');
 p.jxOpenClue('CLUE_WORKSHOP_USE');assert.equal(p.data.jxPanel,'gate');assert.equal(p.jiangxinGame.clueState('CLUE_WORKSHOP_USE'),'UNDISCOVERED');
 p.jxOpenTestimony(DATA.testimonies[0].id);assert.equal(p.data.jxPanel,'gate');p.jxFinalPanel();assert.equal(p.data.jxPanel,'gate');
 p.jxHandleTarget('NPC_GUARD');assert.equal(p.data.jxPanel,'gate');p.jxCallGuard();assert.equal(p.data.jxPanel,'gate');
 p.jxClose();Object.assign(p.viewer.game.player,{x:32,z:15});p.jxTrackId('CLUE_WORKSHOP_USE');assert.equal(p._jxDestination,ENTRY_GATE.id);assert.deepEqual(p.controller.destination,p.jiangxinGame.location(ENTRY_GATE.approachLocationId).position);finish(p);
});
test('legacy completed case does not force an aerial ending before new entrance approval',()=>{
 const p=pageFixture();p.jiangxinGame.start();p.jiangxinGame.complete=true;p.data.jxPanel='ending';p.jxEnsureScene();assert.equal(p.controller.mode,'ground');assert.equal(p._jxEndingLit,undefined);finish(p);
});
