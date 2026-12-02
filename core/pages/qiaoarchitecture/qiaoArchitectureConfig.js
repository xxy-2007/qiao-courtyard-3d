'use strict';

// All positions are GAME coordinates sampled from createGameWorld, not survey
// dimensions. Keep factual labels, interpretation and absent sculptural detail
// distinguishable so an editor can replace each proxy after model calibration.
const estate=require('../../utils/qiao-estate');
const VERSION = 1;
const STORAGE_KEY = 'qiao-architecture-v1';
const CAMERA_MODES = ['ground', 'roof', 'overview'];
const MODE_LABELS = { ground: '游园漫游', roof: '护院巡更', overview: '堪舆鸟瞰' };
const MODEL_BASIS = {
  source: 'utils/qiao-game-world.js / createGameWorld({renderDetail:"clear"})',
  coordinateSpace: 'existing-game-world', horizontalScale: 1.6,
  bounds: { min: [estate.floor.minX,-.24,estate.floor.minZ], max: [estate.floor.maxX,8,estate.floor.maxZ] },
  roomCount: 83, measured: false, mergedGeometry: true,
  northAxis: '-Z', eastAxis: '+X',
  note: '现有场景为视频、照片参考下的游戏布局；六院名称是本模式的教学映射，非实测院号。80米甬道及历史形制不换算为本模型的1∶1尺寸。',
  meshNote: '建筑以合并三角数组生成；房间ID为语义锚点，并不存在逐块命名的真实砖雕Mesh。',
  scenicExtension: '万人球沿用现有宁守堂展品位置，作为六院之外的延伸观察点，不伪称位于在中堂明楼。'
};

// East (entrance) to west numbering. These IDs intentionally do not reuse the
// earlier fictional story's north/south gate numbering or its saved progress.
const REGIONS = [
  { id: 'axis', name: '东西甬道', shortName: '甬道', kind: 'axis',
    bounds: { minX: -27.7, maxX: 33.35, minZ: 9.46, maxZ: 13.17 },
    center: { x: 0, y: .05, z: 11.2 }, map: { x: 0, y: 1, w: 3, h: .42 },
    roomPrefixes: [], requiredRiddles: ['A01'], adjacent: ['north-1','north-2','north-3','south-1','south-2','south-3'] },
  { id: 'north-1', name: '北一 · 老院', shortName: '北一', kind: 'court',
    bounds: { minX: 9.84, maxX: 26.0, minZ: -6.72, maxZ: 9.44 },
    center: { x: 17.92, y: .05, z: 1.36 }, map: { x: 2, y: 0, w: .92, h: .88 },
    roomPrefixes: ['zz-home-3'], requiredRiddles: ['A02'], adjacent: ['axis'] },
  { id: 'north-2', name: '北二 · 西北院', shortName: '北二', kind: 'court',
    bounds: { minX: -8.08, maxX: 8.08, minZ: -6.72, maxZ: 9.44 },
    center: { x: 0, y: .05, z: 1.36 }, map: { x: 1, y: 0, w: .92, h: .88 },
    roomPrefixes: ['zz-home-2'], requiredRiddles: ['A03'], adjacent: ['axis'] },
  { id: 'north-3', name: '北三 · 书房院', shortName: '北三', kind: 'court',
    bounds: { minX: -26.0, maxX: -9.84, minZ: -6.72, maxZ: 9.44 },
    center: { x: -17.92, y: .05, z: 1.36 }, map: { x: 0, y: 0, w: .92, h: .88 },
    roomPrefixes: ['zz-home-1'], requiredRiddles: ['A04'], adjacent: ['axis'] },
  { id: 'south-1', name: '南一院', shortName: '南一', kind: 'court',
    bounds: { minX: 9.84, maxX: 26.0, minZ: 13.2, maxZ: 26.8 },
    center: { x: 17.92, y: .05, z: 20 }, map: { x: 2, y: 1.62, w: .92, h: .88 },
    roomPrefixes: ['zz-office-3'], requiredRiddles: ['A05'], adjacent: ['axis'] },
  { id: 'south-2', name: '南二 · 四合斗院', shortName: '南二', kind: 'court',
    bounds: { minX: -8.08, maxX: 8.08, minZ: 13.2, maxZ: 26.8 },
    center: { x: 0, y: .05, z: 20 }, map: { x: 1, y: 1.62, w: .92, h: .88 },
    roomPrefixes: ['zz-office-2'], requiredRiddles: ['A05'], adjacent: ['axis'] },
  { id: 'south-3', name: '南三院', shortName: '南三', kind: 'court',
    bounds: { minX: -26.0, maxX: -9.84, minZ: 13.2, maxZ: 26.8 },
    center: { x: -17.92, y: .05, z: 20 }, map: { x: 0, y: 1.62, w: .92, h: .88 },
    roomPrefixes: ['zz-office-1'], requiredRiddles: ['A05'], adjacent: ['axis'] }
];

const RIDDLES = [
  { id: 'A01', regionId: 'axis', title: '入户第一障',
    riddle: '履和迎百寿，入户第一障', structureName: '百寿图砖雕影壁',
    modelLabel: '入口影壁 · 百寿图教学代理', sourceRoomId: '',
    groundAnchor: { x: 33, y: .05, z: 11.2 }, focusTarget: { x: 32.2, y: 1.67, z: 11.2 }, radius: 2.0,
    focus: { target: [32.2,1.67,11.2], azimuth: 1.05, elevation: .40, distance: 7.4 },
    modes: ['ground'], proxy: true, proxyKind: 'screen-medallion',
    sourceConfidence: 'existing-structure-with-teaching-proxy',
    note: '现有入口影壁可观察；其中心为花饰几何，尚无真实百寿文字砖雕。百寿题材以教学标记示意，待实景校准。',
    question: '绕到侧面观察后，哪一种才是影壁在入口的空间作用？',
    options: [{ id:'screen', label:'遮住内外直通视线，让入户动线转折' }, { id:'chimney', label:'作为屋顶排烟的烟囱' }, { id:'roof', label:'承托大厅屋面的主梁' }],
    answer: 'screen', success: '你绕过影壁才看见门内：视觉遮蔽与动线转折，正是它的空间作用。',
    shortExplanation: '绕壁入院，先转身，再看见内院。',
    spaceFunction: '影壁组织入口视线与礼序，也形成风的缓冲；不应把它理解成完全密闭的挡风墙。',
    craft: '砖雕在墙体表面形成浅浮雕与高浮雕层次；此模型花饰仅是形态代理。',
    experiment: { kind:'sightline', instruction:'从正面观察，再旋转至影壁侧面，比较门内可见范围。', steps:['正面遮挡','侧面绕行','选择作用'] }, tags:['砖雕','礼序','入口'] },
  { id: 'A02', regionId: 'north-1', title: '连升三级',
    riddle: '口衔灵芝九路通，步步登高连升三', structureName: '九鹿砖雕土地祠与连升三级台阶',
    modelLabel: '北一院 · 三级台阶与九鹿示意', sourceRoomId: 'zz-home-3-main',
    groundAnchor: { x: 17.92, y: .05, z: -1.5 }, focusTarget: { x: 18.85, y: .68, z: -1.85 }, radius: 2.8,
    focus: { target: [18.85,.68,-1.85], azimuth: .72, elevation: .63, distance: 8.8 },
    modes: ['ground'], proxy: true, proxyKind: 'three-steps-shrine',
    proxyPosition: { x: 18.85, y: .05, z: -1.85 },
    sourceConfidence: 'teaching-proxy-needs-calibration',
    note: '现有北一教学映射院没有九鹿精雕和连续三级台阶。新增构件是可观察的教学示意，位置与台阶尺寸需测绘校准。',
    question: '观察三级剖面，雨水应朝哪个方向离开高处的房门？',
    options: [{ id:'up', label:'逆着台阶向屋内最高处流' }, { id:'down', label:'从高处沿台阶外侧向较低院地排走' }, { id:'still', label:'各级高度相同，雨水原地不动' }],
    answer: 'down', success: '你顺着台阶由高往低看出了排水方向；升高门前地坪，同时形成进院的礼序节奏。',
    shortExplanation: '三级既让脚步上升，也让水远离较高的门内地坪。',
    spaceFunction: '“连升三级”的文化寓意与逐级抬升的空间体验相连；水流方向由实际标高决定。',
    craft: '九鹿衔灵芝是砖雕题材，本模式用标记与简化层次提示寓意，不把几何代理当作文物复刻。',
    experiment: { kind:'step-section', instruction:'从侧面比较三级高差，再判断水从哪里离开房门。', steps:['观察低级','观察中级','观察高级'] }, tags:['砖雕','高差','排水'] },
  { id: 'A03', regionId: 'north-2', title: '双元宝重楼',
    riddle: '南北翘首双元宝，五幅砖栏护重楼', structureName: '悬山顶露明柱主楼与砖雕扶栏',
    modelLabel: '北二院 · 主楼与偏房高差示意', sourceRoomId: 'zz-home-2-main',
    groundAnchor: { x: 0, y: .05, z: -1.65 }, focusTarget: { x: 0, y: 3.8, z: -4.72 }, radius: 3.0,
    focus: { target: [0,3.8,-4.72], azimuth: .73, elevation: .68, distance: 13.8 },
    modes: ['ground','roof'], proxy: true, proxyKind: 'main-wing-section',
    proxyPosition: { x: 0, y: 3.95, z: -4.72 },
    sourceConfidence: 'teaching-proxy-needs-calibration',
    note: '原北二对应房间为单层游戏正厅，未具备真实二层双元宝楼与五幅精雕扶栏。抬高楼层和构件对比均为独立教学叠层。',
    question: '把主楼与两侧偏房放在同一剖面里，哪一项观察与高差示意一致？',
    options: [{ id:'equal', label:'主楼、偏房与巡更平台完全等高' }, { id:'wing-high', label:'偏房最高，主楼最低' }, { id:'main-high', label:'主楼屋脊高于偏房，低处连接作为观察走道' }],
    answer: 'main-high', success: '你用同一剖面对照了主、偏房，而不是只看屋顶轮廓；高差能帮助辨认空间等级。',
    shortExplanation: '从低矮偏房抬眼看主楼，比平面图更容易理解高差。',
    spaceFunction: '主楼、厢房与低屋面组成有层次的院落；具体楼层、屋顶型式和更道连接仍须逐处核对。',
    craft: '露明柱让木构秩序可见，砖雕扶栏同时具有边界与装饰作用；教学叠层不冒充原模型已具备的精雕。',
    experiment: { kind:'height-compare', instruction:'切换屋顶视角，对照高主楼、低偏房与连通路径，再回到构件近处判断。', steps:['查看主楼','查看偏房','比较高差'] }, tags:['木构','砖雕','屋顶','尊卑高差'] },
  { id: 'A04', regionId: 'north-3', title: '一面坡收水',
    riddle: '高墙三丈背面立，肥水不流外人田', structureName: '厢房向内单坡屋顶与院内明沟',
    modelLabel: '北三院 · 现有厢房单坡屋面', sourceRoomId: 'zz-home-1-west-1',
    groundAnchor: { x: -17.92, y: .05, z: 7 }, focusTarget: { x: -24.3, y: 3.34, z: 7.03 }, radius: 3.0,
    focus: { target: [-24.3,2.6,7.03], azimuth: .65, elevation: .82, distance: 11.6 },
    modes: ['ground','roof'], proxy: false, proxyKind: '',
    sourceConfidence: 'existing-roof-geometry-with-schematic-drain',
    note: '此处单坡方向取自既有roof(w,d,h,true)及房间π/2旋转。流线对应现有屋面；落水与明沟路径为教学示意，非真实地下排水图。',
    question: '打开骤雨并跟随蓝色水线：单坡屋面把水先送向哪里？',
    options: [{ id:'inward', label:'从外墙侧高檐流向较低的院心侧檐口' }, { id:'outward', label:'翻过外墙高檐直接排到大院外' }, { id:'ridge', label:'从低檐逆坡爬上最高屋脊' }],
    answer: 'inward', success: '水沿现有单坡的高低差流向院内低檐。收水意象的背后，是需要继续接入明沟的排水工程。',
    shortExplanation: '沿坡下落，先向院内收水，再有组织地排走。',
    spaceFunction: '向内单坡可减少外墙侧开口与檐下暴露，也便于院内组织排水；“肥水不外流”不能理解为雨水永不排出宅院。',
    craft: '观察后高前低的瓦面、檐口与落水衔接。流线以游戏标高计算，不代表实地测得的坡度。',
    experiment: { kind:'rain-flow', instruction:'开启晋中骤雨，先找到高檐，再沿水线找到低檐和院内收水方向。', steps:['高檐','单坡瓦面','低檐','院内明沟'] }, tags:['单坡屋顶','排水','工程'] },
  { id: 'A05', regionId: 'south-2', title: '石上封侯',
    riddle: '骏马灵猴石上坐，横五竖五四合斗', structureName: '马上封侯石雕、柱础与四合斗院',
    modelLabel: '南二院 · 石雕与柱础关系示意', sourceRoomId: 'zz-office-2-main',
    groundAnchor: { x: 0, y: .05, z: 16 }, focusTarget: { x: 1.65, y: .6, z: 16 }, radius: 2.8,
    focus: { target: [1.65,.6,16], azimuth: .70, elevation: .45, distance: 7.6 },
    modes: ['ground'], proxy: true, proxyKind: 'stone-base-relief',
    proxyPosition: { x: 1.65, y: .05, z: 16 },
    sourceConfidence: 'teaching-proxy-needs-calibration',
    note: '原六院门旁仅有简化石块；没有可核验的马上封侯精雕。抱鼓石、柱础、石狮为不同构件，本任务分别辨认装饰石与承柱石，不将它们混同。',
    question: '观察木柱和石座的接触关系，哪一项才说明柱础的构造作用？',
    options: [{ id:'ornament-only', label:'所有石雕都只是摆件，与木柱无关' }, { id:'load-base', label:'木柱落在石础上，由石座承托并隔开地面潮气' }, { id:'drain-pipe', label:'木柱悬空，石座只作为排水管' }],
    answer: 'load-base', success: '你找到了“木柱—石础—地面”的传力与隔潮关系，也分清装饰题材和构造功能。',
    shortExplanation: '先辨认谁承柱，再欣赏石面题材；装饰与构造可以同时存在。',
    spaceFunction: '四面房屋围合院心，门洞串联前后空间。横五竖五为题材线索，现有模型开间与进深不满足测绘级验证。',
    craft: '“马上封侯”以谐音寄托祝愿。石狮、抱鼓石、柱础的形态与位置需分别核验，不能用一个名称替代全部石构件。',
    experiment: { kind:'column-base', instruction:'从侧面找出木柱落脚点，再在南一、南三比较围合与门洞方向。', steps:['看石座','看木柱落点','看围合门洞'] }, tags:['石雕','柱础','四合斗院'] },
  { id: 'A06', regionId: '', relatedRegionIds: [], title: '不动观八方',
    riddle: '悬珠照满堂，不动观八方', structureName: '万人球与球面观察',
    modelLabel: '宁守堂延伸展区 · 万人球', sourceRoomId: 'ns-2-main',
    sourceTreasureId: 'ball', groundAnchor: { x: 16, y: .05, z: -30.64 },
    focusTarget: { x: 16, y: 2.1, z: -32.84 }, radius: 2.0,
    focus: { target: [16,2.1,-32.84], azimuth: .65, elevation: .26, distance: 5.8, effect: 'sphere-reflection' },
    modes: ['ground'], proxy: false, proxyKind: '',
    sourceConfidence: 'existing-treasure-at-interpreted-location',
    note: '复用已有万人球模型和展品锚点，位置为游戏编排。广角球面观察和暗格线索是互动演示，不宣称真实文物暗藏机关。',
    question: '切换球面观察后，为何一处能同时看见多个方向的缩小影像？',
    options: [{ id:'flat', label:'球面其实是没有曲率的平面镜' }, { id:'emit', label:'镜球自己发出八束光，凭空生成景物' }, { id:'convex', label:'凸曲面把较广方向的景物压缩到球面影像中' }],
    answer: 'convex', success: '你利用球面的广视域找到了演示暗格，并识别了凸曲面的缩像关系。',
    shortExplanation: '看见四周缩像的能力来自凸曲面；暗格是游戏演示。',
    spaceFunction: '悬挂球体提供环顾厅堂的特殊观察方式；视角变形让空间认知成为解谜的一部分。',
    craft: '现有模型保留镜球、顶盘与红穗轮廓。镜面模拟与实际光学、文物材质均存在差异。',
    experiment: { kind:'sphere-reflection', instruction:'在球面观察里找四周缩像，比较普通视角与广视域的差别。', steps:['普通近景','球面广视域','寻找演示暗格'] }, tags:['三宝','镜面','空间观察'] }
];

const RAIN_PATHS = [6.30,7.03,7.73].map((z,index) => ({
  id: 'north-3-wing-rain-'+(index+1), riddleId: 'A04', sourceRoomId: 'zz-home-1-west-1',
  sourceConfidence: 'roof-geometry-sampled-drain-schematic',
  points: [[-26.08,3.68,z],[-24.32,3.36,z],[-22.45,3.02,z],[-22.45,.10,z],[-20.8,.075,z]],
  roofSegmentCount: 2, color: [.30,.83,1],
  note: '前两段随现有厢房瓦面高低差；垂落及院内沟段为可关闭的教学示意流线。'
}));

const CAMERAS = {
  ground: { target: [24.5,1.1,11.2], azimuth: .75, elevation: .70, distance: 18, fov: 32 },
  roof: { target: [0,3.7,11.2], azimuth: .72, elevation: .76, distance: 31, fov: 32 },
  overview: { target: [estate.center(estate.floor).x,.6,estate.center(estate.floor).z], azimuth: 0, elevation: Math.PI/2, distance: (estate.floor.maxZ-estate.floor.minZ+8)/(2*Math.tan(16*Math.PI/180)), fov: 32, orthographicScale: estate.floor.maxZ-estate.floor.minZ+8 },
  completion: { target: [0,.7,11.2], azimuth: 0, elevation: 1.545, distance: 92, fov: 32 }
};

const ROOF_ROUTE = { id:'teaching-roof-patrol', sourceConfidence:'educational-proxy',
  points:[[26,4.6,26],[26,4.6,-7],[-26,4.6,-7],[-26,4.6,26],[26,4.6,26]], width:1.12,
  note:'新增巡更路径为教学连通示意，非实测真实更道；各段仅屋顶模式启用。' };

const SPHERE_DEMO = {
  id:'convex-sphere-hall-study', sourceRoomId:'ns-2-main',
  title:'万人球 · 球面缩像观察',
  note:'这是使用现有厅堂边界和球面反射关系生成的教学缩像模型；方位签与暗格均为游戏演示，不是文物真实机关，也不是原场景的实时环境贴图。',
  center:[16,2.1,-32.84], radius:.24,
  hall:{min:[13.134,.05,-33.92],max:[18.866,3.95,-29.92]},
  viewport:{center:[.5,.51],radiusRatio:.405,grazingNormalThreshold:.20},
  colors:{floor:[.29,.27,.22],ceiling:[.12,.10,.08],wall:[.36,.32,.26],trim:[.15,.085,.035]},
  markers:[
    {id:'east-window',label:'东 · 格窗签',plane:'x',position:[18.866,2.02,-31.55],halfSize:[.38,.29],color:[.85,.58,.20]},
    {id:'south-door',label:'南 · 门框签',plane:'z',position:[15.08,1.95,-29.92],halfSize:[.34,.29],color:[.35,.72,.77]},
    {id:'west-shelf',label:'西 · 书架签',plane:'x',position:[13.134,1.55,-31.58],halfSize:[.36,.29],color:[.68,.42,.63]}
  ],
  compartment:{id:'teaching-recess',label:'北 · 演示暗格',plane:'z',position:[16.68,2.60,-33.92],halfSize:[.27,.24],color:[1,.76,.30]},
  instruction:'拖动镜球改变观察方位，点中东、南、西三枚方位签；三签齐全后，再找北墙的演示暗格。'
};

// Calibrate the mirror lesson to the translated central Ningshou hall.
const nsShift=estate.migratePoint({x:16,z:-32.84});
const shiftSphere=point=>[point[0]+nsShift.x-16,point[1],point[2]+nsShift.z+32.84];
const sphereRiddle=RIDDLES.find(r=>r.id==='A06');
for(const key of ['groundAnchor','focusTarget'])sphereRiddle[key]=estate.migratePoint(sphereRiddle[key]);
sphereRiddle.focus.target=shiftSphere(sphereRiddle.focus.target);
SPHERE_DEMO.center=shiftSphere(SPHERE_DEMO.center);
for(const edge of ['min','max'])SPHERE_DEMO.hall[edge]=shiftSphere(SPHERE_DEMO.hall[edge]);
for(const mark of [...SPHERE_DEMO.markers,SPHERE_DEMO.compartment])mark.position=shiftSphere(mark.position);

// Sparse world-space rain over the seven open teaching regions. These are
// visual weather volumes, not new drainage geometry or collision surfaces.
const RAIN_EMITTERS = [
  {id:'rain-axis',regionId:'axis',bounds:{minX:-25,maxX:25,minZ:9.8,maxZ:12.6},count:20},
  {id:'rain-north-1',regionId:'north-1',bounds:{minX:14,maxX:21,minZ:-1.5,maxZ:7.0},count:18},
  {id:'rain-north-2',regionId:'north-2',bounds:{minX:-3.5,maxX:3.5,minZ:5.5,maxZ:8.2},count:16},
  {id:'rain-north-3',regionId:'north-3',bounds:{minX:-21.5,maxX:-14.5,minZ:5.5,maxZ:8.2},count:16},
  {id:'rain-south-1',regionId:'south-1',bounds:{minX:14,maxX:21,minZ:14.7,maxZ:22.2},count:18},
  {id:'rain-south-2',regionId:'south-2',bounds:{minX:-3.5,maxX:3.5,minZ:14.7,maxZ:22.2},count:18},
  {id:'rain-south-3',regionId:'south-3',bounds:{minX:-21.5,maxX:-14.5,minZ:14.7,maxZ:22.2},count:18}
].map(emitter=>({...emitter,y0:.2,y1:8,speed:6.7,length:.34,width:.023,color:[.55,.70,.82],
  sourceConfidence:'sparse-weather-overlay',note:'仅雨天显示的稀疏GPU雨丝；各院心布置，非屋面排水示意线。'}));

const CONFIG = { version: VERSION, storageKey: STORAGE_KEY, title: '在中堂 · 匠人寻迹',
  modelBasis: MODEL_BASIS, modes: CAMERA_MODES, modeLabels: MODE_LABELS,
  regions: REGIONS, riddles: RIDDLES, rainPaths: RAIN_PATHS, rainEmitters: RAIN_EMITTERS, cameras: CAMERAS, roofRoute: ROOF_ROUTE, sphereDemo: SPHERE_DEMO,
  spawn: estate.spawn,
  tutorial: ['领取一条暗语，先看它指向哪一类构件。','开启匠人鹰眼，金色圆环提示可观察的位置。','走到构件近处，观察或复演，再选择结构判断。','点亮六院与甬道，收齐六项营造图鉴。'],
  completionText: '你已用脚步、剖面与水线读过六院。堪舆图合拢为囍，建筑的布局也成为你亲手验证的线索。',
  evidenceNotice: '这是基于现有游戏模型的建筑教学玩法；真实构件、教学代理与待校准位置在每张图鉴中分别标明。'
};
CONFIG.explorationGuidance={title:'图鉴已齐，再走遍六院',prefix:'尚待走访：',instruction:'点击小地图前往尚未到访的院落；亲自走入后，堪舆图才会点亮。'};

module.exports = { VERSION, STORAGE_KEY, CAMERA_MODES, MODE_LABELS, MODEL_BASIS,
  REGIONS, RIDDLES, RAIN_PATHS, RAIN_EMITTERS, ROOF_ROUTE, SPHERE_DEMO, CAMERAS, CONFIG, ARCHITECTURE_CONFIG: CONFIG };
