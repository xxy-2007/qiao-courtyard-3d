'use strict';

// WebGL1 render buffers only. Exact interleaved attributes are shared inside
// each spatial chunk; the authored model, GLB and collision data stay intact.
// Indices are local to each batch, so no 32-bit index extension is required.
function indexRenderMesh(renderMesh,options) {
  const source=renderMesh.vertices,wind=renderMesh.windWeights,material=renderMesh.materialKinds,stride=9,maxUnique=65535;
  if(!source||source.length%stride!==0||!wind||!material||wind.length!==source.length/stride||material.length!==wind.length)
    throw new Error('Indexed mesh requires matching vertex, wind and material attributes');
  if(options&&options.reuseVertices)return retainRenderVertices(renderMesh);
  const words=new Uint32Array(source.buffer,source.byteOffset,source.length);
  const sourceChunks=renderMesh.chunks||[],totalIndices=sourceChunks.reduce((sum,c)=>sum+c.count,0);
  const indices=new Uint16Array(totalIndices),vertexSources=new Uint32Array(wind.length),next=new Int32Array(wind.length),chunks=[];
  let indexCursor=0,uniqueCount=0;

  // Numeric hash buckets avoid constructing long strings for every vertex.
  // Hash collisions always compare all eleven attributes by their exact bits.
  function hashVertex(vertex){
    let hash=2166136261,offset=vertex*stride;
    for(let k=0;k<stride;k++)hash=Math.imul(hash^words[offset+k],16777619);
    return Math.imul(hash^(wind[vertex]|(material[vertex]<<8)),16777619)>>>0;
  }
  function sameVertex(a,b){
    if(wind[a]!==wind[b]||material[a]!==material[b])return false;
    const x=a*stride,y=b*stride;
    for(let k=0;k<stride;k++)if(words[x+k]!==words[y+k])return false;
    return true;
  }

  sourceChunks.forEach(sourceChunk=>{
    if(!Number.isInteger(sourceChunk.start)||!Number.isInteger(sourceChunk.count)||sourceChunk.start<0||sourceChunk.count%3!==0||sourceChunk.start+sourceChunk.count>wind.length)
      throw new Error('Indexed chunks must contain complete valid triangles');
    let heads=new Map(),batch=null;
    const begin=(start)=>{batch={start,vertexStart:uniqueCount,vertexCount:0,indexStart:indexCursor,indexCount:0,count:0,
      min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],cell:sourceChunk.cell,materialMask:0,hasWind:false};};
    const finish=()=>{if(batch&&batch.indexCount)chunks.push(batch);};
    const lookup=(vertex,hash)=>{
      let unique=heads.get(hash);
      while(unique!==undefined&&unique!==-1){
        if(sameVertex(vertexSources[unique],vertex))return unique;
        unique=next[unique];
      }
      return -1;
    };
    begin(sourceChunk.start);
    for(let vertex=sourceChunk.start;vertex<sourceChunk.start+sourceChunk.count;vertex+=3){
      let vertices=[vertex,vertex+1,vertex+2],hashes=vertices.map(hashVertex),found=vertices.map((v,i)=>lookup(v,hashes[i]));
      let additional=0;
      for(let i=0;i<3;i++)if(found[i]===-1){
        let repeat=false;
        for(let j=0;j<i;j++)if(found[j]===-1&&hashes[i]===hashes[j]&&sameVertex(vertices[i],vertices[j])){repeat=true;break;}
        if(!repeat)additional++;
      }
      if(batch.vertexCount+additional>maxUnique){
        finish();heads=new Map();begin(vertex);found=[-1,-1,-1];
      }
      for(let i=0;i<3;i++){
        const v=vertices[i],hash=hashes[i];
        // A duplicate in the same triangle may have been inserted just now.
        let unique=found[i];if(unique===-1)unique=lookup(v,hash);
        if(unique===-1){
          unique=uniqueCount++;vertexSources[unique]=v;
          const head=heads.get(hash);next[unique]=head===undefined?-1:head;heads.set(hash,unique);batch.vertexCount++;
        }
        indices[indexCursor++]=unique-batch.vertexStart;
        const offset=v*stride;
        for(let axis=0;axis<3;axis++){
          batch.min[axis]=Math.min(batch.min[axis],source[offset+axis]);batch.max[axis]=Math.max(batch.max[axis],source[offset+axis]);
        }
        const kind=material[v];if(kind<32)batch.materialMask|=1<<kind;
        if(wind[v])batch.hasWind=true;
      }
      batch.indexCount+=3;batch.count+=3;
    }
    finish();
  });
  const vertexCount=uniqueCount,vertices=new Float32Array(vertexCount*stride),targetWords=new Uint32Array(vertices.buffer);
  const windWeights=new Uint8Array(vertexCount),materialKinds=new Uint8Array(vertexCount);
  for(let vertex=0;vertex<vertexCount;vertex++){
    const src=vertexSources[vertex];
    for(let k=0;k<stride;k++)targetWords[vertex*stride+k]=words[src*stride+k];
    windWeights[vertex]=wind[src];materialKinds[vertex]=material[src];
  }
  return {vertices,windWeights,materialKinds,indices,chunks,vertexCount,sourceVertexCount:wind.length,cellSize:renderMesh.cellSize};
}

// Startup path for memory-constrained phones: reuse the existing ordered
// attributes instead of hashing a million vertices into a second full buffer.
// Every authored triangle and every material/normal survives unchanged. More
// GPU vertices are retained, while the expensive temporary CPU dedup is avoided.
function retainRenderVertices(mesh){
 const source=mesh.vertices,wind=mesh.windWeights,material=mesh.materialKinds,indices=new Uint16Array(wind.length),chunks=[];let cursor=0;
 for(const parent of mesh.chunks||[]){
  if(parent.start!==cursor||parent.count%3||parent.start<0||parent.start+parent.count>wind.length)throw new Error('Retained chunks require contiguous complete triangles');
  for(let start=parent.start;start<parent.start+parent.count;){
   const count=Math.min(65535,parent.start+parent.count-start),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let materialMask=0,hasWind=false;
   for(let local=0;local<count;local++){const v=start+local,offset=v*9;indices[v]=local;for(let axis=0;axis<3;axis++){const n=source[offset+axis];min[axis]=Math.min(min[axis],n);max[axis]=Math.max(max[axis],n);}const kind=material[v];if(kind<32)materialMask|=1<<kind;if(wind[v])hasWind=true;}
   chunks.push({start,vertexStart:start,vertexCount:count,indexStart:start,indexCount:count,count,min,max,cell:parent.cell,materialMask,hasWind});start+=count;
  }
  cursor+=parent.count;
 }
 if(cursor!==wind.length)throw new Error('Retained chunks must cover all source vertices');
 return {vertices:source,windWeights:wind,materialKinds:material,indices,chunks,vertexCount:wind.length,sourceVertexCount:wind.length,cellSize:mesh.cellSize,retainedVertices:true};
}
module.exports={indexRenderMesh,retainRenderVertices};
