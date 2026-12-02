'use strict';

const estate = require('../../utils/qiao-estate');
const { SCRIPT_DATA: environment } = require('./snow-script');

const pos = (x, y, z) => ({ x, y, z });
const stop = (x, z, wait = 0, action = '') => ({ x, y: .05, z, wait, action });

// 140m rooftop loop connecting all six main blocks above high perimeter walls.
const rearLane = -8.5, deckY = 4.6;
const roofRoute = {
  id: 'architect-rear-eaves',
  width: 1.12,
  footOffset: 0,
  points: [
    [9, 4.32, 25.7], [9, 4.32, 13], [9, 4.85, 8],
    [9, 4.85, rearLane], [3, deckY, rearLane], [-3, deckY, rearLane],
    [-10, 4.18, rearLane], [-26.8, 4.18, rearLane],
    [-26.8, 4.18, 8], [-26.8, 4.42, 14], [-26.8, 4.42, 25.7], [9, 4.32, 25.7]
  ]
};

const clues = [
  {
    id: 'ARCH_WALL',
    kind: 'clue',
    prop: 'wallSightMark',
    verb: '测算影壁视线',
    puzzle: 'wallSight',
    label: '百寿图砖雕影壁 · 视线转折',
    shortLabel: '百寿影壁盲区',
    evidenceLabel: '影壁折线视线与盲区图',
    mode: 'ground',
    roomId: '',
    position: pos(28.9, .05, 11.2),
    approach: pos(26.5, .05, 11.2),
    radius: 2.0,
    surface: '东大门内侧迎面矗立百寿砖雕影壁，门房与大门内外隔着这道砖墙互相看不透。',
    evidence: '实地拖动站位测算视线射线可知：影壁既让外人直视不到内院，也在内侧东西拐角形成三步长的灯影盲区；昨晚虽无人撬开大门，长街夜巡转身时却无法照穿壁后。',
    knowledgeTitle: '影壁与视觉转折',
    knowledge: '乔家大院东大门相对而设百寿图砖雕影壁，既是吉庆装饰，更起「截断内外直视线、缓冲穿堂冷风、组织入户转折动线」三大空间功用。'
  },
  {
    id: 'ARCH_STEPS',
    kind: 'clue',
    prop: 'stepsDrain',
    verb: '测阶面排水',
    puzzle: 'stepDrain',
    label: '北一院 · 连升三级高门槛',
    shortLabel: '连升三级排水',
    evidenceLabel: '高门槛外倾排水实测（门外无泥痕）',
    mode: 'ground',
    roomId: '',
    position: pos(17.92, .05, -2.55),
    approach: pos(17.92, .05, -1.5),
    radius: 2.0,
    surface: '北一院正房前砌着一尺半高门槛与「连升三级」青石台阶，暴雨夜刚过，门槛木缝里居然异常干爽。',
    evidence: '北一石阶向院心排水。雨停后，阶面上的泥痕也会褪去。把这一对照实验与北二现场笔录并读，门前干燥这一点不足以判定死者曾否独自进门。',
    knowledgeTitle: '高门槛与连升三级台阶',
    knowledge: '北方大院正房门槛高逾尺许、门前设逐级抬升的三层石阶，寓「连升三级」之吉，工程上则通过抬高室内地坪并借阶面外坡高效排除雨水防潮防尘。'
  },
  {
    id: 'ARCH_BEAM',
    kind: 'clue',
    prop: 'trussCrime',
    verb: '勘验梁架',
    puzzle: 'trussForce',
    label: '北二院 · 重楼悬梁命案现场',
    shortLabel: '北二正房悬梁结构',
    evidenceLabel: '抬梁式木构倒悬擦痕与半枚燕尾榫',
    mode: 'ground',
    roomId: 'zz-home-2-main',
    position: pos(0, .05, -4.4),
    approach: pos(0, .05, -3.44),
    radius: 2.1,
    surface: '老总匠周衡山昨夜死在这座反锁的北二主楼正房明梁下，门窗内闩、地上一片狼藉也无，掌心死死攥着半枚硬木榫楔。',
    evidence: '北二明梁的旧尘上多了一段新擦痕，延至脊檩；室内下层梁面却没有对应痕迹。周衡山掌中的半枚燕尾楔有新断口。门闩只能说明门关着，解释不了高处的扰动。',
    knowledgeTitle: '双元宝重楼与抬梁式木构',
    knowledge: '北二主楼采用典型北方抬梁式木构架，以落地木柱托大梁、梁上立瓜柱承脊檩，屋脊高于两侧偏房形成等级高差；高大梁架与屋檐气窗相通。'
  },
  {
    id: 'ARCH_SLOPE',
    kind: 'clue',
    prop: 'gutterFilter',
    verb: '单坡降雨查明沟',
    puzzle: 'slopeGutter',
    label: '北三院 · 向内单坡屋顶与明沟',
    shortLabel: '北三单坡明沟物证',
    evidenceLabel: '单坡冲入明沟的黑漆麻绳与瓦灰鞋带',
    mode: 'ground',
    roomId: '',
    position: pos(-22.2, .05, 7.03),
    approach: pos(-20.8, .05, 7.03),
    radius: 2.1,
    surface: '北三西厢背贴三丈高墙，整个屋顶单面向院内倾斜（肥水不流外人田），檐下紧挨一条青石排水明沟。',
    evidence: '开启 3D 暴雨顺蓝色屋顶水流清掏明沟滤网，在落叶里截获被雨水沿单坡冲下的半截黑漆麻绳与沾青瓦粉的防滑鞋带——水能把屋面的东西带到沟里；这截鞋带还要找另一端核对。',
    knowledgeTitle: '向内单坡屋顶与院内明沟',
    knowledge: '“高墙三丈背面立，肥水不流外人田。”乔家厢房多用外高内低的单坡顶，避免在外墙设落水暴露防盗弱点，而把雨水有组织导入院内明沟。'
  },
  {
    id: 'ARCH_PILLAR',
    kind: 'clue',
    prop: 'pillarProbe',
    verb: '叩击柱础辨虚实',
    puzzle: 'pillarTap',
    label: '南二院 · 四合斗院石柱础',
    shortLabel: '南二柱础藏鞋破谎',
    evidenceLabel: '空心石墩藏泥鞋与斗院隔音破伪证',
    mode: 'ground',
    roomId: '',
    position: pos(1.65, .05, 16.0),
    approach: pos(1.65, .05, 18.2),
    radius: 2.2,
    surface: '南二四合斗院立柱下衬着「马上封侯」青石柱础；二掌柜赵修文咬定昨夜自己一晚扶着这根柱子躲雨、还清清楚楚听见东门风声。',
    evidence: '木柱声沉、青石声脆，旁边那座装饰墩却空响。墩里藏着一双泥鞋，断鞋带能与北三明沟那一截接合。隔着四面房墙再听更梆，节拍已难分辨；赵修文声称能辨出东门风声，证词缺乏根据。',
    knowledgeTitle: '石柱础与四合斗院传力隔声',
    knowledge: '木柱直接立于地面极易吸潮腐朽，因此所有承重立柱均下垫青石柱础承压隔潮；四合斗院由主房、厢房与倒座紧密围合，形成私密且隔音的内庭声场。'
  },
  {
    id: 'ARCH_AXIS',
    kind: 'clue',
    prop: 'xiTable',
    verb: '拼双囍中轴推视野',
    puzzle: 'doubleXiMap',
    label: '乔家祠堂 · 八十米长街与双囍格局',
    shortLabel: '双囍轴线巡灯盲区',
    evidenceLabel: '双囍总图与避巡灯穿行时窗',
    mode: 'ground',
    roomId: 'ancestral',
    position: pos(-26.85, .05, 11.2),
    approach: pos(-26.17, .05, 11.2),
    radius: 2.0,
    surface: '八十米青石长街尽头便是乔家祠堂，长案摆着重修院落时的南北六院木拼块与长街巡更图。',
    evidence: '把南北六院沿着八十米中轴拼成对称的双「囍」字并推演提灯角度：照壁后的观察点并不总在灯光中。供词里的「从头到尾都看得见」与模型测量不合。',
    knowledgeTitle: '双「囍」建筑总格局',
    knowledge: '乔家大院以八十米笔直青石长街作中轴，南北各置三大院落严丝对称拼成双「囍」字；外墙封闭而内部廊门相通，护院守住长街便掌控全局视线。'
  },
  {
    id: 'ARCH_MORTISE',
    kind: 'clue',
    prop: 'mortiseLock',
    verb: '拆解镜座榫卯',
    puzzle: 'mortisePuzzle',
    label: '德兴堂 · 犀牛望月镜榫卯',
    shortLabel: '德兴堂无钉榫卯密账',
    evidenceLabel: '《险工暗账》（修缮账目）',
    mode: 'ground',
    roomId: 'dx-1-main',
    position: pos(-61.2, .08, -27.42),
    approach: pos(-61.2, .05, -26.0),
    radius: 2.0,
    surface: '德兴堂正厅摆着老木雕犀牛望月镜，硬木底座不施一颗铁钉，全靠精巧榫卯咬合，隐约留着与周匠头掌中木楔相同的缺口。',
    evidence: '按木工拆榫工序依次推开暗闩、滑出穿带、斜抽燕尾榫，取出周匠头生前秘藏的《大院险工修缮密册》——详细点出赵修文勾结外商虚报修缮并私建暗仓藏货，周匠师已在封账日旁写明，要把原账带到祠堂公议。',
    knowledgeTitle: '中式建筑与家具榫卯',
    knowledge: '不用铁钉胶水，全凭木件凹凸咬合（燕尾榫防拉脱、穿带稳框、暗闩锁定），兼具柔性抗震与可拆维修特性，也是晋商密阁藏宝的拿手好戏。'
  },
  {
    id: 'ARCH_CHIMNEY',
    kind: 'clue',
    prop: 'chimneyVent',
    verb: '调风道借灯拔风',
    puzzle: 'chimneyDraft',
    label: '保元堂 · 九龙灯书房烟道',
    shortLabel: '九龙灯拔风改装图',
    evidenceLabel: '北二屋脊气窗改装草图',
    mode: 'ground',
    roomId: 'by-2-main',
    position: pos(-50.85, .65, -72.5),
    approach: pos(-50.85, .05, -70.9),
    radius: 2.0,
    surface: '保元堂书房正梁挂着木雕九龙灯，桌角残留火灰，可灯罩夹层里好像贴着没烧透的油纸蓝图。',
    evidence: '关紧北窗打开南格扇调节穿堂对流，把暖炉热气流精准向上抽入九龙灯顶镂空烟道！高温热流缓缓显出一半焦黑的《北二屋脊气窗活栓改装图》——凶手提前摸透了大梁顶气窗机关！',
    knowledgeTitle: '九龙灯与热空气拔风对流',
    knowledge: '传统深宅书房讲求「拔风散热」：利用低温外风由下窗进、受热空气经高窗或灯顶镂空排出的自然烟囱效应，既能防潮排烟，也能借势导热。'
  },
  {
    id: 'ARCH_SPHERE',
    kind: 'clue',
    prop: 'sphereBeacon',
    verb: '转万人球观八方',
    puzzle: 'sphereMirror',
    label: '宁守堂 · 万人球光学广角',
    shortLabel: '万人球视线复核',
    evidenceLabel: '凸面镜视域与值夜席位证言',
    mode: 'ground',
    roomId: 'ns-2-main',
    position: pos(17.25, 1.7, -85.02),
    approach: pos(17.25, .05, -83.5),
    radius: 2.0,
    surface: '玻璃球旁夹着昨夜的值夜笔录：坐在主座的伙计说，曾在球面边缘看见二掌柜抱着木箱。他坐的位置能看见便门吗？',
    evidence: '以东窗、南门、西架校准方位后，便门的标记出现在球面边缘。伙计所述在那个座位确实可见；入园者身份仍要用实物印证。',
    knowledgeTitle: '万人球与凸曲面广角成像',
    knowledge: '镀汞凸面玻璃球借较大球面曲率扩大反光视域，让坐堂主人无需起身即可环顾满堂来客与门户死角，是晋商防卫与仪礼结合的巧器。'
  },
  {
    id: 'ARCH_GARDEN',
    kind: 'clue',
    prop: 'bridgeCanal',
    verb: '拼石拱桥开暗渠',
    puzzle: 'archBridge',
    label: '乔家花园 · 石拱桥与暗渠',
    shortLabel: '花园石拱暗渠铁证',
    evidenceLabel: '染血鲁班木楔另一半与铜钥匙',
    mode: 'ground',
    roomId: '',
    position: pos(24.75, .78, -50.9),
    approach: pos(24.75, .78, -50.9),
    radius: 2.2,
    surface: '横跨荷塘的石拱桥顶「拱心石」昨夜被人动过，桥西假山脚正连通北排屋后檐的雨水暗渠闸门。',
    evidence: '将五块梯形拱石卡紧居中「拱心石」体会拱券受压越挤越牢的传力，随即撬动假山暗渠水闸——水沟拦网里卡着染血断掉的另一半鲁班燕尾榫楔与赵修文的黄铜私库钥匙！',
    knowledgeTitle: '石拱券传力与暗渠防御',
    knowledge: '乔家花园虽居后宅却藏工程玄机：石拱桥借梯形石块与中央拱心石互相挤压把重力化向两岸桥台，愈压愈稳；暗渠则把北排雨水密引出池而不留外墙大洞。'
  },
  {
    id: 'ARCH_ROOF',
    kind: 'clue',
    prop: 'roofScuff',
    verb: '查屋顶高差与脊瓦',
    label: '140米屋顶走廊 · 北二高脊',
    shortLabel: '屋顶高低差暗道痕',
    evidenceLabel: '高脊掀瓦撑木与青布钩痕',
    mode: 'roof',
    position: pos(0, deckY - .06, rearLane),
    approach: pos(0, deckY, rearLane),
    radius: 2.1,
    lantern: true,
    surface: '三丈高墙挡得住地面外敌，偏偏把主楼高脊和厢房平顶连成了一条屋上通路！打开风灯照看北二主房背后瓦沟。',
    evidence: '开灯后能辨出脊瓦旁的木撑与一角铜褐色衣料。衣料边缘有一道旧补线，和二掌柜长袍上的破口相合。',
    knowledgeTitle: '高墙闭外、平顶连内（屋顶高低差）',
    knowledge: '乔家大院外墙高达三丈如城堡，内部却利用正房坡顶与偏房平顶的高低落差方便护院高空巡更；但这也让熟悉木构的人得以绕过门锁直抵气窗。'
  },
  {
    id: 'ARCH_PLAN',
    label: 'X光掀顶 · 全院立体结构图',
    shortLabel: '全院掀顶透视轨迹',
    evidence: '暗账、草图、席位笔录、断楔和衣料在不同院落彼此印证。总图按案卷时间标出八处证物，将金钱动机、可疑行踪和周匠师遇害的现场连在一起。',
    knowledgeTitle: '中轴严整 · 层层相扣的晋商堡垒',
    knowledge: '把单院高门槛、单坡集水、柱础隔潮、屋顶巡更廊、石拱暗渠与影壁光学放在同一张透视图里，才真正读懂了一座晋商大院的智慧与破绽。'
  }
];

const people = [
  {
    id: 'ARCH_ZHAO',
    name: '赵修文',
    label: '二掌柜 · 赵修文',
    role: '二掌柜 · 管修缮',
    testimony: '昨晚暴雨下成这样，我一步没出南二院！我就一直扶着四合斗院廊下那根柱子避雨听东门风声，哪能爬上四米高的北二大梁去害周师傅？'
  },
  {
    id: 'ARCH_SHEN',
    name: '沈匠二',
    label: '修缮木工 · 沈匠二',
    role: '木工副手',
    testimony: '我只是听东家和二掌柜吩咐带人整修北院明沟与屋瓦，昨晚一直歇在北三西厢房里，啥都不知情！'
  },
  {
    id: 'ARCH_QIAO',
    name: '乔景明',
    label: '三少爷 · 乔景明',
    role: '三房主事',
    testimony: '我傍晚是因修缮款超支在北一连升三级门口和周师傅拌了几句嘴，入夜后我在德兴堂陪家叔抄家谱，祠堂值簿上还有交卷时辰。'
  },
  {
    id: 'ARCH_GUARD',
    name: '常安',
    label: '护院总领 · 常安',
    role: '东门护院',
    testimony: '东大门贴着封条从没开过，百寿照壁正对着我也没放进半个外人；不过这八十米长街夜里风大，照壁拐角和屋顶确实看不真切。'
  }
].map(p => ({ ...p, kind: 'npc' }));

const dialogue = {
  ARCH_ZHAO: [
    ['问昨夜行踪', '我在南二院四合斗院站了一整晚，木柱下冰凉石柱础我摸得清清楚楚！不信你问柱子！'],
    ['问高门槛与现场', '北二院大门内闩、高门槛外没脚印，周师傅老迈想不开才自缢，谁能飞上大梁？']
  ],
  ARCH_SHEN: [
    ['问北二悬梁', '老师傅手艺天下第一，绝不可能用断掉一半的燕尾榫去卡梁……可昨夜风急，谁上得了瓦背？'],
    ['问北三单坡屋顶', '北三西厢外高内低，肥水不流外人田，下雨全汇进西明沟。千万别去翻明沟滤网！']
  ],
  ARCH_QIAO: [
    ['问台阶争执', '我的确在北一院连升三级台阶蹭破过一点袖口，可德兴堂犀牛望月镜的底座暗格还是周师傅亲手修的，他说里面藏着有人贪墨修缮款的实账！'],
    ['问德兴堂与保元堂', '周师傅常夸保元堂九龙灯顶通风极好，前天还见有人在九龙灯书案烧了半宿图纸。']
  ],
  ARCH_GUARD: [
    ['问院落结构', '大院里外三十多处高墙门洞全连着八十米长街；北三屋顶低、北二主楼脊高，可平顶相接，巡夜一不小心就看走眼。'],
    ['问花园与宁守堂', '宁守堂北便门连着乔家花园石拱桥和假山，要是熟门路，摸黑不用走长街就能绕过去。']
  ]
};

const progressDialogue = {
  ARCH_ZHAO: [
    { requires: ['ARCH_STEPS'], topic: '对质北一排水实验', reply: '赵修文强作镇定：“没脚印更好证明没人去过正房，分明是周师傅自己早早拴门挂梁上！”' },
    { requires: ['ARCH_BEAM'], topic: '指出脊檩的新擦痕', reply: '赵修文眼神一沉：“四米高房梁谁动过？山墙顶又不是大敞四开！”' },
    { requires: ['ARCH_PILLAR'], topic: '揭穿空心石墩藏鞋与斗院听风谎言', reply: '赵修文瞬间卡壳：“那、那假石墩里的麻鞋不知哪个泥瓦工塞的！四合斗院怎么就听不见风声？”' },
    { requires: ['ARCH_GARDEN', 'ARCH_ROOF'], topic: '质问花园木楔与屋脊布碎', reply: '赵修文声音打颤：“不过半片相似褐布和木楔，全大院工匠几十号人，你别妄下断语！”' }
  ],
  ARCH_SHEN: [
    { requires: ['ARCH_SLOPE'], topic: '明沟截获黑漆麻绳与瓦灰鞋带', reply: '沈匠二脸色惨白：“这截鞋带是我剪的。那天领鞋的人签过账，我不敢光凭记性指人。”' },
    { requires: ['ARCH_MORTISE', 'ARCH_SLOPE'], topic: '出示德兴堂燕尾榫《险工暗账》', reply: '沈匠二噗通跪下：“周师傅果然全留了底账……赵修文让我改过北二的窗件，鞋也是他领的。我怕丢饭碗，一直没说。”' }
  ],
  ARCH_QIAO: [
    { requires: ['ARCH_AXIS'], topic: '祠堂与双囍中轴证实作案窗口', reply: '乔景明点头：“难怪护院在东头转身那会儿刚好看不见南二与北三的交界！”' },
    { requires: ['ARCH_CHIMNEY'], topic: '保元堂九龙灯烟道显出屋脊改建图', reply: '乔景明震怒：“竟然偷改祖宗留下的北二屋脊气窗！快去宁守堂万人球与花园查他逃路！”' }
  ],
  ARCH_GUARD: [
    { requires: ['ARCH_WALL'], topic: '确认百寿照壁拐角盲区', reply: '常安一拍大腿：“真有这一截斜角盲区！百寿照壁挡住外头视线，没曾想背阴处也让人钻了空子。”' },
    { requires: ['ARCH_SPHERE'], topic: '宁守堂万人球锁定北便门身影', reply: '常安握紧佩刀：“好个老狐狸！难怪长街上没撞见他，原来从宁守堂北便门借花园绕到北排去了！”' }
  ]
};

const route = [
  { label: '德兴堂查账', at: pos(-61.2, 1.3, -25.22), requires: ['ARCH_MORTISE'] },
  { label: '保元堂焚图', at: pos(-50.85, 1.3, -70.3), via: [pos(-51.4, 1, -40)], requires: ['ARCH_CHIMNEY'] },
  { label: '宁守堂出北门', at: pos(17.25, 1.3, -82.82), via: [pos(-20, 1, -70), pos(17.8, 1, -62.6)], requires: ['ARCH_SPHERE'] },
  { label: '花园石拱暗渠', at: pos(24.75, 1.2, -50.9), via: [pos(17.8, 1, -60)], requires: ['ARCH_GARDEN'] },
  { label: '屋顶翻北二脊', at: pos(0, deckY + .3, rearLane), via: [pos(-20, deckY + .3, rearLane)], requires: ['ARCH_ROOF'] },
  { label: '北二梁下遇害', at: pos(0, 2.5, -4.4), via: [pos(0, deckY + .2, -5.0)], requires: ['ARCH_BEAM'] },
  { label: '北三单坡逃匿', at: pos(-20.8, 1.1, 7.03), via: [pos(-18, 3.3, 6.0)], requires: ['ARCH_SLOPE'] },
  { label: '南二石墩藏鞋', at: pos(1.65, 1.0, 18.2), via: [pos(0, 1.0, 11.2)], requires: ['ARCH_PILLAR'] }
];

const timeline = [
  { time: '昨日申时', event: '乔景明在北一「连升三级」台阶与周匠头拌嘴蹭破衣袖，争端因修缮超支引起。', requires: ['ARCH_STEPS'] },
  { time: '昨日酉时', event: '赵修文在德兴堂追索密账未果，又到保元堂企图销毁私改构件的草图。', requires: ['ARCH_MORTISE', 'ARCH_CHIMNEY'] },
  { time: '昨夜暴雨初降', event: '周匠头在北二正房反锁高门槛大门盘查旧账；门前三级石阶高效外排雨水，地面净洁。', requires: ['ARCH_STEPS'] },
  { time: '亥时（大雨倾盆）', event: '木箱在宁守堂被人看见；北二梁架、窗件和屋面的痕迹与周匠头遇害的时间相合。', requires: ['ARCH_BEAM', 'ARCH_SPHERE', 'ARCH_ROOF'] },
  { time: '子时初', event: '得手后贴北三向内单坡低檐弃绳逃逸，被单坡集水连同鞋带一起冲入西院明沟滤网；断榫扔在花园拱桥暗渠。', requires: ['ARCH_SLOPE', 'ARCH_GARDEN'] },
  { time: '子时半', event: '趁长街护院经百寿照壁拐角视野盲区穿回南二四合斗院，将青瓦泥鞋塞进柱旁假石墩反咬躲雨听风。', requires: ['ARCH_WALL', 'ARCH_PILLAR', 'ARCH_AXIS'] }
];

const sourceActor = id => environment.actors.find(a => a.id === id);
const actors = [
  {
    id: 'ARCH_ZHAO',
    label: '二掌柜赵修文',
    color: [.43, .28, .18],
    speed: 1.35,
    DAY: [stop(1.65, 19.6, 4), stop(0, 23.52, 3), stop(17.92, 23.52, 3)],
    NIGHT: [stop(1.65, 19.6, 3), stop(17.92, 23.52, 3), stop(0, 23.52, 4)]
  },
  {
    id: 'ARCH_SHEN',
    label: '木工沈匠二',
    color: [.24, .33, .39],
    speed: 1.05,
    DAY: [stop(-20.8, 6.2, 3), stop(-23.43, 3.08, 3), stop(-17.92, 5.2, 2)],
    NIGHT: [stop(-20.8, 6.2, 4), stop(-23.43, 3.08, 4)]
  },
  {
    id: 'ARCH_QIAO',
    label: '三少爷乔景明',
    color: [.18, .30, .36],
    speed: 1.25,
    DAY: [stop(-26.17, 11.2, 3), stop(-52.7, -23.3, 3), stop(-61.2, -25.22, 3)],
    NIGHT: [stop(-26.17, 11.2, 4), stop(-52.7, -23.3, 4)]
  },
  {
    ...sourceActor('SN_GUARD'),
    id: 'ARCH_GUARD',
    label: '护院常安',
    DAY: [stop(26.2, 11.2, 3), stop(0, 11.2, 3)],
    NIGHT: [stop(24.5, 11.2, 2), stop(-16.0, 11.2, 2)]
  }
];

const dial = {
  characters: ['柱', '梁', '檩', '榫', '脊', '坡', '沟', '拱'],
  steps: [['柱', '承'], ['梁', '悬'], ['坡', '汇'], ['拱', '锁']],
  instruction: '（全院建筑破案无机械拨码）'
};

const SCRIPT_DATA = {
  detectiveStandingHeight: 1.72,
  walkerRadius: .35,
  roofRoute,
  id: 'architect-murder',
  title: '乔家大院 · 囍院悬梁案',
  version: 1,
  storageKey: 'qiao-architect-murder-v1',
  spawn: estate.spawn,
  opening: '雨停时，周衡山已经死在北二院双元宝重楼的明梁下。梁离地四米，门窗从里面闩住，三级石阶上没有泥印。\n管事递来一纸自尽结状。你没有落笔：老匠师手里还攥着半枚断开的燕尾楔。另一半在哪里？',
  boundary: '四堂一园与晋商木作是本案的建筑背景。人物、案情、暗格、私改气窗与屋顶通道均属虚构。尺寸、实验和动线只对应游戏模型。',
  ending: '晨光落在北二院的明梁上。两半燕尾楔的木纹合拢，沈匠二终于认出师傅留下的记号。他把修缮暗账放上祠堂的公案，指认赵修文为掩盖虚报工银害死周衡山。\n护院重新封存了私改的构件。沈匠二在修缮簿上写下师傅和各班匠人的名字。这一次，账里既有花过的银两，也有做过活的人。',
  clues,
  clueOrder: clues.map(c => c.id),
  people,
  actors,
  patrolTurns: require('./architect-patrol'),
  stairRunoff: [-.32,.32].map(dx=>({width:.014,arrowSize:.045,color:[.38,.69,.82],
    points:[[17.92+dx,.30,-2.65],[17.92+dx,.30,-2.47],[17.92+dx,.22,-2.46],[17.92+dx,.22,-2.23],
      [17.92+dx,.14,-2.22],[17.92+dx,.14,-1.99],[17.92+dx,.055,-1.98],[17.92+dx,.055,-1.57]]})),
  dialogue,
  progressDialogue,
  route,
  dial,
  abacus: { answerDigits: [0, 0, 0, 0, 0], question: '本案全程以建筑构架与声光排水推演为主。' },
  objects: environment.objects.filter(o => !['CENSER', 'ASH_SITE', 'WINDOW', 'SCREEN_HIDE', 'LAMP_GATE', 'LAMP_COURT'].includes(o.id)).map(o => o),
  overviewLabels: [
    { id: 'east', label: '百寿照壁·视线折角', position: pos(30.5, 3.8, 11.2) },
    { id: 'n1', label: '北一·连升三级排水', position: pos(17.92, 4.2, -2.5) },
    { id: 'n2', label: '北二·重楼悬梁现场', position: pos(0, 4.8, -4.4) },
    { id: 'n3', label: '北三·单坡收水明沟', position: pos(-21, 4.2, 7.0) },
    { id: 's2', label: '南二·柱础斗院隔声', position: pos(0, 4.2, 18.2) },
    { id: 'shrine', label: '祠堂·双囍中轴', position: pos(-26.17, 4.2, 11.2) },
    { id: 'dx', label: '德兴堂·无钉榫卯', position: pos(-61.2, 4.5, -25.2) },
    { id: 'by', label: '保元堂·九龙灯拔风', position: pos(-50.85, 4.5, -70.3) },
    { id: 'ns', label: '宁守堂·万人球光学', position: pos(17.25, 4.5, -82.8) },
    { id: 'gd', label: '花园·石拱暗渠', position: pos(24.75, 3.6, -50.9) }
  ],
  rounds: [
    { line: '门闩插着，台阶干爽。这就足以断定周师傅独自进了正房。', accept: ['ARCH_STEPS'], reply: '在北一对照试验里，外倾阶面很快排干。单凭北二台阶干爽，无法判断是谁进过门。' },
    { line: '查过了地面和门闩，正房里哪还有别处被动过？', accept: ['ARCH_BEAM', 'ARCH_CHIMNEY'], reply: '梁上新痕和私改草图对应同一处构件。只检查地面，会遗漏这组现场痕迹。' },
    { line: '我一直在南二廊柱旁。连东门的风声都听得清，你却说我去过北三？', accept: ['ARCH_PILLAR', 'ARCH_SLOPE'], reply: '斗院削弱远声；更要紧的是，假墩里的泥鞋和北三滤网上的断鞋带能接到一起。' },
    { line: '谁都可能碰过那些木料。拿什么证明是我经手修缮、又到过现场？', accept: ['ARCH_MORTISE', 'ARCH_ROOF', 'ARCH_GARDEN'], reply: '有署名的暗账、破口相合的袍角，以及随另一半断楔找回的私库铜匙，指向同一人。' }
  ],
  whispers: [],
  inspiration: [
    '在北一和北三记得切出「骤雨」看看高门槛台阶排水方向，以及单坡屋顶如何把水流引导进院内明沟。',
    '多利用各院屋顶高低差和「掀顶透视」：地面大门严严实实，很多玄机都藏在立柱下、镜座榫卯里与三丈屋脊上。',
    '宁守堂万人球利用凸曲面扩大视域，调好东、南、西三方准星，就能看到边缘的北便门死角。',
    '石拱桥全靠梯形石块与居中「拱心石」相互挤压承重；乔家祠堂则是读懂八十米中轴与双「囍」对称格局的钥匙。'
  ],
  timeline,
  room: 'zz-home-2-main',
  workshop: 'zz-home-1-west-1'
};

module.exports = { SCRIPT_DATA };
