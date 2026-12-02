'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {CaseState,DATA,ALL_TARGETS,dialIndex}=require('../pages/qiaoarchitecture/missing-case');
const {resolveCase}=require('../utils/case-catalog');
const {nearTarget}=require('../pages/qiaoarchitecture/snow-case-page');
const {NPCManager}=require('../pages/qiaoarchitecture/snow-npcs');
const {createGameWorld}=require('../utils/qiao-game-world');
const begin=()=>{const g=new CaseState();g.started=true;return g;};
test('indoor lamp overrides persist independently from courtyard lamps in both saved cases',()=>{
 const {SnowCase}=require('../pages/qiaoarchitecture/snow-case-engine');
 for(const Type of [CaseState,SnowCase]){
  const game=new Type();game.started=true;
  assert.equal(game.lamps['room-lamp:zz-home-3-west-2'],undefined);
  game.lamps['room-lamp:zz-home-3-west-2']=false;
  game.lamps['room-lamp:zz-home-3-west-1']=true;
  const restored=new Type(game.snapshot());
  assert.equal(restored.lamps['room-lamp:zz-home-3-west-2'],false);
  assert.equal(restored.lamps['room-lamp:zz-home-3-west-1'],true);
  assert.equal(restored.lamps.LAMP_COURT,true);
 }
});
function align(g,index){
 const glyph=DATA.dial.steps[index][0],i=DATA.dial.characters.indexOf(glyph);
 g.rotate(-i*2*Math.PI/DATA.dial.characters.length);
 assert.equal(dialIndex(g.angle),i);
}
test('native project entry resolves the new case and keeps existing chapters and save slots isolated',()=>{
 const page=require('../pages/qiaoarchitecture/qiaoarchitecture');
 assert.equal(resolveCase(),'architect-murder');
 assert.equal(resolveCase('missing-cipher'),'missing-cipher');
 assert.equal(page.forCase('missing-cipher').data.snCaseTitle,DATA.title);
 assert.equal(page.forCase('snow-cipher').data.snCaseTitle,'乔家大院雪夜案');
 assert.equal(resolveCase('jiangxin-act1'),'jiangxin-act1');
 assert.equal(new CaseState({caseId:'snow-cipher',version:1,started:true,phase:'NIGHT',clues:DATA.clueOrder}).started,false);
 assert.deepEqual(DATA.people.map(p=>p.id).sort(),['SN_CUI','SN_GUARD','SN_QIAN','SN_QIAO']);
});
test('field targets hide the decoded plea; both optical clues need the hand lantern even by day',()=>{
 const g=begin();
 assert.equal(ALL_TARGETS.find(t=>t.id==='SN_BILL').label,'十万两调银票');
 assert.doesNotMatch(JSON.stringify(g.record('SN_BILL')),/伪账·西厢/);
 for(const id of ['SN_THRESHOLD','SN_ROOF']){
  assert.ok(g.inspect(id).message);assert.equal(g.clues.has(id),false);
  g.lantern=true;assert.equal(g.inspect(id).gained,true);g.lantern=false;
 }
 const t=ALL_TARGETS.find(c=>c.id==='SN_ABACUS');
 const p={controller:{mode:'ground'},viewer:{game:{room:null,player:{...t.approach}}}};
 assert.equal(nearTarget(p,t),null);p.viewer.game.room={id:t.roomId};assert.ok(nearTarget(p,t));
 p.controller.mode='roof';assert.equal(nearTarget(p,t),null);
});
test('on-site abacus and four original bill rows survive partial reload; practice never advances the case',()=>{
 let g=begin();g.setDigit(0,1);assert.equal(g.submitPuzzle('abacus',true).ok,false);
 g.setDigit(0,3);assert.equal(g.submitPuzzle('abacus',false).ok,false);assert.ok(g.submitPuzzle('abacus',true).gained);
 for(let i=0;i<4;i++){
  align(g,i);assert.equal(g.submitPuzzle('dial',false).ok,false);assert.equal(g.dialStep,i);
  const r=g.submitPuzzle('dial',true);assert.equal(g.dialStep,i+1);
  if(i<3){assert.equal(g.clues.has('SN_BILL'),false);assert.equal(r.progress,true);g=new CaseState(g.snapshot());}
 }
 assert.match(g.record('SN_BILL').label,/伪账·西厢/);
});
test('all four confrontation rounds, full-estate route unlocks, mid-round save and rescue closure work seamlessly',()=>{
 for(const motiveProof of ['MC_SHRINE','SN_ABACUS'])for(const routeProof of ['MC_NINGSHOU','MC_GARDEN','SN_ROOF','SN_WITNESS']){
  let g=begin();assert.equal(g.present('SN_THRESHOLD').ok,false);
  const prereqs=['SN_THRESHOLD','MC_SHRINE','MC_BAOYUAN','MC_DEXING','SN_ABACUS','SN_BILL','MC_NINGSHOU','MC_GARDEN','SN_ROOF','SN_WITNESS'];
  for(const id of prereqs.slice(0,-1))g.unlock(id);
  assert.equal(g.reviewPlan(),false);
  g.unlock(prereqs.at(-1));
  assert.ok(g.reviewPlan());assert.equal(g.reviewPlan(),false);assert.equal(g.clues.size,11);
  assert.equal(g.present('SN_BILL').ok,false);
  assert.ok(g.present('SN_THRESHOLD').ok);
  assert.equal(g.present('SN_BILL').ok,false);
  assert.ok(g.present(motiveProof).ok);
  g=new CaseState(g.snapshot());assert.equal(g.complete,false);
  assert.ok(g.present(routeProof).ok);
  assert.equal(g.complete,false);
  assert.ok(g.present('SN_BILL').ok);
  assert.equal(g.complete,true);
  assert.equal(g.phase,'DAWN');assert.equal(new CaseState(g.snapshot()).doors.WEST_DOOR,true);
 }
});
test('night patrol, lantern alarm and three-second shadow observation use the courtyard geometry',()=>{
 const world=createGameWorld({renderDetail:'clear'});
 const n=new NPCManager(world,DATA),near={x:30.65,y:.05,z:13.15};
 const ctx={player:near,mode:'ground',lantern:false,witness:false,lit:()=>false};
 n.setPhase('DAY');assert.equal(n.get('SN_GUARD'),undefined);n.setPhase('NIGHT');assert.ok(n.get('SN_GUARD'));
 const feed=(over,ticks)=>{const events=[];for(let i=0;i<ticks;i++)events.push(...n.tick(.05,{...ctx,...over}));return events;};
 assert.ok(feed({lantern:true},1800).includes('alert'));assert.ok(!feed({lit:()=>true},2000).includes('witness'));
 assert.ok(!feed({mode:'roof'},1500).includes('witness'));
 let frames=0;while(frames++<5000){if(n.tick(.05,ctx).includes('witness'))break;}
 assert.ok(frames<5000);assert.ok(n.observe>=3);n.setPhase('DAY');assert.equal(n.observe,0);
});

test('players start in front of the screen wall with a locked main gate requiring detective identity verification',()=>{
 const {QiaoAdventure}=require('../utils/qiao-adventure');
 const {Investigation}=require('../pages/qiaoarchitecture/snow-investigation');
 const {SCRIPT_DATA}=require('../pages/qiaoarchitecture/missing-script');
 const {ENTRY_GATE_SPEC}=require('../pages/qiaoarchitecture/entry-check');
 const world=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(world);
 assert.ok(DATA.spawn.x>34&&DATA.spawn.z===11.2,'spawn sits on the plaza in front of the screen wall');
 assert.equal(DATA.spawn.yaw,-Math.PI/2);
 assert.ok(game.canStand(DATA.spawn.x,DATA.spawn.z,.05));

 const state=new CaseState();state.started=true;
 const page={snState:state,viewer:{model:world,game,setVisualPreset(){},setRoomLight(){},localLightsSelected:null},controller:{mode:'ground'}};
 const sim=new Investigation(page,SCRIPT_DATA,ALL_TARGETS,true);
 assert.equal(state.admitted,false);
 assert.equal(game.canStand(28.58,11.2,.05),false,'closed east gate blocks crossing');
 assert.ok(sim.targets().some(t=>t.id===ENTRY_GATE_SPEC.id&&t.verb==='核对身份'));

 assert.equal(state.verifyEntry({name:'female',card:'card1',reason:'case'},'male').ok,false);
 assert.equal(state.verifyEntry({name:'male',card:'card2',reason:'case'},'male').ok,false);
 assert.equal(state.verifyEntry({name:'male',card:'card1',reason:'visit'},'male').ok,false);
 assert.equal(game.canStand(28.58,11.2,.05),false);

 assert.equal(state.verifyEntry({name:'male',card:'card1',reason:'case'},'male').ok,true);
 sim.items.syncEntryGate();
 assert.equal(state.admitted,true);
 assert.equal(game.canStand(28.58,11.2,.05),true,'verified detective can cross main gate');
 assert.equal(sim.targets().some(t=>t.id===ENTRY_GATE_SPEC.id),false);

 const restored=new CaseState(state.snapshot());
 assert.equal(restored.admitted,true);
 sim.destroy();
 assert.equal(world.colliders.filter(c=>c.kind==='case-door').length,0);
});

test('first-night witness synchronizes on pass 1, whisper reveals popup, and progressive guidance/follow-ups react to clues',()=>{
 const {Investigation}=require('../pages/qiaoarchitecture/snow-investigation');
 const {attachSnowCase}=require('../pages/qiaoarchitecture/snow-case-page');
 const {SCRIPT_DATA}=require('../pages/qiaoarchitecture/missing-script');
 const {abacusGuidance,buildCaseGuide}=require('../pages/qiaoarchitecture/case-guide');
 const {nativeCanvas}=require('./helpers/native-canvas-mock.cjs');
 const world=createGameWorld({renderDetail:'clear'}),npc=new NPCManager(world,DATA);
 const ctx={player:{x:30.65,y:.05,z:13.15},mode:'ground',lantern:false,witness:false,lit:()=>false};
 npc.setPhase('NIGHT');
 let ticks=0;while(ticks++<450){if(npc.tick(.05,ctx).includes('witness'))break;}
 assert.ok(ticks<=420,'expected SN_WITNESS on first night pass, got ticks='+ticks);

 const canvas=nativeCanvas(),idMat=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 const {QiaoAdventure}=require('../utils/qiao-adventure');
 const game=new QiaoAdventure(world),notices=[],panels=[],walks=[];
 const missingMod=require('../pages/qiaoarchitecture/missing-case');
 const page=attachSnowCase({
  data:{ready:true},
  setData(p){Object.assign(this.data,p);},clearInput(){},
  notice(m){notices.push(m);},onLoad(){},onShow(){},refresh(){},renderExtras(){return{};},
  closePanels(){},onCanvasTouchStart(){},onCanvasTouchEnd(){},onPlayerTools(){},onClosePlayerTools(){},
  save(){},disposeScene(){}
 }, missingMod);
 page.viewer={gl:canvas.gl,canvas,model:world,game,cssWidth:844,cssHeight:390,cameraFrame:()=>({viewProjection:idMat}),setVisualPreset(){},setRoomLight(){},setInvestigationLantern(){},setHeldInvestigationTool(){},localLightsSelected:null};
 page.game={setMode(){}};
 page.controller={mode:'ground',roofArc:0,focus:null,clearFocus(){},setMode(m){this.mode=m;},walkTo(pt){walks.push(pt);return true;},focusAt(){}};
 page.onLoad({case:DATA.id});page.snEnsureScene();page.snBegin();
 const origOpen=page.snPanelOpen.bind(page);
 page.snPanelOpen=(p,patch)=>{panels.push(p);origOpen(p,patch);};

 assert.equal(page.snCurrentGuide().id,'SN_ENTRY_GATE');
 page.snTrack();assert.ok(walks.length===1&&walks[0].x===29.7);

 page.snState.admitted=true;
 page.investigation.items.syncEntryGate();
 assert.equal(page.snCurrentGuide().id,'SN_THRESHOLD');
 assert.deepEqual(page.snBuildNpcTarget('SN_QIAN').topics.length,SCRIPT_DATA.dialogue.SN_QIAN.length);

 page.snState.unlock('SN_THRESHOLD');
 const qianAfter=page.snBuildNpcTarget('SN_QIAN');
 assert.ok(qianAfter.topics.some(t=>t.includes('追问 · 门槛划痕和断链')));
 page.data.snPanel='npc';page.data.snTarget=qianAfter;
 page.snTopic({currentTarget:{dataset:{id:String(qianAfter.topics.length-1)}}});
 assert.match(page.data.snFeedback,/划痕/);

 assert.match(abacusGuidance([0,0,0,0,0],[3,0,0,0,0],1,true),/实际支付的1万/);
 assert.match(abacusGuidance([0,0,0,0,0],[3,0,0,0,0],2,true),/结余12万/);

 page.investigation.interact('SCREEN_HIDE');
 assert.match(notices.at(-1),/夜晚/);

 page.investigation.whisper=6.7;page.investigation.tick(.2);
 assert.equal(page.snState.overheard,true);
 assert.equal(panels.at(-1),'npc');
 assert.equal(page.data.snTarget.id,'SN_CUI');
 page.investigation.destroy();
});

test('full-estate mystery: all six courtyards reachable in baked world, all 5 tactile puzzles solve and persist, timeline and guide progress cleanly',()=>{
 const {planGroundRoute}=require('../pages/qiaoarchitecture/architecture-controller');
 const {QiaoAdventure}=require('../utils/qiao-adventure');
 const {buildCaseGuide}=require('../pages/qiaoarchitecture/case-guide');
 const {BY_ID}=require('../pages/qiaoarchitecture/missing-case');
 const world=createGameWorld({renderDetail:'clear'});
 const adv=new QiaoAdventure(world);
 adv.walking=true;

 const groundClues=['SN_THRESHOLD','MC_SHRINE','MC_BAOYUAN','MC_DEXING','SN_ABACUS','SN_BILL','MC_NINGSHOU','MC_GARDEN'];
 for(const id of groundClues){
  const t=BY_ID.get(id);
  const floor=adv.floorAt(t.approach.x,t.approach.z);
  assert.ok(adv.canStand(t.approach.x,t.approach.z,floor),id+' approach must be standable');
  const route=planGroundRoute(world,{x:26.5,y:.05,z:11.2},t.approach);
  assert.ok(route.active,id+' must have reachable path from east gate');
 }

 const g=begin();g.admitted=true;
 assert.equal(g.submitPuzzle('shrineMatch',true).ok,false);
 for(let s=0;s<3;s++)for(let k=0;k<=s;k++)g.cycleShrineSlot(s);
 assert.ok(g.submitPuzzle('shrineMatch',true).gained);
 assert.ok(g.clues.has('MC_SHRINE'));

 assert.equal(g.submitPuzzle('heatLamp',true).ok,false);
 for(const u of [.22,.5,.78])for(let k=0;k<8;k++)g.heatLampAt(u,.5);
 assert.ok(g.submitPuzzle('heatLamp',true).gained);
 assert.ok(g.clues.has('MC_BAOYUAN'));

 assert.equal(g.submitPuzzle('mirrorLatch',true).ok,false);
 g.slideMirrorBolt(0,2);g.slideMirrorBolt(1,1);g.slideMirrorBolt(2,0);
 assert.ok(g.submitPuzzle('mirrorLatch',true).gained);
 assert.ok(g.clues.has('MC_DEXING'));

 assert.equal(g.submitPuzzle('globeView',true).ok,false);
 g.setGlobeView(118,.95);
 assert.ok(g.submitPuzzle('globeView',true).gained);
 assert.ok(g.clues.has('MC_NINGSHOU'));

 assert.equal(g.submitPuzzle('poolSalvage',true).ok,false);
 assert.equal(g.salvagePoolAt(.1,.1).hit,false);
 assert.equal(g.salvagePoolAt(.28,.44).hit,true);
 assert.equal(g.salvagePoolAt(.72,.58).hit,true);
 assert.ok(g.submitPuzzle('poolSalvage',true).gained);
 assert.ok(g.clues.has('MC_GARDEN'));

 const restored=new CaseState(g.snapshot());
 assert.equal(restored.puzzles.shrineMatch.solved,true);
 assert.equal(restored.puzzles.heatLamp.solved,true);
 assert.equal(restored.puzzles.mirrorLatch.solved,true);
 assert.equal(restored.puzzles.globeView.solved,true);
 assert.equal(restored.puzzles.poolSalvage.solved,true);

 const guideAtStart=buildCaseGuide({state:begin(),missing:true,byId:BY_ID,objects:DATA.objects,mode:'ground',detectiveId:'male',lamps:{}});
 assert.equal(guideAtStart.id,'SN_ENTRY_GATE');
 const g2=begin();g2.admitted=true;
 const expectedFlow=['SN_THRESHOLD','MC_SHRINE','MC_BAOYUAN','MC_DEXING','SN_ABACUS','SN_BILL','MC_NINGSHOU','MC_GARDEN','SN_WITNESS','SN_ROOF','MP_PLAN','SN_FINAL'];
 for(const nextId of expectedFlow){
  assert.equal(buildCaseGuide({state:g2,missing:true,byId:BY_ID,objects:DATA.objects,mode:'ground',detectiveId:'male',lamps:{}}).id,nextId);
  if(nextId!=='SN_FINAL')g2.unlock(nextId);
 }
 assert.equal(DATA.timeline.filter(e=>e.requires.every(id=>g2.clues.has(id))).length,DATA.timeline.length);
});
