'use strict';

const { SCRIPT_DATA: environment } = require('./snow-script');
const pos = (x, y, z) => ({ x, y, z });
const stop = (x, z, wait = 0, action = '') => ({ x, y: .05, z, wait, action });
const main = 'zz-home-3-main', west = 'zz-home-3-west-2';
// The measured drip edge of the high northeast hall overhangs the older guide path.
const rearLane = -8.5, deckY = 4.6, roofRoute = {
  id: 'missing-rear-eaves',
  width: 1.12,
  footOffset: 0,
  points: [
    [25.4, deckY, 26], [25.4, deckY, 1], [27.25, deckY, 1],
    [27.25, deckY, rearLane], [-26, deckY, rearLane], [-26, deckY, 26], [25.4, deckY, 26]
  ]
};

const clues = [
  {
    id: 'SN_THRESHOLD',
    kind: 'clue',
    prop: 'chain',
    verb: '照亮门槛',
    label: '东北院正房门槛',
    evidenceLabel: '门槛划痕与半截表链',
    mode: 'ground',
    roomId: main,
    position: pos(17.92, .05, -2.72),
    approach: pos(17.92, .05, -1.75),
    radius: 1.65,
    lantern: true,
    surface: '门槛背光。打开风灯凑近看，木槛外缘有一道新鲜划痕。',
    evidence: '门槛外侧有两道拖擦痕，缝里卡着半截断掉的铜表链，地上却没有走出去的脚印，说明大掌柜是被架着拖出正房的。',
    knowledgeTitle: '高门槛与采光盲区',
    knowledge: '北方大院正房门槛高达尺余，用来挡风隔尘、划分内外，低矮处的拖痕在背光时最容易被灯影遮住。'
  },
  {
    id: 'MC_SHRINE',
    kind: 'clue',
    prop: 'shrineBook',
    verb: '核对交接簿',
    puzzle: 'shrineMatch',
    label: '乔家祠堂 · 值夜牌与封账令',
    evidenceLabel: '昨晚值夜牌与撤职封账令',
    mode: 'ground',
    roomId: 'ancestral',
    position: pos(-26.85, .05, 11.2),
    approach: pos(-26.17, .05, 11.2),
    radius: 1.9,
    surface: '供案旁摆着昨晚值夜木牌与一道尚未盖朱印的封账文书，三块时间木牌顺序被打乱了。',
    evidence: '木牌对齐后显示：19:35 正房门口有争执，19:40 乔景泰签押进入南一厅对账至 20:20；文书上明早拟签发「封账并撤去东厢管事职权」，正是副掌柜钱贵的紧迫动机。',
    knowledgeTitle: '乔家祠堂家规',
    knowledge: '乔家祠堂位于八十米长街最西端，既是祭祖之地，也是商号宣布家规、封账查核和处分违纪执事的重地。'
  },
  {
    id: 'MC_BAOYUAN',
    kind: 'clue',
    prop: 'heatLetter',
    verb: '九龙灯烘信',
    puzzle: 'heatLamp',
    label: '保元堂 · 九龙灯密信',
    evidenceLabel: '灯火显影密信（洗清二少爷）',
    mode: 'ground',
    roomId: 'by-2-main',
    position: pos(-50.85, .65, -72.5),
    approach: pos(-50.85, .05, -70.9),
    radius: 2.0,
    surface: '九龙灯下压着一封半页空信，纸背泛着微微明矾涩味，似乎写着字却看不出墨迹。',
    evidence: '用灯焰烘烤显影后读出：「五万两老茶欠条已核清；三日前有人私下打听德兴堂犀牛望月镜底座暗扣与西厢备锁。」不仅洗清乔景泰，还指向德兴堂。',
    knowledgeTitle: '保元堂与九龙灯',
    knowledge: '保元堂书房悬置九龙灯，灯身木雕九龙盘绕，过去商号重要密函常用明矾水隐写，遇温火才会显字。'
  },
  {
    id: 'MC_DEXING',
    kind: 'clue',
    prop: 'mirrorBox',
    verb: '拨镜座暗榫',
    puzzle: 'mirrorLatch',
    label: '德兴堂 · 犀牛望月镜',
    evidenceLabel: '镜座暗匣口诀「春秋冬季序」',
    mode: 'ground',
    roomId: 'dx-1-main',
    position: pos(-61.2, .08, -27.42),
    approach: pos(-61.2, .05, -26.0),
    radius: 2.0,
    surface: '会客厅中央陈设着犀牛望月镜，老花梨木底座侧面有三枚松动过的铜暗榫。',
    evidence: '按铭文拨动左、中、右三枚暗榫弹出夹层木牌，刻着正房银票对字口诀：「春 → 秋 → 冬 → 夏」。木牌灰层崭新，前不久刚被人翻过。',
    knowledgeTitle: '德兴堂犀牛望月镜',
    knowledge: '这座硬木雕犀牛驮镜摆在德兴堂正厅，是乔家镇宅珍品之一，镜座榫卯严密，内里常设隐蔽暗格存放契约口诀。'
  },
  {
    id: 'SN_ABACUS',
    kind: 'clue',
    prop: 'abacus',
    verb: '拨算盘',
    puzzle: 'abacus',
    label: '正房柜台算盘',
    evidenceLabel: '算盘多报的三万修缮账',
    mode: 'ground',
    roomId: main,
    position: pos(16.35, .05, -4.65),
    approach: pos(16.50, .05, -3.60),
    radius: 1.7,
    surface: '红账本里，股东和伙计分红都签了字，但修缮费用多了三张同编号的假单据。',
    evidence: '12万两结余扣掉股东5万和伙计3万还剩4万。实际修缮只花了1万，账上却多写了3万，全分成三笔由钱贵签字领走。大掌柜在旁边写着“结账前当面核对”。',
    knowledgeTitle: '股份与分红',
    knowledge: '晋商票号把出钱的叫银股，出力气的叫身股。分红与公账分开核算，稍微对数就能揪出虚报领款。'
  },
  {
    id: 'SN_BILL',
    kind: 'clue',
    prop: 'bill',
    transferDeed: true,
    verb: '解密码',
    puzzle: 'dial',
    label: '十万两调银票',
    evidenceLabel: '汇票暗码「伪账·西厢」',
    mode: 'ground',
    roomId: main,
    position: pos(19.35, .05, -4.65),
    approach: pos(19.30, .05, -3.60),
    radius: 1.7,
    surface: '汇票盖着真印章，密码栏多了四个小字。需结合德兴堂找到的季序口诀顺次对码。',
    evidence: '依「春 → 秋 → 冬 → 夏」口诀拨转密码盘，解出「伪账·西厢」。下面压着湿透移交书的印迹，说明大掌柜被逼盖印前暗藏了求救位置。',
    knowledgeTitle: '汇票密码防伪',
    knowledge: '过去票号用加密暗码和印章双重要素防伪，光抢到印章不懂季序口诀也兑不出现银。'
  },
  {
    id: 'MC_NINGSHOU',
    kind: 'clue',
    prop: 'globeReflect',
    verb: '转动万人球',
    puzzle: 'globeView',
    label: '宁守堂 · 万人球大厅',
    evidenceLabel: '万人球死角人影与断链',
    mode: 'ground',
    roomId: 'ns-2-main',
    position: pos(17.25, 1.7, -85.02),
    approach: pos(17.25, .05, -83.5),
    radius: 2.0,
    surface: '正梁悬着一只镀汞玻璃万人球，整座客厅和北便门过道的动静都能缩影在球面上。',
    evidence: '转动球面角对准北便门反光死角，清楚照出 19:45 有人扛着麻绳和长木板快步往南进了乔家花园，腰间正好只剩半截铜表链！',
    knowledgeTitle: '宁守堂万人球',
    knowledge: '万人球原为早年水银玻璃监视球，挂在厅中可把四周盲区尽收眼底，既作装饰也能防盗察微。'
  },
  {
    id: 'MC_GARDEN',
    kind: 'clue',
    prop: 'pondHook',
    verb: '水池打捞',
    puzzle: 'poolSalvage',
    label: '乔家花园 · 水榭池畔',
    evidenceLabel: '水底迷药瓷瓶与西厢铜扣',
    mode: 'ground',
    roomId: '',
    position: pos(15.6, .05, -49.4),
    approach: pos(14.5, .05, -48.5),
    radius: 2.1,
    surface: '水榭边栏杆旁靠着一根捞草长竹钩，清池荷叶石缝里隐约有瓷釉和铜光在晃动。',
    evidence: '用竹钩从水池石缝先后捞起两件物证：半瓶残留安神迷药的蓝釉瓷瓶，以及一枚刻着「西」字的备用暗门黄铜扣，直接断了凶手弃物脱身的打算。',
    knowledgeTitle: '乔家花园水榭',
    knowledge: '乔家花园集亭、桥、水榭与南北便门于一体，北通宁守堂、南接主街，是串通东西各院的必经幽径。'
  },
  {
    id: 'SN_WITNESS',
    label: '照壁旁偷看发现',
    evidence: '护院提灯走过时，钱贵躲在照壁后面，等灯光转走就进了西厢。昨晚账房看见的只是一盏移动的灯，不能证明大掌柜出了大门。',
    knowledgeTitle: '入口照壁',
    knowledge: '门口的照壁挡住了从院外直看院里的视线，站在不同角度会形成视觉盲区。'
  },
  {
    id: 'SN_ROOF',
    kind: 'clue',
    prop: 'watch',
    verb: '查看屋顶',
    label: '后檐平顶',
    evidenceLabel: '屋顶拖痕与断链怀表',
    mode: 'roof',
    position: pos(17.92, deckY - .062, rearLane),
    approach: pos(17.92, deckY, rearLane),
    radius: 1.85,
    lantern: true,
    surface: '屋顶风大影暗，打开风灯照看，能分清绳索拖痕和瓦片纹路。',
    evidence: '屋檐边两条绳索磨痕通向西厢夹间，尽头掉了一块刻着掌柜字号的怀表。表环断口正好能和门槛上的半截表链接上。',
    knowledgeTitle: '屋顶高低差',
    knowledge: '正房坡顶和厢房平顶连在一起，人在上面借绳转运，站在地面院门里根本看不见。'
  },
  {
    id: 'MP_PLAN',
    label: '全院六院作案总路线',
    evidence: '从东北正房迷晕、门槛断链、借宁守堂北门与花园抛弃迷药、东门照壁避灯、屋顶转运再到西厢暗押，全院六个区域在地图上拼出了完整的作案链条。',
    knowledgeTitle: '囍字大院全貌',
    knowledge: '全院以八十米主路为轴、南北六大院落相扣构成双囍格局，外加西隅花园与祠堂，每座建筑的门道高差都左右了行动与视线。'
  }
];

const people = [
  {
    id: 'SN_QIAN',
    name: '钱贵',
    label: '副掌柜钱贵',
    role: '副掌柜',
    testimony: '移交书盖了他的私章，汇票也写好了，肯定是他自己带着银子走了。铺里不能一天没主事。'
  },
  {
    id: 'SN_QIAO',
    name: '乔景泰',
    label: '二少爷乔景泰',
    role: '大房管事',
    testimony: '昨晚 19:35 我确实在正房门口为老茶账吵过两句，可 19:40 我就回南一厅和伙计对货签押了，根本没碰过人！'
  },
  {
    id: 'SN_CUI',
    name: '崔先生',
    label: '账房崔先生',
    role: '账房先生',
    testimony: '昨晚在南二账房算总账时只听人说门口有灯影往东去，我隔得远，实在没看清提灯的人是谁。'
  },
  {
    id: 'SN_GUARD',
    name: '常安',
    label: '巡夜护院常安',
    role: '巡夜护院',
    testimony: '我整晚盯着大门和八十米长街，大门封条一丝没动，高墙十丈也没梯子，大掌柜绝没走正门！'
  }
].map(p => ({ ...p, kind: 'npc' }));

const dialogue = {
  SN_QIAN: [
    ['问移交书', '他自己盖完章趁夜走的。你们别只盯着东院，查不查得出什么还不一定呢。'],
    ['问三万修缮费', '三张单据是伙计急着领料用的。要查亏空，你们先去问南一厅二少爷那五万两老账吧！']
  ],
  SN_QIAO: [
    ['问昨晚争执', '19:35 我是在正房门口跟他争了句老茶帮账目，不过我回祠堂交牌后 19:40 就在南一厅对货了。'],
    ['问保元堂密信', '保元堂书房九龙灯下放着我的对账草函，用火一烘就能看到原话，你自己去看便知真假。']
  ],
  SN_CUI: [
    ['问账房线索', '正房算盘结余 12 万两扣分红后明明只剩 4 万，真不该信有人乱报修缮费。'],
    ['问密码口诀', '听老掌柜说过，调银票的季序口诀藏在西边德兴堂犀牛望月镜的底座里，我没钥匙看不了。']
  ],
  SN_GUARD: [
    ['问大门封条', '封条是我看着贴的，到早上一丝没破。大掌柜绝对还在院子里头。'],
    ['问各院通道', '院子西北通保元堂、德兴堂，北便门穿过宁守堂就是花园。天黑巡主街转身时，照壁背阴处我是照不到的。']
  ]
};

const progressDialogue = {
  SN_QIAN: [
    { requires: ['SN_THRESHOLD'], topic: '门槛划痕和断链', reply: '钱贵脸色微变：“谁知道门槛哪来的划痕？别拿着半截破铁链往我身上泼脏水！”' },
    { requires: ['MC_SHRINE'], topic: '祠堂值夜牌与撤职令', reply: '钱贵咽了口唾沫：“祠堂文书还没盖印呢！二少爷也有争执，凭什么先疑我？”' },
    { requires: ['MC_GARDEN'], topic: '花园池底迷药与铜扣', reply: '钱贵双手紧攥：“池子里捞出来的东西谁都能扔，上面又没写我的名字！”' },
    { requires: ['MC_NINGSHOU'], topic: '宁守堂万人球北门背影', reply: '钱贵眼神躲闪：“天这么黑，你凭一个玻璃球里的黑影就说是扛木板？”' },
    { requires: ['SN_WITNESS'], topic: '点出昨晚躲在照壁后', reply: '钱贵冷笑：“昨晚起风我出来透口气，避开护院灯笼省得误会，这也算罪证？”' },
    { requires: ['SN_ROOF'], topic: '屋顶痕迹与完整怀表', reply: '钱贵硬撑着喊：“后屋顶又没楼梯，没人上得去！”' },
    { requires: ['SN_ABACUS', 'SN_BILL'], topic: '核实三万假账与密押', reply: '钱贵声调骤变：“修缮红账、十万两票根都在桌面上，你拿不出当场把柄就别乱定罪！”' }
  ],
  SN_QIAO: [
    { requires: ['MC_SHRINE'], topic: '祠堂值夜牌证明清白', reply: '乔景泰长舒一口气：“你也查过祠堂交接牌了！19:40 之后南厅两个伙计都在场，大掌柜那时明明还好好的。”' },
    { requires: ['MC_BAOYUAN'], topic: '保元堂密信洗清嫌疑', reply: '乔景泰点头道：“你烘看过九龙灯下的信了？那三日前打听德兴堂镜座和西厢暗锁的，我总觉得就是钱贵！”' }
  ],
  SN_CUI: [
    { requires: ['MC_DEXING'], topic: '已从德兴堂取回季序口诀', reply: '崔先生压低声音：“找到「春→秋→冬→夏」了？快回东北院正房对开十万两调银票！”' },
    { requires: ['SN_ABACUS'], topic: '算清三万假修缮款', reply: '崔先生懊悔道：“三张同号单据多支了三万两，全是钱贵逼我先入的预支款。”' },
    { requires: ['SN_BILL'], topic: '解出「伪账·西厢」密押', reply: '崔先生手一抖：“大掌柜竟被逼着躲进了西厢暗间！入夜后我去西厢附近盯着，你小心钱贵狗急跳墙。”' }
  ],
  SN_GUARD: [
    { requires: ['SN_THRESHOLD'], topic: '大门未动与内院转移', reply: '常安严肃道：“难怪！门槛有拖痕人却没出大门，他八成借了北面花园或各院通道绕路了。”' },
    { requires: ['MC_NINGSHOU', 'MC_GARDEN'], topic: '万人球与花园水池实证', reply: '常安一握枪柄：“北便门过花园、水池抛迷药，这小子连路数都踩好了！入夜我们照着照壁和屋顶蹲他！”' },
    { requires: ['SN_WITNESS'], topic: '照壁盲区蹲守成功', reply: '常安点头：“我看见他趁我转灯时溜进西厢了！还差屋顶或全院总图串起来，就能当众揭穿他。”' }
  ]
};

const sourceActor = id => environment.actors.find(a => a.id === id);
const actors = [
  {
    ...sourceActor('SN_GUARD'),
    label: '巡夜护院常安',
    NIGHT: [stop(24, 11.2, .5), stop(-12, 11.2, 1)]
  },
  {
    ...sourceActor('SN_CUI'),
    label: '账房崔先生',
    DAY: [stop(0, 21.6, 3), stop(0, 23.52, 2)]
  },
  {
    id: 'SN_QIAO',
    label: '二少爷乔景泰',
    color: [.21, .30, .38],
    speed: 1.15,
    DAY: [stop(17.92, 21.6, 3), stop(17.92, 23.52, 2)],
    NIGHT: [stop(17.92, 21.6, 3), stop(15.8, 2.2, 2)]
  },
  {
    ...sourceActor('SN_QIAN'),
    label: '副掌柜钱贵',
    DAY: [stop(21.2, 1.5, 2.5), stop(17.92, 8.3, 2), stop(24, 11.1, 2), stop(17.92, 11.1)],
    NIGHT: [
      stop(23.43, .45, .5), stop(20, .45), stop(17.92, 5.70), stop(17.92, 11.2),
      stop(30.6, 11.2, 5, 'screen'), stop(17.92, 11.2), stop(17.92, 5.70),
      stop(13.9, 5.70, 5, 'listen'), stop(17.92, 5.70), stop(20, .45)
    ]
  }
];

const route = [
  { label: '正房迷晕', at: pos(17.92, 2.2, -4.6), requires: ['SN_THRESHOLD'] },
  { label: '门槛断链', at: pos(17.92, .9, -2.72), requires: ['SN_THRESHOLD'] },
  { label: '北门搬绳', at: pos(17.25, 1.4, -82.8), via: [pos(17.92, .9, -40), pos(17.8, .9, -62.6)], requires: ['MC_NINGSHOU'] },
  { label: '花池弃药', at: pos(14.5, .9, -48.5), via: [pos(17.8, .9, -60.0)], requires: ['MC_GARDEN'] },
  { label: '照壁避灯', at: pos(30.6, 1.2, 11.2), via: [pos(17.92, .7, 11.2)], requires: ['SN_WITNESS'] },
  { label: '屋顶潜行', at: pos(17.92, deckY + .30, rearLane), via: [pos(17.92, 1.1, 11.2), pos(13.9, 1, 5.7), pos(14.1, deckY + .30, rearLane)], requires: ['SN_ROOF'] },
  { label: '暗押西厢', at: pos(11.7, 1.4, 5.7), via: [pos(11.7, deckY + .30, rearLane)], requires: ['SN_BILL', 'SN_ABACUS'] }
];

const steps = [['春', '伪'], ['秋', '账'], ['冬', '西'], ['夏', '厢']];
const dial = {
  characters: ['丰', '春', '夏', '秋', '冬', '平', '成', '信'],
  steps,
  instruction: '依德兴堂口诀按「春 → 秋 → 冬 → 夏」把字转到红针下，解出四字密押。'
};

const timeline = [
  { time: '19:35', event: '乔景泰在正房门槛与大掌柜争执老茶账目，门槛木棱留下划痕前尚无拖人迹象。', requires: ['SN_THRESHOLD'] },
  { time: '19:40', event: '祠堂值夜木牌记明：乔景泰离开正房进入南一厅签押对货至 20:20，不具备作案时间。', requires: ['MC_SHRINE'] },
  { time: '19:45', event: '宁守堂万人球死角照出黑影扛绳板穿过北便门直往花园，腰间挂着少了一截的铜表链。', requires: ['MC_NINGSHOU'] },
  { time: '19:55', event: '钱贵借端茶用安神散迷晕大掌柜，经门槛拖出后将剩余迷药瓶与西厢铜扣扔进花园水池。', requires: ['MC_GARDEN'] },
  { time: '20:05', event: '三张同号假单据多吞的三万两露馅前，钱贵借灯影在主路伪造「大掌柜走出大门」的假象。', requires: ['SN_ABACUS'] },
  { time: '深夜', event: '钱贵躲过大门照壁夜灯视线，借后檐屋顶与绳索将昏迷的大掌柜关进西厢夹间。', requires: ['SN_WITNESS', 'SN_ROOF'] }
];

const SCRIPT_DATA = {
  // World metres, from the sole to the top of the detective's hat in a neutral pose.
  detectiveStandingHeight: 1.72,
  walkerRadius: .35,
  roofRoute,
  id: 'missing-cipher',
  title: '乔家大院失踪案',
  version: 2,
  storageKey: 'qiao-missing-cipher-v1',
  spawn: require('../../utils/qiao-estate').spawn,
  opening: '年前封账前夜，复盛公大掌柜在东北院正房离奇失踪，桌上仅留一份已盖私章的《退股移交书》与十万两调银票。\n副掌柜钱贵咬定大掌柜携款潜逃，众人也将目光盯向曾争执过的南院二少爷；可大门封条一夜未动，人绝无可能从正门离开。今次你受邀推开百寿照壁后的大门，走遍东西六院、祠堂、三宝厅堂与后花园，追出藏在宏大宅院机关里的真相。',
  boundary: '本案剧情、人物和账目均为虚构，仅用于游戏推理。',
  ending: '护院撬开西厢后墙暗板，大掌柜扶着门框平安走了出来。\n“钱贵端来掺药的热茶迷倒了我，逼我在移交书上按印，我拼死在十万两票根留下求救密押。”\n在祠堂撤职封账令、保元堂火烤密信、德兴堂镜座口诀、万人球北门抓影、花园池底物证与屋顶断链怀表的一步步印证下，钱贵冒领三万修缮银并企图顶账夺权的诡计彻底败露。东方微明，乔家大院门轴重响，大掌柜亲手接管了新一天的账簿。',
  clues,
  clueOrder: clues.map(c => c.id),
  people,
  actors,
  dialogue,
  progressDialogue,
  route,
  dial,
  abacus: {
    answerDigits: [3, 0, 0, 0, 0],
    question: '结余12万两，股东分红5万、伙计分红3万。剩下全报成修缮费，实际只花了1万。多报了多少万两？'
  },
  objects: environment.objects
    .filter(o => !['CENSER', 'ASH_SITE'].includes(o.id))
    .map(o => o.hinge ? { ...o, leafWidth: 1.48, sillHeight: o.id === 'MAIN_DOOR' ? .46 : 0 }
      : o.id === 'LAMP_GATE' ? { ...o, extinguishVerb: '关灯隐藏' } : { ...o }),
  overviewLabels: [
    { id: 'core', label: '在中堂 · 核心院落', position: pos(17.92, 4.5, 4) },
    { id: 'axis', label: '八十米长街', position: pos(-4, 1, 11.2) },
    { id: 'ancestral', label: '乔家祠堂', position: pos(-26.2, 4.2, 11.2) },
    { id: 'dexing', label: '德兴堂 · 犀牛望月镜', position: pos(-61.2, 4.5, -25.2) },
    { id: 'baoyuan', label: '保元堂 · 九龙灯', position: pos(-50.85, 4.5, -70.3) },
    { id: 'ningshou', label: '宁守堂 · 万人球', position: pos(17.25, 4.5, -82.8) },
    { id: 'garden', label: '乔家花园 · 水榭池畔', position: pos(20.6, 3.5, -51.7) }
  ],
  rounds: [
    {
      line: '移交书盖着大掌柜私章，大门外谁能拦住他？他分明是自己带着十万两连夜走人的！',
      accept: ['SN_THRESHOLD'],
      reply: '东北院正房门槛外侧的新鲜拖痕和半截断表链证明：昏迷的大掌柜是被人架着拖出去的，根本没自己走下台阶。'
    },
    {
      line: '就算人没自己走，五万两茶帮亏空分明是二少爷昨晚吵出来的，我区区副掌柜哪来的胆子和动机？',
      accept: ['MC_SHRINE', 'MC_BAOYUAN', 'SN_ABACUS'],
      reply: '乔家祠堂的值夜木牌早已证实乔景泰 19:40 便在南一厅签押对货，保元堂显影密信也洗清了茶帮旧账；反倒是你签字领走三万假修缮款，又怕今早祠堂《撤职封账令》落地才痛下狠手！'
    },
    {
      line: '八十米主路护院常安寸步不离，空口说白话，你拿什么证明人、绳索和迷药经我手？',
      accept: ['MC_NINGSHOU', 'MC_GARDEN', 'SN_WITNESS', 'SN_ROOF'],
      reply: '宁守堂万人球死角照见你 19:45 扛绳板经北门入园、花园水池捞起半瓶迷药与西厢备用铜扣、东门照壁蹲守亲见你避灯而行，后檐屋顶更是掉着另一半与门槛吻合的怀表断链！'
    },
    {
      line: '西厢白日上锁，夜里无人靠近，你凭什么断定大掌柜就关在西厢夹间？',
      accept: ['SN_BILL', 'MP_PLAN'],
      reply: '依德兴堂镜座口诀解开十万两调银票，明明白白写着「伪账·西厢」！再加上全院六院连环路线印证，叫护院拆开西厢夹间木板便一切水落石出！'
    }
  ],
  whispers: [
    '崔先生拨着算盘：“股东5万，伙计3万……三张修缮单用一个领料号，西厢暗板后昨夜竟传来轻微敲声？”',
    '“德兴堂镜座里的口诀能对上汇票密押……可那晚究竟是谁提灯往大门晃了一圈？”'
  ],
  inspiration: [
    '先按线索从东北院启步，走遍八十米长街西头的祠堂、保元堂、德兴堂、宁守堂与乔家花园。',
    '保元堂九龙灯下的信纸要用火温仔细烘遍；德兴堂犀牛望月镜座暗扣藏着正房密码口的季序钥匙。',
    '宁守堂的万人球曲面反光能看到北便门盲区；花园水榭竹钩能在石缝荷影里捞出沉底脏物。',
    '天黑之后记得去东门关掉门口灯笼躲进照壁暗处蹲守，并登上屋顶用手灯查对断链怀表。'
  ],
  timeline,
  room: main,
  workshop: west
};

module.exports = { SCRIPT_DATA };
