'use strict';

const NAMES = { male: '林砚', female: '沈知微' };
const CARDS = { male: 'card1', female: 'card2' };
const CARD_LABELS = { male: '1号调查证', female: '2号调查证' };

const ENTRY_GATE_SPEC = {
  id: 'SN_ENTRY_GATE',
  kind: 'gate',
  mode: 'ground',
  label: '东大门 · 核对身份',
  verb: '核对身份',
  position: { x: 28.58, y: .05, z: 11.2 },
  approach: { x: 29.7, y: .05, z: 11.2 },
  keeperPosition: { x: 29.25, y: .05, z: 10.28 },
  radius: 2.6,
  collider: {
    id: 'east-main-gate-door',
    kind: 'case-door',
    minX: 28.42,
    maxX: 28.72,
    minY: .05,
    maxY: 2.55,
    minZ: 10.05,
    maxZ: 12.35
  },
  prompt: '大门关着。门房隔门询问：“请报上姓名、证件和进院原因。”'
};

function entryOptions(caseId) {
  const reasonLabel = caseId === 'architect-murder'
    ? '受邀勘验匠师命案'
    : caseId === 'missing-cipher' ? '受邀查失踪案' : '受邀查账目案';
  return {
    names: [
      { id: 'male', label: '林砚' },
      { id: 'female', label: '沈知微' },
      { id: 'guest', label: caseId === 'architect-murder' ? '外地木商' : '钱贵随从' }
    ],
    cards: [
      { id: 'card1', label: '1号调查证' },
      { id: 'card2', label: '2号调查证' },
      { id: 'ledger', label: '普通信封' }
    ],
    reasons: [
      { id: 'case', label: reasonLabel },
      { id: 'deliver', label: '送货卸车' },
      { id: 'visit', label: '顺路借道' }
    ]
  };
}

function hydrateAdmitted(saved, hasProgress) {
  if (!saved || typeof saved !== 'object') return false;
  if (typeof saved.admitted === 'boolean') return saved.admitted;
  return !!hasProgress;
}

function verifyEntryChoice(choice, detectiveId) {
  const active = detectiveId === 'female' ? 'female' : 'male';
  const c = choice || {};
  if (!c.name || !c.card || !c.reason) {
    return { ok: false, message: '请选好姓名、证件和进院原因，再请门房核对。' };
  }
  if (c.reason !== 'case') {
    return { ok: false, message: '门房拦住门：“闲人不能进，只有查案的侦探能进院！”' };
  }
  if (c.name !== active || c.card !== CARDS[active]) {
    return {
      ok: false,
      message: '门房对照登记册摇头：“请按你带的「' + CARD_LABELS[active] + ' · ' + NAMES[active] + '」如实选择。”'
    };
  }
  return {
    ok: true,
    message: '门房核对「' + CARD_LABELS[active] + ' · ' + NAMES[active] + '」无误，打开大门：“请进！”'
  };
}

module.exports = {
  NAMES,
  CARDS,
  CARD_LABELS,
  ENTRY_GATE_SPEC,
  entryOptions,
  hydrateAdmitted,
  verifyEntryChoice
};
