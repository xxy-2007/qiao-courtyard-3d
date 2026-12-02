'use strict';
const DATA = require('./jiangxin-data');
const {ENTRY_FLAG,ENTRY_GATE,entryPassed,entryCombination,entryLocation,guardSchedule}=require('./jiangxin-entry-gate');
const {segmentHits} = require('../../utils/qiao-adventure');
const STATE = {UNDISCOVERED:0,SURFACE_INSPECTED:1,DEEP_UNLOCKED:2};
const asArray = value => Array.isArray(value) ? value : [];
const unique = values => Array.from(new Set(values));
const result = (ok,message,extra) => Object.assign({ok,message},extra||{});
const clone = value => JSON.parse(JSON.stringify(value));
const byId = (list,id) => list.find(item=>item.id===id);
const timeLabels = {ASK_CASE:'询问案发经过',ASK_WORK:'询问差事与房间用途',ASK_CONTINUOUS_TIME:'核对案发时段',ASK_SEAL_AND_LAMP:'询问封记与取灯',ASK_ARCHIVE_KEY:'借阅档房钥匙',ASK_VALUATION_SLIP:'领取砖雕核价便条',ASK_MASTER_INK_MARK:'询问师父留下的暗记',REQUEST_WITNESSED_TOOL_CHECK:'请求公开交验乙七镇尺'};
const actionLabels = {
 ALIGN_FRONT:'正对门洞，核准朝向',OBSERVE_HINGES:'侧看门槛与合页',WALK_ROUTE_START:'记录东房门外起点',WALK_COURT_TURN:'记录院心连接',WALK_ROUTE_END:'记录西厢檐下终点',MATCH_TIMBER_TAG:'核对样木编号',ALIGN_JOINERY_SAMPLE:'对照榫接试样与工单',LOCK_CLAIMED_STANDPOINT:'锁定护院声称的站位',COMPARE_COURT_STANDPOINT:'记录院内对照站位',RAISE_VIEW:'抬头看檐下构件',ROTATE_INSPECTION_MIRROR:'转动小镜检查夹套',VERIFY_THIRD_INK_MARK:'核对第三枚墨记并取页',IDENTIFY_BRICK_SECTION:'辨认砖材断面',SELECT_BROKEN_PLUM_TWIG:'选中缺一节的梅枝试样',INSPECT_REMOVABLE_BACK:'检查可拆背板与夹层',READ_SIGN_OUT:'逐项读取领用签认',MATCH_WORKSHOP_NUMBERS:'对照工房样木编号',COMPARE_LADDER_FALL:'比较倒梯与落点',READ_SEALED_REPORT:'读取封存简报',VERIFY_RULER_ID:'核验乙七镇尺编号',FIT_BROKEN_COPPER_EDGE:'对合封存铜角断面',VERIFY_MASTER_WITNESSES:'核验两位工头的独立记录',VERIFY_CLERK_WITNESSES:'核验兑付过程连续见证',VERIFY_YOUNG_GATE_RECORD:'核验院外连续核号记录',VERIFY_GUARD_SEAL_AND_LAMP:'核验门锁封记及取灯见证',MARK_LOCKED_BOUNDARY:'标出院门外锁边界',COMPARE_INTERNAL_DOORS:'对照院内实际房门',TURN_FOLDED_SHEET:'翻看折页背面',MATCH_REPAIR_NUMBERS:'按构件编号拼合姓名副页',OBSERVE:'仔细检视并记录'
};

// Rules stay independent of Page/WXML. Every scene action validates the same
// accessible floor anchor, room and collision line as its mobile button.
class JiangxinCase {
 constructor(saved){
  this.data=DATA;this.phase=DATA.clock.initialPhase;this.day=1;this.started=false;this.complete=false;
  this.flags=new Set();this.items=new Set();this.conclusions=new Set();this.clueStates={};this.observations={};this.records={};this.mapPatches={};this.suspicion={};this.routeVisits={};this.journal=[];this.revision=0;
  DATA.clues.forEach(c=>{this.clueStates[c.id]='UNDISCOVERED';this.observations[c.id]=[];});
  if(saved&&saved.version===1&&saved.caseId===DATA.caseId&&Array.isArray(saved.journal)){
   this._replaying=true;
   for(const event of saved.journal.slice(0,1600)){if(event&&typeof event.type==='string')this._applyEvent(event);}
   this._replaying=false;
  }
 }
 start(){if(this.started)return result(true,'调查记录已恢复。');this._record({type:'START'});return result(true,DATA.opening.text);}
 _record(event){const accepted=this._applyEvent(event);return accepted;}
 _applyEvent(e){
  let accepted=false;
  if(e.type==='START'&&!this.started){this.started=true;DATA.opening.grantItems.forEach(id=>this.items.add(id));DATA.opening.grantClueSurface.forEach(id=>{this.clueStates[id]='SURFACE_INSPECTED';});accepted=true;}
  if(!this.started)return false;
  if(e.type==='ENTRY_CHECKED'&&!entryPassed(this)){const c=entryCombination(e.identity,e.pretext);if(c&&this.check(c.conditions)){this._effects({grantFlags:c.result.grantsFlags});accepted=true;}}
  if(e.type==='PHASE'&&['DAY','NIGHT'].includes(e.value)&&e.value!==this.phase){if(this.phase==='NIGHT'&&e.value==='DAY')this.day++;this.phase=e.value;accepted=true;}
  if(e.type==='TALK'){
   const actions=DATA.npcInteractions.filter(a=>a.npcId===e.npcId&&a.topicId===e.topicId&&this.check(a.conditions));
   const before=this.items.size+this.flags.size+this.conclusions.size;actions.forEach(a=>this._effects(a.effects));accepted=this.items.size+this.flags.size+this.conclusions.size>before;
  }
  if(e.type==='GATE'){
   const gate=byId(DATA.gates,e.id);
   if(gate&&!this.gateOpen(gate.id)){
    const combination=asArray(gate.validCombinations).find(c=>c.identityId===e.identity&&c.pretextId===e.pretext&&this.check(c.conditions));
    if(gate.type==='KEY_ROOM'&&this.check(gate.unlockConditions)){this._effects({grantFlags:gate.onUnlock.grantsFlags});accepted=true;}
    else if(combination){this._effects({grantFlags:combination.result.grantsFlags});accepted=true;}
   }
  }
  if(e.type==='VISIT'){
   const route=byId(DATA.observationRoutes,e.routeId),index=(this.routeVisits[e.routeId]||[]).length;
   if(route&&route.nodes[index]===e.locationId&&this.check(route.conditions)){(this.routeVisits[e.routeId]||(this.routeVisits[e.routeId]=[])).push(e.locationId);this.observations.CLUE_EAVE_ROUTE=route.observationFlags.slice(0,index+1);accepted=true;}
  }
  if(e.type==='INSPECT'){
   const c=byId(DATA.clues,e.id),actions=this.clueActions(e.id);
   if(c&&this.check(c.conditions)&&actions.some(a=>a.id===e.actionId)&&!this.observations[c.id].includes(e.actionId)){
    // Walking is earned by visit(), never by clicking a button at the end.
    if(!e.actionId.startsWith('WALK_')){this.observations[c.id].push(e.actionId);this.clueStates[c.id]='SURFACE_INSPECTED';accepted=true;}
   }
  }
  if(e.type==='SURFACE'){
   const c=byId(DATA.clues,e.id);if(c&&this.clueStates[c.id]==='UNDISCOVERED'){this.clueStates[c.id]='SURFACE_INSPECTED';accepted=true;}
  }
  if(e.type==='VERIFY'){
   const r=byId(DATA.recordVerifications,e.id);
   if(r&&this.check(r.conditions)&&r.actions.includes(e.actionId)){
    const list=this.records[r.id]||(this.records[r.id]=[]);if(!list.includes(e.actionId)){list.push(e.actionId);accepted=true;}
    if(r.actions.every(id=>list.includes(id)))this._effects(r.effects);
   }
  }
  if(e.type==='PATCH'){
   const p=byId(DATA.map.corrections,e.id);
   if(p&&e.value===p.correctValue&&this.check(p.conditions)&&!this.mapPatches[p.id]){this.mapPatches[p.id]=e.value;this._effects(p.onCorrect);accepted=true;}
  }
  if(e.type==='REFUTE'){
   const t=byId(DATA.testimonies,e.id),r=t&&t.refutation;
   if(r&&e.lineId===r.targetLineId&&this.check(r.conditions)&&this.exactEvidence(e.evidenceIds,r.acceptedEvidenceIds)&&!this.conclusions.has(r.grantsConclusionId)){this.conclusions.add(r.grantsConclusionId);accepted=true;}
  }
  if(e.type==='FINALE'&&this._answersCorrect(e.answers)){this.complete=true;this.flags.add(DATA.finale.success.flag);accepted=true;}
  if(accepted){this.journal.push(clone(e));this._derive();this.revision++;}
  return accepted;
 }
 _effects(e){if(!e)return;asArray(e.grantItems).forEach(id=>this.items.add(id));asArray(e.grantFlags||e.grantsFlags).forEach(id=>this.flags.add(id));asArray(e.grantConclusions).forEach(id=>this.conclusions.add(id));}
 _derive(){
  let changed=true;
  for(let round=0;changed&&round<20;round++){
   changed=false;
   DATA.clues.forEach(c=>{
    if(this.clueStates[c.id]==='UNDISCOVERED'||this.clueStates[c.id]==='DEEP_UNLOCKED'||!this.check(c.conditions))return;
    const required=this.clueActions(c.id).map(a=>a.id),observed=this.observations[c.id];
    const external=asArray(c.interaction&&c.interaction.actions).filter(a=>a.startsWith('VERIFY_')&&c.id==='CLUE_ALIBI_RECORDS');
    external.forEach(a=>{if(DATA.recordVerifications.some(r=>r.actions.includes(a)&&asArray(this.records[r.id]).includes(a))&&!observed.includes(a))observed.push(a);});
    if(required.every(id=>observed.includes(id))){this.clueStates[c.id]='DEEP_UNLOCKED';changed=true;}
   });
   DATA.derivedConclusions.forEach(c=>{if(!this.conclusions.has(c.id)&&this.check(c.conditions)){this.conclusions.add(c.id);changed=true;}});
  }
 }
 check(c){c=c||{};return asArray(c.cluesAll).every(id=>this.clueStates[id]==='DEEP_UNLOCKED')&&asArray(c.itemsAll).every(id=>this.items.has(id))&&asArray(c.flagsAll).every(id=>this.flags.has(id))&&asArray(c.conclusionsAll).every(id=>this.conclusions.has(id));}
 missing(c){c=c||{};const names=id=>{const o=byId(DATA.clues,id)||byId(DATA.items,id)||byId(DATA.derivedConclusions,id);if(o)return o.name;const t=DATA.testimonies.find(t=>t.refutation.grantsConclusionId===id);if(t){const n=byId(DATA.npcs,t.npcId);return '完成'+n.name+'的“'+t.title+'”对质';}return DATA.flagLabels&&DATA.flagLabels[id]||'尚待核验的案件记录';};
  return unique([].concat(asArray(c.cluesAll).filter(id=>this.clueStates[id]!=='DEEP_UNLOCKED'),asArray(c.itemsAll).filter(id=>!this.items.has(id)),asArray(c.flagsAll).filter(id=>!this.flags.has(id)),asArray(c.conclusionsAll).filter(id=>!this.conclusions.has(id)))).map(names);
 }
 location(id){return entryLocation(id)||byId(DATA.locations,id)||null;}
 clueState(id){return this.clueStates[id]||'UNDISCOVERED';}
 completedActions(id){return asArray(this.observations[id]).slice();}
 npc(id){const n=byId(DATA.npcs.concat(DATA.supportCharacters),id);if(!n||!n.schedule)return null;const schedule=guardSchedule(n,this,n.schedule.find(s=>s.phase===this.phase));return Object.assign({},n,schedule,{schedule:n.schedule});}
 gateOpen(id){if(id===ENTRY_GATE.id)return entryPassed(this);const g=byId(DATA.gates,id);return !!g&&asArray(g.onUnlock?g.onUnlock.grantsFlags:g.validCombinations[0].result.grantsFlags).every(f=>this.flags.has(f));}
 openedGates(){return DATA.gates.filter(g=>this.gateOpen(g.id)).map(g=>g.id);}
 clueActions(id){const c=byId(DATA.clues,id);if(!c)return [];return asArray(c.interaction&&c.interaction.actions).length?c.interaction.actions.map(action=>({id:action,label:actionLabels[action]||action,done:this.observations[id].includes(action),walk:action.startsWith('WALK_')})):id==='CLUE_FALSE_MAP'?[]:[{id:'OBSERVE',label:actionLabels.OBSERVE,done:this.observations[id].includes('OBSERVE')}];}
 _protected(clue){if(!clue)return null;
  const flags=asArray(clue.conditions.flagsAll);if(flags.includes('FLAG_PASSED_INNER')&&!this.flags.has('FLAG_PASSED_INNER'))return '赵成武喝止：“先报身份和差事，未登记不能查封存木构！”';
  if((clue.locationId==='L_BRICK'||flags.includes('FLAG_PASSED_PATTERN'))&&!this.flags.has('FLAG_PASSED_PATTERN'))return '宋福喝止：“没有核价便条和清点许可，不准动砖雕试样！”';
  return null;
 }
 _spatial(target,ctx,radius){
  if(!ctx||ctx.mode!=='ground'||!ctx.player||!ctx.world)return result(false,'请回到地面，沿院门走近现场再交互。');
  const p=ctx.player,a=target.position,b=target.roomId&&asArray(ctx.world.rooms).find(r=>r.id===target.roomId);
  if(!a||![p.x,p.y,p.z,a.x,a.y,a.z].every(Number.isFinite))return result(false,'现场坐标尚未准备好。');
  if(Math.hypot(p.x-a.x,p.z-a.z)>(radius||1.7)||Math.abs(p.y-a.y)>1.2)return result(false,'请再走近一点，不能隔着院落搜证。');
  if(target.roomId&&(!b||p.x<b.bounds.minX+.01||p.x>b.bounds.maxX-.01||p.z<b.bounds.minZ+.01||p.z>b.bounds.maxZ-.01))return result(false,'请从实际房门进入这间屋，不能隔墙调查。');
  const eye=[p.x,p.y+1.45,p.z],end=[a.x,a.y+1.25,a.z];
  if(asArray(ctx.world.colliders).some(c=>c.id!==target.ignoreColliderId&&segmentHits(eye,end,c)))return result(false,'墙或关闭的门挡住了现场，请沿通路靠近。');
  return result(true,'已到现场。');
 }
 canInteract(id,ctx){
  if(id===ENTRY_GATE.id)return this._spatial({position:this.location(ENTRY_GATE.approachLocationId).position,roomId:null,ignoreColliderId:ENTRY_GATE.collider.id},ctx,2.2);
  if(id==='COMPARE_SCREEN')return this.flags.has('FLAG_PASSED_INNER')?this._spatial(this.location('L_COURT'),ctx,1.8):result(false,'请先取得北一院许可。');
  const c=byId(DATA.clues,id);if(c){const guard=this._protected(c);if(guard)return result(false,guard,{stoppedByGuard:true});return this._spatial(c,ctx);}
  const n=this.npc(id);if(n){let target=n;const gate=ctx&&ctx.viaGateId&&byId(DATA.gates,ctx.viaGateId);if(gate&&gate.guardId===id&&gate.callGuard){const l=this.location(gate.callGuard.fromLocationId);target={position:l.position,roomId:null};}else if(ctx&&ctx.npcPositions&&ctx.npcPositions[id])target=Object.assign({},n,ctx.npcPositions[id]);return this._spatial(target,ctx,2.05);}
  const g=byId(DATA.gates,id);if(g){const l=g.approachLocationId&&this.location(g.approachLocationId);return this._spatial({position:l?l.position:g.position,roomId:null,ignoreColliderId:g.collider.id},ctx,2.2);}
  const record=byId(DATA.recordVerifications,id.replace(/^RECORD_/,''));if(record)return this._spatial({position:record.position,roomId:this.location(record.locationId).roomId},ctx);
  return result(false,'这个目标不在案件配置中。');
 }
 inspect(id,actionId,ctx){
  if(id==='CLUE_SCREEN_SIGHT'&&actionId==='COMPARE_COURT_STANDPOINT')return this.observeAt(id,actionId,ctx);
  if(!this.started)return result(false,'请先开始调查。');const c=byId(DATA.clues,id);if(!c)return result(false,'未找到这份现场记录。');
  const access=this.canInteract(id,ctx);if(!access.ok)return access;
  if(!actionId){if(this.clueStates[id]==='UNDISCOVERED')this._record({type:'SURFACE',id});return result(true,c.surface.text,{clueId:id,state:this.clueStates[id],actions:this.clueActions(id),missing:this.missing(c.conditions)});}
  if(!this.check(c.conditions))return result(false,'还需核验：'+this.missing(c.conditions).join('、')+'。');
  const a=this.clueActions(id).find(v=>v.id===actionId);if(!a)return result(false,'请选择现场可用的观察动作。');
  if(a.walk)return result(false,'这一步要实际走到对应位置记录，不能在原地完成。');
  // The comparison action has its own remote observation anchor, so normal
  // access for it is handled in observeAt() rather than broadening clue range.
  this._record({type:'INSPECT',id,actionId});return result(true,this.clueStates[id]==='DEEP_UNLOCKED'?c.deep.text:'观察已记录。'+c.surface.text,{clueId:id,state:this.clueStates[id]});
 }
 observeAt(id,actionId,ctx){
  if(id==='CLUE_SCREEN_SIGHT'&&actionId==='COMPARE_COURT_STANDPOINT'){
   if(!this.started||!this.flags.has('FLAG_PASSED_INNER'))return result(false,'请先取得北一院许可。');
   const spatial=this._spatial(this.location('L_COURT'),ctx,1.8);if(!spatial.ok)return spatial;
   if(!this.observations[id].includes('LOCK_CLAIMED_STANDPOINT'))return result(false,'先到入口影壁锁定护院声称的站位。');
   this._record({type:'INSPECT',id,actionId});return result(true,this.clueStates[id]==='DEEP_UNLOCKED'?byId(DATA.clues,id).deep.text:'对照站位已记录。');
  }
  return this.inspect(id,actionId,ctx);
 }
 visit(ctx){
  if(!this.started||!ctx||ctx.mode!=='ground')return [];
  const gained=[];
  DATA.observationRoutes.forEach(route=>{const index=(this.routeVisits[route.id]||[]).length;if(index>=route.nodes.length||!this.check(route.conditions))return;const l=this.location(route.nodes[index]);if(this._spatial(l,ctx,route.visitTolerance).ok&&this._record({type:'VISIT',routeId:route.id,locationId:l.id}))gained.push(route.observationFlags[index]);});
  return gained;
 }
 talk(npcId,topicId,ctx){
  if(!this.started)return result(false,'请先开始调查。');const access=this.canInteract(npcId,ctx);if(!access.ok)return access;
  const n=this.npc(npcId);if(!n)return result(false,'人物尚未到场。');
  const dialogue=DATA.dialogues.find(d=>d.npcId===npcId&&d.phase===this.phase);
  if(!topicId||topicId==='ASK_WORK')return result(true,dialogue?dialogue.opening:n.activity||'先报身份，再核对差事。',{npcId,topics:this.topics(npcId)});
  const actions=DATA.npcInteractions.filter(a=>a.npcId===npcId&&a.topicId===topicId);
  if(!actions.length)return result(false,'请从当前人物的可用话题中选择。');
  const available=actions.filter(a=>this.check(a.conditions));if(!available.length)return result(false,'还需核验：'+this.missing(actions[0].conditions).join('、')+'。');
  this._record({type:'TALK',npcId,topicId});const testimony=DATA.testimonies.find(t=>t.npcId===npcId);
  const text=available.map(a=>a.dialogue).filter(Boolean).join('\n')||(topicId==='ASK_CASE'&&testimony?testimony.lines.map(l=>l.text).join('\n'):topicId.startsWith('ASK_')&&topicId!=='ASK_ARCHIVE_KEY'&&topicId!=='ASK_VALUATION_SLIP'?'已记下其说法；到议事厅公开案桌核验独立记录，不能只凭本人自述。':dialogue?dialogue.opening:'记录已更新。');
  return result(true,text,{npcId,topics:this.topics(npcId)});
 }
 topics(npcId){return unique(DATA.npcInteractions.filter(a=>a.npcId===npcId).map(a=>a.topicId)).map(id=>{const interaction=DATA.npcInteractions.find(a=>a.npcId===npcId&&a.topicId===id);return {id,label:timeLabels[id]||id,available:this.check(interaction.conditions),missing:this.missing(interaction.conditions)};});}
 challenge(id,identity,pretext,ctx){
  if(id===ENTRY_GATE.id){if(!this.started)return result(false,'请先开始调查。');const access=this.canInteract(id,ctx);if(!access.ok)return access;if(entryPassed(this))return result(true,'正门已登记，可以进院。',{gateId:id,opened:true});const c=entryCombination(identity,pretext);if(!c)return result(false,ENTRY_GATE.wrongChoice.hint);if(!this.check(c.conditions))return result(false,'请先查看随身临时工牌，入院登记需要工作凭据。');this._record({type:'ENTRY_CHECKED',identity,pretext});return result(true,c.result.line,{gateId:id,opened:true});}
  const g=byId(DATA.gates,id);if(!this.started||!g||g.type!=='SOCIAL_COURTYARD')return result(false,'请选择需要盘问的院门。');const access=this.canInteract(id,ctx);if(!access.ok)return access;if(this.gateOpen(id))return result(true,'已登记，可以进院核验。');
  const c=g.validCombinations.find(v=>v.identityId===identity&&v.pretextId===pretext);
  if(!c){this.suspicion[id]=(this.suspicion[id]||0)+1;return result(false,g.wrongChoice.hint||'身份与差事对不上，看守没有放行。');}
  if(!this.check(c.conditions))return result(false,'差事虽对，还需出示：'+this.missing(c.conditions).join('、')+'。');
  this._record({type:'GATE',id,identity,pretext});return result(true,c.result.line,{gateId:id,opened:true});
 }
 unlock(id,ctx){const g=byId(DATA.gates,id);if(!this.started||!g||g.type!=='KEY_ROOM')return result(false,'未找到需要钥匙的房门。');const access=this.canInteract(id,ctx);if(!access.ok)return access;if(this.gateOpen(id))return result(true,'门已开。');if(!this.check(g.unlockConditions))return result(false,g.wrongChoice.message);this._record({type:'GATE',id});return result(true,'铜钥匙转动，档房已开。钥匙仍留在你的借用登记下。',{gateId:id,opened:true});}
 verify(id,actionId,ctx){const r=byId(DATA.recordVerifications,id);if(!this.started||!r)return result(false,'未找到见证记录。');const access=this.canInteract('RECORD_'+id,ctx);if(!access.ok)return access;if(!this.check(r.conditions))return result(false,'先向对应人物问清案发时段，再核原件。');if(!r.actions.includes(actionId))return result(false,'这份记录需要逐项核验。');this._record({type:'VERIFY',id,actionId});return result(true,r.resultText||r.source+'\n独立来源已与人物自述分开记入。');}
 patch(id,value){if(!this.started)return result(false,'请先开始调查。');const p=byId(DATA.map.corrections,id);if(!p||!p.options.some(o=>o.id===value))return result(false,'请点选要修补的位置和一项改注。');if(!this.check(p.conditions))return result(false,'尚缺现场依据：'+this.missing(p.conditions).join('、')+'。');if(value!==p.correctValue)return result(false,'这项改注与已核实的门洞、通路或器物不符。返回现场核对，已完成修补会保留。');this._record({type:'PATCH',id,value});return result(true,p.consequence,{mapId:id,complete:DATA.map.corrections.every(c=>!!this.mapPatches[c.id])});}
 evidence(){return DATA.clues.filter(c=>this.clueStates[c.id]==='DEEP_UNLOCKED').map(c=>({id:c.id,name:c.name,text:c.deep.text,kind:'clue'})).concat(DATA.derivedConclusions.filter(c=>this.conclusions.has(c.id)).map(c=>({id:c.id,name:c.name,text:c.text,kind:'conclusion'})));}
 exactEvidence(ids,required){return Array.isArray(ids)&&ids.length===required.length&&new Set(ids).size===ids.length&&required.every(id=>ids.includes(id))&&ids.every(id=>this.clueStates[id]==='DEEP_UNLOCKED'||this.conclusions.has(id));}
 refute(id,lineId,evidenceIds,ctx){
  const t=byId(DATA.testimonies,id);if(!this.started||!t)return result(false,'未找到这段证词。');const access=this.canInteract(t.npcId,ctx);if(!access.ok)return access;const r=t.refutation;
  if(!this.check(r.conditions))return result(false,'先听取证词，并核实所需的建筑或地图依据。');
  if(lineId!==r.targetLineId)return result(false,'这句话与建筑事实没有直接冲突。请选择具体存在矛盾的句段。');
  if(!this.exactEvidence(evidenceIds,r.acceptedEvidenceIds))return result(false,'这些材料还不能直接推翻这句话。请出示已深入核验、与其空间判断有关的准确证据组合。');
  this._record({type:'REFUTE',id,lineId,evidenceIds:evidenceIds.slice()});return result(true,r.counterLine+'\n'+r.response+'\n'+r.meaning,{testimonyId:id,refuted:true});
 }
 setPhase(phase){if(!this.started||!['DAY','NIGHT'].includes(phase))return result(false,'请先开始调查。');if(phase===this.phase)return result(true,'当前已是这个时段。');this._record({type:'PHASE',value:phase});return result(true,phase==='DAY'?'休息至次日清晨，人物已按白昼日程到位。':'时间来到夜访，人物已回到各自夜间位置。');}
 _answersCorrect(a){return this.started&&this.check(DATA.finale.unlockConditions)&&a&&a.killer===DATA.finale.questions[0].answer&&a.routeId===DATA.map.correctedRoute.id&&a.purpose===DATA.finale.questions[1].purposeAnswer&&a.recordMeaning===DATA.finale.questions[2].answer&&this.exactEvidence(a.evidenceIds,DATA.finale.questions[2].requiredEvidenceIds);}
 submitFinal(answers){
  if(!this.check(DATA.finale.unlockConditions))return result(false,'结案材料尚未闭合：'+this.missing(DATA.finale.unlockConditions).join('、')+'。',{ready:false});
  const a=answers||{},q=DATA.finale.questions,feedback=[];
  if(a.killer!==q[0].answer)feedback.push({questionId:q[0].id,message:'人物指认未与凶器保管链、时窗及路线全部对应。'});
  if(a.routeId!==DATA.map.correctedRoute.id||a.purpose!==q[1].purposeAnswer)feedback.push({questionId:q[1].id,message:'请同时提交修补后的路线与三处改图的共同目的。'});
  if(a.recordMeaning!==q[2].answer||!this.exactEvidence(a.evidenceIds,q[2].requiredEvidenceIds))feedback.push({questionId:q[2].id,message:'记录的意义还需技术正页和工匠姓名副页共同支持。'});
  if(feedback.length)return result(false,'推理还差一步，所有调查记录已保留。',{feedback});
  this._record({type:'FINALE',answers:clone(a)});return result(true,DATA.finale.success.text,{ending:DATA.finale.success});
 }
 targets(){
  const targets=DATA.npcs.concat(DATA.supportCharacters.filter(n=>n.schedule)).map(n=>{const current=this.npc(n.id);return {id:n.id,kind:'npc',label:n.name+' · '+n.role,position:current.position,roomId:current.roomId,role:n.role};});
  if(!entryPassed(this))targets.push({id:ENTRY_GATE.id,kind:'gate',label:ENTRY_GATE.name,position:{...this.location(ENTRY_GATE.approachLocationId).position},roomId:null,open:false});
  DATA.gates.forEach(g=>{const l=g.approachLocationId&&this.location(g.approachLocationId);targets.push({id:g.id,kind:'gate',label:g.name,position:l?l.position:g.position,roomId:null,open:this.gateOpen(g.id)});});
  DATA.clues.filter(c=>c.id!=='CLUE_FALSE_MAP').forEach(c=>targets.push({id:c.id,kind:c.category==='HIDDEN_ARCHITECTURE_RECORD'?'architecture':'clue',label:c.name,position:c.position,roomId:c.roomId,lookAt:c.target&&c.target.position,state:this.clueStates[c.id]}));
  DATA.recordVerifications.forEach(r=>targets.push({id:'RECORD_'+r.id,kind:'record',label:actionLabels[r.actions[0]]||r.id,position:r.position,roomId:this.location(r.locationId).roomId}));
  targets.push({id:'COMPARE_SCREEN',kind:'observation',label:'影壁视线·院内对照站位',position:this.location('L_COURT').position,roomId:null});
  return targets;
 }
 objective(){if(!this.started)return '以核验员林砚的身份入院';if(!entryPassed(this))return '在大院正门外向赵成武报身份和差事，登记后入院';if(this.complete)return '已结案，可回到院中复看建筑与记录';if(!this.flags.has('FLAG_PASSED_INNER'))return '到北一院门报身份和差事，进入修缮内院';if(this.clueStates.CLUE_WORKSHOP_USE!=='DEEP_UNLOCKED')return '进西厢工房，核对样木与榫接试样';if(!this.items.has('ITEM_KEY_ARCHIVE'))return '找账房许慎之借档房钥匙';if(this.clueStates.CLUE_ARCHIVE_REGISTER!=='DEEP_UNLOCKED')return '开档房，核对用途与乙七领用簿';if(!this.items.has('ITEM_MIRROR'))return '找年轻匠人陈青禾询问师父暗记';if(this.clueStates.CLUE_DOUGONG_RECORD!=='DEEP_UNLOCKED')return '从地面仰看西厢檐下，借小镜核对第三枚墨记';if(!this.flags.has('FLAG_PASSED_PATTERN'))return '找账房领取核价便条，再到北二试样院报差事';if(this.clueStates.CLUE_BRICK_CACHE!=='DEEP_UNLOCKED')return '辨认缺一节的梅枝砖雕，检视背板与暗格';if(!this.conclusions.has('CONCLUSION_TRUE_ROUTE'))return '打开修补地图，按实地观察修正三处改动';if(!this.conclusions.has('REFUTED_STEWARD'))return '当面向陆文谦出示修补路线和院门边界';if(!this.flags.has('FLAG_TOOL_SURRENDER_ORDER'))return '请乔大老爷下令公开交验乙七镇尺';if(!this.check(DATA.finale.unlockConditions))return '补齐物证与独立在场记录，逐句完成四段证词对质';return '证据链已闭合，提交三个终极问题';}
 timeline(){return this.started?asArray(DATA.playerTimeline).filter(e=>this.check(e.condition)&&(!e.hideWhen||!this.check(e.hideWhen))).map(e=>({id:e.id,time:e.time,title:e.title,text:e.text,status:e.status,source:e.source})):[];}
 getState(){return {caseId:DATA.caseId,title:DATA.title,started:this.started,phase:this.phase,day:this.day,time:DATA.clock.templates[this.phase].hour,timeLabel:DATA.clock.templates[this.phase].label,complete:this.complete,flags:Array.from(this.flags),items:DATA.items.filter(i=>this.items.has(i.id)).map(i=>({id:i.id,name:i.name})),conclusions:Array.from(this.conclusions),clues:DATA.clues.filter(c=>this.clueStates[c.id]!=='UNDISCOVERED').map(c=>({id:c.id,name:c.name,state:this.clueStates[c.id],text:this.clueStates[c.id]==='DEEP_UNLOCKED'?c.deep.text:c.surface.text,knowledge:c.knowledge||'',locationId:c.locationId})),clueCount:DATA.clues.filter(c=>this.clueStates[c.id]==='DEEP_UNLOCKED').length,clueTotal:DATA.clues.length,mapPatches:Object.assign({},this.mapPatches),mapCount:Object.keys(this.mapPatches).length,refutedCount:DATA.testimonies.filter(t=>this.conclusions.has(t.refutation.grantsConclusionId)).length,finalReady:this.check(DATA.finale.unlockConditions),missingFinal:this.missing(DATA.finale.unlockConditions),evidence:this.evidence(),timeline:this.timeline(),npcs:DATA.npcs.map(n=>{const p=this.npc(n.id);return {id:p.id,name:p.name,role:p.role,position:p.position,roomId:p.roomId,state:p.state,activity:p.activity};}),objective:this.objective(),revision:this.revision};}
 snapshot(){return {version:1,caseId:DATA.caseId,journal:clone(this.journal)};}
}
module.exports={JiangxinCase,DATA,STATE,actionLabels,timeLabels};
