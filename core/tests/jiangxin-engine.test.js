'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {JiangxinCase,DATA}=require('../pages/qiaoarchitecture/jiangxin-engine');
const manifest=require('../pages/qiaoarchitecture/architecture-scene-manifest');
const raw=Buffer.concat(manifest.parts.map(part=>zlib.brotliDecompressSync(fs.readFileSync(path.join(__dirname,'..',part.filePath)))));
const section=manifest.sections.metadata,world=JSON.parse(raw.subarray(section.offset,section.offset+section.byteLength).toString('utf16le')).world;
const loc=id=>DATA.locations.find(l=>l.id===id);
const ctx=point=>({player:{...(point.position||point)},mode:'ground',world});
const atNpc=(g,id)=>ctx(g.npc(id));
const atClue=id=>ctx(DATA.clues.find(c=>c.id===id));
const atGate=id=>{const g=DATA.gates.find(v=>v.id===id);return ctx(g.approachLocationId?loc(g.approachLocationId):g);};
function runCase(g){
 g.start();let previous=-1;
 for(let round=0;round<12&&previous!==g.revision;round++){
  previous=g.revision;
  DATA.npcInteractions.forEach(a=>g.talk(a.npcId,a.topicId,atNpc(g,a.npcId)));
  DATA.gates.forEach(gate=>gate.type==='KEY_ROOM'?g.unlock(gate.id,atGate(gate.id)):gate.validCombinations.forEach(c=>g.challenge(gate.id,c.identityId,c.pretextId,atGate(gate.id))));
  DATA.observationRoutes.forEach(r=>r.nodes.forEach(id=>g.visit(ctx(loc(id)))));
  DATA.recordVerifications.forEach(r=>r.actions.forEach(action=>g.verify(r.id,action,ctx(r))));
  DATA.clues.forEach(c=>{
   g.inspect(c.id,null,atClue(c.id));
   g.clueActions(c.id).filter(a=>!a.walk).forEach(a=>g.inspect(c.id,a.id,a.id==='COMPARE_COURT_STANDPOINT'?ctx(loc('L_COURT')):atClue(c.id)));
  });
  DATA.map.corrections.forEach(p=>g.patch(p.id,p.correctValue));
  DATA.testimonies.forEach(t=>g.refute(t.id,t.refutation.targetLineId,t.refutation.acceptedEvidenceIds,atNpc(g,t.npcId)));
 }
 return g;
}
const answers=()=>({killer:'NPC_STEWARD',routeId:DATA.map.correctedRoute.id,purpose:DATA.finale.questions[1].purposeAnswer,recordMeaning:DATA.finale.questions[2].answer,evidenceIds:DATA.finale.questions[2].requiredEvidenceIds.slice()});

test('new case keeps the first act identity, initial inventory and unopened gates',()=>{
 const g=new JiangxinCase();assert.equal(g.started,false);assert.equal(g.getState().clueCount,0);g.start();
 assert.equal(g.getState().clues.length,1);assert.equal(g.clueState('CLUE_FALSE_MAP'),'SURFACE_INSPECTED');assert.ok(g.items.has('ITEM_ID'));assert.deepEqual(g.openedGates(),[]);
 assert.equal(g.getState().npcs.length,5);assert.equal(g.targets().filter(t=>t.kind==='gate').length,4);
});
test('native CommonJS data remains identical to the authored JSON configuration',()=>{
 assert.deepEqual(DATA,JSON.parse(fs.readFileSync(path.join(__dirname,'./case-config.json'),'utf8')));
});
test('guard stops brick and dougong search even on a forged nearby or roof context',()=>{
 const g=new JiangxinCase();g.start();
 for(const id of ['CLUE_DOUGONG_RECORD','CLUE_BRICK_CACHE'])for(const mode of ['ground','roof']){
  const r=g.inspect(id,null,{...atClue(id),mode});assert.equal(r.ok,false);assert.equal(r.stoppedByGuard,true);assert.match(r.message,/喝止/);assert.equal(g.clueState(id),'UNDISCOVERED');
 }
});
test('surface evidence does not open archive or grant a key and arbitrary social combinations fail',()=>{
 const g=new JiangxinCase();g.start();assert.equal(g.talk('NPC_CLERK','ASK_ARCHIVE_KEY',atNpc(g,'NPC_CLERK')).ok,false);
 assert.equal(g.challenge('GATE_INNER','IDENTITY_ACCOUNTS','PRETEXT_BRACKET',atGate('GATE_INNER')).ok,false);
 assert.equal(g.challenge('GATE_INNER','IDENTITY_APPRENTICE','PRETEXT_BRACKET',atGate('GATE_INNER')).ok,true);
 g.inspect('CLUE_WORKSHOP_USE',null,atClue('CLUE_WORKSHOP_USE'));assert.equal(g.clueState('CLUE_WORKSHOP_USE'),'SURFACE_INSPECTED');
 assert.equal(g.talk('NPC_CLERK','ASK_ARCHIVE_KEY',atNpc(g,'NPC_CLERK')).ok,false);assert.equal(g.unlock('GATE_ARCHIVE',atGate('GATE_ARCHIVE')).ok,false);
});
test('distant, wrong-room, invalid and wrong-layer actions cannot award observations',()=>{
 const g=new JiangxinCase();g.start();g.challenge('GATE_INNER','IDENTITY_APPRENTICE','PRETEXT_BRACKET',atGate('GATE_INNER'));
 const id='CLUE_WORKSHOP_USE';
 assert.equal(g.inspect(id,'MATCH_TIMBER_TAG',{player:{x:0,y:.05,z:11.2},mode:'ground',world}).ok,false);
 assert.equal(g.inspect(id,'MATCH_TIMBER_TAG',{...atClue(id),mode:'roof'}).ok,false);
 assert.equal(g.inspect(id,'unknown-action',atClue(id)).ok,false);assert.deepEqual(g.completedActions(id),[]);
 assert.equal(g.inspect(id,'MATCH_TIMBER_TAG',{player:{x:14.1,y:.05,z:5.6975},mode:'ground',world}).ok,false);
});
test('night guard is callable from outside the closed inner gate; unrelated NPC cannot use the call',()=>{
 const g=new JiangxinCase();g.start();g.setPhase('NIGHT');
 const c={...atGate('GATE_INNER'),viaGateId:'GATE_INNER'};
 assert.equal(g.talk('NPC_GUARD','ASK_CASE',c).ok,true);assert.equal(g.flags.has('HEARD_TESTIMONY_GUARD'),true);
 assert.equal(g.talk('NPC_STEWARD','ASK_CASE',c).ok,false);assert.equal(g.gateOpen('GATE_INNER'),false);
});
test('a closed archive door can be unlocked from outside despite its own interaction collider; other walls still block',()=>{
 const g=new JiangxinCase();g.start();g.challenge('GATE_INNER','IDENTITY_APPRENTICE','PRETEXT_BRACKET',atGate('GATE_INNER'));
 const id='CLUE_WORKSHOP_USE';g.inspect(id,null,atClue(id));g.clueActions(id).forEach(a=>g.inspect(id,a.id,atClue(id)));
 assert.equal(g.talk('NPC_CLERK','ASK_ARCHIVE_KEY',atNpc(g,'NPC_CLERK')).ok,true);
 const allClosed={...world,colliders:world.colliders.concat(DATA.gates.map(gate=>gate.collider))};
 const outside={player:{x:14.03,y:.05,z:.4525},mode:'ground',world:allClosed};
 assert.equal(g.canInteract('GATE_ARCHIVE',outside).ok,true);
 const otherWall={id:'other-wall',minX:13.55,maxX:13.75,minY:0,maxY:3,minZ:-1,maxZ:2};
 assert.equal(g.unlock('GATE_ARCHIVE',{...outside,world:{...allClosed,colliders:allClosed.colliders.concat(otherWall)}}).ok,false);
 assert.equal(g.unlock('GATE_ARCHIVE',outside).ok,true);
});
test('walking proof requires ordered real visits and separate local inspection',()=>{
 const g=new JiangxinCase();g.start();g.challenge('GATE_INNER','IDENTITY_APPRENTICE','PRETEXT_BRACKET',atGate('GATE_INNER'));
 assert.deepEqual(g.visit(ctx(loc('L_EAVE'))),[]);
 assert.equal(g.inspect('CLUE_EAVE_ROUTE','WALK_ROUTE_START',atClue('CLUE_EAVE_ROUTE')).ok,false);
 for(const id of ['L_EAST_DOOR','L_COURT','L_EAVE'])g.visit(ctx(loc(id)));
 assert.equal(g.clueState('CLUE_EAVE_ROUTE'),'UNDISCOVERED');g.inspect('CLUE_EAVE_ROUTE',null,atClue('CLUE_EAVE_ROUTE'));assert.equal(g.clueState('CLUE_EAVE_ROUTE'),'DEEP_UNLOCKED');
});
test('self-reported time never substitutes for independently verified alibi records',()=>{
 const g=new JiangxinCase();g.start();for(const n of ['NPC_MASTER','NPC_CLERK','NPC_YOUNG'])g.talk(n,'ASK_CONTINUOUS_TIME',atNpc(g,n));g.talk('NPC_GUARD','ASK_SEAL_AND_LAMP',atNpc(g,'NPC_GUARD'));
 g.inspect('CLUE_ALIBI_RECORDS',null,atClue('CLUE_ALIBI_RECORDS'));assert.equal(g.clueState('CLUE_ALIBI_RECORDS'),'SURFACE_INSPECTED');assert.equal(g.flags.has('FLAG_MASTER_VERIFIED'),false);
 for(const r of DATA.recordVerifications){assert.equal(g.verify(r.id,r.actions[0],ctx(r)).ok,true);}assert.equal(g.clueState('CLUE_ALIBI_RECORDS'),'DEEP_UNLOCKED');
});
test('time claims and verification results state concrete times and sources; public timeline never reveals the killer early',()=>{
 const g=new JiangxinCase();assert.deepEqual(g.getState().timeline,[]);g.start();
 assert.deepEqual(g.getState().timeline.map(t=>t.id),['PT_INVESTIGATION']);
 const talk=g.talk('NPC_MASTER','ASK_CONTINUOUS_TIME',atNpc(g,'NPC_MASTER'));assert.match(talk.message,/19:10.*19:17/);assert.match(talk.message,/杜义、任和/);
 assert.ok(g.getState().timeline.some(t=>t.id==='PT_MASTER_CLAIM'&&t.status==='人物陈述'));assert.equal(g.getState().timeline.some(t=>t.id==='PT_MASTER_VERIFIED'),false);
 const record=DATA.recordVerifications.find(r=>r.id==='VERIFY_MASTER_RECORDS'),verified=g.verify(record.id,record.actions[0],ctx(record));assert.match(verified.message,/19:10—19:17/);assert.match(verified.message,/两个独立来源/);
 assert.ok(g.getState().timeline.some(t=>t.id==='PT_MASTER_VERIFIED'&&t.status==='独立核验'));assert.equal(g.getState().timeline.some(t=>t.id==='PT_MASTER_CLAIM'),false);
 const solved=runCase(new JiangxinCase());assert.equal(solved.getState().timeline.some(t=>t.id==='PT_ATTACK_RECONSTRUCTION'),false);
 assert.equal(solved.submitFinal(answers()).ok,true);assert.ok(solved.getState().timeline.some(t=>t.id==='PT_ATTACK_RECONSTRUCTION'));
});
test('missing requirements name each witness, inquiry and refutation separately',()=>{
 const g=new JiangxinCase();g.start();const missing=g.missing({flagsAll:['FLAG_MASTER_VERIFIED','FLAG_CLERK_VERIFIED','FLAG_YOUNG_VERIFIED','FLAG_GUARD_VERIFIED','HEARD_TESTIMONY_STEWARD'],conclusionsAll:['REFUTED_STEWARD']});
 assert.equal(new Set(missing).size,6);assert.match(missing[0],/杜义、任和/);assert.match(missing[1],/李满、郑安/);assert.match(missing[4],/陆文谦/);assert.match(missing[5],/对质/);assert.equal(missing.some(s=>s==='对应见证与工单'),false);
});
test('full case reaches all 14 deep clues, all gates, map and testimony closure with real model anchor checks',()=>{
 const g=runCase(new JiangxinCase());
 assert.equal(g.getState().clueCount,14,JSON.stringify(g.getState().clues.map(c=>[c.id,c.state])));assert.equal(g.openedGates().length,3);assert.equal(g.getState().mapCount,3);assert.equal(g.getState().refutedCount,4);assert.equal(g.getState().finalReady,true,g.getState().missingFinal.join(','));
 assert.equal(g.submitFinal(answers()).ok,true);assert.equal(g.complete,true);assert.equal(g.getState().clueCount,14);
});
test('correct clue prerequisites never silently repair the map',()=>{
 const g=new JiangxinCase();g.start();g.challenge('GATE_INNER','IDENTITY_APPRENTICE','PRETEXT_BRACKET',atGate('GATE_INNER'));
 const id='CLUE_DOOR_DIRECTION';g.inspect(id,null,atClue(id));g.clueActions(id).forEach(a=>g.inspect(id,a.id,atClue(id)));
 assert.equal(g.clueState(id),'DEEP_UNLOCKED');assert.equal(g.getState().mapCount,0);assert.equal(g.flags.has('MAP_FIX_DOOR'),false);
 assert.equal(g.patch('MAP_FIX_DOOR','NO_DOOR').ok,false);assert.equal(g.patch('MAP_FIX_DOOR','FACES_COURT').ok,true);assert.equal(g.getState().mapCount,1);
});
test('refutation requires heard testimony, exact disputed line and exact owned evidence set',()=>{
 const g=runCase(new JiangxinCase()),t=DATA.testimonies.find(t=>t.id==='TESTIMONY_STEWARD'),c=atNpc(g,t.npcId);
 assert.equal(g.refute(t.id,t.lines[0].id,t.refutation.acceptedEvidenceIds,c).ok,false);
 assert.equal(g.refute(t.id,t.refutation.targetLineId,['CLUE_GATE_SCOPE'],c).ok,false);
 assert.equal(g.refute(t.id,t.refutation.targetLineId,t.refutation.acceptedEvidenceIds.concat('CLUE_BRICK_CACHE'),c).ok,false);
 assert.equal(g.refute(t.id,t.refutation.targetLineId,['CONCLUSION_TRUE_ROUTE','CONCLUSION_TRUE_ROUTE'],c).ok,false);
});
test('wrong final answers preserve progress; guessing all correct answers before investigation fails',()=>{
 const empty=new JiangxinCase();empty.start();assert.equal(empty.submitFinal(answers()).ok,false);assert.equal(empty.complete,false);
 const g=runCase(new JiangxinCase()),before=g.getState().clueCount;
 const failed=g.submitFinal({...answers(),killer:'NPC_GUARD',recordMeaning:'SECRET_TREASURE'});assert.equal(failed.ok,false);assert.equal(failed.feedback.length,2);assert.equal(g.complete,false);assert.equal(g.getState().clueCount,before);
});
test('journal restore derives progress and ignores forged solved flags and unknown identifiers',()=>{
 const g=runCase(new JiangxinCase());g.setPhase('NIGHT');g.setPhase('DAY');g.submitFinal(answers());const restored=new JiangxinCase(g.snapshot());
 assert.equal(restored.getState().clueCount,14);assert.equal(restored.complete,true);assert.equal(restored.day,2);assert.equal(restored.getState().refutedCount,4);
 const forged=new JiangxinCase({version:1,caseId:DATA.caseId,complete:true,flags:['ACT_01_COMPLETE'],clueStates:Object.fromEntries(DATA.clues.map(c=>[c.id,'DEEP_UNLOCKED'])),journal:[{type:'START'},{type:'FINALE',answers:answers()},{type:'PATCH',id:'MAP_FIX_DOOR',value:'FACES_COURT'},{type:'INSPECT',id:'missing',actionId:'OBSERVE'}]});
 assert.equal(forged.complete,false);assert.equal(forged.getState().clueCount,0);assert.equal(forged.getState().mapCount,0);
});
