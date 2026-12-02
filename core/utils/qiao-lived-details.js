'use strict';

// Photo-informed details, emitted into the caller's existing vertex batch.
// Dimensions follow the playable model and do not represent surveyed dimensions.
const COLORS = {
  wood: [.27, .115, .073],
  woodEdge: [.37, .19, .115],
  woodPanel: [.30, .13, .08],
  stone: [.57, .57, .53],
  stoneLight: [.66, .65, .60],
  stoneShade: [.38, .405, .39],
  tile: [.40, .435, .425],
  tileShade: [.28, .32, .315],
  drain: [.23, .265, .255]
};

function face(api, points, color, inside) {
  if (inside) api.quad(points[3], points[2], points[1], points[0], color);
  else api.quad(points[0], points[1], points[2], points[3], color);
}

// Relief strips lie above the retained glass and outside its thick wood frame.
// A single front quad is sufficient at this scale and avoids four hidden faces.
function strip(api, ax, ay, bx, by, z, thickness, color, inside) {
  const length = Math.hypot(bx - ax, by - ay);
  if (length < .00001) return;
  const px = -(by - ay) * thickness / (2 * length);
  const py = (bx - ax) * thickness / (2 * length);
  face(api, [
    [ax - px, ay - py, z], [bx - px, by - py, z],
    [bx + px, by + py, z], [ax + px, ay + py, z]
  ], color, inside);
}

function buildWindowDetail(api, options) {
  const x = options.x, y = options.y, z = options.z;
  const width = options.width, height = options.height;
  const inside = !!options.inside;
  if (!(width > .1 && height > .1)) return {triangles: 0};
  const outward = inside ? -1 : 1;
  const reliefZ = z + outward * .072;
  const left = x - width / 2 + .045, right = x + width / 2 - .045;
  const lower = y + height * .28;
  const upper = y + height - .045;
  const diamondY = lower + (upper - lower) * .53;
  const diamondWidth = (right - left) * .35;
  const diamondHeight = (upper - lower) * .43;

  // The solid lower leaf is a repeated feature in the official courtyard photo.
  face(api, [
    [left, y + .035, reliefZ - outward * .012],
    [right, y + .035, reliefZ - outward * .012],
    [right, lower, reliefZ - outward * .012],
    [left, lower, reliefZ - outward * .012]
  ], COLORS.woodPanel, inside);
  strip(api, left, lower, right, lower, reliefZ, .045, COLORS.woodEdge, inside);
  strip(api, left, y + .065, right, y + .065, reliefZ, .025, COLORS.woodEdge, inside);
  strip(api, left, lower + (upper - lower) * .20, right, lower + (upper - lower) * .20, reliefZ, .024, COLORS.wood, inside);
  for (const side of [-1, 1]) {
    const barX = x + side * (right - left) * .30;
    strip(api, barX, lower, barX, upper, reliefZ, .027, COLORS.wood, inside);
  }
  const diamond = [
    [x - diamondWidth, diamondY], [x, diamondY + diamondHeight],
    [x + diamondWidth, diamondY], [x, diamondY - diamondHeight]
  ];
  for (let index = 0; index < diamond.length; index++) {
    const a = diamond[index], b = diamond[(index + 1) % diamond.length];
    strip(api, a[0], a[1], b[0], b[1], reliefZ + outward * .002, .032, COLORS.woodEdge, inside);
  }
  return {triangles: 20, sourceIds: ['zaizhong-courtyard', 'wood-geometric-carving']};
}

// Paired lattice leaves. All strips lie on the face of the sash; the retained
// pane behind them continues to participate in its room's lighting circuit.
function pairedWindow(api,{x,y,z,width,height,inside,pattern}){
 const sign=inside?-1:1,plane=z+sign*.064,ink=COLORS.wood,edge=COLORS.woodEdge;
 const line=(ax,ay,bx,by,w=.026,c=ink)=>strip(api,ax,ay,bx,by,plane,w,c,inside);
 const left=x-width/2+.028,right=x+width/2-.028,base=y+.045,top=y+height-.035;
 const apron=base+height*.225,span=(right-left)/2;
 for(let i=0;i<2;i++){
  const a=left+i*span+.022,b=left+(i+1)*span-.022,mid=(a+b)/2;
  face(api,[[a,base,plane-sign*.012],[b,base,plane-sign*.012],[b,apron,plane-sign*.012],[a,apron,plane-sign*.012]],COLORS.woodPanel,inside);
  const border=(l,bottom,r,upper,t)=>{
   line(l,bottom,r,bottom,t);line(l,upper,r,upper,t);
   line(l,bottom,l,upper,t);line(r,bottom,r,upper,t);
  };
  border(a,base,b,top,.044);
  border(a+.085,base+.056,b-.085,apron-.05,.018);
  line(a,apron,b,apron,.046,edge);
  const low=apron+.07,high=top-.075,band=(high-low)*.17;
  for(const rail of [low,low+band,high-band,high])line(a,rail,b,rail,.025);
  for(let j=1;j<4;j++){
   const px=a+(b-a)*j/4;
   line(px,low,px,low+band,.021);line(px,high-band,px,high,.021);
  }
  const lo=low+band,hi=high-band,rx=span*.33,chamfer=Math.min(rx*.39,(hi-lo)*.20);
  if(pattern==='straight'){
   for(const mx of [mid-rx*.55,mid+rx*.55])line(mx,lo,mx,hi,.028);
   line(a,(lo+hi)/2,b,(lo+hi)/2,.027);
  }else{
   const loop=[[mid-rx+chamfer,lo],[mid+rx-chamfer,lo],[mid+rx,lo+chamfer],[mid+rx,hi-chamfer],
    [mid+rx-chamfer,hi],[mid-rx+chamfer,hi],[mid-rx,hi-chamfer],[mid-rx,lo+chamfer]];
   // The two full rails already form the horizontal octagon edges.
   for(const j of [1,2,3,5,6,7])line(...loop[j],...loop[(j+1)%8],.026,edge);
   line(a,(lo+hi)/2,mid-rx,(lo+hi)/2,.025);line(mid+rx,(lo+hi)/2,b,(lo+hi)/2,.025);
  }
 }
}

function tileEnd(api, x, y, z, radius) {
  const segments = 6;
  for (let index = 0; index < segments; index++) {
    const a = index * Math.PI * 2 / segments;
    const b = (index + 1) * Math.PI * 2 / segments;
    api.tri(
      [x, y, z],
      [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z],
      [x + Math.cos(b) * radius, y + Math.sin(b) * radius, z],
      index < 3 ? COLORS.tile : COLORS.tileShade
    );
  }
}

function buildRoomDetail(api, options) {
  if (!options || !/-main$/.test(options.id || '')) return {triangles: 0};
  const width = options.w, front = options.front;
  const height = options.height, opening = options.opening;
  if (!(width > 2 && height > 1 && opening > .5)) return {triangles: 0};
  let triangles = 0;

  // Stone feet surround the existing jambs and leave the whole opening clear.
  for (const side of [-1, 1]) {
    const x = side * (opening / 2 + .15);
    api.box(x, .05, front + .035, .25, .23, .28, COLORS.stone);
    api.box(x, .28, front + .035, .20, .045, .24, COLORS.stoneLight);
    triangles += 24;
  }

  // The lintel carries narrow masonry mouldings and a restrained repeat fret.
  // Nothing in the band extends below the existing doorway lintel.
  const bandWidth = Math.min(width - .5, opening + 1.36);
  const bandY = Math.max(2.50, height - .48);
  const bandZ = front + .118;
  strip(api, -bandWidth / 2, bandY, bandWidth / 2, bandY, bandZ, .045, COLORS.stoneShade, false);
  strip(api, -bandWidth / 2, bandY + .15, bandWidth / 2, bandY + .15, bandZ + .012, .040, COLORS.stoneLight, false);
  triangles += 4;
  const motifs = 5, cell = bandWidth / motifs;
  for (let index = 0; index < motifs; index++) {
    const left = -bandWidth / 2 + (index + .18) * cell;
    const right = left + cell * .62;
    strip(api, left, bandY + .035, left, bandY + .108, bandZ + .02, .016, COLORS.stone, false);
    strip(api, left, bandY + .108, right, bandY + .108, bandZ + .02, .016, COLORS.stone, false);
    strip(api, right, bandY + .108, right, bandY + .055, bandZ + .02, .016, COLORS.stone, false);
    triangles += 6;
  }

  // Circular tile ends and exposed square rafter caps are visible from below.
  // They reuse the existing pitch, so no new roof envelope obscures interiors.
  const tileCount = Math.max(6, Math.floor((width + .32) / .34));
  const span = width + .32;
  for (let index = 0; index <= tileCount; index++) {
    const x = -span / 2 + index * span / tileCount;
    tileEnd(api, x, height + .012, front + .279, .062);
    triangles += 6;
    if (index % 2 === 0) {
      face(api, [
        [x - .045, height - .235, front + .247],
        [x + .045, height - .235, front + .247],
        [x + .045, height - .145, front + .247],
        [x - .045, height - .145, front + .247]
      ], COLORS.stoneShade, false);
      triangles += 2;
    }
  }

  // A flush dark gutter follows the wall foot. Its doorway gap stays open.
  const gap = opening / 2 + .34;
  const edge = width / 2 - .14;
  if (edge > gap) for (const side of [-1, 1]) {
    const a = side < 0 ? -edge : gap;
    const b = side < 0 ? -gap : edge;
    api.quad([a, .054, front + .33], [a, .054, front + .43], [b, .054, front + .43], [b, .054, front + .33], COLORS.drain);
    api.quad([a, .055, front + .43], [a, .055, front + .46], [b, .055, front + .46], [b, .055, front + .43], COLORS.stoneLight);
    triangles += 4;
  }
  return {
    triangles,
    sourceIds: ['baoyuan-plinth', 'roof-edge', 'brick-floral-band', 'zaizhong-courtyard']
  };
}

module.exports = {buildWindowDetail, buildRoomDetail, pairedWindow};
