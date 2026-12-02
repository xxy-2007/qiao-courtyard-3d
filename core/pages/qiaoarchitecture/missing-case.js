'use strict';
const { SCRIPT_DATA: script }=require('./missing-script');
const { hydrateAdmitted, verifyEntryChoice }=require('./entry-check');
const { LORE_IDS }=require('./courtyard-lore');
const targets=script.clues.filter(c=>c.kind==='clue');
const byId=new Map([...script.clues,...script.people].map(t=>[t.id,t]));
const validIds=(ids,valid)=>new Set(Array.isArray(ids)?ids.filter(id=>valid.includes(id)):[]);
const tau=2*Math.PI;
const dialIndex=angle=>(Math.round(-angle/tau*script.dial.characters.length)%script.dial.characters.length+script.dial.characters.length)%script.dial.characters.length;

class MissingCase {
 constructor(saved){
  const s=saved&&saved.version===script.version&&saved.caseId===script.id&&saved.started?saved:{};
  this.started=!!s.started;this.lantern=!!s.lantern;this.sound=s.sound!==false;
  this.phase=s.phase==='NIGHT'?'NIGHT':'DAY';
  this.clues=validIds(s.clues,script.clueOrder);
  if(!script.clueOrder.filter(id=>id!=='MP_PLAN').every(id=>this.clues.has(id)))this.clues.delete('MP_PLAN');
  this.unread=validIds(s.unread,[...this.clues]);this.heard=validIds(s.heard,script.people.map(p=>p.id));
  this.lore=new Set(Array.isArray(s.lore)?s.lore.filter(id=>LORE_IDS.has(id)):[]);
  this.overheard=!!s.overheard;this.digits=Array.isArray(s.digits)&&s.digits.length===5&&s.digits.every(d=>Number.isInteger(d)&&d>=0&&d<=9)?s.digits.slice():[0,0,0,0,0];
  this.angle=Number.isFinite(s.angle)?s.angle:0;
  this.dialStep=this.clues.has('SN_BILL')?4:(Number.isInteger(s.dialStep)&&s.dialStep>=0&&s.dialStep<4?s.dialStep:0);
  this.doors={};this.lamps=require('./snow-interactables').savedRoomLamps(s.lamps);
  for(const o of script.objects){if(o.hinge)this.doors[o.id]=!!(s.doors&&s.doors[o.id]);if(o.id.startsWith('LAMP'))this.lamps[o.id]=!s.lamps||s.lamps[o.id]!==false;}
  this.accused='SN_QIAN';this.presented=[];this.partial=new Set();
  const savedPuzzles=s&&typeof s.puzzles==='object'&&s.puzzles||{};
  const arr=(v,d)=>Array.isArray(v)&&v.length===d.length?v.slice():d.slice();
  this.puzzles={
   shrineMatch:{slots:arr(savedPuzzles.shrineMatch?.slots,[0,0,0]),solved:!!savedPuzzles.shrineMatch?.solved||this.clues.has('MC_SHRINE')},
   heatLamp:{heat:arr(savedPuzzles.heatLamp?.heat,[0,0,0]),solved:!!savedPuzzles.heatLamp?.solved||this.clues.has('MC_BAOYUAN')},
   mirrorLatch:{bolts:arr(savedPuzzles.mirrorLatch?.bolts,[0,0,0]),solved:!!savedPuzzles.mirrorLatch?.solved||this.clues.has('MC_DEXING')},
   globeView:{angle:Number.isFinite(savedPuzzles.globeView?.angle)?savedPuzzles.globeView.angle:0,zoom:Number.isFinite(savedPuzzles.globeView?.zoom)?savedPuzzles.globeView.zoom:.35,solved:!!savedPuzzles.globeView?.solved||this.clues.has('MC_NINGSHOU')},
   poolSalvage:{found:arr(savedPuzzles.poolSalvage?.found,[false,false]),solved:!!savedPuzzles.poolSalvage?.solved||this.clues.has('MC_GARDEN')}
  };
  for(const round of script.rounds){
   const given=s.presented&&s.presented[this.presented.length];
   const valid=[...validIds(given,round.accept)].filter(id=>this.clues.has(id));
   if(valid.length<(round.all?round.accept.length:1))break;
   this.presented.push(valid);
  }
  const pending=script.rounds[this.presented.length];
  if(pending&&pending.all)this.partial=validIds(s.partial,pending.accept.filter(id=>this.clues.has(id)));
  this.complete=this.presented.length===script.rounds.length;
  const hasPuzzleProgress=Object.values(this.puzzles).some(p=>p&&p.solved);
  const hasProgress=this.clues.size>0||hasPuzzleProgress||this.heard.size>0||this.lore.size>0||this.overheard||this.dialStep>0||!!(s.doors&&(s.doors.MAIN_DOOR||s.doors.WEST_DOOR));
  this.admitted=!!(this.started&&hydrateAdmitted(s,hasProgress));
  if(this.complete){this.phase=['DAY','NIGHT'].includes(s.phase)?s.phase:'DAWN';this.doors.WEST_DOOR=true;}
 }
 visitLore(id){
  if(!this.started||!LORE_IDS.has(id)||this.lore.has(id))return false;
  this.lore.add(id);return true;
 }
 verifyEntry(choice,detectiveId){
  if(!this.started)return {ok:false,message:'请先点击开始调查。'};
  const res=verifyEntryChoice(choice,detectiveId);
  if(res.ok)this.admitted=true;
  return res;
 }
 unlock(id){
  if(!this.started||!script.clueOrder.includes(id)||this.clues.has(id))return false;
  this.clues.add(id);this.unread.add(id);return true;
 }
 reviewPlan(){
  return script.clueOrder.filter(id=>id!=='MP_PLAN').every(id=>this.clues.has(id))&&this.unlock('MP_PLAN');
 }
 inspect(id){
  const t=byId.get(id);if(!this.started||!t)return null;
  if(t.kind==='npc'){this.heard.add(id);return {id,panel:'npc'};}
  if(!t.prop)return null;
  if(this.clues.has(id))return {id,panel:'clue'};
  if(t.lantern&&!this.lantern)return {message:t.surface};
  if(t.puzzle)return {id,panel:t.puzzle};
  return {id,panel:'clue',gained:this.unlock(id)};
 }
 record(id){
  const t=byId.get(id);if(!t)return null;
  if(t.kind==='npc')return {...t,heard:this.heard.has(id),testimony:this.heard.has(id)?t.testimony:''};
  const unlocked=this.clues.has(id);
  return {id,label:unlocked?(t.evidenceLabel||t.label):t.label,kind:'clue',puzzle:t.puzzle,unlocked,
   evidence:unlocked?t.evidence:t.surface,knowledgeTitle:t.knowledgeTitle,knowledge:t.knowledge};
 }
 setDigit(i,n){
  if(!Number.isInteger(i)||i<0||i>4||!Number.isInteger(n)||n<0||n>9||this.digits[i]===n)return false;
  this.digits[i]=n;return true;
 }
 rotate(angle){if(!Number.isFinite(angle))return false;const prior=dialIndex(this.angle);this.angle=((angle%tau)+tau)%tau;return prior!==dialIndex(this.angle);}
 cycleShrineSlot(slot){
  if(!this.started||!Number.isInteger(slot)||slot<0||slot>2)return false;
  const p=this.puzzles.shrineMatch;
  p.slots[slot]=(p.slots[slot]%3)+1;
  p.solved=p.slots[0]===1&&p.slots[1]===2&&p.slots[2]===3;
  return true;
 }
 heatLampAt(u,v){
  if(!this.started||!Number.isFinite(u)||!Number.isFinite(v))return false;
  const p=this.puzzles.heatLamp,centers=[.22,.5,.78];let changed=false;
  for(let i=0;i<3;i++){
   const dist=Math.hypot(u-centers[i],(v-.5)*.9);
   if(dist<.25&&p.heat[i]<1){p.heat[i]=Math.min(1,+(p.heat[i]+.14).toFixed(3));changed=true;}
  }
  p.solved=p.heat.every(h=>h>=.85);
  return changed;
 }
 slideMirrorBolt(slot,value){
  if(!this.started||!Number.isInteger(slot)||slot<0||slot>2)return false;
  const p=this.puzzles.mirrorLatch,next=Number.isInteger(value)?Math.max(0,Math.min(2,value)):(p.bolts[slot]+1)%3;
  if(p.bolts[slot]===next)return false;
  p.bolts[slot]=next;
  p.solved=p.bolts[0]===2&&p.bolts[1]===1&&p.bolts[2]===0;
  return true;
 }
 setGlobeView(angle,zoom){
  if(!this.started)return false;
  const p=this.puzzles.globeView;let changed=false;
  if(Number.isFinite(angle)){const w=((angle+180)%360+360)%360-180;if(w!==p.angle){p.angle=w;changed=true;}}
  if(Number.isFinite(zoom)){const z=Math.max(.2,Math.min(1,zoom));if(z!==p.zoom){p.zoom=z;changed=true;}}
  const diff=Math.abs((((p.angle-118)+540)%360)-180);
  p.solved=diff<=16&&p.zoom>=.65;
  return changed;
 }
 salvagePoolAt(u,v){
  if(!this.started||!Number.isFinite(u)||!Number.isFinite(v))return {hit:false};
  const p=this.puzzles.poolSalvage,spots=[[.28,.44],[.72,.58]];
  for(let i=0;i<spots.length;i++){
   if(!p.found[i]&&Math.hypot(u-spots[i][0],v-spots[i][1])<=.16){
    p.found[i]=true;p.solved=p.found[0]&&p.found[1];
    return {hit:true,index:i,solved:p.solved};
   }
  }
  return {hit:false,solved:p.solved};
 }
 submitPuzzle(tool,atOriginal){
  if(!this.started)return {ok:false};
  const puzzles={
   shrineMatch:{clue:'MC_SHRINE',fail:'三块时间牌还没排对（19:35 正房争执 → 19:40 南厅对账 → 20:05 祠堂封账令）。'},
   heatLamp:{clue:'MC_BAOYUAN',fail:'明矾隐字还未全部受热显影，拖动手灯在信纸三段来回烤一烤。'},
   mirrorLatch:{clue:'MC_DEXING',fail:'犀牛镜底座三枚暗榫尚未到位（左榫靠右、中榫居中、右榫靠左）。'},
   globeView:{clue:'MC_NINGSHOU',fail:'需把万人球转至北门反光方位并拉清焦距，看清 19:45 扛绳黑影。'},
   poolSalvage:{clue:'MC_GARDEN',fail:'荷叶石缝中还有两件沉底证物未捞全，继续移钩打捞。'}
  };
  const meta=puzzles[tool];
  if(meta){
   if(!this.puzzles[tool]?.solved)return {ok:false,message:meta.fail};
   return {ok:true,id:meta.clue,gained:this.unlock(meta.clue)};
  }
  if(!atOriginal)return {ok:false,message:tool==='dial'?'盘面已对准，请去正房对照桌上的原汇票解密码。':'算盘可以随便拨，但要去正房柜台对照账本提交。'};
  if(tool==='abacus'){
   if(!this.digits.every((n,i)=>n===script.abacus.answerDigits[i]))return {ok:false,message:'把实际花费的1万也扣掉，再看多报了多少。'};
  }else if(tool==='dial'){
   const step=script.dial.steps[this.dialStep];
   if(step){
    if(script.dial.characters[dialIndex(this.angle)]!==step[0])return {ok:false,message:'红针还没对准这一步对应的字。'};
    this.dialStep++;
    if(this.dialStep<4)return {ok:true,message:'第'+this.dialStep+'个字解出「'+step[1]+'」。',progress:true};
   }
  }else return {ok:false};
  const id=tool==='abacus'?'SN_ABACUS':'SN_BILL';
  return {ok:true,id,gained:this.unlock(id)};
 }
 present(id){
  const round=script.rounds[this.presented.length];
  if(!this.started||!round||!this.clues.has(id)||!round.accept.includes(id))return {ok:false,message:'钱贵不肯承认。换一件能反驳这句话的证据试试。'};
  if(this.partial.has(id))return {ok:false,message:'这件证据已经用过了，再出示另一件配合。'};
  this.partial.add(id);
  if(round.all&&this.partial.size<round.accept.length)return {ok:true,message:id==='SN_ABACUS'?'账目亏空确认了，大掌柜被关在什么地方？':'藏人地点确认了，还要拿出证据证明跟钱贵有关。'};
  this.presented.push([...this.partial]);this.partial.clear();
  this.complete=this.presented.length===script.rounds.length;
  if(this.complete)this.phase='DAWN';
  return {ok:true,message:round.reply};
 }
 snapshot(){return {version:script.version,caseId:script.id,started:this.started,admitted:this.admitted,phase:this.phase,lantern:this.lantern,sound:this.sound,
  clues:[...this.clues],unread:[...this.unread],heard:[...this.heard],lore:[...this.lore],overheard:this.overheard,digits:this.digits.slice(),angle:this.angle,dialStep:this.dialStep,
  puzzles:{
   shrineMatch:{slots:this.puzzles.shrineMatch.slots.slice(),solved:this.puzzles.shrineMatch.solved},
   heatLamp:{heat:this.puzzles.heatLamp.heat.slice(),solved:this.puzzles.heatLamp.solved},
   mirrorLatch:{bolts:this.puzzles.mirrorLatch.bolts.slice(),solved:this.puzzles.mirrorLatch.solved},
   globeView:{...this.puzzles.globeView},
   poolSalvage:{found:this.puzzles.poolSalvage.found.slice(),solved:this.puzzles.poolSalvage.solved}
  },
  doors:{...this.doors},lamps:{...this.lamps},presented:this.presented.map(r=>r.slice()),partial:[...this.partial]};}
}
module.exports={DATA:script,SCRIPT_DATA:script,CaseState:MissingCase,ALL_TARGETS:targets,BY_ID:byId,dialIndex};

