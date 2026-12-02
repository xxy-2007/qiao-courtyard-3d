'use strict';

const LORE_SITES = [
  {
    id: 'LORE_DEXING_MIRROR',
    shortLabel: '德兴堂 · 犀牛望月镜',
    title: '犀牛望月镜',
    hall: '德兴堂 · 客厅',
    roomId: 'dx-1-main',
    verb: '查看介绍',
    fallback: { x: -61.2, y: 0.05, z: -25.22 },
    summary: '清代红木雕花镜架配半月形镜面，寓意家人盼望游子平安回家。',
    detail: '德兴堂在乔家大院最西边。客厅里摆着镇宅古物「犀牛望月镜」：老红木框雕着松竹福禄图案，底座卧着一只回头望月的铜犀牛，寄托家人对出门行商亲人的思念与盼望。'
  },
  {
    id: 'LORE_BAOYUAN_LANTERN',
    shortLabel: '保元堂 · 九龙灯',
    title: '九龙灯',
    hall: '保元堂 · 书房',
    roomId: 'by-2-main',
    verb: '查看介绍',
    fallback: { x: -50.85, y: 0.05, z: -70.3 },
    summary: '乌木雕架配九龙造型八角宫灯，是当年子弟读书算账的地方。',
    detail: '保元堂在北排西边，以前家里晚辈常在这里读书学算盘。「九龙灯」挂在雕花木架上，九条木龙环绕灯身，晚上亮起来暖黄柔和，体现晋商重视读书与诚信的家风。'
  },
  {
    id: 'LORE_NINGSHOU_GLOBE',
    shortLabel: '宁守堂 · 万人球',
    title: '万人球',
    hall: '宁守堂 · 大厅',
    roomId: 'ns-2-main',
    verb: '查看介绍',
    fallback: { x: 17.25, y: 0.05, z: -82.82 },
    summary: '水银曲面圆镜能照见全屋动静，既能整理仪容又能防偷看。',
    detail: '宁守堂在北排最东边，屋梁上挂着罕见的曲面水银玻璃球「万人球」。站在厅里不管到哪个角落，全屋宾客和门口动静都照得一清二楚，当年掌柜谈大事时也能用来防备偷听。'
  },
  {
    id: 'LORE_GARDEN_PAVILION',
    shortLabel: '花园 · 六角亭',
    title: '花园六角亭',
    hall: '乔家花园 · 六角亭',
    gardenPointId: 'garden-hex-pavilion',
    verb: '查看介绍',
    fallback: { x: 30.02, y: 0.05, z: -47.4 },
    summary: '高墙深院北边建有水池亭台，外头防盗严密，里头清幽雅致。',
    detail: '乔家大院外墙高大厚实像一座堡垒，北边花园却修了石桥、水池、走廊和六角亭。亭子挨着水池，能看葡萄架和假山，既有防备外敌的严谨，又留出了安稳生活的小天地。'
  },
  {
    id: 'LORE_ANCESTRAL_SHRINE',
    shortLabel: '乔家祠堂 · 中轴线',
    title: '乔家祠堂',
    hall: '主路西端尽头',
    roomId: 'ancestral',
    verb: '查看介绍',
    fallback: { x: -26.17, y: 0.05, z: 11.2 },
    summary: '八十米青石长街正对着祠堂大门，南北六个院子摆成「囍」字形。',
    detail: '从东大门照壁走进来，沿着八十米青石路一直往西，尽头就是乔家祠堂。南北各三座院子对称排在主路两边，组成双「囍」字格局，商号逢大事都要来这里先商议。'
  }
];

const LORE_BY_ID = new Map(LORE_SITES.map(site => [site.id, site]));
const LORE_IDS = new Set(LORE_SITES.map(site => site.id));

function resolveLoreTargets(model) {
  const rooms = (model && Array.isArray(model.rooms)) ? model.rooms : [];
  const gardenPts = (model && model.garden && Array.isArray(model.garden.inspectionPoints)) ? model.garden.inspectionPoints : [];
  return LORE_SITES.map(site => {
    const room = site.roomId ? rooms.find(r => r.id === site.roomId) : null;
    const gPt = site.gardenPointId ? gardenPts.find(p => p.id === site.gardenPointId) : null;
    const base = (room && room.visitPoint) || (gPt ? { x: gPt.x, y: Number.isFinite(gPt.y) ? gPt.y : 0.05, z: gPt.z } : null) || site.fallback;
    return {
      ...site,
      id: site.id,
      kind: 'lore',
      prop: 'lore',
      mode: 'ground',
      label: site.shortLabel,
      roomId: room ? room.id : (site.roomId || ''),
      radius: 2.35,
      position: { x: base.x, y: Number.isFinite(base.y) ? base.y : 0.05, z: base.z },
      approach: { x: base.x, y: Number.isFinite(base.y) ? base.y : 0.05, z: base.z }
    };
  });
}

module.exports = { LORE_SITES, LORE_BY_ID, LORE_IDS, resolveLoreTargets };
