'use strict';

// Rendering-copy contact shading, baked once before GPU upload. It neither adds
// geometry nor edits the authored world. The atlas kind has already been chosen,
// so a darkened stone never changes into another material. This is a restrained
// local depth cue, not simulated global illumination or a replacement for sun shadows.
const CELL=1.5,RADIUS=.46,MAX_CELLS=131072,MAX_CANDIDATES=24,MAX_CHECKS=4000000;
const SOLID=new Set(['wall','furniture','garden-bank','garden-column','garden-table',
  'garden-rock','garden-partition','garden-bench','garden-door-jamb','garden-furniture']);

function buildGrid(colliders){
 const boxes=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const c of colliders||[]){
  if(boxes.length>=4096)return null;
  if(!c||!SOLID.has(c.kind))continue;
  const a=[c.minX,c.minY,c.minZ],b=[c.maxX,c.maxY,c.maxZ];
  if(!a.concat(b).every(Number.isFinite)||a.some((v,i)=>b[i]<=v||Math.abs(v)>1024||Math.abs(b[i])>1024))continue;
  boxes.push({a,b});for(let i=0;i<3;i++){min[i]=Math.min(min[i],Math.floor((a[i]-RADIUS)/CELL));max[i]=Math.max(max[i],Math.floor((b[i]+RADIUS)/CELL));}
 }
 if(!boxes.length)return null;
 const nx=max[0]-min[0]+1,ny=max[1]-min[1]+1,nz=max[2]-min[2]+1,total=nx*ny*nz;
 if(total>MAX_CELLS)return null;
 const cells=new Array(total);let references=0,maxCandidates=0;
 for(const box of boxes){
  const a=box.a.map((v,i)=>Math.floor((v-RADIUS)/CELL)-min[i]);
  const b=box.b.map((v,i)=>Math.floor((v+RADIUS)/CELL)-min[i]);
  for(let z=a[2];z<=b[2];z++)for(let y=a[1];y<=b[1];y++)for(let x=a[0];x<=b[0];x++){
   const index=x+nx*(y+ny*z),list=cells[index]||(cells[index]=[]);
   // Bound pathological imported/crowded inputs, too. A missing weak contact
   // contribution is preferable to a loading stall or deleting any geometry.
   if(list.length<MAX_CANDIDATES){
    if(references>=MAX_CELLS)return null;
    list.push(box);references++;maxCandidates=Math.max(maxCandidates,list.length);
   }
  }
 }
 return {cells,min,nx,ny,nz,boxes:boxes.length,references,maxCandidates};
}

function applySurfaceDepth(mesh,colliders){
 if(mesh&&mesh.surfaceDepth)return mesh.surfaceDepth;
 const started=Date.now(),v=mesh&&mesh.vertices,kinds=mesh&&mesh.materialKinds,wind=mesh&&mesh.windWeights;
 const stats={version:'local-contact-20261019',vertices:0,shaded:0,minFactor:1,candidateChecks:0,maxCandidates:0,elapsedMs:0};
 if(!v||v.length%9||!kinds||kinds.length!==v.length/9)return stats;
 const grid=buildGrid(colliders);stats.vertices=kinds.length;
 if(grid){
  stats.maxCandidates=grid.maxCandidates;stats.solidBoxes=grid.boxes;
  const min=grid.min,nx=grid.nx,ny=grid.ny,nz=grid.nz;
  // Estimate the whole bake before changing colors. If an imported scene is
  // abnormally dense, distribute a bounded budget across every occupied cell;
  // never stop midway and leave one half of the courtyard differently shaded.
  const counts=new Uint32Array(grid.cells.length);let estimated=0;
  for(let vertex=0,i=0;vertex<kinds.length;vertex++,i+=9){
   if(kinds[vertex]===1||kinds[vertex]===4||kinds[vertex]>=10||(wind&&wind[vertex]))continue;
   const gx=Math.floor(v[i]/CELL)-min[0],gy=Math.floor(v[i+1]/CELL)-min[1],gz=Math.floor(v[i+2]/CELL)-min[2];
   if(gx<0||gx>=nx||gy<0||gy>=ny||gz<0||gz>=nz)continue;
   const index=gx+nx*(gy+ny*gz),list=grid.cells[index];
   if(list){counts[index]++;estimated+=list.length;}
  }
  stats.estimatedChecks=estimated;stats.candidateBudget=MAX_CHECKS;
  if(estimated>MAX_CHECKS){
   const ratio=MAX_CHECKS/estimated;stats.budgetLimited=true;
   for(let i=0;i<grid.cells.length;i++)if(counts[i])grid.cells[i].length=Math.floor(grid.cells[i].length*ratio);
  }
  for(let vertex=0,i=0;vertex<kinds.length;vertex++,i+=9){
   const kind=kinds[vertex];
   // Preserve animated leaves, water, lamps and floating story marks verbatim.
   if(kind===1||kind===4||kind>=10||(wind&&wind[vertex]))continue;
   const x=v[i],y=v[i+1],z=v[i+2],normalY=v[i+4];
   if(!Number.isFinite(x+y+z+normalY+v[i+6]+v[i+7]+v[i+8]))continue;
   const gx=Math.floor(x/CELL)-min[0],gy=Math.floor(y/CELL)-min[1],gz=Math.floor(z/CELL)-min[2];
   if(gx<0||gx>=nx||gy<0||gy>=ny||gz<0||gz>=nz)continue;
   const list=grid.cells[gx+nx*(gy+ny*gz)];if(!list)continue;
   let contact=0;
   for(let c=0;c<list.length;c++){
    const a=list[c].a,b=list[c].b;stats.candidateChecks++;
    // The surface's own solid box is not an occluder. In particular this keeps
    // large room walls, shelves and doors from receiving a uniform dark wash.
    if(x>=a[0]-.014&&x<=b[0]+.014&&y>=a[1]-.014&&y<=b[1]+.014&&z>=a[2]-.014&&z<=b[2]+.014)continue;
    const dx=Math.max(a[0]-x,0,x-b[0]),dy=Math.max(a[1]-y,0,y-b[1]),dz=Math.max(a[2]-z,0,z-b[2]);
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2>=RADIUS*RADIUS)continue;
    const falloff=1-d2/(RADIUS*RADIUS);
    contact=Math.max(contact,.125*falloff*falloff);
   }
   // Small floor-contact and soffit gradients expose existing component depth.
   // They never exceed the local contribution budget and never crush interiors.
   const root=y>=-.02&&y<.38?.045*(1-Math.max(y,0)/.38)*(1-Math.abs(normalY)):0;
   const soffit=normalY<-.65?.035*(-normalY):0;
   const shade=Math.min(.18,contact+Math.max(0,root)+soffit);
   if(shade<.002)continue;
   const factor=1-shade;
   v[i+6]*=factor;v[i+7]*=factor;v[i+8]*=factor;
   stats.shaded++;stats.minFactor=Math.min(stats.minFactor,factor);
  }
 }
 stats.elapsedMs=Date.now()-started;mesh.surfaceDepth=stats;return stats;
}

module.exports={applySurfaceDepth};
