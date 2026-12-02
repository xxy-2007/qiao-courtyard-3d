'use strict';
// Story locations refer to this fictional, walkable game layout, not surveyed
// historic room uses. Every interaction has a floor anchor and a wall LOS check.
const { QiaoAdventure, segmentHits, circleHits } = require('./qiao-adventure');
const {migratePoint}=require('./qiao-estate');
const navigationCache = new WeakMap();
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;

function createStorySites(world) {
  const sites = {}, game = new QiaoAdventure(world);
  const room = id => world.rooms.find(r => r.id === id);
  function add(id, label, point, kind, roomId, lookAt, radius) {
    if (!point) throw new Error('剧情点缺少位置：' + id);
    const x = point.x, z = point.z, y = game.floorAt(x, z);
    if (!game.canStand(x, z, y)) throw new Error('剧情点无法站立：' + id);
    sites[id] = { id, label, x, z, y, radius: radius || 1.85,
      kind: kind || 'observe', roomId: roomId || '',
      lookAt: lookAt || { x, y: y + 1.25, z } };
    return sites[id];
  }
  function inside(id, label, roomId, kind, radius) {
    const r = room(roomId);
    if (!r) throw new Error('剧情房间不存在：' + roomId);
    return add(id, label, r.visitPoint, kind, r.id,
      { x: (r.bounds.minX + r.bounds.maxX) / 2, y: 1.55,
        z: (r.bounds.minZ + r.bounds.maxZ) / 2 }, radius);
  }
  function alias(id, label, original, kind) {
    sites[id] = { ...sites[original], id, label, kind: kind || sites[original].kind };
  }
  add('gate', '大门门楼', { x: 30, z: 11.2 }, 'observe', '', { x: 28, y: 3.4, z: 11.2 });
  add('shadow-front', '影壁正前', { x: 33, z: 11.2 }, 'observe', '', { x: 32.2, y: 1.65, z: 11.2 }, 1.05);
  add('shadow-side', '影壁侧面', { x: 33, z: 15.1 }, 'observe', '', { x: 28, y: 1.6, z: 11.2 }, 1.05);
  add('route-a', '东侧院门', { x: 17.92, z: 12.9 }, 'observe', '', { x: 17.92, y: 2.3, z: 13.68 });
  add('route-b', '中部院门', { x: 0, z: 12.9 }, 'observe', '', { x: 0, y: 2.3, z: 13.68 });
  add('roof', '宁守堂屋面观察处', migratePoint({ x: 16, z: -28.75 }), 'observe', '', migratePoint({ x: 16, y: 4.2, z: -31.6 }));
  inside('window', '德兴堂格窗', 'dx-1-main');
  sites.window.lookAt = migratePoint({ x: -24.65, y: 1.42, z: -12.46 });
  inside('structure', '保元堂木构观察处', 'by-1-main');
  sites.structure.lookAt = migratePoint({ x: -23.2, y: 2.74, z: -31.3 });
  inside('study', '商事三院书房', 'zz-office-3-main');
  inside('accounting', '商事二院账房', 'zz-office-2-main');
  inside('reception', '商事一院会客厅', 'zz-office-1-main');
  const garden = world.garden && world.garden.inspectionPoints || [];
  add('garden-bridge', '石拱桥顶', garden.find(p => p.id === 'garden-bridge-center'), 'observe', '', migratePoint({ x: 1.1, y: 2.8, z: -27.4 }));
  add('garden-pavilion', '六角亭南入口', garden.find(p => p.id === 'garden-hex-pavilion'), 'observe', '', migratePoint({ x: -2.4, y: 1.35, z: -20.35 }));
  inside('sample-chest', '临园样板室的干燥木柜', 'ns-1-west-2', 'archive', 1.25);
  add('npc-manager', '周守成 · 门房', { x: 26.5, z: 11.2 }, 'person', '', { x: 26.5, y: 1.55, z: 10.7 });
  alias('npc-accountant', '沈济 · 账房', 'accounting', 'person');
  alias('npc-carpenter', '许木生 · 工房', 'structure', 'person');
  alias('npc-apprentice', '阿禾 · 临园样板室', 'sample-chest', 'person');
  add('npc-employer', '陆衡 · 入口约见处', { x: 30, z: 12.45 }, 'person');
  world.treasureSpots.forEach(t => {
    const r = room(t.roomId), label = t.id === 'mirror' ? '犀牛望月镜' : t.id === 'ball' ? '万人球' : '九龙灯';
    add('treasure-' + t.id, label, r.visitPoint, 'treasure', r.id,
      { x: t.x, y: t.y + (t.id === 'ball' ? .4 : .9), z: t.z }, 1.85);
    alias('return-' + t.id, '归还' + label, 'treasure-' + t.id, 'return');
  });
  inside('archive-desk', '归档书案', 'zz-home-2-main', 'archive');
  alias('archive', '归档书案', 'archive-desk', 'archive');
  alias('signature', '新一页署名处', 'archive-desk', 'signature');
  add('exit', '大院入口', world.exit, 'exit', '', { x: 32.2, y: 1.4, z: 11.2 });
  return sites;
}

function canInteract(world, player, site) {
  if (!world || !player || !site || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return false;
  if (Math.hypot(player.x - site.x, player.z - site.z) > finite(site.radius, 1.85)) return false;
  if (Math.abs(finite(player.y, .05) - finite(site.y, .05)) > 1.1) return false;
  if (site.roomId) {
    const room = world.rooms.find(r => r.id === site.roomId), b = room && room.bounds;
    if (!b || player.x < b.minX + .02 || player.x > b.maxX - .02 || player.z < b.minZ + .02 || player.z > b.maxZ - .02) return false;
  }
  // Use the accessible anchor rather than a decorative lookAt that can sit on a
  // wall. This forbids taking a clue/NPC response from the adjacent closed room.
  const eye = [player.x, finite(player.y, .05) + 1.55, player.z];
  const target = [site.x, finite(site.y, .05) + 1.25, site.z];
  return !world.colliders.some(c => segmentHits(eye, target, c));
}

function nearestStorySite(world, player, sites, allowedIds) {
  const list = Array.isArray(sites) ? sites : Object.keys(sites || {}).map(id => sites[id]);
  const allowed = allowedIds ? new Set(allowedIds) : null;
  let closest = null, distance = Infinity;
  list.forEach(site => {
    if (allowed && !allowed.has(site.id)) return;
    const d = Math.hypot(player.x - site.x, player.z - site.z);
    if (d < distance && canInteract(world, player, site)) { closest = site; distance = d; }
  });
  return closest;
}

function navigationGrid(world) {
  if (navigationCache.has(world)) return navigationCache.get(world);
  const b = world.walkBounds, step = .20, radius = world.walkerRadius || .23;
  const nx = Math.floor((b.maxX - b.minX) / step) + 1, nz = Math.floor((b.maxZ - b.minZ) / step) + 1;
  const blocked = new Uint8Array(nx * nz);
  const game = new QiaoAdventure(world), clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const point = index => ({ x: b.minX + (index % nx) * step, z: b.minZ + Math.floor(index / nx) * step });
  const index = p => clamp(Math.round((p.z - b.minZ) / step), 0, nz - 1) * nx + clamp(Math.round((p.x - b.minX) / step), 0, nx - 1);
  const highFloor = Math.max(.05, ...(world.surfaces || []).map(s => Math.max(s.y0, s.y1)));
  world.colliders.forEach(c => {
    if (finite(c.minY, 0) >= highFloor + 1.65 || finite(c.maxY, 4) <= .19) return;
    const x0 = clamp(Math.ceil((c.minX - radius - b.minX) / step), 0, nx - 1), x1 = clamp(Math.floor((c.maxX + radius - b.minX) / step), 0, nx - 1);
    const z0 = clamp(Math.ceil((c.minZ - radius - b.minZ) / step), 0, nz - 1), z1 = clamp(Math.floor((c.maxZ + radius - b.minZ) / step), 0, nz - 1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = z * nx + x, p = point(i), y = game.floorAt(p.x, p.z);
      if (finite(c.minY, 0) < y + 1.65 && finite(c.maxY, 4) > y + .14 && (!c.leaf || circleHits(p.x,p.z,radius,c))) blocked[i] = 1;
    }
  });
  const nav = { nx, nz, blocked, point, index, game };
  navigationCache.set(world, nav);
  return nav;
}

// Called only for the explicit third hint level. The route follows walkable
// floor cells through real door openings; it does not teleport or cross walls.
function findStoryRoute(world, player, site) {
  if (!world || !player || !site) return [];
  const nav = navigationGrid(world), { nx, nz, blocked, point, index, game } = nav;
  function closestOpen(p) {
    const center = index(p), cx = center % nx, cz = Math.floor(center / nx);
    if (!blocked[center]) return center;
    let best = -1, distance = Infinity;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, z = cz + dz;
      if (x < 0 || x >= nx || z < 0 || z >= nz) continue;
      const i = z * nx + x, q = point(i), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (!blocked[i] && d < distance && !world.colliders.some(c => segmentHits([p.x, finite(p.y, .05) + .7, p.z], [q.x, game.floorAt(q.x, q.z) + .7, q.z], c))) { best = i; distance = d; }
    }
    return best;
  }
  const start = closestOpen(player), end = closestOpen(site);
  if (start < 0 || end < 0) return [];
  const previous = new Int32Array(nx * nz), queue = new Int32Array(nx * nz);
  previous.fill(-2); previous[start] = -1;
  let head = 0, tail = 0; queue[tail++] = start;
  while (head < tail && previous[end] === -2) {
    const i = queue[head++], x = i % nx, z = Math.floor(i / nx);
    const neighbours = [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, z > 0 ? i - nx : -1, z < nz - 1 ? i + nx : -1];
    neighbours.forEach(j => { if (j >= 0 && !blocked[j] && previous[j] === -2) { previous[j] = i; queue[tail++] = j; } });
  }
  if (previous[end] === -2) return [];
  const path = [];
  for (let i = end; i >= 0; i = previous[i]) path.push(point(i));
  path.reverse();
  const route = [{ x: player.x, y: finite(player.y, .05), z: player.z }];
  for (let i = 0; i < path.length; i++) {
    const before = path[i - 1], current = path[i], after = path[i + 1];
    if (!before || !after || (current.x - before.x) * (after.z - current.z) !== (current.z - before.z) * (after.x - current.x)) route.push({ ...current, y: game.floorAt(current.x, current.z) });
  }
  route.push({ x: site.x, y: site.y, z: site.z });
  return route;
}

module.exports = { createStorySites, canInteract, nearestStorySite, findStoryRoute };
