'use strict';

// Optional WebGL1 OES_element_index_uint path. No vertex is simplified or
// reclassified: a local index is only translated by its original vertex base.
// Fine visibility keeps its original triangle groups and wall occlusion.
function createGlobalIndexBatch(mesh,batches,resident){
 if(!mesh||!(mesh.indices instanceof Uint16Array)||!batches)throw new Error('Global batches require complete local indices and visibility groups');
 const worldIndices=new Uint32Array(mesh.indices.length);
 let cursor=0;
 for(const chunk of mesh.chunks){
  if(chunk.indexStart!==cursor||chunk.indexCount%3||chunk.vertexStart<0)throw new Error('Global index chunks must be complete and contiguous');
  for(let i=chunk.indexStart;i<chunk.indexStart+chunk.indexCount;i++){
   const local=mesh.indices[i];if(local>=chunk.vertexCount)throw new Error('Global index exceeds source vertex range');
   worldIndices[i]=chunk.vertexStart+local;
  }
  cursor+=chunk.indexCount;
 }
 if(cursor!==worldIndices.length)throw new Error('Global chunks must preserve every source triangle');
 // Translate each fine group once. The visibility selector can then copy its
 // selected indices directly into the GPU upload buffer with TypedArray.set.
 const groupIndices=new Uint32Array(batches.groupIndexData.length);
 const packedIndices=resident?null:new Uint32Array(mesh.indices.length);
 for(const group of batches.groups){
  const parent=mesh.chunks[group.parentId];
  for(let i=group.indexStart;i<group.indexStart+group.indexCount;i++){
   groupIndices[i]=parent.vertexStart+batches.groupIndexData[i];
  }
 }
 batches.groupIndexData=groupIndices;
 batches.packedIndices=packedIndices;
 batches.previousCount=-1;
 if(resident)return {worldIndices};
 let previousRanges=[],previousSource=null,indexCount=0;
 return{worldIndices,packedIndices,
  pack(chunks,useVisibility){
   const source=useVisibility?batches.packedIndices:batches.groupIndexData;
   let changed=previousSource!==source||previousRanges.length!==chunks.length*3;
   if(!changed)for(let i=0;i<chunks.length;i++){
    const c=chunks[i],p=i*3;
    if(previousRanges[p]!==c.vertexStart||previousRanges[p+1]!==c.indexStart||previousRanges[p+2]!==c.indexCount){changed=true;break;}
   }
   // Fine groups can change within a parent while its packed length stays the
   // same. The selector already compares exact group membership for us.
   if(useVisibility&&batches.selection.changed)changed=true;
   if(changed){
    previousRanges.length=chunks.length*3;indexCount=0;
    for(let n=0;n<chunks.length;n++){
     const c=chunks[n],p=n*3;previousRanges[p]=c.vertexStart;previousRanges[p+1]=c.indexStart;previousRanges[p+2]=c.indexCount;
     if(!useVisibility)packedIndices.set(source.subarray(c.indexStart,c.indexStart+c.indexCount),indexCount);
     indexCount+=c.indexCount;
    }
    // Overview shares this upload buffer. Rebuild the fine selection on the
    // next walk frame even when it contains the same groups as before.
    if(!useVisibility)batches.previousCount=-1;
    previousSource=source;
   }
   return{changed,indexCount,indices:packedIndices};
  }
 };
}

// Immutable full-world indices can share one attribute binding, even when a
// cached sun map excludes some spatial chunks. Merge adjacent index ranges.
function mergeIndexRanges(chunks){
 const ranges=[];
 for(const chunk of chunks){
  const previous=ranges[ranges.length-1];
  if(previous&&previous.indexStart+previous.indexCount===chunk.indexStart)previous.indexCount+=chunk.indexCount;
  else ranges.push({indexStart:chunk.indexStart,indexCount:chunk.indexCount});
 }
 return ranges;
}

module.exports={createGlobalIndexBatch,mergeIndexRanges};
