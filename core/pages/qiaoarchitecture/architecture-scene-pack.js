'use strict';
const manifest=require('./architecture-scene-manifest');
const later=()=>new Promise(resolve=>setTimeout(resolve,0));
function error(code,detail){const e=new Error(detail||code);e.code=code;return e;}
function cancelled(options){if(options&&options.isCancelled&&options.isCancelled())throw error('SCENE_CANCELLED','场景加载已取消');}
function byteView(value){
 // WeChat native file callbacks may return an ArrayBuffer from an isolated
 // JavaScript realm. instanceof rejects that genuine buffer; the native brand
 // and ArrayBuffer.isView work across realms without copying its contents.
 try{
  if(value&&ArrayBuffer.isView&&ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
  if(value&&Object.prototype.toString.call(value)==='[object ArrayBuffer]')return new Uint8Array(value);
 }catch(e){throw error('SCENE_DATA_INVALID','场景二进制数据无法读取：'+String(e.message||e));}
 throw error('SCENE_DATA_INVALID','场景资源没有返回二进制数据');
}
function spans(parts,start,length){const result=[],end=start+length;for(let i=0;i<parts.length;i++){const p=manifest.parts[i],from=Math.max(start,p.offset),to=Math.min(end,p.offset+p.byteLength);if(to>from)result.push({bytes:parts[i].subarray(from-p.offset,to-p.offset),targetOffset:from-start});}if(result.reduce((n,s)=>n+s.bytes.byteLength,0)!==length)throw error('SCENE_DATA_RANGE','场景资源区段不完整');return result;}
function copySection(parts,section,Type){const result=new Type(section.count===undefined?section.byteLength/Type.BYTES_PER_ELEMENT:section.count),out=new Uint8Array(result.buffer);for(const span of spans(parts,section.offset,section.byteLength))out.set(span.bytes,span.targetOffset);return result;}
function decodeText(bytes){if(bytes.byteLength%2)throw error('SCENE_METADATA_INVALID','场景配置长度错误');const chars=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),pieces=[];for(let i=0;i<chars.length;i+=4096)pieces.push(String.fromCharCode.apply(null,chars.subarray(i,i+4096)));return pieces.join('');}
function hydrateVisibility(meta,groupIndexData){
 const parents=meta.parents,groups=meta.groups,indexCount=meta.sourceIndexCount;
 if(!Array.isArray(parents)||!Array.isArray(groups)||groupIndexData.length!==indexCount)throw error('SCENE_VISIBILITY_INVALID','场景可见性配置不完整');
 const drawChunks=[],drawPool=parents.map((p,parentId)=>({parentId,vertexStart:p.vertexStart,vertexCount:p.vertexCount,indexStart:0,indexCount:0,count:0,min:p.min,max:p.max,cell:p.cell,materialMask:0,hasWind:false}));
 return{groups,parents,groupIndexData,packedIndices:new Uint16Array(indexCount),sourceIndexCount:indexCount,cellSize:meta.cellSize,heightSize:meta.heightSize,selectedIds:new Uint32Array(groups.length),previousIds:new Uint32Array(groups.length),previousCount:-1,drawPool,
  selection:{changed:false,drawChunks,indexCount:0,visibleGroupCount:0,totalGroups:groups.length,mainTriangles:0}};
}
// No procedural geometry, material classification, contact bake or visibility
// partition runs here. Float32 bit patterns and all triangles are preserved.
async function decodeArchitectureSceneParts(input,options){
 options=options||{};cancelled(options);const parts=input.map(byteView);
 if(parts.length!==manifest.parts.length||parts.some((p,i)=>p.byteLength!==manifest.parts[i].byteLength))throw error('SCENE_DATA_LENGTH','场景资源长度不匹配');
 const metadataBytes=copySection(parts,manifest.sections.metadata,Uint8Array);let metadata;
 try{metadata=JSON.parse(decodeText(metadataBytes));}catch(e){throw error('SCENE_METADATA_INVALID',e.message);}
 if(!metadata.mesh||metadata.mesh.vertexCount*9!==manifest.sections.vertices.count)throw error('SCENE_MESH_INVALID','场景顶点配置不匹配');
 const n=metadata.mesh.vertexCount,vertices=new Float32Array(n*9),target=new Uint32Array(vertices.buffer);
 for(let k=0;k<9;k++){
  if(options.onProgress)options.onProgress('展开场景属性 '+(k+1)+'/9');
  cancelled(options);const ranges=spans(parts,manifest.sections.vertices.offset+k*n*4,n*4);
  for(const range of ranges){
   if(range.bytes.byteOffset%4||range.bytes.byteLength%4||range.targetOffset%4)throw error('SCENE_ALIGNMENT','场景资源对齐错误');
   const source=new Uint32Array(range.bytes.buffer,range.bytes.byteOffset,range.bytes.byteLength/4),first=range.targetOffset/4;
   for(let start=0;start<source.length;start+=49152){const end=Math.min(source.length,start+49152);for(let i=start;i<end;i++)target[(first+i)*9+k]=source[i];if(options.yieldWork!==false){await later();cancelled(options);}}
  }
 }
 const mesh={...metadata.mesh,vertices,indices:copySection(parts,manifest.sections.indices,Uint16Array),windWeights:copySection(parts,manifest.sections.windWeights,Uint8Array),materialKinds:copySection(parts,manifest.sections.materialKinds,Uint8Array),prebuilt:true};
 const visibility=hydrateVisibility(metadata.visibility,copySection(parts,manifest.sections.groupIndexData,Uint16Array));
 const world=metadata.world;world.vertices=null;world.windRanges=[];world.materialRanges=[];world.gardenGeometry=null;world.sceneSource=manifest.version;
 // The viewer releases its upload fields after GPU transfer. Capture the
 // immutable authoring evidence separately for optional developer picking.
 const debugVertices=vertices,debugIndices=mesh.indices,debugWind=mesh.windWeights,debugMaterials=mesh.materialKinds,debugChunks=mesh.chunks;
 function getWorldVertices(){
  if(world.vertices)return world.vertices;
  const expanded=new Float32Array(debugIndices.length*9),srcWords=new Uint32Array(debugVertices.buffer,debugVertices.byteOffset,debugVertices.length),dstWords=new Uint32Array(expanded.buffer);
  let cursor=0,lastKind=-1,lastWind=-1,materialRange=null,windRange=null;
  for(const chunk of debugChunks)for(let i=chunk.indexStart;i<chunk.indexStart+chunk.indexCount;i++){
   const sourceVertex=chunk.vertexStart+debugIndices[i],source=sourceVertex*9,dest=cursor*9;for(let k=0;k<9;k++)dstWords[dest+k]=srcWords[source+k];
   const kind=debugMaterials[sourceVertex],wind=debugWind[sourceVertex];
   if(kind!==lastKind){materialRange={start:cursor,count:0,kind};world.materialRanges.push(materialRange);lastKind=kind;}materialRange.count++;
   if(wind!==lastWind){windRange=wind?{start:cursor,count:0}:null;if(windRange)world.windRanges.push(windRange);lastWind=wind;}if(windRange)windRange.count++;
   cursor++;
  }
  world.vertices=expanded;world.vertexCount=cursor;return expanded;
 }
 world.getWorldVertices=getWorldVertices;cancelled(options);return{world,renderMesh:mesh,visibility,getWorldVertices,manifestVersion:manifest.version};
}
let sceneLoadSequence=0;
function loadArchitectureScene(wxApi,options,callback){
 options=options||{};let stopped=false,finished=false,currentTask=null;
 const temporaryFiles=new Set(),loadId=Date.now().toString(36)+'-'+(++sceneLoadSequence);
 const nativeCall=(method,args)=>new Promise((resolve,reject)=>{try{fs[method]({...args,success:resolve,fail:reject});}catch(e){reject(e);}});
 const removeTemporary=async filePath=>{if(!fs||typeof fs.unlink!=='function')return;try{await nativeCall('unlink',{filePath});}catch(e){/* Only this loader's private temporary file is removed. */}};
 const cleanupTemporary=()=>Promise.all(Array.from(temporaryFiles,filePath=>removeTemporary(filePath)));
 const nativeMessage=e=>String(e&&(e.errMsg||e.message)||e)+(e&&e.errCode!==undefined?' [errCode='+e.errCode+']':'');
 const readPart=async part=>{
  const attempts=[];
  const attempt=async(method,args)=>{try{return await nativeCall(method,args);}catch(e){attempts.push({method,path:args.srcPath||args.filePath,detail:nativeMessage(e)});throw e;}};
  const userPath=wxApi&&wxApi.env&&wxApi.env.USER_DATA_PATH;
  const canBridge=typeof userPath==='string'&&userPath.length&&(typeof fs.copyFile==='function'||typeof fs.readFile==='function'&&typeof fs.writeFile==='function');
  if(!canBridge){try{return await nativeCall('readCompressedFile',{filePath:part.filePath,compressionAlgorithm:'br'});}catch(e){throw error('SCENE_READ_FAILED',part.filePath+': '+nativeMessage(e));}}
  // Native clients may not expose a subpackage resource directly to the
  // compressed-file API. Materialize its exact bytes in the documented local
  // user filesystem; no network or model regeneration is involved.
  const version=String(manifest.version).replace(/[^a-zA-Z0-9_-]/g,'_');
  const tempPath=userPath.replace(/\/$/,'')+'/qiao-'+version+'-'+loadId+'-'+part.packageName+'.br';
  temporaryFiles.add(tempPath);
  if(options.onProgress)options.onProgress('转存场景资源到本机 '+(index+1)+'/'+manifest.parts.length);
  const sourcePaths=[part.filePath,'/'+part.filePath.replace(/^\/+/,'')];let copied=false;
  try{
   if(typeof fs.copyFile==='function')for(const srcPath of sourcePaths){
    cancelled(state);try{await attempt('copyFile',{srcPath,destPath:tempPath});copied=true;break;}catch(e){}
   }
   if(!copied&&typeof fs.readFile==='function'&&typeof fs.writeFile==='function')for(const filePath of sourcePaths){
    cancelled(state);let content;try{content=await attempt('readFile',{filePath});}catch(e){continue;}
    cancelled(state);await attempt('writeFile',{filePath:tempPath,data:content.data});copied=true;break;
   }
   cancelled(state);
   if(!copied)throw error('SCENE_RESOURCE_COPY_FAILED','无法将资源转存到本地用户文件');
   if(options.onProgress)options.onProgress('解压本机场景 '+(index+1)+'/'+manifest.parts.length);
   const result=await attempt('readCompressedFile',{filePath:tempPath,compressionAlgorithm:'br'});cancelled(state);return result;
  }catch(e){
   if(e&&e.code==='SCENE_CANCELLED')throw e;
   const detail=part.filePath+': '+nativeMessage(e)+(attempts.length?' | '+attempts.map(a=>a.method+'('+a.path+'): '+a.detail).join(' | '):'');
   const failure=error('SCENE_READ_FAILED',detail);failure.attempts=attempts;throw failure;
  }finally{await removeTemporary(tempPath);temporaryFiles.delete(tempPath);}
 };
 const state={...options,isCancelled:()=>stopped||!!(options.isCancelled&&options.isCancelled())};
 const finish=(e,result)=>{if(finished||state.isCancelled())return;finished=true;callback(e||null,result||null);};
 let fs;try{fs=wxApi&&typeof wxApi.getFileSystemManager==='function'&&wxApi.getFileSystemManager();}catch(e){finish(error('SCENE_FILE_SYSTEM',e.message));return()=>{stopped=true;};}
 // Browser fixtures and old base libraries explicitly use the existing source
 // path. An available native API failure is reported, never silently rebuilt.
 if(!fs||typeof fs.readCompressedFile!=='function'){finish(null,null);return()=>{stopped=true;};}
 const parts=[];let index=0;
 const loadNext=()=>{
  if(state.isCancelled())return;
  if(index===manifest.parts.length){
   if(options.onProgress)options.onProgress('展开预制场景');
   decodeArchitectureSceneParts(parts,state).then(result=>finish(null,result),e=>finish(e));return;
  }
  const part=manifest.parts[index];if(options.onProgress)options.onProgress('读取本地场景 '+(index+1)+'/'+manifest.parts.length);
  const read=()=>{if(state.isCancelled())return;readPart(part).then(res=>{
    if(state.isCancelled())return;try{const bytes=byteView(res.data);if(bytes.byteLength!==part.byteLength)throw error('SCENE_DATA_LENGTH',part.filePath+' 解压长度不匹配');parts.push(bytes);index++;setTimeout(loadNext,0);}catch(e){finish(e);}
   },e=>finish(e));};
  const loadPackage=wxApi.loadSubpackage||wxApi.loadSubPackage;
  if(typeof loadPackage!=='function'){read();return;}
  try{
   const partNumber=index+1;let lastProgress=-1;
   currentTask=loadPackage.call(wxApi,{name:part.packageName,success:read,fail:res=>finish(error('SCENE_PACKAGE_FAILED',part.packageName+': '+String(res&&res.errMsg||res)))});
   if(currentTask&&typeof currentTask.onProgressUpdate==='function')currentTask.onProgressUpdate(update=>{
    if(finished||state.isCancelled()||!update||!Number.isFinite(update.progress))return;
    const percent=Math.max(0,Math.min(100,Math.floor(update.progress)));
    if(percent===lastProgress)return;lastProgress=percent;
    if(options.onProgress)options.onProgress('准备资源包 '+partNumber+'/'+manifest.parts.length+' · '+percent+'%');
   });
  }catch(e){finish(error('SCENE_PACKAGE_FAILED',part.packageName+': '+e.message));}
 };
 setTimeout(loadNext,0);return()=>{stopped=true;parts.length=0;cleanupTemporary();if(currentTask&&typeof currentTask.abort==='function')try{currentTask.abort();}catch(e){}};
}
module.exports={loadArchitectureScene,decodeArchitectureSceneParts,manifest};
