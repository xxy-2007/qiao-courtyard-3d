'use strict';

const { DATA, targets } = require('./snow-case-data');
const { hydrateAdmitted, verifyEntryChoice } = require('./entry-check');
const { LORE_IDS } = require('./courtyard-lore');
const ALL_TARGETS = targets();
const BY_ID = new Map(ALL_TARGETS.map(target => [target.id, target]));
const {SCRIPT_DATA}=require('./snow-script');
const CLUES = DATA.clueOrder.concat(Object.keys(SCRIPT_DATA.extraEvidence));
const PEOPLE = DATA.people.map(person => person.id);
const TAU = Math.PI * 2;
const subset = (values, whitelist) => new Set(Array.isArray(values) ? values.filter(value => whitelist.includes(value)) : []);
const digitsValid = digits => Array.isArray(digits) && digits.length === 5 && digits.every(d => Number.isInteger(d) && d >= 0 && d <= 9);
const normalizeAngle = value => ((value % TAU) + TAU) % TAU;
function dialIndex(angle) {
  return (Math.round(-normalizeAngle(angle) / TAU * DATA.dial.characters.length) + DATA.dial.characters.length) % DATA.dial.characters.length;
}

class SnowCase {
  constructor(saved) {
    const s = saved && saved.version === DATA.version && saved.caseId === DATA.id ? saved : {};
    this.started = s.started === true;
    this.lantern = s.lantern === true;
    this.sound = s.sound !== false;
    this.clues = subset(this.started && s.clues, CLUES);
    this.heard = subset(this.started && s.heard, PEOPLE);
    this.lore = new Set(this.started && Array.isArray(s.lore) ? s.lore.filter(id => LORE_IDS.has(id)) : []);
    this.refuted = subset(s.refuted, PEOPLE.filter(id => this.heard.has(id) && this.canQuestion(id)));
    this.screenVisited=this.started&&(s.screenVisited===true||this.clues.has("SN_WORKSHOP"));
    this.workshopVisited = this.started && (s.workshopVisited === true || this.clues.has('SN_WORKSHOP'));
    this.unread = subset(s.unread, [...this.clues]);
    this.digits = digitsValid(s.digits) ? s.digits.slice() : [0, 0, 0, 0, 0];
    this.angle = Number.isFinite(s.angle) ? normalizeAngle(s.angle) : 0;
    this.answers = {};
    for (const q of DATA.questions) {
      const value = s.answers && s.answers[q.id];
      if (q.options.some(o => o.id === value)) this.answers[q.id] = value;
    }
    const legacy=s.complete===true&&DATA.clueOrder.every(id=>this.clues.has(id))&&DATA.questions.every(q=>this.answers[q.id]===q.answer);
    this.phase=s.phase==='NIGHT'?'NIGHT':'DAY';
    this.ash=['held','laid','spent'].includes(s.ash)?s.ash:'empty';
    if(this.clues.has('SN_ROOF'))this.ash='spent';
    this.doors={};this.lamps=require('./snow-interactables').savedRoomLamps(s.lamps);
    for(const obj of SCRIPT_DATA.objects){
      if(obj.hinge)this.doors[obj.id]=!s.doors||s.doors[obj.id]!==false;
      if(obj.id.startsWith('LAMP'))this.lamps[obj.id]=!s.lamps||s.lamps[obj.id]!==false;
    }
    this.accused=s.accused==='SN_QIAN'||legacy?'SN_QIAN':'';
    this.presented=[];
    for(const [i,id] of (Array.isArray(s.presented)?s.presented:[]).slice(0,3).entries()){
      if(!this.accused||!this.clues.has(id)||!SCRIPT_DATA.rounds[i].accept.includes(id))break;
      this.presented.push(id);
    }
    if(legacy)this.presented=['SN_ROOF','SN_ABACUS','SN_BILL'];
    this.complete=this.presented.length===3;
    const hasProgress = this.clues.size > 0 || this.heard.size > 0 || this.lore.size > 0 || this.screenVisited || this.workshopVisited || this.complete;
    this.admitted = !!(this.started && hydrateAdmitted(s, hasProgress));
    if(this.complete)this.phase=['DAY','NIGHT','DAWN'].includes(s.phase)?s.phase:'DAWN';
  }

  visitLore(id) {
    if (!this.started || !LORE_IDS.has(id) || this.lore.has(id)) return false;
    this.lore.add(id);
    return true;
  }

  verifyEntry(choice, detectiveId) {
    if (!this.started) return { ok: false, message: '请先点击开始调查。' };
    const res = verifyEntryChoice(choice, detectiveId);
    if (res.ok) this.admitted = true;
    return res;
  }

  next() {
    const id = CLUES.find(id => !this.clues.has(id));
    if (id === 'SN_WORKSHOP' && this.workshopVisited) return BY_ID.get('SN_SCREEN');
    return BY_ID.get(id);
  }

  unlock(id) {
    if (!CLUES.includes(id) || this.clues.has(id)) return false;
    this.clues.add(id);
    this.unread.add(id);
    return true;
  }

  inspect(id) {
    const target = BY_ID.get(id);
    if (!this.started || !target) return null;
    if (target.kind === 'npc') {
      this.heard.add(id);
      return { panel: 'npc', id };
    }
    if (id === 'SN_SCREEN') {
      this.screenVisited=true;
      if (!this.workshopVisited) return { message:'这里挡住了门房视线。先记下位置，再去工房查梯子记录。' };
      return { panel:'clue', id:'SN_WORKSHOP', gained:this.unlock('SN_WORKSHOP') };
    }
    if (this.clues.has(id)) return { panel:'clue', id };
    if(id==='SN_ROOF'&&this.ash!=='spent')return {message:this.ash==='laid'?'香灰上还没有脚印。':'屋顶雪薄风大，很难留下清晰脚印。'};
    if (target.lantern && !this.lantern && (this.phase==='NIGHT'||id==='SN_ROOF')) return { message:target.surface };
    if (id === 'SN_WORKSHOP') {
      this.workshopVisited = true;
      if(this.screenVisited)return {panel:'clue',id,gained:this.unlock(id)};
      return { panel:'clue', id, message:'找到了乙九梯的借用记录。回到门口照壁确认视线盲区后，就记成一条完整证据。' };
    }
    if (target.puzzle) return { panel:target.puzzle, id };
    return { panel:'clue', id, gained:this.unlock(id) };
  }

  canQuestion(id) {
    const person = BY_ID.get(id);
    return Boolean(person && person.kind === 'npc' && person.required.every(clue => this.clues.has(clue)));
  }
  question(id) {
    if (!this.heard.has(id) || !this.canQuestion(id)) return false;
    this.refuted.add(id);
    return true;
  }
  setDigit(column, value) {
    if (!Number.isInteger(column) || column < 0 || column > 4 || !Number.isInteger(value) || value < 0 || value > 9 || this.digits[column] === value) return false;
    this.digits[column] = value;
    return true;
  }
  rotate(angle) {
    if (!Number.isFinite(angle)) return false;
    const previous = dialIndex(this.angle);
    this.angle = normalizeAngle(angle);
    return dialIndex(this.angle) !== previous;
  }
  submitPuzzle(tool, atOriginal) {
    const isAbacus = tool === 'abacus';
    if (!this.started || (!isAbacus && tool !== 'dial')) return { ok:false };
    const id = isAbacus ? 'SN_ABACUS' : 'SN_BILL';
    const correct = isAbacus ? this.digits.every((n,i) => n === DATA.abacus.answerDigits[i])
      : DATA.dial.characters[dialIndex(this.angle)] === DATA.dial.answer;
    if (!correct) return { ok:false, message:isAbacus ? '账目数字不对。算出1份干股分多少万两，注意万、千、百、十、个位。' : '红针对准的字不对，请对照改密码回执再转一下。' };
    if (!atOriginal) return { ok:true, gained:false, message:'算对了！请回东北院正房对着原件点「查看」，才能记入案卷。' };
    return { ok:true, id, gained:this.unlock(id) };
  }
  accuse(id){
    if(!this.started||!PEOPLE.includes(id))return '';
    if(id!=='SN_QIAN')return id==='SN_QIAO'?'乔景泰：“去问问门房，有人证明散场后我在南厅。”':'崔先生：“核对一下当晚的兑付单据，再看是谁借走了梯子。”';
    this.accused=id;return '';
  }
  present(id){
    const round=SCRIPT_DATA.rounds[this.presented.length];
    if(!this.started||!this.accused||!round||!this.clues.has(id)||!round.accept.includes(id))return {ok:false,message:'钱贵摇头：“拿这件东西反驳不对吧？”'};
    this.presented.push(id);
    this.complete=this.presented.length===SCRIPT_DATA.rounds.length;
    if(this.complete)this.phase='DAWN';
    return {ok:true,message:round.reply};
  }
  record(id) {
    const t = BY_ID.get(id);
    const note=SCRIPT_DATA.extraEvidence[id];
    if(note&&this.clues.has(id))return {id,...note,kind:'clue',unlocked:true};
    if (!t) return null;
    if (t.kind === 'npc') return { id, kind:t.kind, name:t.name, label:t.label, role:t.role, heard:this.heard.has(id), testimony:this.heard.has(id) ? t.testimony : '', refuted:this.refuted.has(id), contradictionReady:this.canQuestion(id), contradiction:this.refuted.has(id) ? t.contradiction : '' };
    const unlocked = this.clues.has(id);
    return { id, label:t.label, kind:t.kind, unlocked, evidence:unlocked ? t.evidence : t.surface, knowledge:t.knowledge, knowledgeTitle:t.knowledgeTitle, puzzle:t.puzzle || '' };
  }
  snapshot() {
    return { admitted:this.admitted,screenVisited:this.screenVisited,phase:this.phase,ash:this.ash,doors:{...this.doors},lamps:{...this.lamps},accused:this.accused,presented:this.presented.slice(),version:DATA.version, caseId:DATA.id, started:this.started, lantern:this.lantern, sound:this.sound, clues:[...this.clues], heard:[...this.heard], lore:[...this.lore], refuted:[...this.refuted], unread:[...this.unread], workshopVisited:this.workshopVisited, digits:this.digits.slice(), angle:this.angle, answers:{...this.answers}, complete:this.complete };
  }
}
module.exports = { SnowCase, ALL_TARGETS, BY_ID, dialIndex };
