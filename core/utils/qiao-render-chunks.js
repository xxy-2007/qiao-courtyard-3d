'use strict';

// Rendering-only partition. The authored mesh, collision map and GLB export
// stay untouched. A triangle belongs to its centroid cell, but its chunk AABB
// includes all three vertices: long walls must not vanish at cell borders.
// These categories reproduce the surface-atlas branch for a constant-colour,
// flat-normal triangle. Mixed triangles retain their original material and
// the fragment shader's classification, so interpolation stays unchanged.
function classifySurfaceTriangle(source, offset) {
  for(let vertex=1;vertex<3;vertex++)for(let attribute=3;attribute<9;attribute++)
    if(source[offset+vertex*9+attribute]!==source[offset+attribute])return 0;
  const nx=source[offset+3],ny=source[offset+4],nz=source[offset+5];
  const r=source[offset+6],g=source[offset+7],b=source[offset+8];
  const length=Math.hypot(nx,ny,nz);if(length<1e-12)return 0;
  const chroma=Math.max(r,g,b)-Math.min(r,g,b);
  const brown=r>=g*1.50&&g>=b*1.20;
  const masonry=chroma<.13&&r>=.20;
  const paving=Math.abs(ny/length)>=.77&&r>=.34&&b<=r*1.27;
  if(brown)return masonry?9:7;
  if(paving)return masonry?8:6;
  return masonry?5:0;
}

function buildRenderChunks(world, options) {
  const source=world.vertices, stride=9;
  if(!source || source.length%27!==0)throw new Error('Render mesh must contain complete interleaved triangles');
  const cellSize=options&&options.cellSize!==undefined?options.cellSize:10;
  if(!Number.isFinite(cellSize)||cellSize<=0)throw new Error('Render cell size must be positive');
  const heightSize=options&&options.heightSize!==undefined?options.heightSize:0;
  if(!Number.isFinite(heightSize)||heightSize<0)throw new Error('Render height size must be zero or positive');
  const vertexCount=source.length/stride;
  const sourceWind=new Uint8Array(vertexCount),sourceMaterial=new Uint8Array(vertexCount);
  (world.windRanges||[]).forEach(r=>sourceWind.fill(1,r.start,r.start+r.count));
  (world.materialRanges||[]).forEach(r=>sourceMaterial.fill(r.kind,r.start,r.start+r.count));
  if(options&&options.classifySurfaceMaterials)for(let offset=0;offset<source.length;offset+=27){
    const firstVertex=offset/stride;
    if(sourceMaterial[firstVertex]||sourceMaterial[firstVertex+1]||sourceMaterial[firstVertex+2])continue;
    const kind=classifySurfaceTriangle(source,offset);
    if(kind)sourceMaterial.fill(kind,firstVertex,firstVertex+3);
  }
  const buckets=new Map();
  for(let offset=0;offset<source.length;offset+=27){
    const x=(source[offset]+source[offset+9]+source[offset+18])/3;
    const z=(source[offset+2]+source[offset+11]+source[offset+20])/3;
    const gx=Math.floor(x/cellSize),gz=Math.floor(z/cellSize);
    const gy=heightSize?Math.floor((source[offset+1]+source[offset+10]+source[offset+19])/(3*heightSize)):0;
    const key=gx+','+gz+(heightSize?','+gy:'');
    let bucket=buckets.get(key);
    if(!bucket){bucket={cell:heightSize?[gx,gz,gy]:[gx,gz],offsets:[]};buckets.set(key,bucket);}
    bucket.offsets.push(offset);
  }
  const vertices=new Float32Array(source.length),windWeights=new Uint8Array(vertexCount),materialKinds=new Uint8Array(vertexCount),chunks=[];
  let target=0;
  buckets.forEach(bucket=>{
    const start=target/stride,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    let materialMask=0,hasWind=false;
    for(let n=0;n<bucket.offsets.length;n++){
      const offset=bucket.offsets[n];
      for(let i=0;i<3;i++){
        const src=offset+i*stride,sourceVertex=src/stride,targetVertex=target/stride;
        for(let k=0;k<stride;k++)vertices[target+k]=source[src+k];
        for(let axis=0;axis<3;axis++){
          const value=source[src+axis];
          min[axis]=Math.min(min[axis],value);max[axis]=Math.max(max[axis],value);
        }
        windWeights[targetVertex]=sourceWind[sourceVertex];
        if(sourceWind[sourceVertex])hasWind=true;
        const kind=sourceMaterial[sourceVertex];
        materialKinds[targetVertex]=kind;
        if(kind<32)materialMask|=1<<kind;
        target+=stride;
      }
    }
    chunks.push({start,count:target/stride-start,min,max,cell:bucket.cell,materialMask,hasWind});
  });
  return {vertices,windWeights,materialKinds,chunks,vertexCount,cellSize,heightSize};
}

// OpenGL column-major clip matrix. Each plane faces inward. The flat array
// can be reused every frame to avoid allocating six nested arrays.
function extractFrustum(matrix, out) {
  if(!matrix||matrix.length!==16)throw new Error('Frustum requires a 4 by 4 clip matrix');
  out=out||new Float32Array(24);
  for(let axis=0;axis<3;axis++)for(let side=0;side<2;side++){
    const sign=side===0?1:-1,offset=(axis*2+side)*4;
    const a=matrix[3]+sign*matrix[axis],b=matrix[7]+sign*matrix[4+axis];
    const c=matrix[11]+sign*matrix[8+axis],d=matrix[15]+sign*matrix[12+axis];
    const length=Math.hypot(a,b,c);
    if(length>1e-12){out[offset]=a/length;out[offset+1]=b/length;out[offset+2]=c/length;out[offset+3]=d/length;}
    else{out[offset]=0;out[offset+1]=0;out[offset+2]=0;out[offset+3]=1;}
  }
  return out;
}

function boundsVisible(bounds, planes, padding) {
  if(!bounds)return false;
  const min=bounds.min,max=bounds.max;
  padding=padding===undefined?.09:padding;
  for(let p=0;p<24;p+=4){
    const a=planes[p],b=planes[p+1],c=planes[p+2];
    const x=a>=0?max[0]+padding:min[0]-padding;
    const y=b>=0?max[1]+padding:min[1]-padding;
    const z=c>=0?max[2]+padding:min[2]-padding;
    if(a*x+b*y+c*z+planes[p+3]<-1e-6)return false;
  }
  return true;
}

function visibleChunks(chunks, planes, padding, out) {
  out=out||[];out.length=0;
  for(let i=0;i<chunks.length;i++)if(boundsVisible(chunks[i],planes,padding))out.push(chunks[i]);
  return out;
}

function meshBounds(vertices, stride) {
  if(!vertices||vertices.length===0)return null;
  stride=stride||9;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<vertices.length;i+=stride)for(let axis=0;axis<3;axis++){
    min[axis]=Math.min(min[axis],vertices[i+axis]);max[axis]=Math.max(max[axis],vertices[i+axis]);
  }
  return {min,max};
}

module.exports={buildRenderChunks,classifySurfaceTriangle,extractFrustum,boundsVisible,visibleChunks,meshBounds};
