'use strict';
const { ENTRY_GATE_SPEC, NAMES } = require('./entry-check');

function abacusGuidance(digits, targetDigits, tries, missing) {
  if (tries < 2) {
    return missing
      ? '把实际支付的1万材料费也扣掉，再看账上多算了多少。'
      : '数字不对。算出1份干股分多少万两，注意万、千、百、十、个位。';
  }
  const want = targetDigits[0];
  return missing
    ? `提示：结余12万 - 股东5万 - 伙计3万 - 实付1万 = ${want}万。请把最左「万」位拨成 ${want}（下珠上拨${want}颗），其余归0。`
    : `提示：每份干股分 1 万两。请把最左「万」位拨成 ${want}（下珠上拨1颗），其余归0。`;
}

function buildCaseGuide({ state, missing, architect, byId, objects, mode, detectiveId, lamps }) {
  if (!state || !state.started) return null;
  if (!state.admitted) {
    const who = NAMES[detectiveId === 'female' ? 'female' : 'male'];
    return {
      id: ENTRY_GATE_SPEC.id,
      label: '东大门核对身份',
      hint: `绕过眼前照壁，到东大门出示「${who}」调查证进院`,
      actionLabel: '去门口',
      mode: 'ground',
      position: { ...ENTRY_GATE_SPEC.approach },
      readyToConfront: false
    };
  }
  const clues = state.clues;
  if (architect || byId.has('ARCH_BEAM')) {
    const step = (id, actionLabel, hint, modeOverride) => {
      const t = byId.get(id);
      return {
        id: t.id, label: t.label, mode: modeOverride || t.mode || 'ground',
        position: t.approach ? { ...t.approach } : null, actionLabel, hint, readyToConfront: false
      };
    };
    if (!clues.has('ARCH_WALL')) return step('ARCH_WALL', '看照壁', '先测百寿照壁视线转折，查清大院门口盲区');
    if (!clues.has('ARCH_STEPS')) return step('ARCH_STEPS', '去北一', '走近北一正房「连升三级」高门槛，测雨夜排水斜率');
    if (!clues.has('ARCH_BEAM')) return step('ARCH_BEAM', '进北二现场', '进入「北二·重楼正房」老匠头悬梁现场，查验抬梁木构受力');
    if (!clues.has('ARCH_SLOPE')) return step('ARCH_SLOPE', '去北三', '赴北三西厢查「肥水不流外人田」向内单坡屋顶与院内明沟');
    if (!clues.has('ARCH_PILLAR')) return step('ARCH_PILLAR', '去南二院', '过主街到南二四合斗院，敲击木柱石础与假石墩破除伪证');
    if (!clues.has('ARCH_AXIS')) return step('ARCH_AXIS', '去祠堂', '沿八十米青石长街往西进祠堂，拼接双「囍」中轴图');
    if (!clues.has('ARCH_MORTISE')) return step('ARCH_MORTISE', '去德兴堂', '入西排德兴堂犀牛望月镜，按无钉榫卯工序拆开底座取密账');
    if (!clues.has('ARCH_CHIMNEY')) return step('ARCH_CHIMNEY', '去保元堂', '往北入保元堂九龙灯书房，调节穿堂风借烟道热流烤显图纸');
    if (!clues.has('ARCH_SPHERE')) return step('ARCH_SPHERE', '去宁守堂', '穿北门到宁守堂万人球厅，复核值夜人的席位能否看到便门');
    if (!clues.has('ARCH_GARDEN')) return step('ARCH_GARDEN', '去花园拱桥', '南入乔家花园石拱桥顶，拼紧拱心石并开启假山暗渠水闸');
    if (!clues.has('ARCH_ROOF')) {
      return step('ARCH_ROOF', mode === 'roof' ? '查屋脊' : '上屋顶',
        mode === 'roof'
          ? (state.lantern ? '走上北二主楼背后高脊，开风灯照看掀瓦暗痕' : '点亮底部「风灯」，查对北二高脊掀瓦撑木与碎布')
          : '点左栏「屋顶」并开手灯，亲自沿高低屋顶走到北二主楼背后', 'roof');
    }
    if (!clues.has('ARCH_PLAN')) {
      return {
        id: 'ARCH_PLAN', label: 'X光掀顶 · 全院复盘', mode: 'overview',
        position: { x: 0, y: .05, z: 11.2 }, actionLabel: '掀顶看全院',
        hint: '11 处建筑铁证已齐！点「全院」与下方「掀顶」，还原全院立体作案路', readyToConfront: true
      };
    }
    return {
      id: 'SN_FINAL', label: '当堂质证破案', mode: 'ground',
      position: null, actionLabel: '去质证',
      hint: '建筑结构全部勘破！进「案卷 → 当面质证」向嫌疑人出示证据', readyToConfront: true
    };
  }
  if (missing) {
    const step = (id, actionLabel, hint, modeOverride) => {
      const t = byId.get(id);
      return {
        id: t.id, label: t.label, mode: modeOverride || t.mode || 'ground',
        position: t.approach ? { ...t.approach } : null, actionLabel, hint, readyToConfront: false
      };
    };
    if (!clues.has('SN_THRESHOLD')) {
      return step('SN_THRESHOLD', '去东北院',
        state.lantern ? '靠近东北院正房门槛，点「照亮门槛」找痕迹' : '去东北院正房门槛，打开「风灯」照看木缝');
    }
    if (!clues.has('MC_SHRINE')) {
      return step('MC_SHRINE', '去祠堂', '沿长街往西进「乔家祠堂」，点供案核对昨晚值夜木牌与封账令');
    }
    if (!clues.has('MC_BAOYUAN')) {
      return step('MC_BAOYUAN', '去保元堂', '往西北进「保元堂·九龙灯书房」，拖灯焰烘烤桌案无字密信');
    }
    if (!clues.has('MC_DEXING')) {
      return step('MC_DEXING', '去德兴堂', '往南进「德兴堂·犀牛望月镜」，拨开底座暗榫取银票口诀');
    }
    if (!clues.has('SN_ABACUS')) {
      return step('SN_ABACUS', '回正房', '回东北院正房点左柜台「算盘」，核对亏空（12万-5万-3万-1万）');
    }
    if (!clues.has('SN_BILL')) {
      return step('SN_BILL', '查银票',
        state.dialStep > 0 ? `右柜台汇票密码已解 ${state.dialStep}/4 字，继续对准红针` : '点正房右柜台「解密码」，依德兴堂口诀 春→秋→冬→夏 核对');
    }
    if (!clues.has('MC_NINGSHOU')) {
      return step('MC_NINGSHOU', '去宁守堂', '穿北门到「宁守堂·万人球厅」，转动镜球角度捕捉北便门死角');
    }
    if (!clues.has('MC_GARDEN')) {
      return step('MC_GARDEN', '去花园', '南入「乔家花园·水榭池畔」，用竹钩在荷影石缝打捞沉底物证');
    }
    if (!clues.has('SN_WITNESS')) {
      const hide = (objects || []).find(o => o.id === 'SCREEN_HIDE');
      const gateLampOn = !lamps || lamps.LAMP_GATE !== false;
      let hint = '切到「入夜」去东大门照壁南侧，关灯蹲守观察钱贵';
      if (state.phase === 'NIGHT') {
        if (gateLampOn) hint = '已到夜晚：走近门口灯杆点「关灯隐藏」，再到照壁南侧躲藏';
        else if (state.lantern) hint = '门灯已关：点底部「风灯」关手灯，躲在照壁南侧别动';
        else hint = '保持关灯躲在照壁南侧，等护院走远、钱贵停留 3 秒';
      }
      return {
        id: 'SN_WITNESS', label: '照壁南侧蹲守', mode: 'ground',
        position: hide ? { ...hide.position } : { x: 30.65, y: .05, z: 13.15 },
        actionLabel: '去照壁', hint, readyToConfront: false
      };
    }
    if (!clues.has('SN_ROOF')) {
      return step('SN_ROOF', mode === 'roof' ? '查屋顶' : '上屋顶',
        mode === 'roof'
          ? (state.lantern ? '走到东北正房后屋顶，开灯拾取断链怀表' : '打开底部「风灯」，照亮屋顶拖痕与怀表')
          : '点左边「屋顶」并开手灯，去东北正房后屋顶查对断链', 'roof');
    }
    if (!clues.has('MP_PLAN')) {
      return {
        id: 'MP_PLAN', label: '全院路线还原', mode: 'overview',
        position: { x: 17.92, y: .05, z: 5.7 }, actionLabel: '看全院',
        hint: '10 条铁证已齐！点左边「全院」串起六院作案总路线图', readyToConfront: true
      };
    }
    return {
      id: 'SN_FINAL', label: '当面质证', mode: 'ground',
      position: null, actionLabel: '去质证',
      hint: '全院物证齐备！进「案卷」向副掌柜钱贵发起四轮质证并救出大掌柜',
      readyToConfront: true
    };
  }

  // snow-cipher guidance
  if (!clues.has('SN_THRESHOLD')) {
    const t = byId.get('SN_THRESHOLD');
    return {
      id: t.id, label: t.label, mode: 'ground', position: { ...t.approach },
      actionLabel: '去门槛',
      hint: state.lantern ? '靠近东北院正房门槛，点「查看」核对丝线和旧痕' : '去东北院正房，开风灯照看门槛',
      readyToConfront: false
    };
  }
  if (!clues.has('SN_WORKSHOP')) {
    const target = state.workshopVisited ? byId.get('SN_SCREEN') : byId.get('SN_WORKSHOP');
    return {
      id: target.id, label: target.label, mode: 'ground', position: { ...target.approach },
      actionLabel: state.workshopVisited ? '去照壁' : '去工房',
      hint: state.workshopVisited ? '回东大门照壁旁，点「检查视线」确认盲区' : '去西厢工房查样木和「乙九折叠梯」借用记录',
      readyToConfront: false
    };
  }
  if (!clues.has('SN_ROOF')) {
    const objs = objects || [];
    const censer = objs.find(o => o.id === 'CENSER');
    const site = objs.find(o => o.id === 'ASH_SITE');
    if (state.ash === 'empty') {
      return { id: 'CENSER', label: '院门香炉取灰', mode: 'ground', position: censer ? { ...censer.approach } : { x: 19.15, y: .05, z: 8 }, actionLabel: '去香炉', hint: '白天去院门香炉抓一把香灰，用来在屋顶印脚印', readyToConfront: false };
    }
    if (state.ash === 'held') {
      return { id: 'ASH_SITE', label: '后屋顶撒香灰', mode: 'roof', position: site ? { ...site.approach } : { x: 17.92, y: 4.70, z: -7 }, actionLabel: '上屋顶', hint: '点左边「屋顶」到正房后屋顶，点底部「香灰」铺好', readyToConfront: false };
    }
    if (state.ash === 'laid') {
      return { id: 'SN_ROOF_WAIT', label: '等夜里留脚印', mode: 'ground', position: site ? { ...site.approach } : { x: 17.92, y: .05, z: 5.7 }, actionLabel: '', hint: state.phase === 'NIGHT' ? '等二掌柜钱贵夜里上屋顶踩出脚印' : '香灰已铺！点顶部「夜晚」等钱贵巡逻走过屋顶', readyToConfront: false };
    }
    return {
      id: 'SN_ROOF', label: '后屋顶查脚印', mode: 'roof', position: site ? { ...site.approach } : { x: 17.92, y: 4.70, z: -7 },
      actionLabel: '上屋顶',
      hint: '已有脚印！切「屋顶」并开风灯，查看后窗和鞋印',
      readyToConfront: false
    };
  }
  if (!clues.has('SN_ABACUS')) {
    const t = byId.get('SN_ABACUS');
    return {
      id: t.id, label: t.label, mode: 'ground', position: { ...t.approach },
      actionLabel: '去正房',
      hint: '回正房左边柜台「拨算盘」，算出1份干股分红（1万两）',
      readyToConfront: false
    };
  }
  if (!clues.has('SN_BILL')) {
    const t = byId.get('SN_BILL');
    return {
      id: t.id, label: t.label, mode: 'ground', position: { ...t.approach },
      actionLabel: '查汇票',
      hint: '点正房右边汇票，转动密码盘把「财」对准上方红针',
      readyToConfront: false
    };
  }
  return {
    id: 'SN_FINAL', label: '当面质证', mode: 'ground', position: null,
    actionLabel: '去质证',
    hint: '物证齐全！点右上「案卷」->「当面质证」拆穿钱贵',
    readyToConfront: true
  };
}

module.exports = { abacusGuidance, buildCaseGuide };
