'use strict';

const { SCRIPT_DATA: script } = require('./architect-script');
const { LORE_IDS } = require('./courtyard-lore');
const { verifyEntryChoice, hydrateAdmitted } = require('./entry-check');

const targets = script.clues.filter(c => c.kind === 'clue');
const byId = new Map([...script.clues, ...script.people].map(t => [t.id, t]));

const PUZZLE_CLUES = {
  wallSight: { clue: 'ARCH_WALL', fail: '先在正面取样，再沿壁面移动到侧翼。' },
  stepDrain: { clue: 'ARCH_STEPS', fail: '调整台阶外倾坡度并开启骤雨测试，确认雨水完全外排。' },
  trussForce: { clue: 'ARCH_BEAM', fail: '从柱脚逐层辨认梁架，再将剖面标尺对准上层擦痕。' },
  slopeGutter: { clue: 'ARCH_SLOPE', fail: '开启单坡降雨并清扫明沟两处落叶滤网，截获绳头与鞋带。' },
  pillarTap: { clue: 'ARCH_PILLAR', fail: '叩击木柱、石础与假石墩测出空心暗格，再测验斗院隔声。' },
  doubleXiMap: { clue: 'ARCH_AXIS', fail: '拼对北院/南院与长街双「囍」格局，并转动巡灯避开直视线。' },
  mortisePuzzle: { clue: 'ARCH_MORTISE', fail: '按「暗闩 → 穿带 → 燕尾榫」木工顺序拆开犀牛望月镜榫卯底座。' },
  chimneyDraft: { clue: 'ARCH_CHIMNEY', fail: '合拢背风隔扇、开启引风窗让九龙灯热气流上升烘显屋脊图纸。' },
  sphereMirror: { clue: 'ARCH_SPHERE', fail: '转动万人球分别点亮东/南/西三处方位签后，再锁定北便门黑影。' },
  archBridge: { clue: 'ARCH_GARDEN', fail: '把五块梯形拱石与居中「拱心石」挤紧成桥，再拉开暗渠铁闸取楔。' }
};

function validIds(list, allow) {
  return new Set(Array.isArray(list) ? list.filter(id => allow.includes(id)) : []);
}

const draftProof = [
  ['ARCH_STEPS','ARCH_WALL'],['ARCH_BEAM','ARCH_GARDEN'],
  ['ARCH_PILLAR','ARCH_SLOPE','ARCH_SPHERE'],['ARCH_MORTISE','ARCH_CHIMNEY','ARCH_ROOF','ARCH_PLAN']
];

function bridgeSlots(saved) {
  if(Array.isArray(saved?.placed)&&saved.placed.length===5)return saved.placed.map(Boolean);
  const order=[0,4,1,3,2],count=Math.min(5,Math.max(0,Number(saved?.stones)||0));
  return [0,1,2,3,4].map(id=>order.indexOf(id)<count);
}

const clonePuzzles = (s, clues) => {
  const sp = s && typeof s.puzzles === 'object' && s.puzzles || {};
  const arr = (v, d) => Array.isArray(v) && v.length === d.length ? v.slice() : d.slice();
  return {
    wallSight: { baseline: !!sp.wallSight?.baseline, angle: Number.isFinite(sp.wallSight?.angle) ? sp.wallSight.angle : 0, checked: !!sp.wallSight?.checked, solved: !!sp.wallSight?.solved || clues.has('ARCH_WALL') },
    stepDrain: { rainTested: !!sp.stepDrain?.rainTested, slopeSet: !!sp.stepDrain?.slopeSet, solved: !!sp.stepDrain?.solved || clues.has('ARCH_STEPS') },
    trussForce: { parts: arr(sp.trussForce?.parts, [false, false, false, false]), ropeUp: !!sp.trussForce?.ropeUp, solved: !!sp.trussForce?.solved || clues.has('ARCH_BEAM') },
    slopeGutter: { rainOn: !!sp.slopeGutter?.rainOn, swept: arr(sp.slopeGutter?.swept, [false, false]), solved: !!sp.slopeGutter?.solved || clues.has('ARCH_SLOPE') },
    pillarTap: { tapped: arr(sp.pillarTap?.tapped, [false, false, false]), echoTested: !!sp.pillarTap?.echoTested, solved: !!sp.pillarTap?.solved || clues.has('ARCH_PILLAR') },
    doubleXiMap: { selected: sp.doubleXiMap?.selected === 1 ? 1 : 0, wings: arr(sp.doubleXiMap?.wings, [false, false]), patrolAngle: Number.isFinite(sp.doubleXiMap?.patrolAngle) ? sp.doubleXiMap.patrolAngle : 0, solved: !!sp.doubleXiMap?.solved || clues.has('ARCH_AXIS') },
    mortisePuzzle: { step: Number.isInteger(sp.mortisePuzzle?.step) ? sp.mortisePuzzle.step : 0, solved: !!sp.mortisePuzzle?.solved || clues.has('ARCH_MORTISE') },
    chimneyDraft: { southOpen: !!sp.chimneyDraft?.southOpen, northClosed: !!sp.chimneyDraft?.northClosed, heat: Number(sp.chimneyDraft?.heat) || 0, solved: !!sp.chimneyDraft?.solved || clues.has('ARCH_CHIMNEY') },
    sphereMirror: { angle: Number.isFinite(sp.sphereMirror?.angle) ? sp.sphereMirror.angle : 0, marks: arr(sp.sphereMirror?.marks, [false, false, false]), caught: !!sp.sphereMirror?.caught, solved: !!sp.sphereMirror?.solved || clues.has('ARCH_SPHERE') },
    archBridge: { placed: bridgeSlots(sp.archBridge), sluiceOpen: !!sp.archBridge?.sluiceOpen, solved: !!sp.archBridge?.solved || clues.has('ARCH_GARDEN') }
  };
};

class ArchitectCase {
  constructor(saved) {
    const s = saved && saved.version === script.version && saved.caseId === script.id ? saved : {};
    this.started = !!s.started;
    this.phase = ['DAY', 'NIGHT', 'DAWN'].includes(s.phase) ? s.phase : 'DAY';
    this.weather = ['sun', 'rain'].includes(s.weather) ? s.weather : 'sun';
    this.xray = !!s.xray;
    this.lantern = !!s.lantern;
    this.sound = s.sound !== false;
    this.clues = validIds(s.clues, script.clueOrder);
    if (!script.clueOrder.filter(id => id !== 'ARCH_PLAN').every(id => this.clues.has(id))) {
      this.clues.delete('ARCH_PLAN');
    }
    this.unread = validIds(s.unread, [...this.clues]);
    this.heard = validIds(s.heard, script.people.map(p => p.id));
    this.lore = validIds(s.lore, [...LORE_IDS]);
    this.overheard = !!s.overheard;
    this.digits = [0, 0, 0, 0, 0];
    this.angle = 0;
    this.dialStep = 0;
    this.doors = { ...s.doors };
    this.lamps = { ...s.lamps };
    this.replayStep = this.clues.has('ARCH_PLAN') ? script.route.length : Math.min(script.route.length, Math.max(0, Math.trunc(Number(s.replayStep) || 0)));
    this.accused = this.clues.has('ARCH_PLAN') && (s.accused === 'ARCH_ZHAO' || s.presented?.length) ? 'ARCH_ZHAO' : '';
    this.presented = [];
    this.partial = new Set();
    this.puzzles = clonePuzzles(s, this.clues);
    for (const r of Array.isArray(s.presented) ? s.presented : []) {
      const round = script.rounds[this.presented.length];
      if (!round || !this.accused) break;
      // Keep rounds already cleared in the first release after all sites were investigated.
      if(!s.hearingRevision && validIds(r,draftProof[this.presented.length]).size) {
        this.presented.push(round.accept.slice());
        continue;
      }
      const picked = [...validIds(r, round.accept.filter(id => this.clues.has(id)))];
      if (picked.length !== round.accept.length) break;
      this.presented.push(picked);
    }
    const current = script.rounds[this.presented.length];
    if (this.accused && current) this.partial = validIds(s.partial, current.accept.filter(id => this.clues.has(id)));
    this.complete = this.presented.length === script.rounds.length;
    const hasPuzzleProgress = Object.values(this.puzzles).some(p => p && p.solved);
    const hasProgress = this.clues.size > 0 || hasPuzzleProgress || this.heard.size > 0 || this.lore.size > 0;
    this.admitted = !!(this.started && hydrateAdmitted(s, hasProgress));
    if (this.complete) this.phase = ['DAY', 'NIGHT'].includes(s.phase) ? s.phase : 'DAWN';
  }

  visitLore(id) {
    if (!this.started || !LORE_IDS.has(id) || this.lore.has(id)) return false;
    this.lore.add(id);
    return true;
  }

  verifyEntry(choice, detectiveId) {
    if (!this.started) return { ok: false, message: '请先点击开始勘验。' };
    const res = verifyEntryChoice(choice, detectiveId);
    if (res.ok) this.admitted = true;
    return res;
  }

  unlock(id) {
    if (!this.started || !script.clueOrder.includes(id) || this.clues.has(id)) return false;
    this.clues.add(id);
    this.unread.add(id);
    return true;
  }

  advanceReplay(mode) {
    if (!this.started || !this.admitted || mode !== 'overview' || !this.xray ||
        !targets.every(t => this.clues.has(t.id)) || this.replayStep >= script.route.length) return false;
    this.replayStep++;
    return true;
  }

  reviewPlan(mode) {
    return mode === 'overview' && this.xray && this.replayStep === script.route.length &&
      targets.every(t => this.clues.has(t.id)) && this.unlock('ARCH_PLAN');
  }

  setWeather(w) {
    if (!['sun', 'rain'].includes(w) || this.weather === w) return false;
    this.weather = w;
    return true;
  }

  toggleXray() {
    this.xray = !this.xray;
    return this.xray;
  }

  inspect(id) {
    const t = byId.get(id);
    if (!this.started || !this.admitted || !t) return null;
    if (t.kind === 'npc') { this.heard.add(id); return { id, panel: 'npc' }; }
    if (!t.prop) return null;
    if (this.clues.has(id)) return { id, panel: 'clue' };
    if (t.lantern && !this.lantern) return { message: t.surface };
    if (t.puzzle) return { id, panel: t.puzzle };
    return { id, panel: 'clue', gained: this.unlock(id) };
  }

  record(id) {
    const t = byId.get(id);
    if (!t) return null;
    if (t.kind === 'npc') return { ...t, heard: this.heard.has(id), testimony: this.heard.has(id) ? t.testimony : '' };
    const unlocked = this.clues.has(id);
    return {
      id,
      label: unlocked ? (t.evidenceLabel || t.label) : t.label,
      kind: 'clue',
      puzzle: t.puzzle,
      unlocked,
      evidence: unlocked ? t.evidence : t.surface,
      knowledgeTitle: t.knowledgeTitle,
      knowledge: t.knowledge
    };
  }

  // Unified interactive handler across all 10 architectural mechanics.
  interactArchPuzzle(tool, action, val) {
    if (!this.started || !this.admitted || !this.puzzles[tool]) return null;
    const st = this.puzzles[tool];
    const result = (message = '') => ({ solved: st.solved, message, state: st });
    if (st.solved) return result('现场实验已完成，可以收录。');
    const index = n => Number.isInteger(val) && val >= 0 && val < n;
    const within = (a, b) => Math.abs(((a - b + 540) % 360) - 180) <= 14;
    switch (tool) {
      case 'wallSight':
        if (action !== 'move' || !Number.isFinite(val)) break;
        if (!st.baseline && Math.abs(val) > 12) return result('先在正对影壁处取一条对照视线。');
        st.angle = Math.max(-75, Math.min(75, val));
        if (Math.abs(st.angle) <= 12) st.baseline = true;
        st.checked = Math.abs(st.angle) >= 35;
        st.solved = st.checked;
        break;
      case 'stepDrain':
        if (action === 'slope') {
          if (val !== 1) return result('水平或朝内都会留下积水，观察阶面外缘。');
          st.slopeSet = true;
        }
        if (action === 'rain') {
          if (!st.slopeSet) return result('先用标尺确定排水方向。');
          this.weather = 'rain'; st.rainTested = true; st.solved = true;
        }
        break;
      case 'trussForce':
        if (action === 'part' && index(4)) {
          if (val !== st.parts.indexOf(false)) return result('从地面往上，先找托住这件构件的木件。');
          st.parts[val] = true;
        }
        if (action === 'measure') {
          if (!st.parts.every(Boolean)) return result('先复原四层木构。');
          if (val < .72 || val > .94 || !Number.isFinite(val)) return result('对照右侧标尺，红色痕迹在脊檩这一层。');
          st.ropeUp = true; st.solved = true;
        }
        break;
      case 'slopeGutter':
        if (action === 'rain') { st.rainOn = true; this.weather = 'rain'; }
        if (action === 'sweep' && index(2)) {
          if (!st.rainOn) return result('先降雨，观察水落在哪段沟里。');
          st.swept[val] = true;
        }
        st.solved = st.rainOn && st.swept.every(Boolean);
        break;
      case 'pillarTap':
        if (action === 'tap' && index(3)) st.tapped[val] = true;
        if (action === 'echo') {
          if (!st.tapped.every(Boolean)) return result('先叩完三种材料，辨认空响。');
          st.echoTested = true; st.solved = true;
        }
        if (action === 'tap' && index(3)) return result(['木柱：低沉短响。','青石柱础：清脆，余音短。','装饰石墩：有空腔回响。'][val]);
        break;
      case 'doubleXiMap':
        if (action === 'select' && index(2)) st.selected = val;
        if (action === 'place' && index(2)) {
          if (val !== st.selected) return result('门向对不上长街，试试另一侧。');
          st.wings[val] = true;
        }
        if (action === 'patrol' && Number.isFinite(val)) {
          if (!st.wings.every(Boolean)) return result('先把两排院门朝着中轴安放。');
          st.patrolAngle = (val % 360 + 360) % 360;
          st.solved = st.patrolAngle >= 45 && st.patrolAngle <= 155;
        }
        break;
      case 'mortisePuzzle':
        if (action !== 'pull' || !index(3)) break;
        if (val !== st.step) return result('木件卡住了：先退暗闩，再抽穿带。');
        st.solved = ++st.step === 3;
        break;
      case 'chimneyDraft':
        if (action === 'south') st.southOpen = !st.southOpen;
        if (action === 'north') st.northClosed = !st.northClosed;
        if (action === 'fan') {
          if (!st.southOpen || !st.northClosed) return result('烟散开了。开低处进风口，收窄横向泄风口。');
          st.heat = Math.min(1, st.heat + .35); st.solved = st.heat === 1;
        }
        break;
      case 'sphereMirror':
        if (action === 'rotate' && Number.isFinite(val)) st.angle = ((val + 180) % 360 + 360) % 360 - 180;
        if (action === 'mark' && index(3)) {
          if (!within(st.angle, [-90, 0, 90][val])) return result('签和准线还未重叠，横拖镜球校准。');
          st.marks[val] = true;
        }
        if (action === 'catch') {
          if (!st.marks.every(Boolean) || !within(st.angle, 120)) return result('先校准三签，再复核北便门的视域。');
          st.caught = true; st.solved = true;
        }
        break;
      case 'archBridge':
        if (action === 'stone' && index(5)) {
          if (st.placed[val]) return result('这块券石已经就位。');
          if ((val === 1 && !st.placed[0]) || (val === 3 && !st.placed[4]) ||
              (val === 2 && ![0, 1, 3, 4].every(i => st.placed[i]))) return result('从两端拱脚向内合拢，中央拱心石最后就位。');
          st.placed[val] = true;
        }
        if (action === 'sluice') {
          if (!st.placed.every(Boolean)) return result('桥券还没有合龙。');
          st.sluiceOpen = true; st.solved = true;
        }
        break;
    }
    return result(st.solved ? '勘验完成，可以收录现场发现。' : '');
  }

  submitPuzzle(tool, atOriginal) {
    if (!this.started) return { ok: false };
    const meta = PUZZLE_CLUES[tool];
    if (!meta) return { ok: false };
    if (!atOriginal) return { ok: false, message: '请站在对应大院结构现场内提交勘验结果。' };
    if (!this.puzzles[tool]?.solved) return { ok: false, message: meta.fail };
    return { ok: true, id: meta.clue, gained: this.unlock(meta.clue) };
  }

  accuse(id) {
    if (!this.clues.has('ARCH_PLAN')) return '请先在全院透视中完成现场复盘。';
    if (id !== 'ARCH_ZHAO') return '他的证词经不起哪条物证的反驳？再核对领料账与屋脊衣料。';
    this.accused = id;
    return '赵修文到案。请按每段辩词出示证物。';
  }

  present(id) {
    const round = script.rounds[this.presented.length];
    if (!this.started || !this.clues.has('ARCH_PLAN') || !this.accused || !round ||
        !this.clues.has(id) || !round.accept.includes(id) || this.partial.has(id)) {
      return { ok: false, message: '这件证物没有补上当前辩词里的缺口。' };
    }
    this.partial.add(id);
    if (this.partial.size < round.accept.length) return { ok: true, partial: true, message: '已记入本轮。再出示能相互印证的证物。' };
    this.presented.push([...this.partial]);
    this.partial.clear();
    this.complete = this.presented.length === script.rounds.length;
    if (this.complete) this.phase = 'DAWN';
    return { ok: true, message: round.reply };
  }

  snapshot() {
    return {
      version: script.version,
      caseId: script.id,
      started: this.started,
      admitted: this.admitted,
      phase: this.phase,
      weather: this.weather,
      xray: this.xray,
      replayStep: this.replayStep,
      accused: this.accused,
      hearingRevision: 2,
      lantern: this.lantern,
      sound: this.sound,
      clues: [...this.clues],
      unread: [...this.unread],
      heard: [...this.heard],
      lore: [...this.lore],
      overheard: this.overheard,
      puzzles: JSON.parse(JSON.stringify(this.puzzles)),
      doors: { ...this.doors },
      lamps: { ...this.lamps },
      presented: this.presented.map(r => r.slice()),
      partial: [...this.partial]
    };
  }
}

module.exports = {
  DATA: script,
  SCRIPT_DATA: script,
  CaseState: ArchitectCase,
  ALL_TARGETS: targets,
  BY_ID: byId,
  dialIndex: () => 0
};
