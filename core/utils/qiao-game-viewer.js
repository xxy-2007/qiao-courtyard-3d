'use strict';
const { createGameWorld } = require('./qiao-game-world');
const { createTreasureMeshes } = require('./qiao-treasures');
const { QiaoAdventure,indexBakedArchitecture } = require('./qiao-adventure');
const { createStorySites } = require('./qiao-story-sites');
const materials = require('./qiao-fast-materials');
const cinematicMaterials=require('./qiao-cinematic-materials');
const renderLook=require('./qiao-render-look');
const {createChaseCamera,stepChaseCamera,selectCameraObstacles}=require('./qiao-cinematic-camera');
const {createIsometricCamera,stepIsometricCamera,buildIsometricCutaway}=require('./qiao-isometric-camera');
const {createDioramaRings}=require('./qiao-diorama-rings');
const {createPlayerAnimation,stepPlayerAnimation,createPlayerAvatarMesh,fitPlayerHeight,FALLBACK_REST}=require('./qiao-player-model');
const {createImportedPlayerAvatar}=require('./qiao-imported-player');
const {createPose,solvePlayerPose}=require('./qiao-player-motion');
const {withOccludedPlayer,currentRoomRoofCut}=require('./qiao-player-occlusion');
const {projectScreenGround,chooseDestination,followRoute}=require('./qiao-cinematic-navigation');
const {createMaterialNoiseTextureData}=require('./qiao-material-textures');
const {indexRenderMesh}=require('./qiao-indexed-mesh');
const {applySurfaceDepth}=require('./qiao-surface-depth');
const {createGlobalIndexBatch,mergeIndexRanges}=require('./qiao-global-index');
const {createOrbitMotion,stepOrbitMotion}=require('./qiao-orbit-motion');
const daylight=require('./qiao-daylight');
const visualConfig=require('./qiao-visual-config');
const skyMaterials=require('./qiao-sky');
const performanceConfig=require('./qiao-performance-config');
const {resolveVisualState,createAtmosphereFX}=require('./qiao-atmosphere');
const {buildInteriorLighting,bindWindowLightSources}=require('./qiao-interior-lighting');
const {buildWallOccluders}=require('./qiao-occlusion');
const {buildVisibilityBatches,selectVisibilityBatches,createResidentRanges}=require('./qiao-visibility-batches');
const visibilityGuard=require('./qiao-visibility-guard');
const {buildRenderChunks,extractFrustum,boundsVisible,visibleChunks,meshBounds}=require('./qiao-render-chunks');
const {prepareSupplementalSurfaces}=require('./qiao-supplemental-surfaces');
const {createScreenFuMesh}=require('./qiao-screen-inscription');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function multiply(a,b){
 const out=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
 return out;
}
function perspective(aspect,degrees){
 const f=1/Math.tan(degrees*Math.PI/360),near=.045,far=350;
 return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
}
function camera(eye,target){
 const normalize=a=>{const len=Math.hypot(...a)||1;return a.map(v=>v/len);};
 const z=normalize(eye.map((v,i)=>v-target[i]));
 const x=normalize([z[2],0,-z[0]]);
 const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function placedMesh(mesh,spot){
 const src=mesh.vertices,out=new Float32Array(src.length),angle=spot.rotation||0,c=Math.cos(angle),s=Math.sin(angle);
 for(let i=0;i<src.length;i+=9){
  out[i]=spot.x+c*src[i]+s*src[i+2];out[i+1]=spot.y+src[i+1];out[i+2]=spot.z-s*src[i]+c*src[i+2];
  out[i+3]=c*src[i+3]+s*src[i+5];out[i+4]=src[i+4];out[i+5]=-s*src[i+3]+c*src[i+5];
  out[i+6]=src[i+6];out[i+7]=src[i+7];out[i+8]=src[i+8];
 }
 return out;
}
// Story grading is vertex-only and leaves the existing atlas/shadow lookup
// unchanged. Zero story strength reproduces the original roaming renderer.
function storyVertexSource(source){
 return source.replace('uniform float uIndoorAmbient;',`varying mediump vec3 vStoryPosition;
uniform float uIndoorAmbient;
uniform vec4 uAtmosWindow;
uniform vec4 uHandLight;
uniform vec4 uHandLightBounds;
uniform float uStoryEnabled;
uniform vec3 uStoryTint;
uniform vec3 uStorySkyLow;
uniform vec3 uStorySkyHigh;`)
 .replace('vec3 p=aPosition;','vec3 p=aPosition;vStoryPosition=p;')
 .replace('vColor=mix(vec3(.70,.78,.81),vec3(.28,.49,.68),altitude);',`vColor=mix(vec3(.70,.78,.81),vec3(.28,.49,.68),altitude);
  if(uStoryEnabled>.5)vColor=mix(uStorySkyLow,uStorySkyHigh,altitude);`)
 .replace('vec3 n=normalize(aNormal);',`// Small oil lamps and their authored floor bounce use emissive vertex color.
 // Their depth test stays enabled, so walls naturally hide this guide.
 if(aMaterial>9.5&&aMaterial<10.5){vColor=aColor;gl_Position=uViewProjection*vec4(p,1.0);return;}
 vec3 n=normalize(aNormal);`)
 .replace('vColor=base*light;vDirect=base*direct;',`vColor=base*light;vDirect=base*direct;
 if(uStoryEnabled>.5){vColor*=uStoryTint;vDirect*=uStoryTint;}
 if(aWind<-.5)vColor+=uAtmosWindow.rgb*uAtmosWindow.a*.72;
 else if(aWind<0.0){float shade=mix(1.0,.32,uAtmosWindow.a);vColor*=shade;vDirect*=shade;}
 if(uHandLight.w>0.0 && p.x>=uHandLightBounds.x && p.z>=uHandLightBounds.y && p.x<=uHandLightBounds.z && p.z<=uHandLightBounds.w){
  vec3 toLamp=uHandLight.xyz-p;
  float d2=dot(toLamp,toLamp);
  vColor+=base*vec3(1.0,.64,.28)*uHandLight.w*(1.-smoothstep(.0,27.,d2))*(.12+max(.0,dot(n,toLamp*inversesqrt(max(.001,d2)))))/(1.+d2);
 }`);
}
function storyFragmentSource(source){
 return source.replace('void main(){',`varying mediump vec3 vStoryPosition;
uniform float uStoryReveal;
uniform vec3 uChaseCutBoxMin;
uniform vec3 uChaseCutBoxMax;
uniform float uChaseEnabled;
uniform float uPlayerOcclusion;
uniform float uRoomInteriorCut;
uniform float uRoomRoofY;
void main(){
 if(uPlayerOcclusion>.5){gl_FragColor=vec4(.56,.90,.86,.38);return;}
 if(uRoomInteriorCut>.5&&vStoryPosition.y>uRoomRoofY&&vStoryPosition.x>uChaseCutBoxMin.x-.25&&vStoryPosition.x<uChaseCutBoxMax.x+.25&&vStoryPosition.z>uChaseCutBoxMin.z-.25&&vStoryPosition.z<uChaseCutBoxMax.z+.25)discard;
 if(uChaseEnabled>.5&&vStoryPosition.x>uChaseCutBoxMin.x&&vStoryPosition.x<uChaseCutBoxMax.x&&
 vStoryPosition.z>uChaseCutBoxMin.z&&vStoryPosition.z<uChaseCutBoxMax.z&&vStoryPosition.y>uChaseCutBoxMin.y&&vStoryPosition.y<uChaseCutBoxMax.y){
 if(uRoomInteriorCut<.5||vStoryPosition.y>uRoomRoofY||vStoryPosition.x<uChaseCutBoxMin.x+.60||vStoryPosition.x>uChaseCutBoxMax.x-.60||vStoryPosition.z<uChaseCutBoxMin.z+.60||vStoryPosition.z>uChaseCutBoxMax.z-.60)discard;
 }
 // The shelter cutaway removes only the selected room's upper envelope.
 // The original renderer always sets this to zero.
 if(uStoryReveal>.5&&vStoryPosition.x> -27.0&&vStoryPosition.x< -12.0&&
    vStoryPosition.z> -34.5&&vStoryPosition.z< -24.0&&vStoryPosition.y>1.25)discard;`);
}
const STORY_PALETTES={dusk:{tint:[.98,.82,.71],low:[.78,.57,.38],high:[.30,.38,.51]},night:{tint:[.67,.71,.83],low:[.28,.31,.40],high:[.10,.17,.29]},dawn:{tint:[1,.94,.84],low:[.88,.78,.59],high:[.40,.60,.74]}};
const mixArray=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function storySunMatrix(x,z,extent,direction){
 const eye=[x+direction[0]*110,4+direction[1]*110,z+direction[2]*110],near=.1,far=240;
 const ortho=new Float32Array([2/extent,0,0,0,0,2/extent,0,0,0,0,-2/(far-near),0,0,0,-(far+near)/(far-near),1]);
 return multiply(ortho,camera(eye,[x,4,z]));
}
function storyLampMesh(sites,world){
 const vertices=[];
 function tri(a,b,c,color){
  const u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)||1;
  [a,b,c].forEach(q=>vertices.push(...q,n[0]/length,n[1]/length,n[2]/length,...color));
 }
 function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);}
 function box(x,y,z,w,h,d,color){
  const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
  quad([a,y,e],[b,y,e],[b,t,e],[a,t,e],color);quad([b,y,c],[a,y,c],[a,t,c],[b,t,c],color);
  quad([b,y,e],[b,y,c],[b,t,c],[b,t,e],color);quad([a,y,c],[a,y,e],[a,t,e],[a,t,c],color);
  quad([a,t,e],[b,t,e],[b,t,c],[a,t,c],color);
 }
 const placed=new Set();
 sites.filter(Boolean).forEach(site=>{
  const room=world.rooms.find(r=>r.id===site.roomId);
  let x=site.x,z=site.z,y=site.y||.05;
  if(room){
   const dx=room.visitPoint.x-room.door.x,dz=room.visitPoint.z-room.door.z,length=Math.hypot(dx,dz)||1;
   x=room.door.x+dx/length*.55-dz/length*.46;
   z=room.door.z+dz/length*.55+dx/length*.46;
  }else{x+=.35;z+=.25;}
  const key=Math.round(x*10)+','+Math.round(z*10);if(placed.has(key))return;placed.add(key);
  // A compact standing oil lamp stays beside the opening, leaving its center free.
  box(x,y,z,.24,.055,.24,[.31,.19,.105]);box(x,y+.055,z,.07,.66,.07,[.33,.21,.12]);
  box(x,y+.70,z,.23,.04,.23,[.43,.27,.12]);box(x,y+.75,z,.13,.16,.13,[.98,.69,.29]);
  box(x,y+.92,z,.22,.035,.22,[.39,.23,.11]);
  tri([x-.038,y+.79,z],[x+.038,y+.79,z],[x,y+.94,z],[1,.86,.48]);
  // Three rings mimic a baked warm pool of light. Clamp indoor rings to the
  // real room bounds so a lamp cannot paint a bright disc in the next room.
  const clip=p=>room?[Math.max(room.bounds.minX+.12,Math.min(room.bounds.maxX-.12,p[0])),p[1],Math.max(room.bounds.minZ+.12,Math.min(room.bounds.maxZ-.12,p[2]))]:p;
  for(let ring=0;ring<3;ring++){
   const inner=ring*.29,outer=(ring+1)*.29,color=[[.64,.46,.24],[.55,.405,.23],[.47,.36,.23]][ring];
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6,p=(r,t)=>clip([x+Math.cos(t)*r,y+.009,z+Math.sin(t)*r]);
    quad(p(inner,a),p(outer,a),p(outer,b),p(inner,b),color);
   }
  }
 });
 return new Float32Array(vertices);
}
class QiaoGameViewer {
 constructor(canvas,width,height,pixelRatio,onError,onState,saved,options){
  options=options||{};this.options=options;this.detectiveId=options.detectiveId==='female'?'female':'male';this.cinematicRequested=!!options.cinematic;
  this.visualEnabled=this.cinematicRequested&&options.visualAtmosphere!==false&&visualConfig.enabled!==false;
  this.visualPreset=['day','night'].includes(options.visualPreset)?options.visualPreset:visualConfig.defaultPreset;
  this.visualLowEffects=false;this.visualAdaptiveLow=false;this.visualSlowWindows=0;this.visualRecoverWindows=0;
  const defaultScale=visualConfig.presentation&&visualConfig.presentation.enabled!==false?visualConfig.presentation.playerScale:1;
  this.fallbackPlayerFit=fitPlayerHeight(options.detectiveStandingHeight,FALLBACK_REST,defaultScale);
  this.playerFit=this.fallbackPlayerFit;
  try{const api=options.wxApi||(typeof wx!=='undefined'?wx:null);this.visualDeviceInfo=api?(api.getDeviceInfo?api.getDeviceInfo():api.getSystemInfoSync?api.getSystemInfoSync():{}):{};}catch(e){this.visualDeviceInfo={};}
  this.lowResolutionBudget=resolveVisualState({deviceInfo:this.visualDeviceInfo},visualConfig).hardwareLow;
  this.preserveArchitecture=options.preserveArchitecture!==false;
  this.playerOcclusion=options.playerOcclusion!==false;
  this.diorama=!!options.diorama;this.walkCamera=this.diorama?'isometric':options.walkCamera==='follow'?'follow':'first';this.chaseOptions=this.diorama?{azimuth:Math.PI/4,elevation:40*Math.PI/180,distance:18}:{azimuth:.70,elevation:.76,distance:8.8};
  this.chaseMove={x:0,forward:0};this.navigation=null;this.cinematicQuality=renderLook.normalizeQuality(options.renderQuality);
  this.surfaceWetness=renderLook.LOOK.wetness;
  this.localLightPositions=new Float32Array(16);this.localLightColors=new Float32Array(12);this.localLightBounds=new Float32Array(16);
  this.canvas=canvas;this.onError=onError||(()=>{});this.onState=onState||(()=>{});
  this.gl=canvas.getContext('webgl',performanceConfig.contextAttributes(options.mobilePerformance?this.visualDeviceInfo:{},this.cinematicQuality));
  if(!this.gl)throw new Error('当前设备暂不支持 3D 画布');
  // The HUD and paused courtyard are both textures the size of the visible canvas.
  this.maxMobileSide=Math.min(this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE),this.gl.getParameter(this.gl.MAX_RENDERBUFFER_SIZE))||2048;
  this.frameId=null;this.paused=false;this.disposed=false;this.lastTime=0;this.lastHud=0;
  this.autoRotate=false;this.mode='overview';this.inspected='';this.buffers=[];this.supplementalSurfaces=[];this.storyLighting=null;this.storyLampCount=0;
  this.interactionPreferences={sensitivity:1,reducedMotion:false};this.orbitMotion=null;this.orbitGestureActive=false;
  this.resolutionScale=1;this.resolutionSlowWindows=0;this.resolutionRecoverWindows=0;this.pendingResolutionResize=false;this.reflectionInterval=180;this.frameQuality={sum:0,count:0,warmup:6};this.renderStats={mainTriangles:0,reflectionTriangles:0,drawCalls:0};
  this.resetFrameRate();
  this.renderStats.profile='clear-20261009';
  this.model=(options.createWorld||createGameWorld)({renderDetail:'clear'});this.world=this.model;this.game=new QiaoAdventure(this.model,saved);
  if(options.preparedRender&&this.model.sceneSource&&this.model.thresholds)indexBakedArchitecture(this.model);
  this.wallOccluders=buildWallOccluders(this.model.colliders);
  this.treasures=(options.hideTreasures?[]:createTreasureMeshes()).map(t=>{
   const spot=this.model.treasureSpots.find(s=>s.id===t.id);
   if(!spot)throw new Error('宝物缺少位置：'+t.id);
   const worldVertices=placedMesh(t,spot);return {...t,spot,worldVertices,renderBounds:meshBounds(worldVertices)};
  });
  try{this.initGL();if(this.visualEnabled)this.initAtmosphere();this.startupStep('准备相机与场景',()=>{if(this.diorama||this.options.navigationRings)this.dioramaRings=createDioramaRings(this.gl);this.reset();this.resize(width,height,pixelRatio);if(this.model.getStoryPropMesh)this.setStorySceneState({openExit:false});this.emitState();});this.initImportedPlayer();}
  catch(e){this.destroy();throw e;}
 }
 startupStep(stage,fn){const onProgress=this.options.onStartupStage,start=Date.now();if(onProgress)onProgress({stage,event:'start'});try{return fn();}finally{if(onProgress)onProgress({stage,event:'end',ms:Date.now()-start});}}
 setDetectiveAvatar(id){
  if(this.disposed||!this.options.getDetectiveAssets||(id!=='male'&&id!=='female'))return false;
  if(id===this.detectiveId&&(this.firstPersonHands||this.importedPlayer&&this.importedPlayer.status!=='failed'))return true;
  this.detectiveId=id;return !!this.initImportedPlayer();
 }
 initImportedPlayer(){
  if(this.disposed)return false;
  if(this.options.createFirstPersonHands&&this.walkCamera==='first'){
   const hands=this.options.createFirstPersonHands(this.gl,this.detectiveId);
   if(this.firstPersonHands)this.firstPersonHands.destroy();
   this.firstPersonHands=hands;
   this.playerDiagnostic={status:'ready',stage:'ready',detail:'第一人称双手与随身道具已就绪'};
   if(this.options.onPlayerStatus)this.options.onPlayerStatus(this.playerDiagnostic);
   return true;
  }
  if(this.options.importedPlayer===false)return;
  const wxApi=this.options.wxApi||(typeof wx!=='undefined'?wx:null);
  if(!wxApi||typeof wxApi.getFileSystemManager!=='function')return;
  if(this.importedPlayer)this.importedPlayer.destroy();
  this.playerDiagnostic=null;
  // The actor remains independent of courtyard startup, but failures and
  // progress are now visible and retryable instead of silently permanent.
  this.importedPlayer=createImportedPlayerAvatar(this.gl,this.canvas,{wxApi,source:this.options.getDetectiveAssets?this.options.getDetectiveAssets(this.detectiveId):this.options.playerAssets,onStatus:state=>{
   if(this.disposed)return;this.playerDiagnostic=state;this.renderStats.importedPlayer=state.status;this.renderStats.playerTriangles=state.triangles;
   this.playerFit=state.status==='ready'?fitPlayerHeight(this.options.detectiveStandingHeight,state.rest,this.fallbackPlayerFit.scale):this.fallbackPlayerFit;
   if(this.options.onPlayerStatus)this.options.onPlayerStatus(state);this.requestRender();
  }});
  return true;
 }
 getPlayerDiagnostic(){return this.importedPlayer&&this.importedPlayer.getDiagnostic?this.importedPlayer.getDiagnostic():this.playerDiagnostic||{status:'unavailable',stage:'initialization',code:'PLAYER_UNAVAILABLE',detail:'人物加载器尚未创建'};}
 retryImportedPlayer(){if(this.disposed||this.importedPlayer&&this.importedPlayer.status==='loading')return false;return !!this.initImportedPlayer();}
 initAtmosphere(){
  if(this.disposed||this.atmosphereFX)return;
  try{this.atmosphereFX=createAtmosphereFX(this.gl,this.model,visualConfig,this.interiorLighting&&this.interiorLighting.lights);}catch(e){this.renderStats.atmosphereFallback=String(e.message||e);}
 }
 getVisualState(){
  const state=resolveVisualState({enabled:this.visualEnabled&&this.mode!=='inspect',preset:this.caseLighting?(this.caseLighting.night>.001?'night':'day'):this.visualPreset,lowEffects:this.visualLowEffects,quality:this.cinematicQuality,adaptiveLow:this.visualAdaptiveLow,deviceInfo:this.visualDeviceInfo,cinematic:this.cinematic},visualConfig);
  if(this.caseLighting)state.nightAmount=this.caseLighting.night;
  if(this.atmosphereFX&&!this.atmosphereFX.supported){state.groundFogEnabled=false;state.reason+='；已省略不兼容的透明面片';}
  return state;
 }
 setVisualPreset(preset){this.visualPreset=preset==='day'?'day':'night';this.localLightsSelected=null;this.requestRender();return this.getVisualState();}
 setVisualEffectsEnabled(enabled){this.visualEnabled=!!enabled;if(this.visualEnabled)this.initAtmosphere();this.localLightsSelected=null;this.requestRender();return this.getVisualState();}
 setVisualLowEffects(enabled){this.visualLowEffects=!!enabled;this.localLightsSelected=null;this.requestRender();return this.getVisualState();}
 initGL(){
  const gl=this.gl,shaders=[];
  const progress=this.options.onStartupStage,shaderStart=Date.now();if(progress)progress({stage:'编译场景光影',event:'start'});
  try{
   const compile=(type,source)=>{const shader=gl.createShader(type);shaders.push(shader);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)||'着色器初始化失败');return shader;};
   const highPrecision=gl.getShaderPrecisionFormat&&gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
   const precision=highPrecision&&highPrecision.precision>0?'highp':'mediump';this.fragmentPrecision=precision;
   const link=(vertex,fragment)=>{
    const program=gl.createProgram();try{
     gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex.replace(/highp/g,precision)));
     gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment.replace(/highp/g,precision)));gl.linkProgram(program);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'3D初始化失败');
     return program;
    }catch(error){gl.deleteProgram(program);throw error;}
   };
   const uniformBudget=gl.getParameter&&Number.isFinite(gl.MAX_FRAGMENT_UNIFORM_VECTORS)?gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS):0;
   this.cinematic=false;
   if(this.cinematicRequested&&uniformBudget>=40){
    try{
     const bump=gl.getExtension&&gl.getExtension('OES_standard_derivatives');
     this.program=link(cinematicMaterials.vertexSource,(bump?'#extension GL_OES_standard_derivatives : enable\n#define QIAO_BUMP\n':'')+cinematicMaterials.fragmentSource.replace('void main(){','uniform float uPlayerOcclusion;\nvoid main(){\n if(uPlayerOcclusion>.5){gl_FragColor=vec4(.56,.90,.86,.38);return;}'));
     this.cinematic=true;this.renderStats.bump=!!bump;
    }catch(error){this.renderStats.cinematicFallback=String(error.message||error);}
   }
   if(!this.cinematic)this.program=link(storyVertexSource(materials.vertexSource),storyFragmentSource(materials.fragmentSource));
   if(this.cinematicRequested&&visualConfig.sky.enabled){
    try{this.skyProgram=link(skyMaterials.vertexSource,skyMaterials.fragmentSource);}
    catch(error){this.renderStats.skyFallback=String(error.message||error);}
   }
   this.renderStats.profile=this.cinematic?renderLook.VERSION:'clear-20261009';
  }finally{shaders.forEach(s=>gl.deleteShader(s));if(progress)progress({stage:'编译场景光影',event:'end',ms:Date.now()-shaderStart});}
  gl.useProgram(this.program);
  this.attributes=['aPosition','aNormal','aColor'].map(name=>gl.getAttribLocation(this.program,name));
  this.windAttribute=gl.getAttribLocation(this.program,'aWind');
  this.materialAttribute=gl.getAttribLocation(this.program,'aMaterial');
  this.uniforms={};['uViewProjection','uEye','uForward','uWalk','uTime','uSky','uSkyScale','uClipReflection','uHasReflection','uReflectionVP','uReflection','uReflectionPass','uSkyRight','uSkyUp','uMaterialNoise','uSurfaceAtlas','uHasSurfaceAtlas','uShadow','uShadowVP','uHasShadow','uShadowTexel','uShadowBias','uSunDirection','uIndoorAmbient','uStoryEnabled','uStoryTint','uStorySkyLow','uStorySkyHigh','uStoryReveal','uChaseCutBoxMin','uChaseCutBoxMax','uChaseEnabled','uPlayerOcclusion','uRoomInteriorCut','uRoomRoofY','uHandLight','uHandLightBounds',...cinematicMaterials.uniformNames].forEach(name=>this.uniforms[name]=gl.getUniformLocation(this.program,/^uLocalLight(?:Pos|Color|Bounds)$/.test(name)?name+'[0]':name));
  const prepared=this.options.preparedRender;
  if(prepared){
   this.startupStep('接入预制渲染数据',()=>{
    const mesh=prepared.mesh;
    if(!mesh||!(mesh.vertices instanceof Float32Array)||!(mesh.indices instanceof Uint16Array)||!mesh.chunks||!prepared.visibility)throw new Error('PREPARED_SCENE_INVALID');
    this.renderMesh=mesh;this.visibilityBatches=prepared.visibility;this.renderStats.surfaceDepth={...mesh.surfaceDepth,precomputed:true};this.renderStats.startupProfile='prebaked-lossless';
   });
   this.options.preparedRender=null;
  }else{
   this.renderMesh=this.startupStep('整理建筑材质',()=>indexRenderMesh(buildRenderChunks(this.model,{cellSize:10,classifySurfaceMaterials:true}),{reuseVertices:!!this.options.fastStartup}));
   this.renderStats.startupProfile=this.renderMesh.retainedVertices?'retained-vertices':'deduplicated';
   this.renderStats.surfaceDepth=this.startupStep('准备墙根与檐下层次',()=>applySurfaceDepth(this.renderMesh,this.model.colliders));
   this.visibilityBatches=this.startupStep('准备院落可见区域',()=>buildVisibilityBatches(this.renderMesh,{cellSize:3,heightSize:3}));
  }
  // Keep the exact same authored mesh and culling, but submit its visible
  // indices together where the WebGL1 device supports 32-bit element indices.
  // Allocation/extension failures retain the original local 16-bit path.
  this.globalIndices=false;this.indexType=gl.UNSIGNED_SHORT;this.indexBytes=2;
  try{
   if(gl.getExtension&&gl.getExtension('OES_element_index_uint')&&Number.isFinite(gl.UNSIGNED_INT)){
    this.globalIndexBatch=this.startupStep('整理绘制索引',()=>createGlobalIndexBatch(this.renderMesh,this.visibilityBatches,this.usesMobileRenderBudget()));
    this.globalIndices=true;this.indexType=gl.UNSIGNED_INT;this.indexBytes=4;
   }
  }catch(e){this.globalIndexBatch=null;}
  if(visualConfig.interiorLighting.enabled){
   this.startupStep('安放室内宫灯与门前灯笼',()=>{
    this.interiorLighting=buildInteriorLighting(this.model,visualConfig);
    const lighting=this.interiorLighting;
    this.renderStats.interiorWindows=bindWindowLightSources(this.renderMesh,lighting.lights,this.model,visualConfig,lighting.rooms);
    this.interiorBodyBuffer=this.upload(this.interiorLighting.bodyVertices);
    this.interiorBodyCount=this.interiorLighting.bodyVertices.length/9;
    this.interiorEmissionBuffer=this.upload(this.interiorLighting.emissiveVertices);
    this.interiorEmissionCount=this.interiorLighting.emissiveVertices.length/9;
    // Ordinary material for unlit paper, emissive material for lit shades.
    // Gate lanterns retain their own circuit.
    const tags=new Uint8Array(this.interiorEmissionCount).fill(10);
    for(const circuit of lighting.rooms.values())for(const f of circuit.fixtures){
     f.litTags=new Uint8Array(f.emissionEnd-f.emissionStart).fill(10);
     f.darkTags=new Uint8Array(f.litTags.length);
     if(!circuit.on)tags.fill(0,f.emissionStart,f.emissionEnd);
    }
    this.interiorEmissionTags=this.upload(tags);
    this.renderStats.interiorLampCount=this.interiorLighting.interiorLampCount;
    this.renderStats.entryLanternCount=this.interiorLighting.entryLanternCount;
    this.interiorLighting.bodyVertices=null;
    this.interiorLighting.emissiveVertices=null;
   });
  }
  this.worldBuffer=this.startupStep('传入建筑顶点',()=>this.upload(this.renderMesh.vertices));
  this.worldWindBuffer=this.startupStep('传入枝叶风动',()=>this.upload(this.renderMesh.windWeights));
  this.worldWindBytes=this.renderMesh.windWeights.BYTES_PER_ELEMENT;
  this.worldWindType=this.worldWindBytes===4?gl.FLOAT:gl.UNSIGNED_BYTE;
  this.worldMaterialBuffer=this.startupStep('传入表面材质',()=>this.upload(this.renderMesh.materialKinds));
  this.worldIndexBuffer=this.startupStep('传入绘制索引',()=>this.upload(this.globalIndices?this.globalIndexBatch.worldIndices:this.renderMesh.indices,gl.ELEMENT_ARRAY_BUFFER));
  if(this.globalIndexBatch)this.globalIndexBatch.worldIndices=null;
  this.mainIndexBuffer=gl.createBuffer();
  if(this.mainIndexBuffer){
   const resident=this.usesMobileRenderBudget()&&this.visibilityBatches;
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.mainIndexBuffer);
   if(resident)gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,resident.groupIndexData,gl.STATIC_DRAW);
   else gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.renderMesh.indices.length*this.indexBytes,gl.DYNAMIC_DRAW);
   const allocationError=gl.getError?gl.getError():0;
   if(allocationError){gl.deleteBuffer(this.mainIndexBuffer);this.mainIndexBuffer=null;}
   else{
    this.buffers.push(this.mainIndexBuffer);
    if(resident){
     const ext=this.globalIndices&&gl.getExtension('WEBGL_multi_draw');
     const multi=ext&&typeof ext.multiDrawElementsWEBGL==='function'?ext:null;
     resident.residentRanges=createResidentRanges(resident.groups.length,this.indexBytes,multi,multi?0:performanceConfig.rendering.mobileIndexGap);
     resident.groupIndexData=null;resident.packedIndices=null;this.globalIndexBatch=null;
    }
   }
  }
  // Extra visibility storage is optional on devices with very little GPU memory.
  // The immutable complete index buffer remains a functional fallback.
  if(!this.mainIndexBuffer){this.visibilityBatches=null;this.globalIndexBatch=null;this.renderStats.visibilityFallback=true;}
  this.renderStats.indexType=this.globalIndices?'uint32':'uint16';this.renderStats.batchedWorld=this.globalIndices&&!!this.mainIndexBuffer;
  this.renderStats.indexUploads=0;
  this.renderStats.uniqueVertices=this.renderMesh.vertexCount;this.renderStats.sourceVertices=this.renderMesh.sourceVertexCount;
  // WebGL owns the uploaded copy. Retain only bounds/ranges for visibility,
  // so partitioning does not keep a second full scene in the phone's JS heap.
  this.renderMesh.vertices=null;this.renderMesh.windWeights=null;this.renderMesh.materialKinds=null;this.renderMesh.indices=null;
  const skyVertices=[];[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].forEach(p=>skyVertices.push(p[0],p[1],0,0,1,0,0,0,0));
  this.skyBuffer=this.upload(new Float32Array(skyVertices));
  if(this.skyProgram){
   try{
    this.skyRenderer=skyMaterials.createSkyRenderer(gl,this.skyProgram,this.skyBuffer,visualConfig.sky);
    this.renderStats.skyProfile='layered';
   }catch(error){gl.deleteProgram(this.skyProgram);this.renderStats.skyFallback=String(error.message||error);}
   this.skyProgram=null;gl.useProgram(this.program);
  }
  this.treasures.forEach(t=>{t.buffer=this.upload(t.worldVertices);});
  this.crossBuffer=this.upload(new Float32Array(6*9));
  this.startupStep('准备贴图与太阳阴影',()=>{this.initSurfaceTexture();this.initShadowTarget();});
  if(visualConfig.screenInscription.enabled){
   this.startupStep('补刻影壁福字',()=>{
    const relief=createScreenFuMesh(visualConfig.screenInscription);
    this.registerSupplementalSurface(relief);
    this.renderStats.screenFuTriangles=relief.length/36;
   });
  }
  gl.enable(gl.DEPTH_TEST);gl.clearColor(.08,.105,.12,1);
 }
 upload(vertices,target){const gl=this.gl,buffer=gl.createBuffer();target=target||gl.ARRAY_BUFFER;this.buffers.push(buffer);gl.bindBuffer(target,buffer);gl.bufferData(target,vertices,gl.STATIC_DRAW);return buffer;}
 registerSupplementalSurface(source,options){
  if(this.disposed)return null;
  options=options||{};
  const mesh=prepareSupplementalSurfaces(source),gl=this.gl;
  const entry={count:mesh.count,bounds:mesh.bounds,enabled:options.enabled!==false,buffer:this.upload(mesh.vertices),materials:this.upload(mesh.materialKinds)};
  this.supplementalSurfaces.push(entry);if(this.shadow)this.shadow.matrix=null;
  let removed=false;
  return{setEnabled:enabled=>{if(removed||this.disposed)return;enabled=!!enabled;if(entry.enabled===enabled)return;entry.enabled=enabled;if(this.shadow)this.shadow.matrix=null;this.requestRender();},destroy:()=>{
   if(removed)return;removed=true;const at=this.supplementalSurfaces.indexOf(entry);if(at>=0)this.supplementalSurfaces.splice(at,1);
   for(const buffer of[entry.buffer,entry.materials]){const index=this.buffers.indexOf(buffer);if(index>=0){this.buffers.splice(index,1);gl.deleteBuffer(buffer);}}
   if(this.shadow)this.shadow.matrix=null;
  }};
 }
 drawSupplementalSurfaces(planes){
  const gl=this.gl;let triangles=0,calls=0;
  for(const entry of this.supplementalSurfaces){
   if(!entry.enabled||!entry.count||!boundsVisible(entry.bounds,planes,.09))continue;
   this.bind(entry.buffer);gl.bindBuffer(gl.ARRAY_BUFFER,entry.materials);gl.enableVertexAttribArray(this.materialAttribute);gl.vertexAttribPointer(this.materialAttribute,1,gl.UNSIGNED_BYTE,false,1,0);
   gl.drawArrays(gl.TRIANGLES,0,entry.count);triangles+=entry.count/3;calls++;
  }
  this.renderStats.mainTriangles+=triangles;this.renderStats.drawCalls+=calls;this.renderStats.supplementalTriangles=triangles;
 }
 initMaterialTexture(){
  const gl=this.gl;if(!gl.createTexture)return;
  const noise=createMaterialNoiseTextureData();this.materialTexture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.materialTexture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,noise.width,noise.height,0,gl.RGBA,gl.UNSIGNED_BYTE,noise.data);gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(this.uniforms.uMaterialNoise,1);gl.activeTexture(gl.TEXTURE0);
 }
 initSurfaceTexture(){
  const gl=this.gl;this.surfaceReady=false;this.surfaceFailed=false;
  if(!gl.createTexture)return;
  this.surfaceTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.surfaceTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0);
  if(!this.canvas.createImage)return;
  const image=this.surfaceImage=this.canvas.createImage();
  image.onload=()=>{
   if(this.disposed)return;
   try{
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.surfaceTexture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    const powerOfTwo=v=>v>0&&(v&(v-1))===0;
    if(powerOfTwo(image.width)&&powerOfTwo(image.height)){gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}
    gl.activeTexture(gl.TEXTURE0);this.surfaceReady=true;this.applySurfaceAnisotropy();this.renderStats.surfaceReady=true;this.requestRender();
   }catch(e){this.surfaceFailed=true;gl.activeTexture(gl.TEXTURE0);}
  };
  const fallback=typeof globalThis!=='undefined'&&globalThis.__QIAO_SURFACE_ATLAS?globalThis.__QIAO_SURFACE_ATLAS:'/assets/qiao-surface-atlas.jpg';
  const selected=this.options.materialAssets&&this.options.materialAssets.color||fallback;
  let retried=false;image.onerror=()=>{if(this.disposed)return;if(!retried&&selected!==fallback){retried=true;image.src=fallback;}else this.surfaceFailed=true;};
  image.src=selected;
 }
 applySurfaceAnisotropy(){
  const gl=this.gl;
  if(!this.surfaceReady||!gl.getExtension||!gl.getParameter||!gl.texParameterf)return;
  if(this.anisotropyExtension===undefined){
   this.anisotropyExtension=gl.getExtension('EXT_texture_filter_anisotropic')||null;
   this.maxAnisotropy=this.anisotropyExtension?gl.getParameter(this.anisotropyExtension.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
  }
  if(!this.anisotropyExtension)return;
  const requested=this.usesMobileRenderBudget()?performanceConfig.rendering.anisotropy[this.cinematicQuality]||4:8;
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.surfaceTexture);
  gl.texParameterf(gl.TEXTURE_2D,this.anisotropyExtension.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(requested,this.maxAnisotropy));
  gl.activeTexture(gl.TEXTURE0);this.renderStats.anisotropy=Math.min(requested,this.maxAnisotropy);
 }
 initShadowTarget(){
  const gl=this.gl;this.shadowReady=false;this.renderStats.shadowRebuilds=0;
  if(!gl.createFramebuffer||!gl.getParameter)return;
  const shaders=[],resources={};
  try{
   resources.program=gl.createProgram();
   if(!resources.program)throw new Error('Sun shadow program allocation');
   for(const [type,source] of [[gl.VERTEX_SHADER,daylight.vertexSource],[gl.FRAGMENT_SHADER,daylight.fragmentSource]]){
    const shader=gl.createShader(type);if(!shader)throw new Error('Sun shadow shader allocation');shaders.push(shader);gl.shaderSource(shader,source.replace(/highp/g,this.fragmentPrecision));gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('Sun shadow shader');gl.attachShader(resources.program,shader);
   }
   gl.linkProgram(resources.program);if(!gl.getProgramParameter(resources.program,gl.LINK_STATUS))throw new Error('Sun shadow program');
   resources.position=gl.getAttribLocation(resources.program,'aPosition');resources.material=gl.getAttribLocation(resources.program,'aMaterial');resources.matrixLocation=gl.getUniformLocation(resources.program,'uSunVP');
   // Cache a compact sun map; camera turns reuse it instead of redrawing the scene.
   resources.w=resources.h=Math.min(1024,gl.getParameter(gl.MAX_TEXTURE_SIZE)||1024,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||1024);
   resources.texture=gl.createTexture();resources.framebuffer=gl.createFramebuffer();resources.depth=gl.createRenderbuffer();
   if(!resources.texture||!resources.framebuffer||!resources.depth)throw new Error('Sun shadow target allocation');
   gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,resources.texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,resources.w,resources.h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.bindRenderbuffer(gl.RENDERBUFFER,resources.depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,resources.w,resources.h);
   if(gl.getError&&gl.getError())throw new Error('Sun shadow target storage');
   gl.bindFramebuffer(gl.FRAMEBUFFER,resources.framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,resources.texture,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,resources.depth);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Sun shadow target');
   this.shadow=resources;
  }catch(e){
   if(resources.texture)gl.deleteTexture(resources.texture);if(resources.framebuffer)gl.deleteFramebuffer(resources.framebuffer);if(resources.depth)gl.deleteRenderbuffer(resources.depth);if(resources.program)gl.deleteProgram(resources.program);
  }finally{
   shaders.forEach(s=>gl.deleteShader(s));gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.useProgram(this.program);
  }
 }
 refreshShadow(eye){
  const gl=this.gl,s=this.shadow;if(!s||this.mode==='inspect')return;
  const region=this.mode==='walk'?'walk':this.activeView==='garden'?'garden':'world',local=region!=='world';
  const target=region==='walk'?eye:region==='garden'?this.target:this.model.bounds.target;
  const sunStep=this.storyLighting&&this.model.architectureNodes?this.storySunStep||0:null;
  const needs=!s.matrix||s.region!==region||s.storySunStep!==sunStep||local&&Math.hypot(target[0]-s.center[0],target[2]-s.center[1])>14;
  if(!needs)return;
  s.center=[target[0],target[2]];s.local=local;s.region=region;s.storySunStep=sunStep;
  s.matrix=sunStep===null?daylight.sunMatrix(target[0],target[2],local?56:130):storySunMatrix(target[0],target[2],local?56:130,this.storySunDirection(sunStep/3));
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,s.framebuffer);gl.viewport(0,0,s.w,s.h);
  gl.useProgram(s.program);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(s.matrixLocation,false,s.matrix);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.worldIndexBuffer);
  const chunks=visibleChunks(this.renderMesh.chunks,extractFrustum(s.matrix),.09);
  if(this.globalIndices&&chunks.length){
   gl.bindBuffer(gl.ARRAY_BUFFER,this.worldBuffer);gl.enableVertexAttribArray(s.position);gl.vertexAttribPointer(s.position,3,gl.FLOAT,false,36,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,this.worldMaterialBuffer);gl.enableVertexAttribArray(s.material);gl.vertexAttribPointer(s.material,1,gl.UNSIGNED_BYTE,false,1,0);
   for(const range of mergeIndexRanges(chunks))gl.drawElements(gl.TRIANGLES,range.indexCount,this.indexType,range.indexStart*this.indexBytes);
  }else for(const chunk of chunks){
   gl.bindBuffer(gl.ARRAY_BUFFER,this.worldBuffer);gl.enableVertexAttribArray(s.position);gl.vertexAttribPointer(s.position,3,gl.FLOAT,false,36,chunk.vertexStart*36);
   gl.bindBuffer(gl.ARRAY_BUFFER,this.worldMaterialBuffer);gl.enableVertexAttribArray(s.material);gl.vertexAttribPointer(s.material,1,gl.UNSIGNED_BYTE,false,1,chunk.vertexStart);
   gl.drawElements(gl.TRIANGLES,chunk.indexCount,gl.UNSIGNED_SHORT,chunk.indexStart*2);
  }
  let extraTriangles=0;const shadowPlanes=extractFrustum(s.matrix);
  for(const entry of this.supplementalSurfaces){
   if(!entry.enabled||!entry.count||!boundsVisible(entry.bounds,shadowPlanes,.09))continue;
   gl.bindBuffer(gl.ARRAY_BUFFER,entry.buffer);gl.enableVertexAttribArray(s.position);gl.vertexAttribPointer(s.position,3,gl.FLOAT,false,36,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,entry.materials);gl.enableVertexAttribArray(s.material);gl.vertexAttribPointer(s.material,1,gl.UNSIGNED_BYTE,false,1,0);
   gl.drawArrays(gl.TRIANGLES,0,entry.count);extraTriangles+=entry.count/3;
  }
  this.shadowReady=true;this.renderStats.shadowRebuilds++;this.renderStats.shadowTriangles=chunks.reduce((sum,c)=>sum+c.indexCount/3,0)+extraTriangles;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.useProgram(this.program);gl.clearColor(.08,.105,.12,1);gl.activeTexture(gl.TEXTURE0);
 }
 bind(buffer,wind,vertexStart){
  const gl=this.gl,offset=vertexStart||0;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  this.attributes.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,offset*36+i*12);});
  if(wind){gl.bindBuffer(gl.ARRAY_BUFFER,this.worldWindBuffer);gl.enableVertexAttribArray(this.windAttribute);gl.vertexAttribPointer(this.windAttribute,1,this.worldWindType,false,this.worldWindBytes,offset*this.worldWindBytes);}
  else{gl.disableVertexAttribArray(this.windAttribute);gl.vertexAttrib1f(this.windAttribute,0);}
  if(wind){gl.bindBuffer(gl.ARRAY_BUFFER,this.worldMaterialBuffer);gl.enableVertexAttribArray(this.materialAttribute);gl.vertexAttribPointer(this.materialAttribute,1,gl.UNSIGNED_BYTE,false,1,offset);}
  else{gl.disableVertexAttribArray(this.materialAttribute);gl.vertexAttrib1f(this.materialAttribute,0);}
 }
 reflectionTarget(){
  const gl=this.gl;if(!gl.createFramebuffer)return;
  if(this.reflection||this.reflectionFailed)return;
  const texture=gl.createTexture(),framebuffer=gl.createFramebuffer(),depth=gl.createRenderbuffer(),w=512,h=256;
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  if(ready)this.reflection={texture,framebuffer,depth,w,h};
  else{gl.deleteTexture(texture);gl.deleteFramebuffer(framebuffer);gl.deleteRenderbuffer(depth);this.reflectionFailed=true;}
 }
 drawSky(forward,tangent,palette,visual,night){
  const gl=this.gl,length=Math.hypot(forward[0],forward[2]);
  const right=length>1e-8?[-forward[2]/length,0,forward[0]/length]:[1,0,0];
  const up=[-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]];
  const aspect=this.canvas.width/this.canvas.height;
  if(this.skyRenderer&&visual.enabled){
   // Far depth lets the GPU skip the cloud shader where opaque geometry
   // already covers the view, which is most useful in rooms and narrow lanes.
   gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
   this.skyRenderer.draw(forward,right,up,aspect,tangent,{low:palette.low,high:palette.high,night,dawn:this.caseLighting?.dawn,
    time:this.lastTime,lowQuality:visual.lowEffects,reducedMotion:this.interactionPreferences.reducedMotion});
   gl.depthMask(true);gl.depthFunc(gl.LESS);
   gl.bindTexture(gl.TEXTURE_2D,null);gl.useProgram(this.program);
  }else{
   gl.disable(gl.DEPTH_TEST);
   gl.uniform3f(this.uniforms.uSkyScale,aspect*tangent,tangent,0);
   gl.uniform3fv(this.uniforms.uForward,forward);gl.uniform3fv(this.uniforms.uSkyRight,right);gl.uniform3fv(this.uniforms.uSkyUp,up);
   gl.uniform1f(this.uniforms.uSky,1);this.bind(this.skyBuffer);gl.drawArrays(gl.TRIANGLES,0,6);gl.uniform1f(this.uniforms.uSky,0);
   gl.enable(gl.DEPTH_TEST);
  }
  this.renderStats.drawCalls++;
 }
 drawWorld(chunks,reflection,useVisibleIndices){
  const gl=this.gl;
  const ranges=useVisibleIndices&&this.visibilityBatches&&this.visibilityBatches.residentRanges;
  if(ranges){
   if(!ranges.count)return;
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.mainIndexBuffer);
   if(ranges.multiDraw){
    this.bind(this.worldBuffer,true,0);
    ranges.multiDraw.multiDrawElementsWEBGL(gl.TRIANGLES,ranges.counts,0,this.indexType,ranges.offsets,0,ranges.count);
    this.renderStats.drawCalls++;
   }else{
    let base=-1;
    for(let i=0;i<ranges.count;i++){
     if(base!==ranges.bases[i]){base=ranges.bases[i];this.bind(this.worldBuffer,true,base);}
     gl.drawElements(gl.TRIANGLES,ranges.counts[i],this.indexType,ranges.offsets[i]);
    }
    this.renderStats.drawCalls+=ranges.count;
   }
   this.renderStats[reflection?'reflectionTriangles':'mainTriangles']+=ranges.indexCount/3;
   return;
  }
  if(this.globalIndexBatch&&this.mainIndexBuffer){
   const packed=this.globalIndexBatch.pack(chunks,useVisibleIndices);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.mainIndexBuffer);
   if(packed.changed&&packed.indexCount){gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,packed.indices.subarray(0,packed.indexCount));this.renderStats.indexUploads++;}
   if(packed.indexCount){this.bind(this.worldBuffer,true,0);gl.drawElements(gl.TRIANGLES,packed.indexCount,this.indexType,0);this.renderStats.drawCalls++;}
   this.renderStats[reflection?'reflectionTriangles':'mainTriangles']+=packed.indexCount/3;
   return;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,useVisibleIndices?this.mainIndexBuffer:this.worldIndexBuffer);let vertices=0;
  if(this.globalIndices&&chunks.length){
   this.bind(this.worldBuffer,true,0);
   const ranges=mergeIndexRanges(chunks);
   for(const range of ranges){gl.drawElements(gl.TRIANGLES,range.indexCount,this.indexType,range.indexStart*this.indexBytes);vertices+=range.indexCount;}
   this.renderStats.drawCalls+=ranges.length;this.renderStats[reflection?'reflectionTriangles':'mainTriangles']+=vertices/3;return;
  }
  chunks.forEach(chunk=>{
   this.bind(this.worldBuffer,true,chunk.vertexStart);
   gl.drawElements(gl.TRIANGLES,chunk.indexCount,gl.UNSIGNED_SHORT,chunk.indexStart*2);vertices+=chunk.indexCount;
  });
  this.renderStats.drawCalls+=chunks.length;
  this.renderStats[reflection?'reflectionTriangles':'mainTriangles']+=vertices/3;
 }
 usesMobileRenderBudget(){
  const platform=(this.visualDeviceInfo||{}).platform||'';
  return !!(this.options&&this.options.mobilePerformance===true&&!/^(devtools|windows|mac|linux)$/i.test(platform));
 }
 adaptMobileResolution(average){
  const budget=performanceConfig.rendering;
  let scale=this.resolutionScale;
  if(average>budget.slowFrameMs){
   this.resolutionRecoverWindows=0;
   const severe=average>budget.severeFrameMs;
   this.resolutionSlowWindows++;
   if(severe||this.resolutionSlowWindows>=budget.slowWindows){
    scale=Math.max(budget.minScale[this.cinematicQuality],scale-(severe?budget.severeDownStep:budget.downStep));
    this.resolutionSlowWindows=0;
   }
  }else{
   this.resolutionSlowWindows=0;
   if(scale<1&&average<=budget.recoverFrameMs){
    if(++this.resolutionRecoverWindows>=budget.recoveryWindows){
     scale=Math.min(1,scale+budget.upStep);this.resolutionRecoverWindows=0;
    }
   }else this.resolutionRecoverWindows=0;
  }
  scale=Math.round(scale*100)/100;
  if(scale!==this.resolutionScale){this.resolutionScale=scale;this.pendingResolutionResize=true;}
 }
 resetFrameRate(){
  this.frameRate={sum:0,count:0};this.renderStats.frameMs=null;this.renderStats.fps=null;this.renderStats.frameSamples=0;
 }
 recordFrame(interval){
  if(!Number.isFinite(interval)||interval<=0)return;
  const continuous=this.mode==='walk'||this.autoRotate||this.orbitMotion||this.storyCameraAnimation||this.storyLightAnimation||this.storyGateAnimation||(this.sceneController&&this.sceneController.isAnimating&&this.sceneController.isAnimating())||(this.mode==='overview'&&this.activeView==='garden');
  if(this.paused||!continuous)return;
  // Count real animation-frame intervals, including loading spikes and slow
  // frames. This is application render cadence, not a claimed GPU present time.
  // The reflection-budget warmup below never excludes frames from this meter.
  const rate=this.frameRate;rate.sum+=interval;rate.count++;
  if(rate.sum>=1000){
   this.renderStats.frameMs=rate.sum/rate.count;this.renderStats.fps=rate.count*1000/rate.sum;
   this.renderStats.frameSamples=rate.count;rate.sum=0;rate.count=0;
  }
  const q=this.frameQuality;if(q.warmup>0){q.warmup--;return;}
  q.sum+=interval;q.count++;
  const mobile=this.usesMobileRenderBudget(),renderBudget=performanceConfig.rendering;
  if(q.sum<(mobile?renderBudget.sampleWindowMs:1800)||q.count<(mobile?renderBudget.minimumSamples:8))return;
  const average=q.sum/q.count;this.renderStats.qualityFrameMs=average;
  if(mobile)this.adaptMobileResolution(average);
  const budget=visualConfig.performance;
  if(average>budget.slowFrameMs){this.visualSlowWindows++;this.visualRecoverWindows=0;if(this.visualSlowWindows>=budget.slowWindows)this.visualAdaptiveLow=true;}
  else if(average<budget.recoverFrameMs){this.visualRecoverWindows++;this.visualSlowWindows=0;if(this.visualRecoverWindows>=budget.recoverWindows)this.visualAdaptiveLow=false;}
  this.renderStats.atmosAutoLow=!!this.visualAdaptiveLow;
  if(this.cinematic&&average>29){this.adaptiveCinematicQuality=this.cinematicQuality==='high'?1:.25;this.renderStats.adaptiveEffects=true;}
  else if(this.cinematic&&average<20){this.adaptiveCinematicQuality=null;this.renderStats.adaptiveEffects=false;}
  if(average>29)this.reflectionInterval=Math.min(720,this.reflectionInterval+90);
  else if(average<19)this.reflectionInterval=Math.max(180,this.reflectionInterval-90);
  q.sum=0;q.count=0;this.renderStats.reflectionInterval=this.reflectionInterval;
 }
 resize(width,height,pixelRatio){
  if(this.disposed)return;
  this.cssWidth=Math.max(1,width);this.cssHeight=Math.max(1,height);this.pixelRatio=pixelRatio||1;
  const mobile=this.usesMobileRenderBudget(),budget=performanceConfig.rendering,quality=this.cinematicQuality||'balanced';
  const ratios=this.lowResolutionBudget?budget.lowDevicePixelRatio:budget.maxPixelRatio;
  const pixels=this.lowResolutionBudget?budget.lowDevicePixels:budget.maxPixels;
  const pixelLimit=pixels[quality];
  const areaRatio=Math.sqrt(pixelLimit/(this.cssWidth*this.cssHeight));
  const baseRatio=mobile?Math.min(Math.max(1,this.pixelRatio),ratios[quality],areaRatio,this.maxMobileSide/Math.max(this.cssWidth,this.cssHeight)):clamp(this.pixelRatio,1,this.mode==='walk'?1.25:2);
  const scale=mobile?this.resolutionScale:1,ratio=baseRatio*scale;
  const round=mobile&&baseRatio===areaRatio?Math.floor:Math.round;
  const w=Math.max(1,round(this.cssWidth*ratio)),h=Math.max(1,round(this.cssHeight*ratio));
  this.pendingResolutionResize=false;
  Object.assign(this.renderStats,{mobileRenderBudget:mobile,resolutionScale:scale,renderPixelRatio:ratio,renderWidth:w,renderHeight:h,renderPixels:w*h});
  const pixelsChanged=this.canvas.width!==w||this.canvas.height!==h;
  if(this.canvas.width!==w)this.canvas.width=w;if(this.canvas.height!==h)this.canvas.height=h;
  this.gl.viewport(0,0,w,h);
  const fov=this.diorama?32:this.mode==='walk'?(this.walkCamera==='follow'?50:74):42,aspect=mobile?this.cssWidth/this.cssHeight:w/h;
  if(!this.projection||this.projectionAspect!==aspect||this.projectionFov!==fov){this.projection=perspective(aspect,fov);this.projectionAspect=aspect;this.projectionFov=fov;}
  const halfAngle=Math.atan(Math.tan((this.diorama?32:42)*Math.PI/360)*Math.min(w/h,1));
  this.fitDistance=this.model.bounds.radius/Math.sin(halfAngle)*1.03;
  // The reticle is drawn in WebGL so native canvas compositing cannot hide it.
  if(pixelsChanged||!this.crossReady){
   const rx=3/w,ry=3/h,data=[];
   [[-rx,-ry],[rx,-ry],[rx,ry],[-rx,-ry],[rx,ry],[-rx,ry]].forEach(p=>data.push(p[0],p[1],0,0,1,0,.96,.84,.59));
   this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.crossBuffer);this.gl.bufferData(this.gl.ARRAY_BUFFER,new Float32Array(data),this.gl.STATIC_DRAW);this.crossReady=true;
  }
  this.requestRender();
 }
 reset(){this.setView('overview');}
 setView(name){
  this.stopOrbitMotion();
  this.storyCameraAnimation=null;this.navigation=null;this.chaseMove={x:0,forward:0};
  this.game.stop();this.game.suspended=true;this.mode='overview';this.activeView=name;this.inspected='';this.autoRotate=false;this.frameQuality={sum:0,count:0,warmup:6};
  this.resetFrameRate();this.lastTime=0;
  this.azimuth=name==='top'?0:name==='gate'?1.13:.58;this.elevation=this.diorama?40*Math.PI/180:name==='top'?1.48:name==='gate'?.38:.84;this.zoomRatio=name==='gate'?.86:.94;
  const landmark=this.model.landmarks&&this.model.landmarks[name];
  this.target=landmark?landmark.target.slice():this.model.bounds.target.slice();
  this.viewScale=landmark?landmark.radius/this.model.bounds.radius:1;
  if(this.cssWidth)this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);
  this.requestRender();
 }
 startWalk(){
  this.stopOrbitMotion();this.storyCameraAnimation=null;
  if(this.diorama)this.clearDioramaFocus();
  if(this.architectureView)this.setArchitectureView('ground');
  this.mode='walk';this.inspected='';this.autoRotate=false;this.game.start();this.lastTime=0;this.frameQuality={sum:0,count:0,warmup:6};
  if(this.cinematicRequested&&this.model.architectureNodes&&!this.cinematicEntered){
   this.cinematicEntered=true;
   // Investigation begins after the alarm, inside the sealed main entrance.
   const p=this.game.player;if(this.game.canStand(24.5,11.2,this.game.floorAt(24.5,11.2))){p.x=24.5;p.z=11.2;p.y=this.game.floorAt(p.x,p.z);p.yaw=-Math.PI/2;this.game.updateLocation();}
   if(!this.diorama){this.chaseOptions.azimuth=Math.PI/2;this.chaseOptions.elevation=.86;}
  }
  this.resetFrameRate();
  if((this.walkCamera==='follow'||this.walkCamera==='isometric')){this.chaseObstacles=null;this.chaseCamera=null;this.updateChase(0,true);}
  this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);this.emitState();
 }
 setWalkCamera(mode){
  this.walkCamera=this.diorama?'isometric':mode==='first'?'first':'follow';this.navigation=null;this.chaseMove={x:0,forward:0};this.game.stop();
  if(this.mode==='walk'&&(this.walkCamera==='follow'||this.walkCamera==='isometric')){this.chaseCamera=null;this.updateChase(0,true);}
  if(this.cssWidth)this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);this.emitState();return this.walkCamera;
 }
 setCinematicQuality(mode){
  this.cinematicQuality=['smooth','balanced','high'].includes(mode)?mode:'balanced';this.adaptiveCinematicQuality=null;this.localLightsSelected=null;
  this.resolutionScale=1;this.resolutionSlowWindows=0;this.resolutionRecoverWindows=0;this.frameQuality={sum:0,count:0,warmup:6};
  this.applySurfaceAnisotropy();if(this.cssWidth)this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);
  if(this.paused&&!this.disposed)this.render();else this.requestRender();
  return this.cinematicQuality;
 }
 walkToScreen(x,y){
  if(this.disposed||this.paused||this.mode!=='walk')return false;
  const frame=this.cameraFrame(),viewport={width:this.cssWidth,height:this.cssHeight,fov:frame.fov||this.projectionFov};
  let point=projectScreenGround(frame,viewport,x,y,this.game.player.y);
  if(!point)return false;const floor=this.game.floorAt(point.x,point.z);
  if(Math.abs(floor-point.y)>.02)point=projectScreenGround(frame,viewport,x,y,floor)||point;
  const route=chooseDestination(this.model,this.game.player,point);
  if(!route.active)return false;this.chaseMove={x:0,forward:0};this.game.stop();this.navigation=route;this.chaseOptions.focus=null;this.targetRing={id:'move',...route.destination,radius:.45,kind:'move'};this.requestRender();return true;
 }
 walkToPoint(point){
  if(this.disposed||this.paused||this.mode!=='walk')return false;
  const route=chooseDestination(this.model,this.game.player,point);if(!route.active)return false;
  this.game.stop();this.chaseMove={x:0,forward:0};this.navigation=route;this.chaseOptions.focus=null;
  this.targetRing={id:'move',...route.destination,radius:.45,kind:'move'};this.requestRender();return true;
 }
 setDioramaTargets(targets){this.dioramaTargets=targets||[];this.requestRender();}
 hoverGround(x,y){
  if(!this.diorama||this.mode!=='walk'||this.paused){this.hoverRing=null;return false;}
  const point=Number.isFinite(x)&&Number.isFinite(y)?projectScreenGround(this.cameraFrame(),{width:this.cssWidth,height:this.cssHeight,fov:this.projectionFov},x,y,this.game.player.y):null;
  const valid=point&&this.game.canStand(point.x,point.z,this.game.floorAt(point.x,point.z));
  this.hoverRing=valid?{id:'hover',...point,y:this.game.floorAt(point.x,point.z)+.04,radius:.36,kind:'hover'}:null;this.requestRender();return !!valid;
 }
 rotateIsometric(angle){if(!Number.isFinite(angle))return;if(this.mode==='walk'){this.chaseOptions.azimuth+=angle;this.requestRender();}else{this.rotate(-angle/.009,0);}}
 focusDioramaPoint(point){if(!this.diorama||this.mode!=='walk'||!point)return;if(!this.chaseOptions.focus)this.focusReturnDistance=this.chaseOptions.distance;this.chaseOptions.focus=[point.x,point.y+.65,point.z];this.chaseOptions.distance=14;this.requestRender();}
 clearDioramaFocus(){if(!this.diorama)return;this.chaseOptions.focus=null;if(Number.isFinite(this.focusReturnDistance))this.chaseOptions.distance=this.focusReturnDistance;this.focusReturnDistance=null;}
 cancelNavigation(){this.navigation=null;this.targetRing=null;this.hoverRing=null;this.chaseMove={x:0,forward:0};this.game.stop();}
 updateChase(dt,force){
  const player=this.game.player,room=this.game.room,bounds=room&&room.bounds;
  if(force||!this.chaseObstacles||this.chaseRoom!==room||this.lastTime-(this.chaseObstacleTime||0)>250){
   this.chaseRoom=room;this.chaseObstacleTime=this.lastTime;
   this.chaseObstacles=selectCameraObstacles(this.model.colliders,player,18).filter(c=>!bounds||
    c.maxX<bounds.minX-.3||c.minX>bounds.maxX+.3||c.maxZ<bounds.minZ-.3||c.minZ>bounds.maxZ+.3);
  }
  const options={...this.chaseOptions,reducedMotion:this.interactionPreferences.reducedMotion};
  this.chaseCamera=this.diorama?(this.chaseCamera?stepIsometricCamera(this.chaseCamera,player,dt,options):createIsometricCamera(player,options)):(this.chaseCamera?stepChaseCamera(this.chaseCamera,player,this.chaseObstacles,dt,options):createChaseCamera(player,options,this.chaseObstacles));
  this.playerAnimation=stepPlayerAnimation(this.playerAnimation||createPlayerAnimation(player),player,dt);
  this.playerAnimation.thresholdStep=this.game.suspended?null:this.game.thresholdStep;
  this.playerAnimation.rigScale=this.playerFit.scale;
  const key=[this.playerAnimation.thresholdStep?.d,player.x,player.y,player.z,this.playerAnimation.renderYaw,this.playerAnimation.phase,this.playerAnimation.stride,this.fallbackPlayerFit.scale].join(',');
  if(!(this.importedPlayer&&this.importedPlayer.ready)&&(force||key!==this.avatarMeshKey)){
   this.avatarMeshKey=key;this.avatarVertices=createPlayerAvatarMesh(player,this.playerAnimation,this.avatarVertices,this.fallbackPlayerFit.scale,this.fallbackPlayerFit.sole);
   if(!this.avatarBuffer)this.avatarBuffer=this.upload(this.avatarVertices);
   else{this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.avatarBuffer);this.gl.bufferSubData(this.gl.ARRAY_BUFFER,0,this.avatarVertices);}
  }
 }
 tickWalk(dt){
  const first=this.walkCamera==='first';
  if(this.navigation&&this.navigation.active){
   const route=this.navigation,crossing=this.game.thresholdCrossing;
   this.game.stop();this.game.tick(dt);
   if(crossing&&!this.game.thresholdCrossing&&route.status==='threshold'){
    this.cancelNavigation();
    if(this.sceneController?.walkTo(route.destination)&&this.navigation)this.navigation.freeLook=route.freeLook;
   }else this.navigation=followRoute(this.game,route,dt);
  }
  else if(first)this.game.tick(dt);
  else{
   const m=this.chaseMove||{x:0,forward:0},a=this.chaseOptions.azimuth;
   const length=Math.max(1,Math.hypot(m.x,m.forward)),dx=(Math.cos(a)*m.x-Math.sin(a)*m.forward)/length,dz=(-Math.sin(a)*m.x-Math.cos(a)*m.forward)/length;
   if(Math.hypot(dx,dz)>.001){
    const desired=Math.atan2(dx,-dz),p=this.game.player,difference=((desired-p.yaw+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
    p.yaw+=difference*(1-Math.exp(-15*dt));
   }
   const yaw=this.game.player.yaw;this.game.setMove(Math.cos(yaw)*dx+Math.sin(yaw)*dz,Math.sin(yaw)*dx-Math.cos(yaw)*dz);this.game.tick(dt);
  }
  if(this.navigation&&!this.navigation.active)this.targetRing=null;
  if(!first)this.updateChase(dt,false);
 }
 inspectTreasure(id){
  const item=this.treasures.find(t=>t.id===id);
  if(!item||this.game.treasureStatus(id).reason!=='ready')return false;
  this.stopOrbitMotion();this.storyCameraAnimation=null;
  this.game.stop();this.game.suspended=true;this.mode='inspect';this.inspected=id;this.autoRotate=false;
  this.resetFrameRate();this.lastTime=0;
  const center=item.bounds? (item.bounds.min[1]+item.bounds.max[1])/2:1;
  this.target=[item.spot.x,item.spot.y+center,item.spot.z];this.azimuth=.18+(item.spot.rotation||0);this.elevation=.17;this.zoomRatio=1;
  this.viewScale=3.2/this.fitDistance;
  this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);this.requestRender();return true;
 }
 treasureAt(u,v){
  if(this.mode!=='walk'||!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>1||v<0||v>1)return '';
  const p=this.game.player,sy=Math.sin(p.yaw),cy=Math.cos(p.yaw),sp=Math.sin(p.pitch),cp=Math.cos(p.pitch);
  const tx=(u*2-1)*(this.cssWidth/this.cssHeight)*Math.tan(74*Math.PI/360),ty=(1-v*2)*Math.tan(74*Math.PI/360);
  const eye=[p.x,p.y+this.game.eyeHeight,p.z];
  const ray=[sy*cp+cy*tx-sy*sp*ty,sp+cp*ty,-cy*cp+sy*tx+cy*sp*ty];
  let picked='',nearest=Infinity;
  this.treasures.forEach(t=>{
   if(this.game.collected.has(t.id)||!t.renderBounds)return;
   let low=0,high=Infinity;
   for(let axis=0;axis<3;axis++){
    // A small margin makes thin lantern/ball details tappable on a phone.
    const min=t.renderBounds.min[axis]-.12,max=t.renderBounds.max[axis]+.12;
    if(Math.abs(ray[axis])<1e-8){if(eye[axis]<min||eye[axis]>max)return;continue;}
    const a=(min-eye[axis])/ray[axis],b=(max-eye[axis])/ray[axis];
    low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));if(low>high)return;
   }
   if(low<nearest){picked=t.id;nearest=low;}
  });
  return picked;
 }
 setInteractionPreferences(settings){
  settings=settings||{};const previous=this.interactionPreferences||{sensitivity:1,reducedMotion:false};
  this.interactionPreferences={sensitivity:Number.isFinite(settings.sensitivity)?clamp(settings.sensitivity,.6,1.6):previous.sensitivity,reducedMotion:typeof settings.reducedMotion==='boolean'?settings.reducedMotion:previous.reducedMotion};
  if(this.interactionPreferences.reducedMotion){this.stopOrbitMotion();this.tickStoryAnimations(0);}
  this.requestRender();return{...this.interactionPreferences};
 }
 beginOrbitGesture(){
  this.stopOrbitMotion();this.storyCameraAnimation=null;this.autoRotate=false;this.orbitGestureActive=true;
 }
 endOrbitGesture(vx,vy){
  this.orbitGestureActive=false;this.orbitMotion=null;
  if(this.paused||this.disposed||this.mode==='walk'||this.autoRotate||(this.interactionPreferences&&this.interactionPreferences.reducedMotion))return false;
  this.orbitMotion=createOrbitMotion(vx,vy);
  if(this.orbitMotion){this.lastTime=0;this.requestRender();return true;}return false;
 }
 stopOrbitMotion(){this.orbitMotion=null;this.orbitGestureActive=false;}
 isCameraMoving(){return!this.paused&&!this.disposed&&!!(this.storyCameraAnimation||this.autoRotate||this.orbitMotion||this.orbitGestureActive||this.mode==='walk'&&(this.navigation&&this.navigation.active||this.chaseCamera&&!this.chaseCamera.settled||Math.hypot(this.chaseMove.x,this.chaseMove.forward)>.001));}
 applyOrbitDelta(dx,dy){
  const sensitivity=this.interactionPreferences?this.interactionPreferences.sensitivity:1;
  this.azimuth-=dx*.009*sensitivity;this.elevation=clamp(this.elevation+dy*.007*sensitivity,this.diorama?35*Math.PI/180:this.mode==='inspect'?-.7:.17,this.diorama?45*Math.PI/180:1.49);
 }
 tickOrbitMotion(time){
  if(!this.orbitMotion)return false;
  const step=stepOrbitMotion(this.orbitMotion,time);this.applyOrbitDelta(step.dx,step.dy);
  if(!step.active)this.orbitMotion=null;return step.active;
 }
 rotate(dx,dy){
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
  this.orbitMotion=null;
  this.storyCameraAnimation=null;
  if(this.mode==='walk'){const sensitivity=this.interactionPreferences?this.interactionPreferences.sensitivity:1;
   if((this.walkCamera==='follow'||this.walkCamera==='isometric')){this.chaseOptions.azimuth-=dx*.009*sensitivity;this.chaseOptions.elevation=clamp(this.chaseOptions.elevation+dy*.004*sensitivity,this.diorama?35*Math.PI/180:.47,this.diorama?45*Math.PI/180:1.12);}
   else this.game.look(dx*sensitivity,dy*sensitivity);
  }
  else{this.applyOrbitDelta(dx,dy);if(this.diorama)this.elevation=clamp(this.elevation,35*Math.PI/180,45*Math.PI/180);}
  this.requestRender();
 }
 zoom(factor){if(!Number.isFinite(factor)||factor<=0)return;if(this.mode==='walk'){if((this.walkCamera==='follow'||this.walkCamera==='isometric')){this.chaseOptions.distance=clamp(this.chaseOptions.distance/factor,this.diorama?10:3.2,this.diorama?50:14);this.requestRender();}return;}this.stopOrbitMotion();this.storyCameraAnimation=null;this.zoomRatio=clamp(this.zoomRatio/factor,.32,1.65);this.requestRender();}
 setAutoRotate(value){const enabled=!!value&&this.mode!=='walk';if(enabled!==this.autoRotate){this.stopOrbitMotion();this.autoRotate=enabled;this.resetFrameRate();this.lastTime=0;}this.requestRender();}
 setMove(x,forward){
  if(this.mode==='walk'&&Math.hypot(x,forward)>.001){
   this.navigation=null;this.targetRing=null;this.chaseOptions.focus=null;
  }
  if(this.mode==='walk'&&this.walkCamera!=='first')this.chaseMove={x:Number.isFinite(x)?x:0,forward:Number.isFinite(forward)?forward:0};
  else this.game.setMove(x,forward);
  this.requestRender();
 }
 toggleSlow(){this.game.slow=!this.game.slow;this.emitState();}
 collect(id){const success=this.game.collect(id);if(success){this.startWalk();this.emitState();}return success;}
 resetAdventure(){this.game=new QiaoAdventure(this.model);this.startWalk();}
 setWalkSave(saved){
  this.game=new QiaoAdventure(this.model,saved);this.startWalk();return this.game;
 }
 setStoryLighting(settings){
  if(this.disposed)return;
  if(!settings){this.storyLighting=null;this.storyLampCount=0;this.storyLightingKey='';this.requestRender();return;}
  const phase=['dusk','night','dawn'].indexOf(settings.phase)>=0?settings.phase:'dusk';
  let target=settings.target||null;
  if(!this.storySites)this.storySites=this.model.storySites||createStorySites(this.model);
  if(typeof target==='string')target=this.storySites[target]||null;
  const key=phase+':'+(target?target.id||target.x+','+target.z:'');
  if(key===this.storyLightingKey)return;
  this.storyLightingKey=key;this.storyLighting={phase,target};
  const lamps=this.model.storySites?[this.storySites['case-room'],this.storySites.ledger,this.storySites['mother-archive'],target]:[this.storySites['npc-accountant'],this.storySites['npc-carpenter'],this.storySites['npc-apprentice'],target];
  const mesh=storyLampMesh(lamps,this.model);this.storyLampCount=mesh.length/9;
  if(!this.storyLampBuffer)this.storyLampBuffer=this.upload(mesh);
  else{const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.storyLampBuffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);}
  this.requestRender();
 }
 setStorySceneState(settings){
  if(this.disposed||!this.model.getStoryPropMesh)return;
  settings=settings||{};
  if(settings.investigationAccess!==undefined&&this.storyInvestigationAccess!==!!settings.investigationAccess){
   this.storyInvestigationAccess=!!settings.investigationAccess;
   // Gates were sealed at the incident. After the alarm the six courts are
   // opened for examination; the outer entrance remains sealed until dawn.
   if(!this.storyExitOpen)(this.model.storyCourtGateColliders||[]).forEach(block=>{
    const index=this.model.colliders.indexOf(block);
    if(this.storyInvestigationAccess&&index>=0)this.model.colliders.splice(index,1);
    if(!this.storyInvestigationAccess&&index<0)this.model.colliders.push(block);
   });
   this.wallOccluders=buildWallOccluders(this.model.colliders);this.chaseObstacles=null;
   if(this.storyPropBuffer)this.updateStoryDoors(this.storyDoorProgress||0);
  }
  if(settings.phase){
   const previous=this.storyLighting&&this.storyLighting.phase,from=this.storyPalette||STORY_PALETTES[previous||settings.phase];
   this.setStoryLighting({phase:settings.phase,target:settings.target});
   if(previous&&previous!==settings.phase){this.storyLightAnimation={from,to:STORY_PALETTES[settings.phase],duration:settings.duration||3000,fromSun:this.storySunProgress||0,toSun:settings.phase==='dawn'?1:0};}
   else if(!previous){this.storyPalette=STORY_PALETTES[settings.phase]||STORY_PALETTES.night;this.storySunProgress=settings.phase==='dawn'?1:0;this.storySunStep=Math.round(this.storySunProgress*3);}
  }
  if(settings.defenseStage!==undefined)this.storyDefenseStage=settings.defenseStage;
  const open=settings.openExit===undefined?!!this.storyExitOpen:!!settings.openExit;
  if(this.storyExitOpen!==open||!this.storyPropBuffer){
   const previous=this.storyDoorProgress===undefined?(open?0:0):this.storyDoorProgress;
   this.storyExitOpen=open;
   if(this.storyPropBuffer&&settings.animate!==false)this.storyGateAnimation={from:previous,to:open?1:0,duration:settings.gateDuration||1250};
   else{this.storyDoorProgress=open?1:0;this.updateStoryDoors(this.storyDoorProgress);}
   const blockers=[this.model.storyExitCollider,...(this.model.storyCourtGateColliders||[])].filter(Boolean);
   blockers.forEach(block=>{const index=this.model.colliders.indexOf(block),accessible=open||block.kind==='story-court-gate'&&this.storyInvestigationAccess;if(accessible&&index>=0)this.model.colliders.splice(index,1);if(!accessible&&index<0)this.model.colliders.push(block);});
   this.wallOccluders=buildWallOccluders(this.model.colliders);this.chaseObstacles=null;
  }
  if(this.interactionPreferences&&this.interactionPreferences.reducedMotion)this.tickStoryAnimations(0);
  this.requestRender();
 }
 updateStoryDoors(progress){
  if(this.disposed||!this.model.getStoryPropMesh)return;
  const mesh=this.model.getStoryPropMesh(progress,this.storyInvestigationAccess?1:undefined);this.storyPropCount=mesh.length/9;
  if(!this.storyPropBuffer)this.storyPropBuffer=this.upload(mesh);
  else{const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.storyPropBuffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);}
 }
 setArchitectureView(layer,options){
  if(this.disposed||!this.model.architectureNodes||!['ground','roof','underground'].includes(layer))return false;
  this.stopOrbitMotion();
  options=options||{};
  if(this.mode==='walk'||this.mode==='inspect')this.setPanoramaCamera();
  this.architectureView=layer;this.architectureReveal=options.reveal==='refuge'?'refuge':'';
  const meshLayer=this.architectureReveal||layer;
  if(this.architectureMeshLayer!==meshLayer){
   this.architectureMeshLayer=meshLayer;
   const mesh=this.model.getArchitectureMesh?this.model.getArchitectureMesh(meshLayer):new Float32Array();
   this.architectureCount=mesh.length/9;
   if(mesh.length){
    if(!this.architectureBuffer)this.architectureBuffer=this.upload(mesh);
    else{this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.architectureBuffer);this.gl.bufferData(this.gl.ARRAY_BUFFER,mesh,this.gl.STATIC_DRAW);}
   }
  }
  this.renderStats.architectureView=layer;this.requestRender();return true;
 }
 getProjectionKey(){
  const controller=this.sceneController;
  const external=controller&&controller.getCameraInputs&&controller.getCameraInputs();
  if(external){
   const last=this.cameraInputs;
   // Compare against the last published view, so even very slow motion accumulates.
   if(!last||last.length!==external.length||external.some((v,i)=>typeof v==='number'?!(Math.abs(last[i]-v)<1e-8):last[i]!==v)){
    this.cameraInputs=external;this.cameraRevision=(this.cameraRevision||0)+1;
   }
   return this.cameraRevision;
  }
  const p=this.game.player,walk=this.mode==='walk',target=this.target||[0,0,0];
  const values=[this.mode,walk?p.x:target[0],walk?p.y:target[1],walk?p.z:target[2],
   walk?p.yaw:this.azimuth,walk?p.pitch:this.elevation,this.zoomRatio,this.viewScale,this.fitDistance,
   this.cssWidth,this.cssHeight,this.architectureView,this.architectureReveal,walk?this.game.eyeHeight:0,this.projection,this.walkCamera,...(walk&&(this.walkCamera==='follow'||this.walkCamera==='isometric')&&this.chaseCamera?[...this.chaseCamera.eye,...this.chaseCamera.target]:[])];
  values.push(this.sceneController?this.sceneController.revision:0);
  const previous=this.cameraInputs;let changed=!previous;
  if(!changed)for(let i=0;i<values.length;i++)if(previous[i]!==values[i]){changed=true;break;}
  if(changed){this.cameraInputs=values;this.cameraRevision=(this.cameraRevision||0)+1;}
  return this.cameraRevision;
 }
 cameraFrame(){
  const revision=this.getProjectionKey();if(this.cachedCameraFrame&&this.cachedCameraRevision===revision)return this.cachedCameraFrame;
  const external=this.sceneController&&this.sceneController.getCameraFrame&&this.sceneController.getCameraFrame();
  if(external){const viewProjection=external.viewProjection||multiply(external.projection||this.projection,camera(external.eye,external.target));this.cachedCameraRevision=revision;this.cachedCameraFrame={...external,viewProjection,planes:extractFrustum(viewProjection)};return this.cachedCameraFrame;}
  let eye,target,forward;
  if(this.mode==='walk'&&(this.walkCamera==='follow'||this.walkCamera==='isometric')&&this.chaseCamera){({eye,target,forward}=this.chaseCamera);}
  else if(this.mode==='walk'){
   const p=this.game.player;eye=[p.x,p.y+this.game.eyeHeight,p.z];forward=[Math.sin(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),-Math.cos(p.yaw)*Math.cos(p.pitch)];target=eye.map((n,i)=>n+forward[i]);
  }else{
   const distance=this.fitDistance*this.zoomRatio*this.viewScale;
   target=this.target;eye=[target[0]+Math.sin(this.azimuth)*Math.cos(this.elevation)*distance,target[1]+Math.sin(this.elevation)*distance,target[2]+Math.cos(this.azimuth)*Math.cos(this.elevation)*distance];forward=target.map((n,i)=>(n-eye[i])/distance);
  }
  const viewProjection=multiply(this.projection,camera(eye,target));
  this.cachedCameraRevision=revision;this.cachedCameraFrame={eye,target:target.slice(),forward,viewProjection,planes:extractFrustum(viewProjection)};
  this.renderStats.cameraRebuilds=(this.renderStats.cameraRebuilds||0)+1;return this.cachedCameraFrame;
 }
 projectStoryNodes(ids){
  if(this.disposed||!this.model.architectureNodes||!this.cssWidth||this.mode==='walk'&&(this.walkCamera!=='follow'&&this.walkCamera!=='isometric'))return[];
  const matrix=this.cameraFrame().viewProjection,allowed=Array.isArray(ids)?new Set(ids):null,layer=this.architectureView||'ground';
  return Object.values(this.model.architectureNodes).filter(n=>(n.layer===layer||(n.layers||[]).includes(layer))&&(!allowed||allowed.has(n.id))&&(!this.diorama||this.mode!=='walk'||(this.dioramaTargets||[]).some(t=>t.id===n.id))).map(node=>{
   const anchor=this.diorama&&this.mode==='walk'&&(this.dioramaTargets||[]).find(t=>t.id===node.id);
   const p=anchor?[anchor.x,anchor.y+.04,anchor.z]:node.target,c=[0,0,0,0];for(let r=0;r<4;r++)c[r]=matrix[r]*p[0]+matrix[4+r]*p[1]+matrix[8+r]*p[2]+matrix[12+r];
   const x=(c[0]/c[3]*.5+.5)*this.cssWidth,y=(.5-c[1]/c[3]*.5)*this.cssHeight;
   return{id:node.id,x,y,label:node.label||node.id,layer,visible:c[3]>0&&c[2]/c[3]>=-1&&c[2]/c[3]<=1&&x>=0&&x<=this.cssWidth&&y>=0&&y<=this.cssHeight};
  }).filter(n=>n.visible&&Number.isFinite(n.x)&&Number.isFinite(n.y));
 }
 pickStoryNode(x,y,ids){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>this.cssWidth||y>this.cssHeight)return null;
  let nearest=null,distance=30;
  this.projectStoryNodes(ids).forEach(p=>{const d=Math.hypot(x-p.x,y-p.y);if(d<distance){distance=d;nearest={...this.model.architectureNodes[p.id],screen:{x:p.x,y:p.y}};}});
  return nearest;
 }
 focusStoryNode(id,options){
  if(this.disposed||!this.model.architectureNodes)return false;
  options=options||{};
  const node=this.model.architectureNodes[id]||(this.model.storyCameraShots||{})[id];if(!node)return false;
  this.stopOrbitMotion();
  if(this.mode==='walk'||this.mode==='inspect')this.setView('overview');
  const size=node.bbox?Math.hypot(...node.bbox.max.map((v,i)=>v-node.bbox.min[i])):28;
  const to={target:node.target.slice(),azimuth:node.azimuth===undefined?.52:node.azimuth,elevation:node.elevation===undefined?.95:node.elevation,zoomRatio:node.zoomRatio||.86,viewScale:node.viewScale||clamp(size/this.model.bounds.radius,.25,.65)};
  if(this.diorama)to.elevation=clamp(to.elevation,35*Math.PI/180,45*Math.PI/180);
  this.autoRotate=false;
  if(options.duration===0||(this.interactionPreferences&&this.interactionPreferences.reducedMotion)){Object.assign(this,to);this.storyCameraAnimation=null;}
  else this.storyCameraAnimation={from:{target:this.target.slice(),azimuth:this.azimuth,elevation:this.elevation,zoomRatio:this.zoomRatio,viewScale:this.viewScale},to,duration:options.duration||650};
  this.requestRender();return true;
 }
 storySunDirection(progress){
  const d=mixArray([-.18,.84,-.48],[.94,.30,.12],progress),length=Math.hypot(...d)||1;return d.map(v=>v/length);
 }
 tickStoryAnimations(time){
  for(const kind of ['Camera','Light','Gate']){
   const key='story'+kind+'Animation',a=this[key];if(!a)continue;
   if(a.start===undefined)a.start=time;
   const t=this.interactionPreferences&&this.interactionPreferences.reducedMotion?1:clamp((time-a.start)/a.duration,0,1),ease=t*t*(3-2*t);
   if(kind==='Camera'){this.target=mixArray(a.from.target,a.to.target,ease);for(const k of ['azimuth','elevation','zoomRatio','viewScale'])this[k]=a.from[k]+(a.to[k]-a.from[k])*ease;}
   else if(kind==='Light'){
    this.storyPalette={};for(const k of ['tint','low','high'])this.storyPalette[k]=mixArray(a.from[k],a.to[k],ease);
    this.storySunProgress=a.fromSun+(a.toSun-a.fromSun)*ease;this.storySunStep=Math.min(3,Math.floor(this.storySunProgress*3+.0001));
   }else{
    this.storyDoorProgress=a.from+(a.to-a.from)*ease;
    if(a.uploaded===undefined||time-a.uploaded>=40||t===1){this.updateStoryDoors(this.storyDoorProgress);a.uploaded=time;}
   }
   if(t>=1)this[key]=null;
  }
  return!!(this.storyCameraAnimation||this.storyLightAnimation||this.storyGateAnimation);
 }
 setPanoramaCamera(settings){
  this.setView('overview');settings=settings||{};
  ['azimuth','elevation','zoomRatio'].forEach(k=>{if(Number.isFinite(settings[k]))this[k]=settings[k];});
  if(Array.isArray(settings.target)&&settings.target.length===3)this.target=settings.target.slice();
  this.requestRender();
 }
 emitState(){if(!this.disposed)this.onState({viewerMode:this.mode,cameraMode:this.walkCamera,cinematic:this.cinematic,...(this.model&&this.model.architectureNodes&&this.mode==='overview'?{renderFps:this.renderStats.fps,renderFrameMs:this.renderStats.frameMs}:{...this.game.state(),renderFps:this.renderStats.fps})});}
 setSceneController(controller){if(this.sceneController&&this.sceneController!==controller&&this.sceneController.destroy)this.sceneController.destroy();this.sceneController=controller||null;if(controller&&controller.attach)controller.attach(this);this.cameraInputs=null;this.requestRender();}
 requestRender(){
  if(this.paused||this.disposed||this.frameId!==null)return;
  this.frameId=this.canvas.requestAnimationFrame(time=>{
   this.frameId=null;if(this.paused||this.disposed)return;
   try{
    if(this.gl.isContextLost&&this.gl.isContextLost())throw new Error('画布已中断，请重新加载');
    if(this.pendingResolutionResize)this.resize(this.cssWidth,this.cssHeight,this.pixelRatio);
    const interval=this.lastTime?time-this.lastTime:0,dt=Math.min(interval/1000,.06);this.lastTime=time;
    const storyAnimating=this.tickStoryAnimations(time);
    const orbitAnimating=this.tickOrbitMotion(time);
    if(this.sceneController&&this.sceneController.tick)this.sceneController.tick(dt,time);
    else if(this.mode==='walk')this.tickWalk(dt);
    if(this.autoRotate)this.azimuth+=dt*.16;
    this.render();this.recordFrame(interval);
    if(time-this.lastHud>160){this.emitState();this.lastHud=time;}
    if(this.mode==='walk'||this.autoRotate||storyAnimating||orbitAnimating||(this.sceneController&&this.sceneController.isAnimating&&this.sceneController.isAnimating())||(this.mode==='overview'&&this.activeView==='garden'))this.requestRender();
   }catch(e){this.pause();this.onError(e);}
  });
 }
 render(){
  this.foregroundPassReady=false;
  this.renderStats.mainTriangles=0;this.renderStats.reflectionTriangles=0;this.renderStats.drawCalls=0;
  const gl=this.gl;gl.useProgram(this.program);
  gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const frame=this.cameraFrame(),{eye,target,forward,viewProjection,planes}=frame;
  const hand=this.firstPersonHands?.controller;
  const foreground=hand&&this.mode==='walk'&&this.sceneController?.current&&!this.sceneController.focus;
  if(foreground)hand.update(this,Date.now());
  else if(hand&&hand.mode!==null)hand.reset();
  if(this.investigationLantern&&!this.lanternRequested&&!(foreground&&hand.equip>0)){
   this.investigationLantern=null;this.localLightsSelected=null;
  }
  this.refreshShadow(eye);
  const story=this.storyLighting&&this.mode!=='inspect'?this.storyLighting:null;
  const visual=this.getVisualState(),preset=this.caseLighting||visualConfig.presets[visual.preset],visualNight=visual.enabled&&visual.preset==='night';
  const nightMix=this.caseLighting?this.caseLighting.night:(visualNight?1:0);
  if(!this.cinematic){
   gl.uniform4fv(this.uniforms.uAtmosWindow,[...visualConfig.windowColor,visual.enabled?nightMix:0]);
   const lamp=this.investigationLantern;
   if(lamp){
    const pos=this.investigationLanternPosition(),b=this.game.room?.bounds;
    gl.uniform4f(this.uniforms.uHandLight,pos.x,pos.y,pos.z,lamp.energy*(foreground?hand.pose.intensity:1));
    gl.uniform4fv(this.uniforms.uHandLightBounds,b?[b.minX,b.minZ,b.maxX,b.maxZ]:[-200,-200,200,200]);
   }else gl.uniform4f(this.uniforms.uHandLight,0,0,0,0);
  }
  const palette=visual.enabled?{tint:this.cinematic?preset.tint:preset.fallbackTint||preset.tint,low:preset.skyLow,high:preset.skyHigh}:this.storyPalette||STORY_PALETTES[story?story.phase:'dawn'];
  gl.uniform1f(this.uniforms.uStoryEnabled,visual.enabled||story?1:0);
  gl.uniform3fv(this.uniforms.uStoryTint,palette.tint);gl.uniform3fv(this.uniforms.uStorySkyLow,palette.low);gl.uniform3fv(this.uniforms.uStorySkyHigh,palette.high);
  gl.uniform3fv(this.uniforms.uSunDirection,this.caseLighting?this.caseLighting.direction:story&&this.model.architectureNodes?this.storySunDirection(this.storySunProgress||0):daylight.SUN_DIRECTION);
  gl.uniform1f(this.uniforms.uPlayerOcclusion,0);
  const chase=this.mode==='walk'&&(this.walkCamera==='follow'||this.walkCamera==='isometric'),room=chase&&this.game.room,bounds=room&&room.bounds;
  const keepArchitecture=chase&&this.preserveArchitecture!==false;
  gl.uniform1f(this.uniforms.uStoryReveal,!keepArchitecture&&this.architectureReveal==='refuge'?1:0);
  const externalCut=keepArchitecture?(this.options.roomRoofCutaway===false?null:currentRoomRoofCut(this.model,this.game.player,room)):this.sceneController&&this.sceneController.getCutaway?this.sceneController.getCutaway(frame):undefined;
  const dioramaCut=externalCut===undefined?(chase&&this.diorama?buildIsometricCutaway(this.game.player,frame,room):null):externalCut;
  gl.uniform1f(this.uniforms.uRoomInteriorCut,dioramaCut&&dioramaCut.kind==='current-room-interior'?1:0);
  gl.uniform1f(this.uniforms.uRoomRoofY,dioramaCut&&dioramaCut.roofY||3);
  gl.uniform1f(this.uniforms.uChaseEnabled,externalCut===null?0:bounds||dioramaCut?1:0);
  gl.uniform3fv(this.uniforms.uChaseCutBoxMin,dioramaCut?dioramaCut.min:bounds?[bounds.minX-1.45,this.game.player.y+1.05,bounds.minZ-1.45]:[0,0,0]);
  gl.uniform3fv(this.uniforms.uChaseCutBoxMax,dioramaCut?dioramaCut.max:bounds?[bounds.maxX+1.45,20,bounds.maxZ+1.45]:[0,0,0]);
  if(this.cinematic){
   const look=renderLook.LOOK;
   gl.uniform4fv(this.uniforms.uRenderLook,[visual.enabled?preset.exposure:look.exposure,clamp(this.surfaceWetness,0,1),look.bump,look.environment]);
   gl.uniform3fv(this.uniforms.uLookSun,this.caseLighting?this.caseLighting.sun:look.sun);gl.uniform3fv(this.uniforms.uLookSky,look.sky);
   gl.uniform1f(this.uniforms.uCharacter,0);
   gl.uniform1f(this.uniforms.uNightAmount,visual.enabled?nightMix:story?(story.phase==='dawn'?1-(this.storySunProgress||0):story.phase==='dusk'?.55:1):0);
   const fog=preset.sceneFog;
   gl.uniform4fv(this.uniforms.uAtmosSettings,[visual.enabled?1:0,fog.near,fog.far,visual.sceneFogEnabled?fog.maxMix:0]);
   gl.uniform3fv(this.uniforms.uAtmosFogColor,fog.color);
   gl.uniform4fv(this.uniforms.uAtmosWindow,[...visualConfig.windowColor,visual.enabled?preset.windowEmission:0]);
   gl.uniform4fv(this.uniforms.uAtmosGlass,visualConfig.glassMatch);
   gl.uniform2fv(this.uniforms.uAtmosGlassRange,visualConfig.glassScaleRange);
   gl.uniform3fv(this.uniforms.uAtmosNightSun,this.caseLighting?this.caseLighting.moonSun:visualConfig.presets.night.moonSun);
   gl.uniform3fv(this.uniforms.uAtmosNightSky,visualConfig.presets.night.ambient);
   const transmission=visualConfig.interiorLighting.transmission;
   gl.uniform4fv(this.uniforms.uAtmosTransmission,[transmission.radius,transmission.energy,transmission.paperVariation,transmission.incidenceFloor]);
   const requested={smooth:.25,balanced:1,high:2}[this.cinematicQuality];
   gl.uniform1f(this.uniforms.uCinematicQuality,this.adaptiveCinematicQuality||requested);
   if(this.shadow)gl.uniform2fv(this.uniforms.uShadowTexel,[1/this.shadow.w,1/this.shadow.h]);
   this.uploadCinematicLights(eye,visual.enabled?nightMix:story?1:0,visual,frame);
  }
  gl.uniform1f(this.uniforms.uIndoorAmbient,this.mode==='walk'&&this.game.room?1:this.mode==='inspect'?.35:0);
  gl.uniform1f(this.uniforms.uHasSurfaceAtlas,this.surfaceReady?1:0);
  if(this.surfaceTexture){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.surfaceTexture);gl.uniform1i(this.uniforms.uSurfaceAtlas,2);}
  gl.uniform1f(this.uniforms.uHasShadow,this.shadowReady&&this.mode!=='inspect'?1:0);
  if(this.shadowReady){
   gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.shadow.texture);gl.uniform1i(this.uniforms.uShadow,3);
   gl.uniformMatrix4fv(this.uniforms.uShadowVP,false,this.shadow.matrix);
   gl.uniform1f(this.uniforms.uShadowBias,this.fragmentPrecision==='highp'?.0007:.0025);
  }
  gl.activeTexture(gl.TEXTURE0);
  let selection,chunks;
  const cutaway=this.architectureView==='underground'&&this.mode!=='walk';
  const cached=this.cachedVisibility;
  const guard=this.mode==='walk'&&this.visibilityBatches&&this.usesMobileRenderBudget()?performanceConfig.rendering.mobileFrustumGuard:0;
  const eyeMargin=guard&&!chase?guard:0;
  if(guard&&!this.visibilityExtent)this.visibilityExtent=visibilityGuard.extent(this.visibilityBatches.groups,.09);
  if(cached&&cached.guard===guard&&cached.eyeMargin===eyeMargin&&cached.walls===this.wallOccluders&&cached.mode===this.mode&&
     (cached.revision===this.cachedCameraRevision||(guard&&(!eyeMargin||eye.every((v,i)=>Math.abs(v-cached.eye[i])<eyeMargin))&&visibilityGuard.covers(cached.planes,planes,this.visibilityExtent,guard)))){
   selection=cached.selection;chunks=cached.chunks;if(selection)selection.changed=false;
  }else{
   selection=this.mode==='walk'&&this.visibilityBatches?selectVisibilityBatches(this.visibilityBatches,eye,chase?[]:this.wallOccluders,guard?visibilityGuard.enlarge(planes,guard):planes,{padding:.09,maxOccluders:32,eyeMargin}):null;
   chunks=selection?selection.drawChunks:this.mode==='inspect'||cutaway?[]:visibleChunks(this.renderMesh.chunks,planes,.09);
   this.cachedVisibility={revision:this.cachedCameraRevision,walls:this.wallOccluders,mode:this.mode,selection,chunks,guard,eyeMargin,eye:eyeMargin?eye.slice():null,planes:guard?new Float32Array(planes):null};
   this.renderStats.visibilityRebuilds=(this.renderStats.visibilityRebuilds||0)+1;
  }
  if(!this.globalIndices&&selection&&!this.visibilityBatches.residentRanges&&selection.changed&&selection.indexCount){
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.mainIndexBuffer);
   gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,this.visibilityBatches.packedIndices.subarray(0,selection.indexCount));
   this.renderStats.indexUploads++;
  }
  this.renderStats.visibleGroups=selection?selection.visibleGroupCount:0;
  this.renderStats.totalGroups=this.visibilityBatches?this.visibilityBatches.groups.length:0;
  this.renderStats.visibleChunks=chunks.length;this.renderStats.totalChunks=this.renderMesh.chunks.length;this.renderStats.pixelRatio=this.canvas.width/this.cssWidth;
  gl.uniform1f(this.uniforms.uReflectionPass,0);gl.uniform1f(this.uniforms.uTime,this.lastTime/1000);gl.uniform1f(this.uniforms.uClipReflection,0);gl.uniform1f(this.uniforms.uHasReflection,0);gl.uniform1f(this.uniforms.uSky,0);
  const tangent=Math.tan((frame.fov||this.projectionFov)*Math.PI/360);
  const layeredSky=this.skyRenderer&&visual.enabled;
  if(!layeredSky)this.drawSky(forward,tangent,palette,visual,nightMix);
  gl.uniformMatrix4fv(this.uniforms.uViewProjection,false,viewProjection);
  gl.uniform3fv(this.uniforms.uEye,eye);gl.uniform3fv(this.uniforms.uForward,forward);gl.uniform1f(this.uniforms.uWalk,this.mode==='walk'?1:0);
  gl.uniform1f(this.uniforms.uTime,this.lastTime/1000);
  if(this.mode!=='inspect'&&!cutaway)this.drawWorld(chunks,false,!!selection);
  if(this.mode!=='inspect'&&!cutaway)this.drawSupplementalSurfaces(planes);
  this.renderStats.interiorFixtureDrawCalls=0;
  if(visual.enabled&&!cutaway&&this.interiorBodyCount){
   // Keep exact fixture geometry and draw at most two contiguous spans per material.
   const lamps=this.interiorLighting.fixtures;
   if(this.fixtureCameraRevision!==this.cachedCameraRevision||!this.fixtureRanges){
    const ranges=[];let first=-1,last=-1,bigStart=-1,bigEnd=-1;
    for(let i=0;i<lamps.length;i++)if(boundsVisible(lamps[i],planes,.09)){
     if(first<0)first=i;
     if(last>=0&&i-last>2&&i-last>bigEnd-bigStart){bigStart=last;bigEnd=i;}
     last=i;
    }
    if(first>=0){if(bigStart>=0)ranges.push([lamps[first],lamps[bigStart]],[lamps[bigEnd],lamps[last]]);else ranges.push([lamps[first],lamps[last]]);}
    this.fixtureRanges=ranges;this.fixtureCameraRevision=this.cachedCameraRevision;
   }
   const ranges=this.fixtureRanges;
   if(ranges.length){
    this.bind(this.interiorBodyBuffer);
    for(const [a,b] of ranges){const count=b.bodyEnd-a.bodyStart;gl.drawArrays(gl.TRIANGLES,a.bodyStart,count);this.renderStats.mainTriangles+=count/3;}
    this.bind(this.interiorEmissionBuffer);
    if(visualNight){
     gl.bindBuffer(gl.ARRAY_BUFFER,this.interiorEmissionTags);
     gl.enableVertexAttribArray(this.materialAttribute);
     gl.vertexAttribPointer(this.materialAttribute,1,gl.UNSIGNED_BYTE,false,1,0);
    }
    for(const [a,b] of ranges){const count=b.emissionEnd-a.emissionStart;gl.drawArrays(gl.TRIANGLES,a.emissionStart,count);this.renderStats.mainTriangles+=count/3;}
    this.renderStats.interiorFixtureDrawCalls=ranges.length*2;this.renderStats.drawCalls+=ranges.length*2;
    gl.disableVertexAttribArray(this.materialAttribute);gl.vertexAttrib1f(this.materialAttribute,0);
   }
  }
  if(this.mode!=='inspect'&&!cutaway&&this.storyPropBuffer&&this.storyPropCount){
   this.bind(this.storyPropBuffer);gl.drawArrays(gl.TRIANGLES,0,this.storyPropCount);this.renderStats.mainTriangles+=this.storyPropCount/3;this.renderStats.drawCalls++;
  }
  if(this.mode!=='inspect'&&this.architectureBuffer&&this.architectureCount){
   gl.uniform1f(this.uniforms.uStoryReveal,0);this.bind(this.architectureBuffer);gl.vertexAttrib1f(this.materialAttribute,10);
   gl.drawArrays(gl.TRIANGLES,0,this.architectureCount);this.renderStats.mainTriangles+=this.architectureCount/3;this.renderStats.drawCalls++;
   gl.vertexAttrib1f(this.materialAttribute,0);
  }
  this.treasures.forEach(t=>{
   if(this.mode==='inspect'?t.id!==this.inspected:this.game.collected.has(t.id)||!boundsVisible(t.renderBounds,planes,.03))return;
   this.bind(t.buffer);gl.drawArrays(gl.TRIANGLES,0,t.vertexCount);this.renderStats.mainTriangles+=t.vertexCount/3;this.renderStats.drawCalls++;
  });
  if(story&&!cutaway&&this.storyLampBuffer&&this.storyLampCount){
   // One draw call, no new point lights, shadow maps, transparency or bloom.
   this.bind(this.storyLampBuffer);gl.vertexAttrib1f(this.materialAttribute,10);
   gl.drawArrays(gl.TRIANGLES,0,this.storyLampCount);this.renderStats.mainTriangles+=this.storyLampCount/3;this.renderStats.drawCalls++;
   gl.vertexAttrib1f(this.materialAttribute,0);
  }
  if(layeredSky)this.drawSky(forward,tangent,palette,visual,nightMix);
  if(chase&&!cutaway){
   const actor=this.importedPlayer,night=visual.enabled?nightMix:story?(story.phase==='dawn'?1-(this.storySunProgress||0):story.phase==='dusk'?.55:1):0;
   const importedReady=actor&&actor.ready;
   const actorLighting={night,scale:this.playerFit.scale,sole:this.playerFit.sole,
    sun:story&&this.model.architectureNodes?this.storySunDirection(this.storySunProgress||0):daylight.SUN_DIRECTION,
    shadowTexture:this.shadowReady&&this.shadow&&this.shadow.texture,shadowMatrix:this.shadow&&this.shadow.matrix};
   // The hidden-only pass must see world depth, not this actor's own limbs.
   // Visible fragments are subsequently drawn with their normal opaque skin.
   const outline=keepArchitecture&&this.playerOcclusion!==false;
   const imported=importedReady?actor.draw(frame,this.game.player,this.playerAnimation,{...actorLighting,outline}):0;
   if(outline&&imported){this.renderStats.mainTriangles+=imported;this.renderStats.drawCalls++;}
   gl.useProgram(this.program);
   if(importedReady&&!imported)this.updateChase(0,true);
   if(imported){this.renderStats.mainTriangles+=imported;this.renderStats.drawCalls++;}
   else if(this.avatarBuffer){
    gl.uniform1f(this.uniforms.uChaseEnabled,0);gl.uniform1f(this.uniforms.uCharacter,1);
    this.bind(this.avatarBuffer);
    if(keepArchitecture&&this.playerOcclusion!==false){const extra=withOccludedPlayer(gl,()=>{gl.uniform1f(this.uniforms.uPlayerOcclusion,1);try{gl.drawArrays(gl.TRIANGLES,0,this.avatarVertices.length/9);return this.avatarVertices.length/27;}finally{gl.uniform1f(this.uniforms.uPlayerOcclusion,0);}});if(extra){this.renderStats.mainTriangles+=extra;this.renderStats.drawCalls++;}}
    gl.drawArrays(gl.TRIANGLES,0,this.avatarVertices.length/9);
    this.renderStats.mainTriangles+=this.avatarVertices.length/27;this.renderStats.drawCalls++;
    gl.uniform1f(this.uniforms.uCharacter,0);
   }
  }
  if(this.dioramaRings&&this.mode==='walk'&&!cutaway){this.dioramaRings.setTargets([...(this.dioramaTargets||[]),...(this.targetRing?[{...this.targetRing,y:this.targetRing.y+.045}]:[]),...(this.hoverRing?[this.hoverRing]:[])]);const ringTriangles=this.dioramaRings.render(viewProjection,this.lastTime/1000);if(ringTriangles){this.renderStats.mainTriangles+=ringTriangles;this.renderStats.drawCalls++;}}
  if(this.mode==='walk'&&!chase&&!this.sceneController){
   gl.disable(gl.DEPTH_TEST);gl.uniformMatrix4fv(this.uniforms.uViewProjection,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
   // A HUD marker must not inherit a floor tile or a shadow at world origin.
   gl.uniform1f(this.uniforms.uHasSurfaceAtlas,0);gl.uniform1f(this.uniforms.uHasShadow,0);gl.uniform1f(this.uniforms.uIndoorAmbient,0);gl.uniform1f(this.uniforms.uStoryEnabled,0);
   gl.uniform1f(this.uniforms.uWalk,0);this.bind(this.crossBuffer);gl.vertexAttrib1f(this.materialAttribute,10);gl.drawArrays(gl.TRIANGLES,0,6);gl.vertexAttrib1f(this.materialAttribute,0);gl.enable(gl.DEPTH_TEST);this.renderStats.drawCalls++;
  }
  if(this.sceneController&&this.sceneController.renderOverlay){const result=this.sceneController.renderOverlay(frame,this.lastTime/1000)||0,triangles=typeof result==='number'?result:result.triangles||0;if(triangles){this.renderStats.mainTriangles+=triangles;this.renderStats.drawCalls+=typeof result==='number'?1:result.drawCalls||0;}}
  const atmosphere=visual.enabled&&this.atmosphereFX?this.atmosphereFX.render(frame,this.lastTime/1000,visual):{drawCalls:0,triangles:0,glows:0,fogCards:0};
  this.renderStats.drawCalls+=atmosphere.drawCalls;this.renderStats.mainTriangles+=atmosphere.triangles;
  this.renderStats.atmosDrawCalls=atmosphere.drawCalls;this.renderStats.atmosTriangles=atmosphere.triangles;this.renderStats.atmosGlows=atmosphere.glows;this.renderStats.fogCards=atmosphere.fogCards;this.renderStats.sceneFog=visual.sceneFogEnabled;this.renderStats.visualPreset=visual.enabled?visual.preset:'original';
  const hands=this.firstPersonHands;
  this.renderStats.handDrawCalls=0;
  if(foreground){
   const stats=hands.draw(this,nightMix);
   this.foregroundPassReady=true;this.renderStats.handDrawCalls=stats.drawCalls;
   this.renderStats.mainTriangles+=stats.triangles;this.renderStats.drawCalls+=stats.drawCalls;
  }
 }
 setRoomLight(roomId,on){
  const circuit=this.interiorLighting?.rooms.get(roomId);
  if(!circuit||circuit.on===on)return false;
  circuit.on=on;
  for(const light of circuit.lights)light.off=!on;
  const gl=this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.worldWindBuffer);
  for(const run of circuit.windows)gl.bufferSubData(gl.ARRAY_BUFFER,run.start*4,on?run.values:run.dark);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.interiorEmissionTags);
  for(const f of circuit.fixtures)gl.bufferSubData(gl.ARRAY_BUFFER,f.emissionStart,on?f.litTags:f.darkTags);
  this.localLightsSelected=null;this.requestRender();return true;
 }
 setHeldInvestigationTool(tool){
  this.heldInvestigationTool=['abacus','dial','ash'].includes(tool)?tool:null;
  this.requestRender();
 }
 setInvestigationLantern(enabled,settings){
  this.lanternRequested=!!enabled;
  if(enabled)this.investigationLantern={radius:5.2,energy:3.3,color:[1,.64,.28],...(settings||{})};
  else if(!this.firstPersonHands?.controller.equip||this.mode!=='walk'||this.sceneController?.focus)this.investigationLantern=null;
  this.localLightsSelected=null;this.requestRender();
 }
 investigationLanternPosition(){
  const p=this.game.player;
  if(this.walkCamera==='first'){
   const pose=this.firstPersonHands?.controller.pose;
   if(pose?.item&&this.mode==='walk'&&!this.sceneController?.focus)return pose.light;
   const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
   return {x:p.x+.30*cos+.48*sin,y:p.y+this.game.eyeHeight-.21,z:p.z+.30*sin-.48*cos};
  }
  const animation=this.playerAnimation||{},scale=this.playerFit.scale;
  const yaw=Number.isFinite(animation.renderYaw)?animation.renderYaw:p.yaw||0;
  const pose=solvePlayerPose(animation,this.lanternPose||(this.lanternPose=createPose()));
  // Mirror the imported actor's right elbow/shoulder rotations at the grip.
  const arm=pose.rightArm,gripDrop=.235;
  let wristY=1.015-gripDrop*Math.cos(arm[1])-1.29;
  let wristZ=-gripDrop*Math.sin(arm[1]);
  const raised=wristY*Math.cos(arm[0])-wristZ*Math.sin(arm[0]);
  wristZ=wristY*Math.sin(arm[0])+wristZ*Math.cos(arm[0]);
  const wristX=(.255+.09*Math.cos(arm[2])-raised*Math.sin(arm[2]))*scale;
  wristY=(1.29+.09*Math.sin(arm[2])+raised*Math.cos(arm[2])+pose.body[0]-this.playerFit.sole)*scale;
  wristZ*=scale;
  return{x:p.x+wristX*Math.cos(yaw)-wristZ*Math.sin(yaw),y:p.y+wristY-.15,z:p.z+wristX*Math.sin(yaw)+wristZ*Math.cos(yaw)};
 }
 uploadCinematicLights(eye,enabled,visual,frame){
  visual=visual||this.getVisualState();
  const anchor=visual.enabled&&this.sceneController&&this.sceneController.focus&&frame?{x:frame.target[0],z:frame.target[2]}:this.mode==='walk'?this.game.player:{x:eye[0],z:eye[2]};
  const lantern=this.investigationLantern,limit=Math.min(4,Math.max(lantern?1:0,enabled?(visual.enabled?visual.pointLightLimit:4):0)),key=enabled+':'+(visual.enabled?visual.preset:'original')+':'+limit+':'+!!lantern;
  const interval=lantern?66:(visual.enabled?visualConfig.lighting.selectionIntervalMs:250);
  if(!this.localLightsSelected||this.lastTime-(this.localLightsTime||0)>interval||this.localLightsEnabled!==key){
   this.localLightsTime=this.lastTime;this.localLightsEnabled=key;
   this.localLightPositions.fill(0);this.localLightColors.fill(0);this.localLightBounds.fill(0);
   const lights=this.caseLights|| (visual.enabled?(this.atmosphereFX?this.atmosphereFX.lights:[]):this.model.cinematicLights||[]);
   const room=this.game.room,portable=lantern?{...lantern,...this.investigationLanternPosition(),portable:true,bounds:room&&room.bounds||null}:null;
   const selected=this.localLightsSelected||(this.localLightsSelected=[]);
   const distances=this.localLightDistances||(this.localLightDistances=new Float64Array(4));
   selected.length=0;
   const start=portable?1:0;
   if(portable)selected.push(portable);
   // Only four slots reach the shader. Stable insertion keeps the original
   // nearest-first/tie order without allocating one record for each lamp.
   if(limit>start)for(const light of lights){
    if(light.off)continue;
    const dx=light.x-anchor.x,dz=light.z-anchor.z,d=dx*dx+dz*dz;
    let i=selected.length;while(i>start&&distances[i-1]>d)i--;
    if(i>=limit)continue;
    for(let j=Math.min(limit-1,selected.length);j>i;j--){selected[j]=selected[j-1];distances[j]=distances[j-1];}
    selected[i]=light;distances[i]=d;
   }
   selected.forEach((light,i)=>{
    this.localLightPositions.set([light.x,light.y,light.z,light.radius],i*4);
    const color=light.color||[1,.58,.22],energy=light.portable?light.energy*(enabled?1:.6)*(this.firstPersonHands?.controller.pose?.intensity||1):enabled?(visual.enabled?light.energy*enabled:2.8):0;
    const index=i*3;for(let j=0;j<3;j++)this.localLightColors[index+j]=color[j]*energy;
    const b=light.bounds;this.localLightBounds.set(b?[b.minX,b.minZ,b.maxX,b.maxZ]:[-200,-200,200,200],i*4);
   });
   const gl=this.gl;
   gl.uniform1f(this.uniforms.uLocalLightCount,this.localLightsSelected.length);
   gl.uniform4fv(this.uniforms.uLocalLightPos,this.localLightPositions);
   gl.uniform3fv(this.uniforms.uLocalLightColor,this.localLightColors);
   gl.uniform4fv(this.uniforms.uLocalLightBounds,this.localLightBounds);
   this.renderStats.lightUniformUploads=(this.renderStats.lightUniformUploads||0)+1;
  }else if(lantern&&this.firstPersonHands?.controller.pose){
   // Update only the portable slot between courtyard light selections.
   const {light,intensity}=this.firstPersonHands.controller.pose,energy=lantern.energy*(enabled?1:.6)*intensity;
   const color=lantern.color,gl=this.gl;
   gl.uniform4f(this.uniforms.uLocalLightPos,light.x,light.y,light.z,lantern.radius);
   gl.uniform3f(this.uniforms.uLocalLightColor,color[0]*energy,color[1]*energy,color[2]*energy);
  }
  this.renderStats.pointLightCount=this.localLightsSelected.length;
 }
 pause(){
  if(this.sceneController&&this.sceneController.cancelInput)this.sceneController.cancelInput();
  this.navigation=null;this.targetRing=null;this.hoverRing=null;this.chaseMove={x:0,forward:0};this.stopOrbitMotion();
  // Reading/pausing must not defer an old focus tween until the next close.
  if(this.storyCameraAnimation){Object.assign(this,this.storyCameraAnimation.to);this.storyCameraAnimation=null;}
  this.paused=true;this.game.stop();this.lastTime=0;this.resetFrameRate();if(this.frameId!==null)this.canvas.cancelAnimationFrame(this.frameId);this.frameId=null;
 }
 resume(){if(this.disposed)return;this.paused=false;this.lastTime=0;this.resetFrameRate();this.requestRender();}
 destroy(){if(this.disposed)return;this.pause();this.disposed=true;
  if(this.skyRenderer){this.skyRenderer.destroy();this.skyRenderer=null;}
  if(this.skyProgram){this.gl.deleteProgram(this.skyProgram);this.skyProgram=null;}
  if(this.firstPersonHands){this.firstPersonHands.destroy();this.firstPersonHands=null;}if(this.atmosphereFX){this.atmosphereFX.destroy();this.atmosphereFX=null;}if(this.importedPlayer){this.importedPlayer.destroy();this.importedPlayer=null;}if(this.sceneController&&this.sceneController.destroy)this.sceneController.destroy();this.sceneController=null;if(this.dioramaRings){this.dioramaRings.destroy();this.dioramaRings=null;}this.buffers.forEach(b=>this.gl.deleteBuffer(b));if(this.reflection){this.gl.deleteTexture(this.reflection.texture);this.gl.deleteFramebuffer(this.reflection.framebuffer);this.gl.deleteRenderbuffer(this.reflection.depth);this.reflection=null;}if(this.shadow){this.gl.deleteTexture(this.shadow.texture);this.gl.deleteFramebuffer(this.shadow.framebuffer);this.gl.deleteRenderbuffer(this.shadow.depth);this.gl.deleteProgram(this.shadow.program);this.shadow=null;}if(this.surfaceImage){this.surfaceImage.onload=null;this.surfaceImage.onerror=null;this.surfaceImage=null;}if(this.surfaceTexture){this.gl.deleteTexture(this.surfaceTexture);this.surfaceTexture=null;}if(this.materialTexture){this.gl.deleteTexture(this.materialTexture);this.materialTexture=null;}if(this.program)this.gl.deleteProgram(this.program);this.buffers=[];this.treasures=[];this.renderMesh=null;this.visibilityBatches=null;this.globalIndexBatch=null;this.cachedVisibility=null;this.cachedCameraFrame=null;this.cameraInputs=null;this.model=null;this.interiorLighting=null;}
}
module.exports={QiaoGameViewer,placedMesh,storyVertexSource,storyFragmentSource,storyLampMesh,viewerMath:{multiply,perspective,camera}};
