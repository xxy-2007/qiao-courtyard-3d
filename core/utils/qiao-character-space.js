'use strict';
// Positions are feet in world metres. Bobbing is only a render offset.
const BODY_RADIUS = .36, BODY_HEIGHT = 1.68;
function touches(body, x, z, y, radius, from) {
  if (!body || body.visible === false || y >= body.y + BODY_HEIGHT || body.y >= y + BODY_HEIGHT) return false;
  let dx = x - body.x, dz = z - body.z;
  if (from) {
    const vx = x - from.x, vz = z - from.z, length2 = vx * vx + vz * vz;
    if (length2 > 0) {
      const t = Math.max(0, Math.min(1, (dx * vx + dz * vz) / length2));
      dx -= t * vx; dz -= t * vz;
    }
  }
  return dx * dx + dz * dz < radius * radius - 1e-8;
}
function blocker(bodies, x, z, y, radius, except, from) {
  for (const body of bodies) {
    if (body !== except && touches(body, x, z, y, radius + BODY_RADIUS, from)) return body;
  }
  return null;
}
// A phase change or old save may put a body exactly on an occupied spot.
// Only use offsets joined to the authored position by clear architecture.
function freeNeighbour(game, origin, accepts, radius=game.radius) {
  for (const distance of [.8, 1.2, 1.65, 2.2]) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8, dx = distance * Math.cos(angle), dz = distance * Math.sin(angle);
      const x = origin.x + dx, z = origin.z + dz;
      if (!accepts(x, z, origin.y)) continue;
      const steps = Math.ceil(distance / .12);
      let clear = true;
      for (let j = 1; j <= steps; j++) {
        if (!game.canStandOnMap(origin.x + dx*j/steps, origin.z + dz*j/steps, origin.y, radius)) {clear = false; break;}
      }
      if (clear) return {x, z, y:origin.y};
    }
  }
  return null;
}
// Three short walking segments skirt one body, then rejoin the original line.
function bypass(origin, goal, obstacle, clearance, clearSegment) {
  const dx=goal.x-origin.x, dz=goal.z-origin.z, length=Math.hypot(dx,dz);
  if(length<.05)return null;
  const ux=dx/length, uz=dz/length, vx=-uz, vz=ux;
  const ox=obstacle.x-origin.x, oz=obstacle.z-origin.z;
  const ahead=ox*ux+oz*uz, side=ox*vx+oz*vz;
  if(ahead<-.05 || ahead>length+clearance || Math.abs(side)>clearance)return null;
  const advance=Math.min(length,Math.max(0,ahead)+clearance+.25);
  const end={x:origin.x+ux*advance,y:origin.y,z:origin.z+uz*advance};
  const first=side>=0?-1:1;
  for(const sign of [first,-first]){
    const offset=side+sign*(clearance+.18);
    const a={x:origin.x+vx*offset,y:origin.y,z:origin.z+vz*offset};
    const b={x:end.x+vx*offset,y:origin.y,z:end.z+vz*offset};
    if(clearSegment(origin,a)&&clearSegment(a,b)&&clearSegment(b,end))return [a,b,end];
  }
  return null;
}
module.exports = {BODY_RADIUS, touches, blocker, freeNeighbour, bypass};
