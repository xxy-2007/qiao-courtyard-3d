'use strict';
const {blockedSill,nearbySill,beginCrossing,advanceCrossing}=require('./qiao-threshold-step');
const {blocker,freeNeighbour}=require('./qiao-character-space');
const INTERACTION_DISTANCE = 3.2;

// Fictional exploration rules. The room plan and treasure locations are game design.
const TREASURES = [
  { id: 'mirror', name: '犀牛望月镜', shortName: '望月镜', mark: '镜',
    clue: '留意德兴堂的会客空间。圆月、祥云与回望的犀牛，组成了这件木雕圆镜。',
    knowledge: '这件镜架由圆镜、祥云和回望的犀牛组成，圆镜象征月亮。观察下方伏卧的犀牛，再看镜框与祥云如何把三个部分连在一起。',
    question: '镜架最下方雕刻的动物是什么？', answers: ['犀牛', '麒麟', '狮子'], correct: 0 },
  { id: 'ball', name: '万人球', shortName: '万人球', mark: '球',
    clue: '到宁守堂的厅堂抬头寻找。红色垂穗之间，藏着一枚银亮的球体。',
    knowledge: '照片中的万人球悬挂在顶盘下方，中央是镜面球体，周围有多圈红色垂穗。它让周围景物以缩小的影像出现在球面上。',
    question: '万人球最容易辨认的主体是什么？', answers: ['木雕屏风', '银亮的镜面球体', '青铜方鼎'], correct: 1 },
  { id: 'lantern', name: '九龙灯', shortName: '九龙灯', mark: '灯',
    clue: '穿过园林去保元堂的书斋。上下伸展的龙臂、中央灯身与绿色垂穗值得细看。',
    knowledge: '九龙灯以盘曲的龙形构件围绕中央灯身。景区资料介绍，上层四龙、下层四龙，底部还有一龙；灯身的镜面与玻璃让烛光产生层次。',
    question: '“九龙”中的龙形构件如何分布？', answers: ['全在最上层', '只有左右两侧', '上四、下四、底部一条'], correct: 2 }
];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
function boundsOf(c) { return c.bounds || c; }
// The packaged architecture owns an immutable prefix. Doors, desks and
// investigation barriers are appended afterwards and remain live every frame.
const bakedGrids=new WeakMap(),cellSize=4,gridPadding=.5;
function indexBakedArchitecture(world){
  if(bakedGrids.has(world))return;
  const b=world.walkBounds,source=world.colliders;
  const cols=Math.ceil((b.maxX-b.minX)/cellSize)+1,rows=Math.ceil((b.maxZ-b.minZ)/cellSize)+1;
  const cells=Array.from({length:cols*rows},()=>[]);
  const col=x=>clamp(Math.floor((x-b.minX)/cellSize),0,cols-1);
  const row=z=>clamp(Math.floor((z-b.minZ)/cellSize),0,rows-1);
  for(const c of source){
    const r=boundsOf(c),x1=col(r.maxX+gridPadding),z1=row(r.maxZ+gridPadding);
    for(let z=row(r.minZ-gridPadding);z<=z1;z++)for(let x=col(r.minX-gridPadding);x<=x1;x++)cells[z*cols+x].push(c);
  }
  bakedGrids.set(world,{source,count:source.length,at:(x,z)=>cells[row(z)*cols+col(x)]});
}
function inRect(x, z, b, margin) {
  return x >= b.minX + margin && x <= b.maxX - margin && z >= b.minZ + margin && z <= b.maxZ - margin;
}
function circleHits(x, z, radius, box) {
  if (box.leaf) {
    const s=box.leaf, dx=x-s.x,dz=z-s.z,t=clamp(dx*s.ux+dz*s.uz,0,s.length);
    return (dx-t*s.ux)**2+(dz-t*s.uz)**2 < (radius+s.halfThickness)**2-1e-8;
  }
  const b = boundsOf(box);
  const dx = x - clamp(x, b.minX, b.maxX), dz = z - clamp(z, b.minZ, b.maxZ);
  return dx * dx + dz * dz < radius * radius - 1e-8;
}
function segmentHits(a, b, collider) {
  const c = boundsOf(collider);
  const mins = [c.minX, finite(collider.minY, 0), c.minZ];
  const maxs = [c.maxX, finite(collider.maxY, 4), c.maxZ];
  let low = .015, high = .985;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-8) { if (a[i] < mins[i] || a[i] > maxs[i]) return false; }
    else {
      let t0 = (mins[i] - a[i]) / d, t1 = (maxs[i] - a[i]) / d;
      if (t0 > t1) [t0, t1] = [t1, t0];
      low = Math.max(low, t0); high = Math.min(high, t1);
      if (low > high) return false;
    }
  }
  return true;
}

class QiaoAdventure {
  constructor(world, saved) {
    this.world = world;
    this.radius = world.walkerRadius || .20;
    this.eyeHeight = 1.55;
    this.move = { x: 0, forward: 0 };
    this.walking = false;
    this.suspended = false;
    this.slow = false;
    this.collected = new Set(); this.visited = new Set(); this.learned = new Set();
    this.elapsed = 0; this.steps = 0; this.completed = false;
    this.player = { x: world.spawn.x, y: finite(world.spawn.y, .05), z: world.spawn.z,
      yaw: finite(world.spawn.yaw, -Math.PI / 2), pitch: 0 };
    this.restore(saved);
    this.updateLocation();
  }
  floorAt(x, z) {
    let floor = .05;
    (this.world.surfaces || []).forEach(s => {
      if (!inRect(x, z, s, 0)) return;
      const axis = s.axis === 'x' ? 'X' : 'Z';
      const q = axis === 'X' ? x : z;
      const t = clamp((q - s['min' + axis]) / (s['max' + axis] - s['min' + axis]), 0, 1);
      floor = Math.max(floor, s.y0 + (s.y1 - s.y0) * t);
    });
    return floor;
  }
  bodyAt(x,z,y,from) {
    return this.characterBodies && blocker(this.characterBodies,x,z,y,this.radius,null,from);
  }
  settlePlayer() {
    const p=this.player;
    if (!this.bodyAt(p.x,p.z,p.y)) return;
    const clear=freeNeighbour(this,p,(x,z,y)=>!this.bodyAt(x,z,y));
    if(clear){Object.assign(p,clear);this.updateLocation();}
  }
  canStand(x, z, y, from) {
    const floor=Number.isFinite(y)?y:this.floorAt(x,z);
    return !this.bodyAt(x,z,floor,from) && this.canStandOnMap(x,z,floor);
  }
  canStandOnMap(x, z, y, radius=this.radius) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (!inRect(x, z, this.world.walkBounds, radius)) return false;
    const floor = Number.isFinite(y) ? y : this.floorAt(x, z);
    const minX = x - radius, maxX = x + radius;
    const minZ = z - radius, maxZ = z + radius;
    const all=this.world.colliders,index=bakedGrids.get(this.world);
    const local=index&&index.source===all&&all.length>=index.count&&radius<=gridPadding?index.at(x,z):null;
    const fixed=local?local.length:0,total=local?fixed+all.length-index.count:all.length;
    for(let i=0;i<total;i++){
      const collider=local?(i<fixed?local[i]:all[index.count+i-fixed]):all[i];
      const bounds = boundsOf(collider);
      // Distant buildings cannot touch the player's circle. Keep the exact
      // circle test for nearby walls, furniture and live door colliders.
      if (bounds.minX >= maxX || bounds.maxX <= minX ||
          bounds.minZ >= maxZ || bounds.maxZ <= minZ) continue;
      if (finite(collider.maxY, 4) > floor + .14 &&
          finite(collider.minY, 0) < floor + (this.world.walkerHeight || this.eyeHeight + .10) &&
          circleHits(x, z, radius, collider)) return false;
    }
    return true;
  }
  restore(saved) {
    if (!saved || saved.version !== 1 || saved.worldVersion !== this.world.version) return;
    const ids = new Set(TREASURES.map(t => t.id)), rooms = new Set(this.world.rooms.map(r => r.id));
    (Array.isArray(saved.collected) ? saved.collected : []).forEach(id => { if (ids.has(id)) this.collected.add(id); });
    (Array.isArray(saved.learned) ? saved.learned : []).forEach(id => { if (ids.has(id)) this.learned.add(id); });
    (Array.isArray(saved.visited) ? saved.visited : []).forEach(id => { if (rooms.has(id)) this.visited.add(id); });
    this.elapsed = clamp(finite(saved.elapsed, 0), 0, 864000);
    this.steps = Math.max(0, finite(saved.steps, 0));
    this.completed = !!saved.completed && this.collected.size === 3;
    const p = saved.player;
    if (p && this.canStand(p.x, p.z, this.floorAt(p.x, p.z))) {
      this.player = { x: p.x, z: p.z, y: this.floorAt(p.x, p.z),
        yaw: finite(p.yaw, this.player.yaw) % (2 * Math.PI), pitch: clamp(finite(p.pitch, 0), -1.05, 1.05) };
    }
  }
  snapshot() {
    return { version: 1, worldVersion: this.world.version, player: { ...this.player }, elapsed: this.elapsed,
      steps: this.steps, collected: [...this.collected], visited: [...this.visited], learned: [...this.learned], completed: this.completed };
  }
  start() { this.walking = true; this.suspended = false; this.stop(); }
  stop() { this.move.x = 0; this.move.forward = 0; }
  setMove(x, forward) {
    const length = Math.max(1, Math.hypot(x, forward));
    this.move = { x: finite(x / length, 0), forward: finite(forward / length, 0) };
  }
  look(dx, dy) {
    this.player.yaw = (this.player.yaw + finite(dx, 0) * .006) % (Math.PI * 2);
    this.player.pitch = clamp(this.player.pitch - finite(dy, 0) * .005, -1.05, 1.05);
  }
  nearbyThreshold(){return nearbySill(this);}
  crossThreshold(id){return beginCrossing(this,id);}
  groundSavePosition(){
    const c=this.thresholdCrossing;
    return c?{...this.player,x:c.x,z:c.z,y:c.t.y}:this.player;
  }
  moveBy(dx, dz) {
    if(this.thresholdCrossing)return;
    this.blockedThreshold=null;
    // Substeps prevent fast inputs or long frames from tunnelling through thin walls.
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .09));
    for (let i = 0; i < count; i++) {
      const p = this.player;
      const oldX=p.x,oldZ=p.z;
      const nx = oldX + dx / count, nz = oldZ + dz / count;
      if(dx && this.canStand(nx,p.z,this.floorAt(nx,p.z),p)){
        const sill=blockedSill(this,nx,p.z);if(sill)this.blockedThreshold=sill;else p.x=nx;
      }
      if(dz && this.canStand(p.x,nz,this.floorAt(p.x,nz),p)){
        const sill=blockedSill(this,p.x,nz);if(sill)this.blockedThreshold=sill;else p.z=nz;
      }
      p.y = this.floorAt(p.x, p.z);
    }
  }
  tick(dt) {
    if (!this.walking || this.suspended) return false;
    dt = clamp(finite(dt, 0), 0, .06);
    if (!this.completed) this.elapsed += dt;
    const oldX = this.player.x, oldZ = this.player.z;
    const speed = this.slow ? 1.5 : 3.7, yaw = this.player.yaw;
    const dx = (Math.sin(yaw) * this.move.forward + Math.cos(yaw) * this.move.x) * speed * dt;
    const dz = (-Math.cos(yaw) * this.move.forward + Math.sin(yaw) * this.move.x) * speed * dt;
    if(this.thresholdCrossing)advanceCrossing(this,dt);
    else if (dx || dz) this.moveBy(dx, dz);
    this.steps += Math.hypot(this.player.x - oldX, this.player.z - oldZ);
    this.updateLocation();
    if (this.collected.size === 3 && this.atExit()) this.completed = true;
    return oldX !== this.player.x || oldZ !== this.player.z;
  }
  updateLocation() {
    const p = this.player;
    this.room = this.world.rooms.find(r => Math.abs(finite(r.floorY, .05) - p.y) < .5 && inRect(p.x, p.z, r.bounds, .02)) || null;
    if (this.room && this.walking) this.visited.add(this.room.id);
  }
  atExit() { return Math.hypot(this.player.x - this.world.exit.x, this.player.z - this.world.exit.z) < (this.world.exit.radius || 2.0); }
  visible(spot) {
    const eye = [this.player.x, this.player.y + this.eyeHeight, this.player.z];
    const center = [spot.x, spot.y + (spot.id === 'ball' ? .40 : .90), spot.z];
    return !this.world.colliders.some(c => segmentHits(eye, center, c));
  }
  nearbyTreasure(requireFacing) {
    const p = this.player;
    let best = null, distance = Infinity;
    this.world.treasureSpots.forEach(spot => {
      if (this.collected.has(spot.id)) return;
      const d = Math.hypot(spot.x - p.x, spot.z - p.z);
      if (d > INTERACTION_DISTANCE || d >= distance || !this.visible(spot)) return;
      const dot = (Math.sin(p.yaw) * (spot.x - p.x) - Math.cos(p.yaw) * (spot.z - p.z)) / Math.max(.01, d);
      if (requireFacing && d > .4 && dot < .40) return;
      best = spot; distance = d;
    });
    return best;
  }
  collect(id) {
    const status = this.treasureStatus(id);
    if (status.id !== id || (status.reason !== 'ready' && status.reason !== 'turn')) return false;
    this.collected.add(id); this.learned.add(id); return true;
  }
  treasureStatus(id) {
    const p = this.player;
    const spot = id ? this.world.treasureSpots.find(s => s.id === id) : this.world.treasureSpots
      .filter(s => !this.collected.has(s.id) && Math.hypot(s.x - p.x, s.z - p.z) <= 6)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!spot) return { id: '', distance: null, reason: 'none' };
    const d = Math.hypot(spot.x - p.x, spot.z - p.z), status = { id: spot.id, distance: Math.round(d * 10) / 10 };
    if (this.collected.has(spot.id)) return { ...status, reason: 'collected' };
    if (d > 6) return { ...status, reason: 'approach' };
    if (!this.visible(spot)) return { ...status, reason: 'blocked' };
    if (d > INTERACTION_DISTANCE) return { ...status, reason: 'approach' };
    const dot = (Math.sin(p.yaw) * (spot.x - p.x) - Math.cos(p.yaw) * (spot.z - p.z)) / Math.max(.01, d);
    return { ...status, reason: d > .4 && dot < .40 ? 'turn' : 'ready' };
  }
  state() {
    const nearby = this.nearbyTreasure(true);
    const interaction = this.treasureStatus(nearby && nearby.id);
    const room = this.room;
    return { collected: [...this.collected], visited: [...this.visited], visitedCount: this.visited.size,
      totalRooms: this.world.rooms.length, elapsed: Math.floor(this.elapsed), completed: this.completed,
      returning: this.collected.size === 3 && !this.completed, candidate: nearby ? nearby.id : '', interaction,
      roomId: room ? room.id : '', location: room ? room.name : '院落与甬道',
      roomDescription: room ? room.description : '辨认院门、屋顶坡向与长巷，沿开放通道进入房间。',
      x: this.player.x, z: this.player.z, yaw: this.player.yaw, slow: this.slow };
  }
}
module.exports = { QiaoAdventure, TREASURES, circleHits, segmentHits, INTERACTION_DISTANCE, indexBakedArchitecture };
