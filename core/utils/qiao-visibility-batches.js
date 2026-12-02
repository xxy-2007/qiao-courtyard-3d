'use strict';
// Fine visibility bounds share the existing parent vertex buffers. Visible
// triangles are packed into one 16-bit index draw per parent; the shadow and
// reflection passes can keep the original immutable index buffer.
const {boundsVisible}=require('./qiao-render-chunks');
const {selectOccluders,hiddenByWall,guardedWallFaces,hiddenFromEyeBox}=require('./qiao-occlusion');

function buildVisibilityBatches(mesh,options){
 const vertices=mesh&&mesh.vertices,indices=mesh&&mesh.indices;
 const wind=mesh&&mesh.windWeights,materials=mesh&&mesh.materialKinds;
 if(!vertices||vertices.length%9!==0||!(indices instanceof Uint16Array)||!wind||!materials||wind.length!==vertices.length/9||materials.length!==wind.length)
  throw new Error('Visibility batches require complete indexed vertices and matching attributes');
 const cellSize=options&&options.cellSize!==undefined?options.cellSize:5;
 const heightSize=options&&options.heightSize!==undefined?options.heightSize:4;
 if(!Number.isFinite(cellSize)||cellSize<=0||!Number.isFinite(heightSize)||heightSize<0)
  throw new Error('Visibility cell size must be positive and height size zero or positive');
 const parents=[],groups=[];let sourceCursor=0,groupIndexCursor=0;
 for(let parentId=0;parentId<(mesh.chunks||[]).length;parentId++){
  const p=mesh.chunks[parentId];
  if(!Number.isInteger(p.vertexStart)||!Number.isInteger(p.vertexCount)||p.vertexStart<0||p.vertexCount<1||p.vertexCount>65535||p.vertexStart+p.vertexCount>wind.length||
   !Number.isInteger(p.indexStart)||!Number.isInteger(p.indexCount)||p.indexStart!==sourceCursor||p.indexCount<0||p.indexCount%3!==0||p.indexStart+p.indexCount>indices.length)
   throw new Error('Visibility parent must have complete contiguous triangles and local 16-bit vertices');
  sourceCursor+=p.indexCount;
  // Avoid retaining a reference to the mesh or its large authored buffers.
  parents.push({vertexStart:p.vertexStart,vertexCount:p.vertexCount,cell:p.cell,min:p.min,max:p.max});
  const buckets=new Map();
  for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   if(a>=p.vertexCount||b>=p.vertexCount||c>=p.vertexCount)throw new Error('Visibility triangle index exceeds parent vertex count');
   const va=(p.vertexStart+a)*9,vb=(p.vertexStart+b)*9,vc=(p.vertexStart+c)*9;
   const gx=Math.floor((vertices[va]+vertices[vb]+vertices[vc])/(3*cellSize));
   const gz=Math.floor((vertices[va+2]+vertices[vb+2]+vertices[vc+2])/(3*cellSize));
   const gy=heightSize?Math.floor((vertices[va+1]+vertices[vb+1]+vertices[vc+1])/(3*heightSize)):0;
   const key=gx+','+gz+(heightSize?','+gy:'');let group=buckets.get(key);
   if(!group){group={id:0,parentId,indexStart:0,indexCount:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],
    cell:heightSize?[gx,gz,gy]:[gx,gz],materialMask:0,hasWind:false,sourceIndices:[]};buckets.set(key,group);}
   group.sourceIndices.push(a,b,c);group.indexCount+=3;
   for(const local of [a,b,c]){
    const vertex=p.vertexStart+local,offset=vertex*9;
    for(let axis=0;axis<3;axis++){group.min[axis]=Math.min(group.min[axis],vertices[offset+axis]);group.max[axis]=Math.max(group.max[axis],vertices[offset+axis]);}
    const kind=materials[vertex];if(kind<32)group.materialMask|=1<<kind;if(wind[vertex])group.hasWind=true;
   }
  }
  for(const group of buckets.values()){group.id=groups.length;group.indexStart=groupIndexCursor;groupIndexCursor+=group.indexCount;groups.push(group);}
 }
 if(sourceCursor!==indices.length)throw new Error('Visibility parents must cover every source index exactly once');
 const groupIndexData=new Uint16Array(indices.length),packedIndices=new Uint16Array(indices.length);
 for(const group of groups){groupIndexData.set(group.sourceIndices,group.indexStart);delete group.sourceIndices;}
 const drawChunks=[],drawPool=parents.map((p,parentId)=>({parentId,vertexStart:p.vertexStart,vertexCount:p.vertexCount,indexStart:0,indexCount:0,count:0,
  min:p.min,max:p.max,cell:p.cell,materialMask:0,hasWind:false}));
 const selection={changed:false,drawChunks,indexCount:0,visibleGroupCount:0,totalGroups:groups.length,mainTriangles:0};
 return {groups,parents,groupIndexData,packedIndices,sourceIndexCount:indices.length,cellSize,heightSize,
  selectedIds:new Uint32Array(groups.length),previousIds:new Uint32Array(groups.length),previousCount:-1,drawPool,selection};
}

function createResidentRanges(groupCount,indexBytes,multiDraw,maxGap){
 // A 16-bit index is relative to its parent vertex buffer. Start a fresh span
 // at each parent boundary; uint32 indices address the whole scene.
 const offsets=new Int32Array(groupCount),counts=new Int32Array(groupCount),bases=new Int32Array(groupCount);
 return {offsets,counts,bases,count:0,indexCount:0,multiDraw,
  reset(){this.count=0;this.indexCount=0;},
  add(group,vertexBase){
   const base=indexBytes===4?0:vertexBase,i=this.count-1;
   const previousEnd=i<0?0:offsets[i]/indexBytes+counts[i];
   const gap=group.indexStart-previousEnd;
   if(i>=0&&base===bases[i]&&gap>=0&&gap<=maxGap){
    counts[i]+=gap+group.indexCount;this.indexCount+=gap;
   }else{
    offsets[this.count]=group.indexStart*indexBytes;counts[this.count]=group.indexCount;bases[this.count]=base;this.count++;
   }
   this.indexCount+=group.indexCount;
  }
 };
}

function selectVisibilityBatches(batches,eye,walls,planes,options){
 const padding=options&&options.padding!==undefined?options.padding:.09;
 const occluders=options&&options.occlusion===false?[]:selectOccluders(walls||[],eye,planes,options&&options.maxOccluders);
 const faces=options?.eyeMargin?guardedWallFaces(occluders,eye,options.eyeMargin):null;
 let selectedCount=0;
 for(const group of batches.groups){
  if(!boundsVisible(group,planes,padding))continue;
  let hidden=false;
  if(faces)hidden=hiddenFromEyeBox(group,faces,padding);
  else for(const wall of occluders)if(hiddenByWall(group,eye,wall,padding)){hidden=true;break;}
  if(!hidden)batches.selectedIds[selectedCount++]=group.id;
 }
 let changed=selectedCount!==batches.previousCount;
 if(!changed)for(let i=0;i<selectedCount;i++)if(batches.selectedIds[i]!==batches.previousIds[i]){changed=true;break;}
 const result=batches.selection;result.changed=changed;result.occluders=occluders;
 if(!changed)return result;
 const ranges=batches.residentRanges;
 if(ranges)ranges.reset();
 result.drawChunks.length=0;let target=0,activeParent=-1,draw=null;
 for(let i=0;i<selectedCount;i++){
  const group=batches.groups[batches.selectedIds[i]];
  if(group.parentId!==activeParent){
   activeParent=group.parentId;draw=batches.drawPool[activeParent];
   draw.indexStart=target;draw.indexCount=0;draw.count=0;draw.materialMask=0;draw.hasWind=false;result.drawChunks.push(draw);
  }
  if(ranges)ranges.add(group,draw.vertexStart);
  else batches.packedIndices.set(batches.groupIndexData.subarray(group.indexStart,group.indexStart+group.indexCount),target);
  target+=group.indexCount;draw.indexCount+=group.indexCount;draw.count+=group.indexCount;
  draw.materialMask|=group.materialMask;draw.hasWind=draw.hasWind||group.hasWind;
 }
 batches.previousIds.set(batches.selectedIds.subarray(0,selectedCount));batches.previousCount=selectedCount;
 result.indexCount=target;result.visibleGroupCount=selectedCount;result.mainTriangles=target/3;
 return result;
}

module.exports={buildVisibilityBatches,selectVisibilityBatches,createResidentRanges};
