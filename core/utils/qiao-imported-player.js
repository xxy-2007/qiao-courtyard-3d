'use strict';
const {RIG,createPose,solvePlayerPose}=require('./qiao-player-motion');
const {withOccludedPlayer}=require('./qiao-player-occlusion');
const {createPlayerResourceLoader}=require('./qiao-player-resources');
// One optional textured actor. Its asset package never blocks the courtyard,
// and all articulation happens in a small WebGL1 vertex shader.
// v3 retains the corrected -Z front and separates the low hands from legs.
// A versioned path prevents stale skin masks from returning on the phone.
const ASSET={packageName:'qiao_player',mesh:'qiao_player/assets/player-motion-v3.bin',color:'/qiao_player/assets/player-color-mobile-1024-v4.jpg',lowColor:'/qiao_player/assets/player-color-mobile-512-v4.jpg'};
const PLAYER_ASSET_VERSION='2026.11.19-detectives';
const MAGIC=0x56415051,STRIDE=10,HEADER=24;
function binaryBytes(value){
 if(value&&ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
 if(value&&Object.prototype.toString.call(value)==='[object ArrayBuffer]')return new Uint8Array(value);
 throw new Error('PLAYER_BINARY_REQUIRED');
}
function decodePlayerMesh(value){
 const bytes=binaryBytes(value);
 if(bytes.byteLength<HEADER||bytes.byteLength>1950000)throw new Error('PLAYER_BINARY_LENGTH');
 const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const count=h.getUint32(8,true),indexCount=h.getUint32(12,true);
 if(h.getUint32(0,true)!==MAGIC||h.getUint32(4,true)!==1||h.getUint32(16,true)!==STRIDE||h.getUint32(20,true)!==2)throw new Error('PLAYER_BINARY_FORMAT');
 if(!count||count>65535||!indexCount||indexCount%3||indexCount>120000||HEADER+count*40+indexCount*2!==bytes.byteLength)throw new Error('PLAYER_BINARY_COUNTS');
 // Native callbacks can return an isolated-realm buffer. Copy only unaligned
 // views; the ordinary packaged ArrayBuffer needs no second mesh allocation.
 const aligned=bytes.byteOffset%4?new Uint8Array(bytes):bytes;
 const vertices=new Float32Array(aligned.buffer,aligned.byteOffset+HEADER,count*STRIDE);
 const indices=new Uint16Array(aligned.buffer,aligned.byteOffset+HEADER+count*40,indexCount);
 for(let i=0;i<vertices.length;i+=STRIDE){
  for(let k=0;k<STRIDE;k++)if(!Number.isFinite(vertices[i+k]))throw new Error('PLAYER_VERTEX_INVALID');
  if(Math.abs(vertices[i])>1.2||vertices[i+1]<-.05||vertices[i+1]>2||Math.abs(vertices[i+2])>1.2)throw new Error('PLAYER_BOUNDS_INVALID');
  if(Math.hypot(vertices[i+3],vertices[i+4],vertices[i+5])<.01||vertices[i+6]<-.01||vertices[i+6]>1.01||vertices[i+7]<-.01||vertices[i+7]>1.01)throw new Error('PLAYER_SURFACE_INVALID');
  if(vertices[i+8]<0||vertices[i+8]>4||vertices[i+8]%1||vertices[i+9]<0||vertices[i+9]>1)throw new Error('PLAYER_LIMB_INVALID');
 }
 let sole=Infinity,crown=-Infinity;
 for(let i=0;i<indices.length;i++){
  if(indices[i]>=count)throw new Error('PLAYER_INDEX_INVALID');
  const y=vertices[indices[i]*STRIDE+1];
  sole=Math.min(sole,y);crown=Math.max(crown,y);
 }
 return{vertices,indices,vertexCount:count,indexCount,triangles:indexCount/3,rest:{sole,crown}};
}
const vertexSource=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUV;
attribute vec2 aLimb;
uniform mat4 uViewProjection;
uniform mat4 uShadowVP;
uniform vec3 uPosition;
uniform float uYaw;
uniform float uActorScale;
uniform vec3 uLeftLeg;
uniform vec3 uRightLeg;
uniform vec3 uLeftArm;
uniform vec3 uRightArm;
uniform vec3 uBody;
uniform float uBreath;
uniform float uSway;
varying mediump vec2 vUV;
varying mediump vec3 vNormal;
varying highp vec3 vWorld;
varying highp vec3 vShadow;
vec3 turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 roll(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}
vec3 swivel(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
void main(){
 vec3 p=aPosition,n=aNormal;
 float code=aLimb.x,weight=aLimb.y;
 if(code>.5&&code<2.5){
  float side=code<1.5?-1.0:1.0;vec3 arm=code<1.5?uLeftArm:uRightArm;
  vec3 shoulder=vec3(side*.255,1.29,0.0),elbow=vec3(side*.305,1.015,0.0);
  float bend=arm.y*(1.0-smoothstep(.97,1.065,aPosition.y))*weight;
  p=elbow+turn(p-elbow,bend);n=turn(n,bend);
  p=shoulder+turn(p-shoulder,arm.x*weight);n=turn(n,arm.x*weight);
  p=shoulder+roll(p-shoulder,arm.z*weight);n=roll(n,arm.z*weight);
 }else if(code>2.5){
  float side=code<3.5?-1.0:1.0;
  float insetT=clamp((aPosition.y-${RIG.insetFoot.toFixed(3)})/${(RIG.insetHip-RIG.insetFoot).toFixed(3)},0.0,1.0);
  float inset=${RIG.legInset.toFixed(3)}*(1.0-insetT*insetT*(3.0-2.0*insetT));
  p.x-=side*inset*weight;
  n.y-=side*${RIG.legInset.toFixed(3)}*6.0*insetT*(1.0-insetT)/${(RIG.insetHip-RIG.insetFoot).toFixed(3)}*weight*n.x;
  vec3 leg=code<3.5?uLeftLeg:uRightLeg;
  float ankle=leg.z*(1.0-smoothstep(.14,.205,aPosition.y))*weight;
  float knee=leg.y*(1.0-smoothstep(.405,.495,aPosition.y))*weight;
  vec3 joint=vec3(p.x,.115,0.0);
  p=joint+turn(p-joint,ankle);n=turn(n,ankle);
  joint=vec3(p.x,.45,0.0);p=joint+turn(p-joint,knee);n=turn(n,knee);
  joint=vec3(p.x,.84,0.0);p=joint+turn(p-joint,leg.x*weight);n=turn(n,leg.x*weight);
 }
 // Keep feet fixed while shoulders counter-rotate and the chest breathes.
 float upper=smoothstep(.78,1.30,aPosition.y);vec3 waist=vec3(0.0,.84,0.0);
 p=waist+turn(p-waist,uBody.y*upper);n=turn(n,uBody.y*upper);
 p=waist+swivel(p-waist,uBody.z*upper);n=swivel(n,uBody.z*upper);
 p=waist+roll(p-waist,uSway*upper);n=roll(n,uSway*upper);
 p.y+=uBody.x+uBreath*upper;
 // Scale the posed local body around its foot origin before world placement.
 // Both the opaque and hidden-only passes therefore share the same outline.
 p=swivel(p*uActorScale,uYaw)+uPosition;n=swivel(n,uYaw);
 vUV=aUV;vNormal=n;vWorld=p;
 vShadow=(uShadowVP*vec4(p,1.0)).xyz*.5+.5;vShadow.z-=.0018;
 gl_Position=uViewProjection*vec4(p,1.0);
}`;
const fragmentSource=`
precision highp float;
uniform sampler2D uColor;
uniform sampler2D uShadow;
uniform float uHasShadow;
uniform vec3 uSun;
uniform vec3 uEye;
uniform float uNight;
uniform float uOccluded;
varying mediump vec2 vUV;
varying mediump vec3 vNormal;
varying highp vec3 vWorld;
varying highp vec3 vShadow;
void main(){
 if(uOccluded>.5){vec3 n=normalize(vNormal),view=normalize(uEye-vWorld);float rim=pow(1.0-abs(dot(n,view)),2.0);gl_FragColor=vec4(mix(vec3(.49,.84,.81),vec3(.84,1.0,.94),rim),mix(.26,.58,rim));return;}
 vec3 albedo=texture2D(uColor,vUV).rgb;albedo*=albedo;
 vec3 n=normalize(vNormal),view=normalize(uEye-vWorld);
 float sun=max(dot(n,uSun),0.0),visible=1.0;
 if(uHasShadow>.5&&vShadow.x>.001&&vShadow.x<.999&&vShadow.y>.001&&vShadow.y<.999&&vShadow.z>0.0&&vShadow.z<1.0){
  vec4 depth=texture2D(uShadow,vShadow.xy);visible=step(vShadow.z,depth.a+depth.b/255.0);
 }
 vec3 ambient=mix(vec3(.46,.50,.55),vec3(.22,.27,.36),uNight);
 vec3 direct=mix(vec3(1.12,1.02,.88),vec3(.36,.43,.58),uNight)*sun*mix(.15,1.0,visible);
 float rim=pow(1.0-max(dot(n,view),0.0),3.0)*.055;
 vec3 light=albedo*(ambient+direct)+vec3(.56,.64,.70)*rim;
 light=light/(light+vec3(.50));gl_FragColor=vec4(sqrt(max(light,vec3(0.0))),1.0);
}`;
function createImportedPlayerAvatar(gl,canvas,options){
 options=options||{};const api=options.wxApi;let source=options.source||ASSET;
 let status='loading',disposed=false,timer=null,image=null,program=null,texture=null,vertexBuffer=null,indexBuffer=null,indexCount=0,triangles=0,imageGeneration=0,usedLow=false;
 const started=Date.now(),loaders=[],imageAttempts=[],diagnostic={version:source.version||PLAYER_ASSET_VERSION,detective:source.id||'male',stage:'package',code:'',detail:'',progress:0,textureWidth:0,textureHeight:0,resourceSource:source.embedded?'embedded-package-js':'package-files'};
 let attributes=[],uniforms={};const pose=createPose();
 const safe=value=>String(value&& (value.errMsg||value.message)||value||'').replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/g,'[内嵌人物贴图]').replace(/\b(?:sk|ark)-[a-z0-9_-]{8,}\b/gi,'[已隐藏密钥]').replace(/\b(?:authorization|api[-_ ]?key|token|secret|password)\s*[:=]\s*(?:bearer\s+)?[^\s,;]+/gi,'凭据=[已隐藏]').slice(0,300);
 const snapshot=()=>({...diagnostic,status,triangles,elapsedMs:Date.now()-started,attempts:loaders.flatMap(loader=>(loader.snapshot().attempts||[])).concat(imageAttempts).slice(-24)});
 const notify=()=>{if(options.onStatus)options.onStatus(snapshot());};
 const stage=(name,extra)=>{diagnostic.stage=name;Object.assign(diagnostic,extra||{});notify();};
 const releaseLoads=()=>{for(const loader of loaders)loader.release();};
 const release=()=>{
  if(image){image.onload=null;image.onerror=null;image=null;}
  if(vertexBuffer){gl.deleteBuffer(vertexBuffer);vertexBuffer=null;}
  if(indexBuffer){gl.deleteBuffer(indexBuffer);indexBuffer=null;}
  if(texture){gl.deleteTexture(texture);texture=null;}
  if(program){gl.deleteProgram(program);program=null;}
 };
 const fail=(code,detail)=>{if(disposed||status==='failed')return;status='failed';diagnostic.code=/^PLAYER_[A-Z0-9_]+$/.test(code||'')?code:'PLAYER_LOAD_FAILED';diagnostic.detail=safe(detail||code);clearTimeout(timer);timer=null;imageGeneration++;for(const loader of loaders)loader.cancel();release();notify();};
 const live=()=>!disposed&&status==='loading';
 const clearGLErrors=()=>{const errors=[];if(gl.getError)for(let i=0;i<8;i++){const code=gl.getError();if(!code)break;errors.push(code);}if(errors.length)diagnostic.previousGLErrors=errors;};
 function loadResource(asset,onLoaded){
  const loader=createPlayerResourceLoader(api,asset,{timeouts:options.timeouts,onStage:event=>{if(live())stage(event.stage,{progress:event.progress||0});}},(error,result)=>{
   if(!live()){if(result)result.release();return;}
   if(error){fail(error.code||'PLAYER_READ_FAILED',error);return;}
   try{onLoaded(result);}catch(e){fail(e.code||e.message||'PLAYER_GPU_FAILED',e);}
  });
  loaders.push(loader);if(!live()){if(status==='ready')loader.release();else loader.cancel();}
 }
 function lowerTexture(reason){
  if(!live()||usedLow||!source.lowColor)return false;
  usedLow=true;diagnostic.textureFallback=safe(reason);imageGeneration++;clearTimeout(timer);timer=null;
  if(image){image.onload=null;image.onerror=null;image=null;}
  if(texture){gl.deleteTexture(texture);texture=null;}
  loadResource({...source,mesh:'',color:source.lowColor},result=>startImages(result.colorPaths));return true;
 }
 function startImages(paths){
  const candidates=Array.from(new Set(paths||[]));let index=0;
  function next(lastError){
   if(!live())return;
   if(index>=candidates.length){if(!lowerTexture(lastError||'PLAYER_IMAGE_FAILED'))fail('PLAYER_IMAGE_FAILED',lastError||'人物贴图无法解码');return;}
   const path=candidates[index++],generation=++imageGeneration,entry={method:'image',pathMode:/^data:image/.test(path)?'embedded-data':/^(wxfile:|https?:\/\/usr|\/usr)/.test(path)?'local':'package',file:/^data:image/.test(path)?'embedded-texture':path.split('/').pop()};
   stage('image',{progress:0});
   if(image){image.onload=null;image.onerror=null;}image=canvas.createImage();const current=image;
   const rejected=reason=>{
    if(!live()||generation!==imageGeneration)return;
    clearTimeout(timer);timer=null;current.onload=null;current.onerror=null;image=null;entry.detail=safe(reason);imageAttempts.push(entry);next(reason);
   };
   current.onerror=event=>rejected(event||'PLAYER_IMAGE_DECODE');
   current.onload=()=>{
    if(!live()||generation!==imageGeneration)return;
    clearTimeout(timer);timer=null;
    try{
     stage('gpu');const width=current.width,height=current.height,max=gl.getParameter&&gl.getParameter(gl.MAX_TEXTURE_SIZE);
     if(!(width>0&&height>0))throw Error('PLAYER_IMAGE_DIMENSIONS');
     if(Number.isFinite(max)&&max>0&&(width>max||height>max)){
      current.onload=null;current.onerror=null;image=null;
      if(lowerTexture('PLAYER_TEXTURE_TOO_LARGE'))return;throw Error('PLAYER_TEXTURE_TOO_LARGE');
     }
     clearGLErrors();if(!texture)texture=gl.createTexture();if(!texture)throw Error('PLAYER_TEXTURE_ALLOCATION');
     gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
     if(gl.pixelStorei)gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,current);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     if((width&(width-1))===0&&(height&(height-1))===0){gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}
     const code=gl.getError&&gl.getError();if(code){diagnostic.glError=code;throw Error('PLAYER_TEXTURE_ALLOCATION');}
     current.onload=null;current.onerror=null;image=null;diagnostic.textureWidth=width;diagnostic.textureHeight=height;diagnostic.stage='ready';diagnostic.code='';diagnostic.detail='';status='ready';releaseLoads();notify();
    }catch(e){
     if(current){current.onload=null;current.onerror=null;}image=null;
     if(!lowerTexture(e.message))fail(e.message||'PLAYER_TEXTURE_ALLOCATION',e);
    }
   };
   timer=setTimeout(()=>rejected('PLAYER_IMAGE_TIMEOUT'),options.timeouts&&options.timeouts.image||20000);
   try{current.src=path;}catch(e){rejected(e);}
  }
  next();
 }
 function upload(mesh){
  const shaders=[];
  try{
   stage('gpu');clearGLErrors();
   const high=gl.getShaderPrecisionFormat&&gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT),precision=high&&high.precision?'highp':'mediump';
   diagnostic.precision=precision;
   program=gl.createProgram();if(!program)throw Error('PLAYER_PROGRAM');
   for(const[type,sourceCode]of[[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(type);if(!shader)throw Error('PLAYER_SHADER');shaders.push(shader);
    gl.shaderSource(shader,sourceCode.replace(/highp/g,precision));gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){diagnostic.shaderDetail=safe(gl.getShaderInfoLog&&gl.getShaderInfoLog(shader));throw Error('PLAYER_COMPILE');}gl.attachShader(program,shader);
   }
   gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){diagnostic.shaderDetail=safe(gl.getProgramInfoLog&&gl.getProgramInfoLog(program));throw Error('PLAYER_LINK');}
   attributes=['aPosition','aNormal','aUV','aLimb'].map(name=>gl.getAttribLocation(program,name));
   if(attributes.some(a=>a<0))throw Error('PLAYER_ATTRIBUTES');
   for(const name of['uViewProjection','uShadowVP','uPosition','uYaw','uActorScale','uLeftLeg','uRightLeg','uLeftArm','uRightArm','uBody','uBreath','uSway','uColor','uShadow','uHasShadow','uSun','uEye','uNight','uOccluded'])uniforms[name]=gl.getUniformLocation(program,name);
   vertexBuffer=gl.createBuffer();indexBuffer=gl.createBuffer();texture=gl.createTexture();if(!vertexBuffer||!indexBuffer||!texture)throw Error('PLAYER_ALLOCATION');
   gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
   if(gl.getError&&gl.getError())throw Error('PLAYER_BUFFER_ALLOCATION');
   indexCount=mesh.indexCount;triangles=mesh.triangles;diagnostic.rest=mesh.rest;
  }finally{for(const shader of shaders)gl.deleteShader(shader);}
 }
 const handle={
  get ready(){return !disposed&&status==='ready';},get status(){return status;},getDiagnostic:snapshot,
  draw(frame,player,animation,lighting){
   if(disposed||status!=='ready')return 0;
   const a=animation||{},l=lighting||{};
   try{
    gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);
    const sizes=[3,3,2,2],offsets=[0,12,24,32];
    for(let i=0;i<attributes.length;i++){gl.enableVertexAttribArray(attributes[i]);gl.vertexAttribPointer(attributes[i],sizes[i],gl.FLOAT,false,40,offsets[i]);}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
    gl.uniformMatrix4fv(uniforms.uViewProjection,false,frame.viewProjection);gl.uniformMatrix4fv(uniforms.uShadowVP,false,l.shadowMatrix||frame.viewProjection);
    const renderScale=Number.isFinite(l.scale)&&l.scale>0?l.scale:1;
    gl.uniform3fv(uniforms.uPosition,[player.x,player.y-(l.sole||0)*renderScale,player.z]);gl.uniform1f(uniforms.uYaw,Number.isFinite(a.renderYaw)?a.renderYaw:Number.isFinite(a.facingYaw)?a.facingYaw:player.yaw||0);
    gl.uniform1f(uniforms.uActorScale,renderScale);
    solvePlayerPose(a,pose);
    gl.uniform3fv(uniforms.uLeftLeg,pose.leftLeg);gl.uniform3fv(uniforms.uRightLeg,pose.rightLeg);
    gl.uniform3fv(uniforms.uLeftArm,pose.leftArm);gl.uniform3fv(uniforms.uRightArm,pose.rightArm);gl.uniform3fv(uniforms.uBody,pose.body);
    gl.uniform1f(uniforms.uBreath,pose.breath);gl.uniform1f(uniforms.uSway,pose.sway);
    gl.uniform3fv(uniforms.uEye,frame.eye);gl.uniform3fv(uniforms.uSun,l.sun||[.433013,.707107,.559017]);gl.uniform1f(uniforms.uNight,Math.max(0,Math.min(1,l.night||0)));
    gl.uniform1f(uniforms.uOccluded,l.occluded?1:0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(uniforms.uColor,0);
    const shadow=l.shadowTexture;gl.uniform1f(uniforms.uHasShadow,shadow&&l.shadowMatrix?1:0);
    if(shadow){gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.uniform1i(uniforms.uShadow,3);}
    // Both passes share skin, pose, texture, transforms and attribute bindings.
    if(l.outline&&!l.occluded){withOccludedPlayer(gl,()=>{gl.uniform1f(uniforms.uOccluded,1);gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);return triangles;});gl.uniform1f(uniforms.uOccluded,0);}
    gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);return triangles;
   }catch(e){diagnostic.stage='render';fail('PLAYER_DRAW_FAILED',e);return 0;}finally{for(const a of attributes)gl.disableVertexAttribArray(a);gl.activeTexture(gl.TEXTURE0);}
  },
  drawOccluded(frame,player,animation,lighting){if(disposed||status!=='ready')return 0;return withOccludedPlayer(gl,()=>handle.draw(frame,player,animation,{...(lighting||{}),occluded:true}));},
  destroy(){if(disposed)return;disposed=true;status='disposed';imageGeneration++;clearTimeout(timer);timer=null;for(const loader of loaders)loader.cancel();release();}
 };
 if(!api||typeof api.getFileSystemManager!=='function'||!canvas.createImage){fail('PLAYER_API_UNAVAILABLE','当前画布不支持人物文件或贴图读取');return handle;}
 notify();
 const maxTexture=gl.getParameter&&gl.getParameter(gl.MAX_TEXTURE_SIZE);usedLow=!!(source.lowColor&&Number.isFinite(maxTexture)&&maxTexture>0&&maxTexture<1024);
 const start=()=>{if(!live())return;diagnostic.resourceSource=source.embedded?'embedded-package-js':'package-files';try{loadResource({...source,color:usedLow?source.lowColor:source.color},result=>{upload(decodePlayerMesh(result.data));startImages(result.colorPaths);});}catch(e){fail('PLAYER_LOAD_FAILED',e);}};
 if(!source.embedded&&typeof require.async==='function'){
  stage('module');timer=setTimeout(()=>{if(live())fail('PLAYER_MODULE_TIMEOUT','人物代码资源包加载超时');},options.timeouts&&options.timeouts.package||90000);
  try{
   require.async('../pages/qiaoarchitecture/player-model-pack.js').then(pack=>{
    if(!live())return;clearTimeout(timer);timer=null;source={...source,embedded:pack};start();
   },e=>{if(!live())return;clearTimeout(timer);timer=null;diagnostic.moduleDetail=safe(e);start();});
  }catch(e){clearTimeout(timer);timer=null;diagnostic.moduleDetail=safe(e);start();}
 }else start();
 return handle;
}
module.exports={ASSET,PLAYER_ASSET_VERSION,MAGIC,STRIDE,HEADER,decodePlayerMesh,createImportedPlayerAvatar,vertexSource,fragmentSource};
