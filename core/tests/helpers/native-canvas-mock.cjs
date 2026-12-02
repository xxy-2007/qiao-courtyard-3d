'use strict';
const assert=require('node:assert/strict');
// A native-canvas/WebGL1 resource and upload contract, not a GPU emulator.
// Inactive uniform locations are null, as they are in the clear shader.
function nativeCanvas(options={}){
 let id=0,activeTexture=0,currentFramebuffer=null,currentProgram=null,bufferAttempts=0,pendingError=0;
 const queue=new Map(),images=[],state={uploads:[],draws:[],uniforms:[],sources:[],resources:{},deletes:{},boundTextures:{},boundBuffers:{},bufferStorage:new Map(),bufferUploads:[],subUploads:[],clears:[],contextOptions:null};
 const gl={},shaderSources=new Map(),programShaders=new Map(),resourceAttempts={};
 const constants=['VERTEX_SHADER','FRAGMENT_SHADER','COMPILE_STATUS','LINK_STATUS','ARRAY_BUFFER','ELEMENT_ARRAY_BUFFER','STATIC_DRAW','DYNAMIC_DRAW','FLOAT','UNSIGNED_BYTE','UNSIGNED_SHORT','DEPTH_TEST','COLOR_BUFFER_BIT','DEPTH_BUFFER_BIT','TRIANGLES','TEXTURE0','TEXTURE1','TEXTURE2','TEXTURE3','TEXTURE_2D','TEXTURE_MIN_FILTER','TEXTURE_MAG_FILTER','TEXTURE_WRAP_S','TEXTURE_WRAP_T','LINEAR','NEAREST','LINEAR_MIPMAP_LINEAR','LINEAR_MIPMAP_NEAREST','REPEAT','CLAMP_TO_EDGE','RGBA','FRAMEBUFFER','RENDERBUFFER','DEPTH_COMPONENT16','COLOR_ATTACHMENT0','DEPTH_ATTACHMENT','FRAMEBUFFER_COMPLETE','HIGH_FLOAT','MAX_TEXTURE_SIZE','MAX_RENDERBUFFER_SIZE','MAX_TEXTURE_IMAGE_UNITS','UNPACK_FLIP_Y_WEBGL','POLYGON_OFFSET_FILL','CULL_FACE','BACK','FRONT'];
 constants.forEach((key,n)=>gl[key]=n+1);
 gl.TEXTURE0=100;gl.TEXTURE1=101;gl.TEXTURE2=102;gl.TEXTURE3=103;
 const allocate=kind=>{const value={id:++id,kind};(state.resources[kind]??=new Set()).add(value);return value;};
 const remove=(kind,value)=>{assert(state.resources[kind]?.has(value),'Deleting unknown '+kind);assert(!(state.deletes[kind]??=new Set()).has(value),'Double delete '+kind);state.deletes[kind].add(value);if(kind==='Buffer')state.bufferStorage.delete(value);};
 for(const kind of ['Shader','Program','Buffer','Texture','Framebuffer','Renderbuffer']){
  gl['create'+kind]=()=>{
   const attempt=resourceAttempts[kind]=(resourceAttempts[kind]||0)+1;
   const shadowAttempt=kind==='Texture'||kind==='Program'?2:1;
   if(options.nullShadowResource===kind&&attempt===shadowAttempt)return null;
   return allocate(kind);
  };
  gl['delete'+kind]=value=>remove(kind,value);
 }
 if(options.missingFramebuffer)delete gl.createFramebuffer;
 gl.createBuffer=()=>{bufferAttempts++;return options.nullDynamicBuffer&&bufferAttempts===5?null:allocate('Buffer');};
 gl.shaderSource=(shader,source)=>{shaderSources.set(shader,source);state.sources.push({shader,source});};gl.compileShader=()=>{};
 gl.getShaderParameter=()=>true;gl.getShaderInfoLog=()=>'';
 gl.attachShader=(program,shader)=>{if(!programShaders.has(program))programShaders.set(program,[]);programShaders.get(program).push(shader);};
 gl.linkProgram=()=>{};gl.getProgramParameter=()=>true;gl.getProgramInfoLog=()=>'';gl.useProgram=program=>currentProgram=program;
 gl.getShaderPrecisionFormat=()=>({precision:options.noHighp?0:23});
 gl.UNSIGNED_INT=5125;
 gl.getParameter=name=>name===gl.MAX_TEXTURE_IMAGE_UNITS?8:options.maxTargetSize||2048;gl.getExtension=name=>name==='OES_element_index_uint'&&options.uint32Indices?{}:null;
 gl.bindBuffer=(target,buffer)=>{if(buffer){assert(state.resources.Buffer?.has(buffer));assert(!state.deletes.Buffer?.has(buffer));}state.boundBuffers[target]=buffer;};
 gl.bufferData=(target,data,usage)=>{
  const buffer=state.boundBuffers[target];assert(buffer,'Buffer upload requires the intended bound buffer');
  const numeric=typeof data==='number';
  if(numeric){assert(Number.isInteger(data)&&data>0);assert.equal(usage,gl.DYNAMIC_DRAW,'Visible EBO storage uses native size allocation');}
  else{assert(ArrayBuffer.isView(data));assert(data.every(Number.isFinite));}
  const byteLength=numeric?data:data.byteLength;
  const storage={byteLength,usage,bytes:target===gl.ELEMENT_ARRAY_BUFFER?new Uint8Array(byteLength):null};
  if(storage.bytes&&!numeric)storage.bytes.set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));
  state.bufferStorage.set(buffer,storage);state.bufferUploads.push({buffer,target,byteLength,usage,numeric});
  if(numeric&&options.dynamicAllocationError)pendingError=1285;
 };
 gl.bufferSubData=(target,offset,data)=>{
  assert(ArrayBuffer.isView(data));assert(data.every(Number.isFinite));
  const buffer=state.boundBuffers[target],storage=state.bufferStorage.get(buffer);assert(storage,'Sub-upload requires allocated storage');
  assert(Number.isInteger(offset)&&offset>=0&&offset+data.byteLength<=storage.byteLength,'Sub-upload must stay within its allocation');
  if(target===gl.ELEMENT_ARRAY_BUFFER){assert(data instanceof Uint16Array||options.uint32Indices&&data instanceof Uint32Array);assert.equal(offset%data.BYTES_PER_ELEMENT,0);}
  if(storage.bytes)storage.bytes.set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength),offset);
  state.subUploads.push({buffer,target,offset,byteLength:data.byteLength});
 };
 gl.getAttribLocation=(program,name)=>['aPosition','aNormal','aColor','aWind','aMaterial'].indexOf(name);
 gl.enableVertexAttribArray=()=>{};gl.disableVertexAttribArray=()=>{};gl.vertexAttrib1f=()=>{};gl.vertexAttribPointer=()=>{};
 gl.getUniformLocation=(program,name)=>{
  const declarations=(programShaders.get(program)||[]).map(shader=>shaderSources.get(shader)).join('\n');
  return new RegExp('uniform\\s+(?:(?:lowp|mediump|highp)\\s+)?\\w+\\s+'+name+'\\s*;').test(declarations)?{program,name}:null;
 };
 const uniform=(u,value)=>{if(u===null)return;assert(u&&u.program===currentProgram);state.uniforms.push({name:u.name,value});};
 gl.uniformMatrix4fv=(u,transpose,data)=>{assert.equal(transpose,false);assert(data.every(Number.isFinite));uniform(u,Array.from(data));};
 gl.uniform3fv=(u,v)=>{assert(Array.from(v).every(Number.isFinite));uniform(u,Array.from(v));};gl.uniform2fv=gl.uniform3fv;
 gl.uniform1f=(u,v)=>{assert(Number.isFinite(v));uniform(u,v);};gl.uniform1i=gl.uniform1f;
 gl.uniform2f=(u,a,b)=>{assert(Number.isFinite(a));assert(Number.isFinite(b));uniform(u,[a,b]);};
 gl.activeTexture=unit=>activeTexture=unit-gl.TEXTURE0;
 gl.bindTexture=(target,texture)=>state.boundTextures[activeTexture]=texture;
 gl.texParameteri=()=>{};gl.generateMipmap=()=>{};gl.pixelStorei=()=>{};
 gl.texImage2D=(...args)=>{state.uploads.push({unit:activeTexture,texture:state.boundTextures[activeTexture],args});if(options.shadowAllocationError&&activeTexture===3)pendingError=1285;};
 gl.bindFramebuffer=(target,value)=>currentFramebuffer=value;
 gl.bindRenderbuffer=()=>{};gl.renderbufferStorage=()=>{};gl.framebufferTexture2D=()=>{};gl.framebufferRenderbuffer=()=>{};
 gl.checkFramebufferStatus=()=>options.badFramebuffer?0:gl.FRAMEBUFFER_COMPLETE;
 gl.enable=()=>{};gl.disable=()=>{};gl.clearColor=()=>{};gl.clear=mask=>state.clears.push({framebuffer:currentFramebuffer,mask});gl.viewport=()=>{};gl.colorMask=()=>{};gl.depthMask=()=>{};gl.depthFunc=()=>{};gl.polygonOffset=()=>{};gl.cullFace=()=>{};
 gl.drawArrays=(mode,start,count)=>{assert(count>0);state.draws.push({framebuffer:currentFramebuffer,count,program:currentProgram});};
 gl.drawElements=(mode,count,type,offset)=>{assert(count>0);assert(type===gl.UNSIGNED_SHORT||options.uint32Indices&&type===gl.UNSIGNED_INT);const indexBytes=type===gl.UNSIGNED_INT?4:2;assert.equal(offset%indexBytes,0);
  const indexBuffer=state.boundBuffers[gl.ELEMENT_ARRAY_BUFFER],storage=state.bufferStorage.get(indexBuffer);
  assert(storage&&offset+count*indexBytes<=storage.byteLength,'Indexed draw must use allocated index storage');
  state.draws.push({framebuffer:currentFramebuffer,count,indexBuffer,offset,type,program:currentProgram});};
 gl.isContextLost=()=>false;gl.getError=()=>{const result=pendingError;pendingError=0;return result;};
 const canvas={state,images,gl,queue,getContext:(kind,contextOptions)=>{assert.equal(kind,'webgl');state.contextOptions=contextOptions;return gl;},requestAnimationFrame:fn=>{queue.set(++id,fn);return id;},cancelAnimationFrame:key=>queue.delete(key),flush(time){const fns=[...queue.values()];queue.clear();for(const fn of fns)fn(time);}};
 if(!options.noImage)canvas.createImage=()=>{const image={width:1024,height:1024,onload:null,onerror:null,src:''};images.push(image);return image;};
 return canvas;
}
function disposeAndCheck(viewer,canvas){
 viewer.destroy();const counts=Object.fromEntries(Object.entries(canvas.state.deletes).map(([key,set])=>[key,set.size]));
 viewer.destroy();assert.deepEqual(Object.fromEntries(Object.entries(canvas.state.deletes).map(([key,set])=>[key,set.size])),counts);
 for(const [kind,allocated] of Object.entries(canvas.state.resources))assert.equal(canvas.state.deletes[kind]?.size||0,allocated.size,'All '+kind+' resources must be deleted');
 assert.equal(canvas.queue.size,0);
}
module.exports={nativeCanvas,disposeAndCheck};
