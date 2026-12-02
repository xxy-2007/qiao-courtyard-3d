'use strict';
const {classifySurfaceTriangle}=require('../../utils/qiao-render-chunks');
const EPS=1e-9;
const xyz=v=>v&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Number.isFinite(v[2]);
const pointObject=v=>({x:v[0],y:v[1],z:v[2]});
function normalize(v){const n=Math.hypot(v[0],v[1],v[2]);return n>EPS?v.map(q=>q/n):null;}
function inverseMatrix(m){
 if(!m||m.length!==16||!Array.from(m).every(Number.isFinite))return null;
 const rows=Array.from({length:4},(_,r)=>Array.from({length:8},(_,c)=>c<4?m[c*4+r]:(c-4===r?1:0)));
 for(let column=0;column<4;column++){
  let pivot=column;for(let r=column+1;r<4;r++)if(Math.abs(rows[r][column])>Math.abs(rows[pivot][column]))pivot=r;
  if(Math.abs(rows[pivot][column])<1e-14)return null;
  [rows[pivot],rows[column]]=[rows[column],rows[pivot]];
  const factor=rows[column][column];for(let c=0;c<8;c++)rows[column][c]/=factor;
  for(let r=0;r<4;r++)if(r!==column){const f=rows[r][column];for(let c=0;c<8;c++)rows[r][c]-=f*rows[column][c];}
 }
 return Array.from({length:16},(_,i)=>rows[i%4][4+Math.floor(i/4)]);
}
function transform(m,x,y,z){
 const out=[0,0,0,0];for(let r=0;r<4;r++)out[r]=m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r];
 return Math.abs(out[3])>EPS?out.slice(0,3).map(n=>n/out[3]):null;
}
// CSS pixels are local to the canvas unless viewport.left/top are supplied.
// Unprojecting near and far clip points supports both perspective and ortho;
// no FOV approximation or assumption about the camera's up vector is used.
function screenRay(frame,viewport,x,y){
 const v=viewport||{},w=v.width,h=v.height,left=v.left||0,top=v.top||0;
 if(!frame||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(left)||!Number.isFinite(top))return null;
 x-=left;y-=top;if(x<0||x>w||y<0||y>h)return null;
 const inv=inverseMatrix(frame.viewProjection);if(!inv)return null;
 const nx=x/w*2-1,ny=1-y/h*2,near=transform(inv,nx,ny,-1),far=transform(inv,nx,ny,1);
 if(!xyz(near)||!xyz(far))return null;
 const direction=normalize(far.map((n,i)=>n-near[i]));if(!direction)return null;
 return{origin:near,direction,maxDistance:Math.hypot(...far.map((n,i)=>n-near[i]))};
}
function rayBounds(ray,bounds,limit){
 let lo=0,hi=limit;for(let axis=0;axis<3;axis++){
  const d=ray.direction[axis],o=ray.origin[axis];
  if(Math.abs(d)<EPS){if(o<bounds.min[axis]-EPS||o>bounds.max[axis]+EPS)return null;continue;}
  let a=(bounds.min[axis]-o)/d,b=(bounds.max[axis]-o)/d;if(a>b)[a,b]=[b,a];
  lo=Math.max(lo,a);hi=Math.min(hi,b);if(hi+EPS<lo)return null;
 }return lo;
}
function triangleHit(source,offset,ray,limit){
 const ax=source[offset],ay=source[offset+1],az=source[offset+2];
 const ux=source[offset+9]-ax,uy=source[offset+10]-ay,uz=source[offset+11]-az;
 const vx=source[offset+18]-ax,vy=source[offset+19]-ay,vz=source[offset+20]-az;
 const [dx,dy,dz]=ray.direction,px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx;
 const det=ux*px+uy*py+uz*pz;if(Math.abs(det)<EPS)return null;
 const tx=ray.origin[0]-ax,ty=ray.origin[1]-ay,tz=ray.origin[2]-az,inv=1/det;
 const u=(tx*px+ty*py+tz*pz)*inv;if(u<-EPS||u>1+EPS)return null;
 const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux;
 const v=(dx*qx+dy*qy+dz*qz)*inv;if(v<-EPS||u+v>1+EPS)return null;
 const distance=(vx*qx+vy*qy+vz*qz)*inv;if(distance<-EPS||distance>limit+EPS)return null;
 const weights=[1-u-v,u,v],hitPoint=ray.origin.map((n,i)=>n+ray.direction[i]*distance);
 const face=normalize([uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]);if(!face)return null;
 const interpolated=[0,1,2].map(axis=>weights.reduce((sum,w,i)=>sum+w*source[offset+i*9+3+axis],0));
 return{distance:Math.max(0,distance),hitPoint:pointObject(hitPoint),normal:pointObject(normalize(interpolated)||face),faceNormal:pointObject(face),barycentric:weights};
}
function inside(point,b){
 const min=b.min||[b.minX,b.minY===undefined?-Infinity:b.minY,b.minZ],max=b.max||[b.maxX,b.maxY===undefined?Infinity:b.maxY,b.maxZ];
 return point.x>=min[0]&&point.x<=max[0]&&point.y>=min[1]&&point.y<=max[1]&&point.z>=min[2]&&point.z<=max[2];
}
function createArchitecturePicker(world,options){
 options=options||{};if(!world||!world.vertices||world.vertices.length%27)throw new Error('Architecture picker requires complete world-space triangles');
 const cellSize=Number.isFinite(options.cellSize)&&options.cellSize>0?options.cellSize:6;
 const heightSize=Number.isFinite(options.heightSize)&&options.heightSize>0?options.heightSize:3;
 const meshes=[{id:'world',name:'world',vertices:world.vertices,materialRanges:world.materialRanges||[],rooms:world.rooms||[]}].concat((options.extraMeshes||[]).map((m,i)=>({...m,id:m.id||'extra-'+i,name:m.name||m.id||'extra-'+i,vertices:m.worldVertices||m.vertices,rooms:[]})));
 const allChunks=[],totalBounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]},meshReports=[];
 for(const mesh of meshes){
  if(!mesh.vertices||mesh.vertices.length%27)throw new Error('Extra picker meshes require complete world-space triangles');
  const source=mesh.vertices,triangleCount=source.length/27,kinds=new Uint8Array(triangleCount),buckets=new Map();
  if(Number.isFinite(mesh.materialId))kinds.fill(mesh.materialId);
  for(const range of mesh.materialRanges||[]){const start=Math.max(0,Math.floor(range.start/3)),end=Math.min(triangleCount,Math.ceil((range.start+range.count)/3));kinds.fill(range.kind,start,end);}
  const materialCounts={};
  for(let triangle=0;triangle<triangleCount;triangle++){
   const offset=triangle*27;if(!kinds[triangle]&&options.classifySurfaceMaterials!==false)kinds[triangle]=classifySurfaceTriangle(source,offset);
   const materialId=kinds[triangle];materialCounts[materialId]=(materialCounts[materialId]||0)+1;
   const cx=(source[offset]+source[offset+9]+source[offset+18])/3,cy=(source[offset+1]+source[offset+10]+source[offset+19])/3,cz=(source[offset+2]+source[offset+11]+source[offset+20])/3;
   const key=Math.floor(cx/cellSize)+','+Math.floor(cy/heightSize)+','+Math.floor(cz/cellSize);
   let chunk=buckets.get(key);if(!chunk){chunk={mesh,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],triangles:[],name:'chunk-'+buckets.size,cell:key};buckets.set(key,chunk);}
   chunk.triangles.push(triangle);
   for(let vertex=0;vertex<3;vertex++)for(let axis=0;axis<3;axis++){
    const n=source[offset+vertex*9+axis];if(!Number.isFinite(n))throw new Error('Picker mesh contains a non-finite position');
    chunk.min[axis]=Math.min(chunk.min[axis],n);chunk.max[axis]=Math.max(chunk.max[axis],n);totalBounds.min[axis]=Math.min(totalBounds.min[axis],n);totalBounds.max[axis]=Math.max(totalBounds.max[axis],n);
   }
  }
  mesh.kinds=kinds;allChunks.push(...buckets.values());meshReports.push({id:mesh.id,name:mesh.name,triangles:triangleCount,chunks:buckets.size,materialCounts});
 }
 const picker={bounds:totalBounds,report:{source:'procedural-batch',stride:9,triangles:meshReports.reduce((sum,m)=>sum+m.triangles,0),chunks:allChunks.length,cellSize,heightSize,meshes:meshReports},lastStats:null};
 function pickRay(ray,opts){
  opts=opts||{};const stats={boundsTested:0,chunksCandidate:0,chunksTested:0,trianglesTested:0,totalTriangles:picker.report.triangles};picker.lastStats=stats;
  if(!ray||!xyz(ray.origin)||!xyz(ray.direction))return null;
  const direction=normalize(Array.from(ray.direction));if(!direction)return null;
  ray={origin:Array.from(ray.origin),direction};
  let limit=Number.isFinite(opts.maxDistance)&&opts.maxDistance>=0?opts.maxDistance:Infinity;
  if(Number.isFinite(arguments[0].maxDistance))limit=Math.min(limit,arguments[0].maxDistance);
  const include=Array.isArray(opts.includeMeshes)?new Set(opts.includeMeshes):null,candidates=[];
  for(const chunk of allChunks){if(include&&!include.has(chunk.mesh.id)&&!include.has(chunk.mesh.name))continue;stats.boundsTested++;const distance=rayBounds(ray,chunk,limit);if(distance!==null)candidates.push({chunk,distance});}
  candidates.sort((a,b)=>a.distance-b.distance);stats.chunksCandidate=candidates.length;
  let closest=null;
  for(const candidate of candidates){
   if(candidate.distance>limit+EPS)break;stats.chunksTested++;const chunk=candidate.chunk,mesh=chunk.mesh;
   for(const triangle of chunk.triangles){
    stats.trianglesTested++;const hit=triangleHit(mesh.vertices,triangle*27,ray,limit);if(!hit)continue;
    const materialId=mesh.kinds[triangle],name=chunk.name+'/material-'+materialId,parentPath=mesh.id+'/'+chunk.name;
    Object.assign(hit,{source:'procedural-batch',mesh:{id:mesh.id,name,path:parentPath+'/material-'+materialId,parentPath,label:mesh.name},triangleIndex:triangle,materialId});
    // Actual fragment cutaways must be supplied by the caller. A boolean X-ray
    // flag cannot infer roof semantics from a flattened procedural triangle soup.
    if((opts.excludeBounds||[]).some(b=>inside(hit.hitPoint,b))||(typeof opts.ignoreHit==='function'&&opts.ignoreHit(hit))||(typeof opts.xray==='function'&&opts.xray(hit)))continue;
    const rooms=mesh.rooms.filter(room=>inside(hit.hitPoint,room.bounds)).sort((a,b)=>(a.bounds.maxX-a.bounds.minX)*(a.bounds.maxZ-a.bounds.minZ)-(b.bounds.maxX-b.bounds.minX)*(b.bounds.maxZ-b.bounds.minZ));
    if(rooms[0])hit.room={id:rooms[0].id,name:rooms[0].name,region:rooms[0].region};
    limit=hit.distance;closest=hit;
   }
  }
  if(closest)closest.stats={...stats};return closest;
 }
 picker.pickRay=pickRay;
 picker.pick=(frame,viewport,x,y,opts)=>{const ray=screenRay(frame,viewport,x,y);if(!ray){picker.lastStats={boundsTested:0,chunksCandidate:0,chunksTested:0,trianglesTested:0,totalTriangles:picker.report.triangles};return null;}return pickRay(ray,opts);};
 return picker;
}
function cameraConfigSnapshot(frame,mode,hit){
 const object=v=>xyz(v)?pointObject(Array.from(v)):null;
 const snapshot={version:1,source:'procedural-batch',mode:mode||'ground',camera:{position:object(frame&&frame.eye),target:object(frame&&frame.target),forward:object(frame&&frame.forward)}};
 if(hit)snapshot.anchor={target:{...hit.hitPoint},normal:{...hit.normal},mesh:{...hit.mesh},triangleIndex:hit.triangleIndex,materialId:hit.materialId,room:hit.room?{...hit.room}:null};
 return snapshot;
}
module.exports={createArchitecturePicker,screenRay,cameraConfigSnapshot};
