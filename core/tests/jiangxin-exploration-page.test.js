'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {attachJiangxinPage}=require('../pages/qiaoarchitecture/jiangxin-page');
const {DATA}=require('../pages/qiaoarchitecture/jiangxin-engine');
const {ENTRY_GATE,ENTRY_SPAWN}=require('../pages/qiaoarchitecture/jiangxin-entry-gate');
const {createExploration,buildCheckpoints,canStand,lineClear}=require('../pages/qiaoarchitecture/jiangxin-exploration');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {nativeCanvas}=require('./helpers/native-canvas-mock.cjs');
const manifest=require('../pages/qiaoarchitecture/architecture-scene-manifest');
const raw=Buffer.concat(manifest.parts.map(p=>zlib.brotliDecompressSync(fs.readFileSync(path.join(__dirname,'..',p.filePath))))),section=manifest.sections.metadata;
const authoredWorld=JSON.parse(raw.subarray(section.offset,section.offset+section.byteLength).toString('utf16le')).world;
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function fixture(t,saved){
 const canvas=nativeCanvas(),world=JSON.parse(JSON.stringify(authoredWorld)),messages=[],storage=new Map(saved?[[DATA.storageKey,saved]]:[]),previousWx=global.wx;
 global.wx={getStorageSync:key=>storage.get(key),setStorageSync:(key,value)=>storage.set(key,value)};
 const p=attachJiangxinPage({data:{},onLoad(){},disposeScene(){}});
 Object.assign(p,{setData(patch){Object.assign(this.data,patch);},clearInput(){},notice(text){messages.push(text);},jxSyncPanelRendering(){},
  viewer:{gl:canvas.gl,canvas,model:world,game:new QiaoAdventure(world),cssWidth:844,cssHeight:390,cameraFrame:()=>({viewProjection:identity}),requestRender(){},setStoryLighting(){}},
  controller:{mode:'ground',callbacks:{},setMode(mode){this.mode=mode;},setXray(){},clearFocus(){},focusAt(){},walkTo(){return true;}},game:{setMode(){},toggleXray(){}},messages,storage});
 p.onLoad({case:'jiangxin-act1'});p.jxEnsureScene();p.refreshJiangxin(true);
 t.after(()=>{if(p.jiangxinScene)p.jiangxinScene.destroy();global.wx=previousWx;});return p;
}
function admit(p){p.jxBegin();p.data.jxIdentity='IDENTITY_APPRENTICE';p.data.jxPretext='PRETEXT_BRACKET';p.jxGateSubmit();assert.ok(p.jiangxinGame.gateOpen(ENTRY_GATE.id));p.jxClose();}
function localWalk(p){p.jxVisitExploration();p.viewer.game.player.x-=.2;p.jxVisitExploration();p.refreshJiangxin(false);}
function completedExploration(world){
 const w=JSON.parse(JSON.stringify(authoredWorld)),g=createExploration(w),points=buildCheckpoints(w);assert.equal(points.filter(p=>p.type==='room').length,authoredWorld.rooms.length);assert.ok(points.length>70);
 for(const c of points){assert.ok(c.valid,c.id+' has a reachable standing anchor');const before=Array.from({length:16},(_,i)=>({x:c.position.x+Math.cos(i/8*Math.PI)*.12,y:c.position.y,z:c.position.z+Math.sin(i/8*Math.PI)*.12})).find(a=>canStand(w,a,true)&&lineClear(w,a,c.position));assert.ok(before,c.id+' accepts a real local walking segment');g.visit(c.position,{mode:'roof',admitted:true});g.visit(before,{mode:'ground',admitted:true});g.visit(c.position,{mode:'ground',admitted:true});}
 assert.ok(g.state().complete,'all actual model checkpoints count after local walk-in verification');return createExploration(world,g.snapshot());
}
test('entrance and an unmoved admitted player have no map; a ground walk reveals only local cells',t=>{
 const p=fixture(t);assert.equal(p.data.jxMapVisible,false);assert.equal(p.data.jxWholeMapAvailable,false);assert.equal(p.data.jxExploration.revealedCells.length,0);assert.doesNotMatch(p.data.jxIntro,/手上的平面图/);
 admit(p);assert.equal(p.data.jxMapVisible,false);p.jxOpenMinimap();assert.equal(p.data.jxPanel,'');assert.match(p.messages.at(-1),/先亲自/);localWalk(p);
 assert.equal(p.data.jxMapVisible,true);assert.equal(p.data.jxWholeMapAvailable,false);assert.ok(p.data.jxExploration.revealedCells.length>0);assert.equal(p.data.jxExploration.roomCount,0);p.jxOpenMinimap();assert.equal(p.data.jxPanel,'minimap');
});
test('roof motion, full view, map repair and premature final submission cannot bypass ground exploration',t=>{
 const p=fixture(t);admit(p);p.jxVisitExploration();p.jxSetMode('roof');p.viewer.game.player.x-=.2;p.jxVisitExploration();p.refreshJiangxin(false);assert.equal(p.data.jxMapVisible,false);p.jxSetMode('ground');p.jxSetMode('overview');assert.equal(p.controller.mode,'ground');
 p.jxMap();assert.notEqual(p.data.jxPanel,'map');let submits=0;p.jiangxinGame.submitFinal=()=>{submits++;return{ok:false,message:'case still requires evidence'};};p.jxSubmitFinal();assert.equal(submits,0);assert.match(p.data.jxFeedback,/先亲自/);
});
test('walking survey is saved and restored without granting it to a legacy case save',t=>{
 const p=fixture(t);admit(p);localWalk(p);p.save();const saved=p.storage.get(DATA.storageKey);assert.ok(saved.exploration.cells.length>0);const restored=createExploration(p.viewer.model,saved.exploration);assert.equal(restored.state().revealedCells.length,p.data.jxExploration.revealedCells.length);
 const old=createExploration(p.viewer.model);assert.equal(old.state().revealedCells.length,0);assert.equal(old.state().complete,false);assert.equal(old.validateAnswer('喜喜').ok,false);
});
test('all real model checkpoints unlock a full plan but the player must type its shape before final deduction',t=>{
 const p=fixture(t);admit(p);p.jiangxinExploration=completedExploration(p.viewer.model);p.refreshJiangxin(false);assert.equal(p.data.jxWholeMapAvailable,true);assert.equal(p.data.jxPlanAnswer,'');assert.equal(p.data.jxExploration.answerSolved,false);assert.ok(p.data.jxFinalMissing.includes('尚未回答完整院图的字形问题'));
 assert.equal(p.jxMaybePromptPlan(),true);assert.equal(p.data.jxPanel,'minimap');p.jxPlanAnswerInput({detail:{value:'田'}});assert.equal(p.jxSubmitPlanAnswer().ok,false);assert.equal(p.data.jxExploration.answerSolved,false);p.jxPlanAnswerInput({detail:{value:' 喜 喜 '}});assert.equal(p.jxSubmitPlanAnswer().ok,true);assert.equal(p.data.jxExploration.answerSolved,true);
 assert.equal(p.storage.get(DATA.storageKey).exploration.answer,'囍');p.jxClose();p.jxSetMode('overview');assert.equal(p.controller.mode,'overview');p.jxMap();assert.equal(p.data.jxPanel,'map');let called=0;p.jiangxinGame.submitFinal=()=>{called++;return{ok:false,message:'仍需原案件证据链'};};p.jxSubmitFinal();assert.equal(called,1);assert.match(p.data.jxFeedback,/原案件证据链/);assert.notEqual(p.data.jxPanel,'ending');
});
