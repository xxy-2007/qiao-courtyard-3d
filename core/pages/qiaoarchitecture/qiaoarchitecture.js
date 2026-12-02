'use strict';
const {createFirstPersonHands}=require('./first-person-hands');
const {QiaoGameViewer}=require('../../utils/qiao-game-viewer');
const renderLook=require('../../utils/qiao-render-look');
const {createGameWorld}=require('../../utils/qiao-game-world');
const {loadArchitectureScene}=require('./architecture-scene-pack');
const {CONFIG,RIDDLES,REGIONS,STORAGE_KEY}=require('./qiaoArchitectureConfig');
const {ArchitectureGame}=require('./architecture-engine');
const {ArchitectureController,projectPoint}=require('./architecture-controller');
const {createArchitecturePicker,screenRay,cameraConfigSnapshot}=require('./architecture-picker');
const {createArchitectureFX}=require('./architecture-fx');
const {createSphereObservation}=require('./architecture-sphere');
const {attachArchitectureInput}=require('./architecture-input');
const {attachCasePage}=require('./case-page');
const {attachJiangxinPage}=require('./jiangxin-page');
const {attachSnowCase}=require('./snow-case-page');
const {readProfile}=require('../../utils/detective-profile');
function getDetectiveAssets(id){
 const pack=id==='female'?require('./detective-female-pack'):require('./player-model-pack');
 return {id:pack.id,version:pack.version,embedded:pack,embeddedOnly:true,mesh:true,color:'1024',lowColor:'512'};
}
const STARTUP_VERSION='2026.11.29-manual-sill';
// Native callbacks have a finite inactivity budget. A long, successful geometry
// or GPU operation must not leave an expired whole-boot timer in the queue.
const BOOT_WAIT_MS=90000,CANVAS_WAIT_MS=12000;
// Error text can originate in platform or network code. Never put credentials
// into a visible error card or the diagnostic clipboard.
const safeDiagnostic=(value,limit)=>String(value===undefined||value===null?'':value)
 .replace(/\b(?:sk|ark)-[a-z0-9_-]{8,}\b/gi,'[已隐藏密钥]')
 .replace(/\b(?:authorization|api[-_ ]?key|token|secret|password)\s*[:=]\s*(?:bearer\s+)?[^\s,;]+/gi,'凭据=[已隐藏]')
 .replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,limit||220);
const touch=t=>({x:t.clientX===undefined?t.x:t.clientX,y:t.clientY===undefined?t.y:t.clientY});
const idOf=e=>e&&e.currentTarget&&e.currentTarget.dataset.id;
const round=p=>Object.fromEntries(Object.entries(p||{}).map(([k,v])=>[k,typeof v==='number'?Math.round(v*1000)/1000:v]));
const desktopPreview=()=>{try{const info=typeof wx.getDeviceInfo==='function'?wx.getDeviceInfo():typeof wx.getSystemInfoSync==='function'?wx.getSystemInfoSync():{};return String(info.platform||'').toLowerCase()==='devtools';}catch(e){return false;}};
const playerStageLabel=stage=>{const s=String(stage||'');if(s==='ready')return '人物已就绪';if(/package|download/.test(s))return '下载人物资源';if(/color|texture/.test(s))return '准备人物贴图';if(/image/.test(s))return '载入人物贴图';if(/mesh|read|binary/.test(s))return '读取人物模型';if(/decode/.test(s))return '展开人物模型';if(/gpu|upload|shader/.test(s))return '准备人物显示';return '准备人物资源';};
const playerDiagnosticSafe=(value,depth)=>{if((depth||0)>7)return '[省略]';if(typeof value==='string')return safeDiagnostic(value,1200);if(Array.isArray(value))return value.slice(-20).map(v=>playerDiagnosticSafe(v,(depth||0)+1));if(value&&typeof value==='object'){const result={};for(const key of Object.keys(value).slice(0,60))if(!/authorization|api[-_]?key|token|secret|password/i.test(key))result[key]=playerDiagnosticSafe(value[key],(depth||0)+1);return result;}return value;};
const courtyardPage=attachJiangxinPage(attachCasePage({
 data:{ready:false,showPlayerTools:false,playerAssetStatus:'loading',playerAssetLabel:'准备人物资源',playerAssetStageLabel:'准备人物资源',playerAssetCode:'',playerAssetDetail:'',playerAssetElapsed:0,error:'',renderQuality:'balanced',renderQualityLabel:'均衡',errorCode:'',errorDetail:'',startupVersion:STARTUP_VERSION,nativeDesktopLayout:false,canvasMounted:false,loadingStage:'准备横屏画布',loadingSeconds:0,mode:'ground',modeLabel:'游园漫游',scan:false,weather:'sun',xray:false,orthographic:false,debug:false,debugText:'点击模型拾取真实三角面',showGuide:true,showMap:false,showTools:false,showAtlas:false,showPuzzle:false,showInfo:false,sphereView:false,toast:'',currentRiddle:null,riddles:[],regions:[],visitedCount:0,litCount:0,unlockedCount:0,complete:false,completionVisible:false,exploreOnly:false,nearLabel:'走近入口影壁',nearDescription:'点地行走 · 拖动旋转 · 双指缩放',canInspect:false,playerRoom:'东西甬道',statsText:'采样中',infoEntry:null,puzzle:null,projectedHotspots:[],sphereTargets:[],sphereFound:0,joyStyle:'',tutorial:CONFIG.tutorial,evidenceNotice:CONFIG.evidenceNotice,modelNote:CONFIG.modelBasis.note},
 onLoad(options){const requested=options&&options.detective;this._detectiveId=requested==='male'||requested==='female'?requested:readProfile(wx)||'male';this._alive=true;this._visible=true;this._bootToken=0;this._lastUI=0;this._lastSaved=0;this._lastData={};try{this._saved=wx.getStorageSync(STORAGE_KEY)||null;}catch(e){this._saved=null;}const renderQuality=renderLook.readQuality(wx);this.setData({renderQuality,renderQualityLabel:renderLook.QUALITY_LABELS[renderQuality],showGuide:!this._saved,nativeDesktopLayout:desktopPreview(),canvasMounted:true,loadingStage:'准备横屏画布',loadingSeconds:0});},
 onReady(){this.initScene();},
 onShow(){this._visible=true;if(this.viewer&&this.data.ready&&!this.data.showPlayerTools)this.viewer.resume();},
 onHide(){this._visible=false;this.clearInput();this.save();if(this.viewer)this.viewer.pause();},
 onUnload(){this.save();this._alive=false;this._bootToken++;this.stopLoadingTimers();clearTimeout(this._toastTimer);clearTimeout(this._debugTimer);this.disposeScene();},
 // Timer-driven startup has no implicit native page context. The page's own
 // query keeps its view binding; global .in(page) may be ignored by that host.
 canvasQuery(){return typeof this.createSelectorQuery==='function'?this.createSelectorQuery():wx.createSelectorQuery().in(this);},
 onResize(){if(!this.viewer)return;this.canvasQuery().select('#architectureCanvas').fields({node:true,size:true,rect:true}).exec(rs=>{const r=rs&&rs[0];if(!this._alive||!r||!r.width||!r.height||this.data.nativeDesktopLayout&&r.left<0)return;this.rect=r;const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync();this.viewer.resize(r.width,r.height,info.pixelRatio);this.refresh(true);});},
 stopLoadingTimers(){clearTimeout(this._bootTimer);clearTimeout(this._remountTimer);clearTimeout(this._bootWatch);clearInterval(this._loadingTicker);},
 cancelSceneLoad(){if(typeof this._cancelSceneLoad==='function')this._cancelSceneLoad();this._cancelSceneLoad=null;},
 disposeScene(){this._playerPanelViewer=null;this._playerDiagnostic=null;this.cancelSceneLoad();if(this.input)this.input.dispose();this.input=null;if(this.viewer)this.viewer.destroy();if(this.fx)this.fx.destroy();if(this.sphere)this.sphere.destroy();this.viewer=null;this.controller=null;this.game=null;this.fx=null;this.sphere=null;this.picker=null;this._preparedWorld=null;this._preparedScene=null;},
 bootStage(label,token,fn,options){if(!this._alive||token!==this._bootToken)return;options=options||{};this.endBootStage('done');this._stage=label;const stage={stage:label,startMs:Date.now()-this._loadStart,status:'running'};this._loadTrace.push(stage);this._activeBootStage=stage;this._stageWait=options.waitMs||BOOT_WAIT_MS;console.info('[营造启动阶段]',STARTUP_VERSION,label);this.setData({loadingStage:label});this.watchBootStage(token,stage);
  // Render acknowledgements are presentation events, not a startup lock. Each
  // native wait completes explicitly; timings therefore include its callback.
  this._bootTimer=setTimeout(()=>{if(!this._alive||token!==this._bootToken||this._activeBootStage!==stage)return;const done=next=>{if(!this._alive||token!==this._bootToken||this._activeBootStage!==stage)return false;this.endBootStage('done');if(next)next();return true;};try{fn(done);if(!options.async)done();}catch(e){this.fail(e);}},35);
 },
 endBootStage(status){clearTimeout(this._bootWatch);this._bootWatch=null;const stage=this._activeBootStage;if(stage){stage.endMs=Date.now()-this._loadStart;stage.ms=Math.max(0,stage.endMs-stage.startMs);stage.status=status||'done';this._activeBootStage=null;}this.endBootProgress(status);},
 watchBootStage(token,stage){clearTimeout(this._bootWatch);this._bootWatch=setTimeout(()=>{if(this._alive&&this._booting&&token===this._bootToken&&this._activeBootStage===stage){const error=Error('INIT_STAGE_TIMEOUT');error.code='INIT_STAGE_TIMEOUT';this.fail(error);}},this._stageWait||BOOT_WAIT_MS);},
 endBootProgress(status){const progress=this._activeBootProgress;if(!progress)return;progress.endMs=Date.now()-this._loadStart;progress.ms=Math.max(0,progress.endMs-progress.startMs);progress.status=status||'done';this._activeBootProgress=null;},
 reportBootProgress(token,event){if(!this._alive||!this._booting||token!==this._bootToken||!this._activeBootStage)return;const data=typeof event==='string'?{stage:event,event:'start'}:event||{},label=safeDiagnostic(data.stage||data.label,70);if(!label)return;if(data.event==='end'||data.event==='done'){this.endBootProgress('done');}else{this.endBootProgress('done');const progress={stage:label,kind:data.kind==='scene'?'scene':'renderer',startMs:Date.now()-this._loadStart,status:'running'};this._loadTrace.push(progress);this._activeBootProgress=progress;this.setData({loadingStage:this._stage+' · '+label});}this.watchBootStage(token,this._activeBootStage);},
 queryBootCanvas(token,callback,attempt){
  this.canvasQuery().select('#architectureCanvas').fields({node:true,size:true,rect:true}).exec(rs=>{if(!this._alive||token!==this._bootToken)return;const r=rs&&rs[0];if(!r||!r.node||!r.width||!r.height){if((attempt||0)<12){this._bootTimer=setTimeout(()=>this.queryBootCanvas(token,callback,(attempt||0)+1),80);return;}this.fail(Error('CANVAS_NOT_READY'));return;}try{this.rect=this.data.nativeDesktopLayout?{...r,left:0}:r;callback(r);}catch(e){this.fail(e);}});
 },
 initScene(){
  if(!this._alive||this._booting)return;this.stopLoadingTimers();this._booting=true;const token=++this._bootToken;this._loadTrace=[];this._resourceFallback=null;this._activeBootStage=null;this._activeBootProgress=null;this._loadStart=Date.now();this._lastData={};console.info('[营造启动开始]',STARTUP_VERSION);this.setData({ready:false,error:'',errorCode:'',errorDetail:'',showMap:false,showTools:false,loadingSeconds:0});
  this._loadingTicker=setInterval(()=>{if(this._alive&&token===this._bootToken&&!this.data.ready)this.setData({loadingSeconds:Math.floor((Date.now()-this._loadStart)/1000)});},1000);
  this.bootStage('准备横屏画布',token,done=>this.queryBootCanvas(token,()=>done(()=>this.prepareScene(token))),{async:true,waitMs:CANVAS_WAIT_MS});
 },
 prepareScene(token){
  this.bootStage('读取预制建筑与院落',token,done=>{
   let settled=false;
   const cancel=loadArchitectureScene(wx,{onProgress:stage=>{if(!settled)this.reportBootProgress(token,typeof stage==='string'?{stage,event:'start',kind:'scene'}:{...stage,kind:'scene'});},isCancelled:()=>settled||!this._alive||token!==this._bootToken||!this._booting},(error,result)=>{
    if(settled||!this._alive||token!==this._bootToken||!this._booting)return;settled=true;this._cancelSceneLoad=null;
    try{if(error){
      // Some real-device/remote-debug hosts cannot expose a downloaded package
      // file to native Brotli. Preserve that evidence, then use the complete
      // authoring source already shipped in this app instead of blocking play.
      const recoverable=['SCENE_READ_FAILED','SCENE_PACKAGE_FAILED','SCENE_FILE_SYSTEM','SCENE_RESOURCE_UNAVAILABLE'];
      if(!recoverable.includes(error.code)){this.fail(error);return;}
      this._resourceFallback={code:safeDiagnostic(error.code,64),detail:safeDiagnostic(error.message,900),attempts:Array.isArray(error.attempts)?error.attempts.map(a=>safeDiagnostic(typeof a==='string'?a:JSON.stringify(a),500)).slice(-8):[]};
      console.warn('[营造资源兼容]',this._resourceFallback);this._loadTrace.push({stage:'预制资源不可读，启用本机兼容加载',kind:'compatibility',startMs:Date.now()-this._loadStart,status:'recovered',code:this._resourceFallback.code});
     }else if(result){this._preparedScene=result;this._preparedWorld=result.world;done(()=>this.prepareViewer(token));return;}
     this._preparedScene=null;
     done(()=>this.bootStage(error?'兼容生成完整建筑（首次较慢）':'生成建筑与院落',token,worldDone=>{this._preparedWorld=createGameWorld({renderDetail:'clear'});worldDone(()=>this.prepareViewer(token));},{async:true}));
    }catch(e){this.fail(e);}
   });if(!settled)this._cancelSceneLoad=cancel;
  },{async:true});
 },
 prepareViewer(token){
  this.bootStage('整理模型并准备光影',token,done=>this.queryBootCanvas(token,r=>{
   const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync(),prepared=this._preparedScene;
   if(this.walkerRadius){this._preparedWorld.walkerRadius=this.walkerRadius;this._preparedWorld.walkerHeight=this.detectiveStandingHeight;}
   this.viewer=new QiaoGameViewer(r.node,r.width,r.height,info.pixelRatio,e=>this.fail(e),()=>{},null,{createWorld:()=>this._preparedWorld,preparedRender:prepared?{mesh:prepared.renderMesh,visibility:prepared.visibility}:null,onStartupStage:event=>this.reportBootProgress(token,event),onPlayerStatus:state=>{if(this._alive&&token===this._bootToken)this.onPlayerAssetStatus(state);},detectiveId:this._detectiveId,detectiveStandingHeight:this.detectiveStandingHeight,getDetectiveAssets,fastStartup:true,cinematic:true,mobilePerformance:true,renderQuality:this.data.renderQuality,navigationRings:true,walkCamera:'first',createFirstPersonHands,materialAssets:{color:'/pages/qiaoarchitecture/assets/surface.jpg'}});
   this._preparedWorld=null;this._preparedScene=null;this.viewer.pause();done(()=>this.finishScene(token,r));
  }),{async:true});
 },
 finishScene(token,r){
  this.bootStage('接入探索玩法',token,done=>{
  this.game=new ArchitectureGame(this.viewer.model,this._saved);this.sphere=null;this.picker=null;
  done(()=>this.bootStage('准备构件与雨水演示',token,fxDone=>{
  // The case chapters place their own evidence on the actual room geometry.
  // The architecture lesson's reconstruction props also add walkable surfaces.
  let fxConfig=CONFIG;
  if(this.data.architectCase){
    const script=require('./architect-script').SCRIPT_DATA;
    fxConfig={...CONFIG,riddles:[],roofRoute:script.roofRoute,rainPaths:CONFIG.rainPaths.concat(script.stairRunoff),
      rainEmitters:CONFIG.rainEmitters.concat([{...CONFIG.rainEmitters[1],id:'arch-stair-shower',bounds:{minX:15,maxX:21,minZ:-2.65,maxZ:.4},count:45}])};
  }else if(this.data.snowCase||this.data.jiangxinMode){
    fxConfig={...CONFIG,riddles:[]};
    if(this.caseRoofRoute)fxConfig.roofRoute=this.caseRoofRoute;
  }else if(this.viewer.model.stats&&this.viewer.model.stats.videoProfileVersion){
    fxConfig={...CONFIG,riddles:CONFIG.riddles.map(r=>r.proxyKind==='main-wing-section'?{...r,proxy:false}:r)};
  }
  this.fx=createArchitectureFX(this.viewer.gl,{...fxConfig,roofBearingWalls:this.viewer.model.colliders});
  this.fx.setSurfaceRenderer(this.viewer);
  this.viewer.model.surfaces=(this.viewer.model.surfaces||[]).concat(this.fx.surfaces||[]);
  fxDone(()=>this.bootStage('恢复机位与操作',token,inputDone=>{
  this.controller=new ArchitectureController(this.caseRoofRoute?{...CONFIG,roofRoute:this.caseRoofRoute,estateCutaway:this.data.architectCase}:CONFIG,{onTick:(dt)=>this.onFrame(dt),hasAnimation:()=>this.game&&(this.game.scan||this.game.weather==='rain'||this.data.sphereView||this.data.caseRunning||this.data.snowCase&&!this.data.snPanel),render:(frame,time)=>this.renderExtras(frame,time),destroy:()=>{if(this.fx)this.fx.destroy();if(this.sphere)this.sphere.destroy();}});
  this.viewer.setSceneController(this.controller);
  const savedPlayer=this._saved&&this._saved.player;if(savedPlayer&&this.viewer.game.canStand(savedPlayer.x,savedPlayer.z,this.viewer.game.floorAt(savedPlayer.x,savedPlayer.z))){Object.assign(this.viewer.game.player,savedPlayer,{y:this.viewer.game.floorAt(savedPlayer.x,savedPlayer.z)});this.viewer.game.updateLocation();this.controller.groundPosition={...this.viewer.game.player};}
  const state=this.game.getState();this.controller.setMode(state.mode);this.controller.setXray(state.xray);this.controller.setProjection(state.projection);
  this.input=attachArchitectureInput(r.node,{enabled:()=>!this.blocked(),move:(x,y)=>{if(this.controller)this.controller.setMove(x,y);},mode:m=>this.switchMode(m),scan:()=>this.onToggleScan(),debug:()=>this.onToggleDebug(),rotate:a=>this.controller.rotate(a/.007,0),zoom:s=>this.controller.zoom(s),inspect:()=>this.onInspect(),close:()=>this.closePanels()},wx,typeof window!=='undefined'?window:null);
  inputDone(()=>this.bootStage('绘制首屏',token,frameDone=>{
   this.refresh(true);this.viewer.render();frameDone();this._booting=false;this.stopLoadingTimers();
   this.setData({ready:true,loadingSeconds:Math.floor((Date.now()-this._loadStart)/1000)});if(this._visible)this.viewer.resume();
   console.info('[营造启动]',{elapsedMs:Date.now()-this._loadStart,stages:this._loadTrace,bounds:this.viewer.model.bounds,deferred:['debug-picker','sphere-observation']});
  },{async:true}));
  },{async:true}));
  },{async:true}));
  },{async:true});
 },
 retryLoading(){if(!this._alive)return;this.save();const token=++this._bootToken;this._booting=false;this.stopLoadingTimers();clearTimeout(this._debugTimer);this.disposeScene();this._lastData={};this._stage='重建横屏画布';this.setData({ready:false,error:'',errorCode:'',errorDetail:'',loadingStage:this._stage,loadingSeconds:0,canvasMounted:false,showPlayerTools:false,debug:false,showMap:false,showTools:false,sphereView:false,showPuzzle:false,showInfo:false});
  // Give the native view distinct remove/mount turns. A second retry or page
  // unload invalidates both steps, including delayed native acknowledgements.
  this._remountTimer=setTimeout(()=>{if(!this._alive||token!==this._bootToken)return;this.setData({canvasMounted:true});this._remountTimer=setTimeout(()=>{if(this._alive&&token===this._bootToken)this.initScene();},80);},80);
 },
 fail(e){const message=safeDiagnostic(e&&e.message||e||'UNKNOWN_ERROR'),code=safeDiagnostic(e&&e.code||(/^[A-Z][A-Z0-9_:-]{2,63}$/.test(message)?message:'SCENE_INIT_FAILED'),64);console.warn('[在中堂匠人寻迹]',this._stage,{code,message,version:STARTUP_VERSION});this.endBootStage(code==='INIT_STAGE_TIMEOUT'?'timeout':'error');this._bootToken++;this._booting=false;this.stopLoadingTimers();this.cancelSceneLoad();this._preparedWorld=null;this._preparedScene=null;if(this.viewer)this.viewer.pause();if(this._alive)this.setData({ready:false,error:'准备画面时中断（'+(this._stage||'渲染')+'）。请点重新载入；已完成的图鉴会保留。',errorCode:code,errorDetail:message});},
 onCopyStartupDiagnostic(){const data={version:STARTUP_VERSION,stage:this._stage||this.data.loadingStage,code:this.data.errorCode,detail:this.data.errorDetail,resourceFallback:this._resourceFallback||null,elapsedMs:Math.max(0,Date.now()-(Number.isFinite(this._loadStart)?this._loadStart:Date.now())),stages:(this._loadTrace||[]).slice(-32)};wx.setClipboardData({data:safeDiagnostic(JSON.stringify(data),16000),success:()=>this.notice('启动诊断已复制，可直接发给我排查。')});},
 onPlayerAssetStatus(state){
  if(!this._alive||!state)return;this._playerDiagnostic=playerDiagnosticSafe(state);const status=['loading','ready','failed'].includes(state.status)?state.status:'loading',stage=playerStageLabel(state.stage),progress=Number.isFinite(state.progress)?Math.max(0,Math.min(100,Math.floor(state.progress))):null;
  const label=status==='ready'?'人物已就绪':status==='failed'?'人物需重试':stage+(progress!==null&&/下载/.test(stage)?' '+progress+'%':''),patch={playerAssetStatus:status,playerAssetLabel:label,playerAssetStageLabel:stage,playerAssetCode:safeDiagnostic(state.code,80),playerAssetDetail:safeDiagnostic(state.detail,700),playerAssetElapsed:Number.isFinite(state.elapsedMs)?Math.max(0,Math.round(state.elapsedMs/1000)):0};
  const delta={};for(const key of Object.keys(patch))if(this.data[key]!==patch[key])delta[key]=patch[key];if(Object.keys(delta).length)this.setData(delta);
 },
 onPlayerTools(){if(!this.viewer||!this.data.ready||this.data.error)return;this.clearInput();if(this.data.jiangxinMode&&this.jxSetPanel){this.jxSetPanel('player');return;}this._playerPanelViewer=this.viewer;this.viewer.pause();this.setData({showPlayerTools:true,showTools:false,showMap:false});},
 onClosePlayerTools(){if(this.data.jiangxinMode&&this.data.jxPanel==='player'){this.jxClose();return;}const viewer=this._playerPanelViewer;this._playerPanelViewer=null;this.setData({showPlayerTools:false});if(viewer&&viewer===this.viewer&&this._alive&&this._visible&&this.data.ready&&!this.data.error&&!this.blocked())viewer.resume();},
 onRetryPlayer(){if(!this.viewer||!this.data.ready||this.data.error||typeof this.viewer.retryImportedPlayer!=='function')return;const ok=this.viewer.retryImportedPlayer();if(ok){if(this.viewer.getPlayerDiagnostic)this.onPlayerAssetStatus(this.viewer.getPlayerDiagnostic());}else this.notice(this.data.playerAssetStatus==='loading'?'人物仍在准备，请稍候。':'本机暂时无法重新加载人物，可复制人物诊断。');},
 onCopyPlayerDiagnostic(){const state=this.viewer&&this.viewer.getPlayerDiagnostic?this.viewer.getPlayerDiagnostic():this._playerDiagnostic||{status:this.data.playerAssetStatus,stage:this.data.playerAssetStageLabel,code:this.data.playerAssetCode,detail:this.data.playerAssetDetail};const data=playerDiagnosticSafe({version:STARTUP_VERSION,player:state});wx.setClipboardData({data:JSON.stringify(data).slice(0,16000),success:()=>this.notice('人物诊断已复制，可直接发给我排查。')});},
 ensurePicker(){if(this.picker)return this.picker;if(!this.viewer)return null;const world=this.viewer.model;if(!world.vertices&&typeof world.getWorldVertices==='function')world.vertices=world.getWorldVertices();this.picker=createArchitecturePicker(world,{extraMeshes:this.viewer.treasures.concat(this.fx.getProxyMeshes())});return this.picker;},
 ensureSphere(){if(!this.sphere)this.sphere=createSphereObservation(this.viewer.gl,CONFIG);return this.sphere;},
 blocked(){return !this.viewer||!this.data.ready||this.data.showGuide||this.data.showMap||this.data.showTools||this.data.showAtlas||this.data.showPuzzle||this.data.showInfo||this.data.completionVisible||this.data.showPlayerTools||!!this.data.error;},
 clearInput(){this._gesture=null;this._stick=null;if(this.input)this.input.reset();if(this.controller)this.controller.cancelInput();if(this.data.joyStyle)this.setData({joyStyle:''});},
 save(){if(!this.game||!this.viewer||!this.controller)return;const p=this.controller.mode==='roof'?this.controller.groundPosition:this.viewer.game.player;try{const saved={...this.game.snapshot(),player:{...p},savedAt:Date.now()};wx.setStorageSync(STORAGE_KEY,saved);this._saved=saved;this._lastSaved=Date.now();}catch(e){this.notice('本机存储不足，请保留当前页面。');}},
 notice(message){if(!this._alive)return;clearTimeout(this._toastTimer);this.setData({toast:message});this._toastTimer=setTimeout(()=>{if(this._alive)this.setData({toast:''});},3800);},
 onFrame(){if(!this._alive||!this.game||!this._visible)return;if(this.data.showPlayerTools){if(this.viewer&&!this.viewer.paused)this.viewer.pause();return;}const now=Date.now();if(now-this._lastUI<170)return;this._lastUI=now;const result=this.game.visitAt(this.viewer.game.player);if(result.justCompleted)this.showCompletion();this.refresh(false);if(now-this._lastSaved>5000)this.save();},
 refresh(force){if(!this.game||!this.viewer)return;const s=this.game.getState(),p=this.viewer.game.player,frame=this.viewer.cameraFrame();
  const nearby=RIDDLES.map(r=>({r,check:this.game.canInspect(r.id,{player:p,mode:s.mode}),distance:Math.hypot(p.x-r.groundAnchor.x,p.z-r.groundAnchor.z)})).filter(v=>v.check.ok).sort((a,b)=>a.distance-b.distance);
  this._near=nearby.find(v=>v.r.id===s.currentRiddle.id)||nearby[0]||null;
  const regions=s.regions.map(r=>({...r,current:s.mode==='ground'&&p.x>=r.bounds.minX&&p.x<=r.bounds.maxX&&p.z>=r.bounds.minZ&&p.z<=r.bounds.maxZ}));
  const currentRegion=regions.find(r=>r.current),room=this.viewer.game.room;const targets=s.scan?s.riddles.filter(r=>!r.unlocked||r.id===s.currentRiddle.id):s.riddles.filter(r=>r.id===s.currentRiddle.id);
  const pendingRegions=regions.filter(r=>!r.visited),exploreOnly=s.progress.solved===RIDDLES.length&&!s.progress.complete;
  const displayedRiddle=exploreOnly?{...s.currentRiddle,title:CONFIG.explorationGuidance.title,riddle:CONFIG.explorationGuidance.prefix+pendingRegions.map(r=>r.shortName).join('、'),experiment:{instruction:CONFIG.explorationGuidance.instruction}}:s.currentRiddle;
  const projectedHotspots=targets.map(r=>{const q=projectPoint(frame,{...r.groundAnchor,y:r.groundAnchor.y+.45},this.viewer.cssWidth,this.viewer.cssHeight);return q&&q.visible?{id:r.id,x:Math.round(q.x),y:Math.round(q.y),label:r.title,near:!!(this._near&&this._near.r.id===r.id),unlocked:r.unlocked}:null;}).filter(Boolean);
  const stats=this.viewer.renderStats,patch={mode:s.mode,modeLabel:CONFIG.modeLabels[s.mode],scan:s.scan,weather:s.weather,xray:s.xray,orthographic:s.projection==='orthographic',currentRiddle:s.currentRiddle,riddles:s.riddles.map(r=>({...r,selected:r.id===s.currentRiddle.id})),regions,visitedCount:s.progress.visited,litCount:s.progress.lit,unlockedCount:s.progress.solved,complete:s.progress.complete,canInspect:!!this._near,nearLabel:this._near?'近观 · '+this._near.r.title:s.mode==='overview'?'鸟瞰对照六院':'走近 · '+s.currentRiddle.title,nearDescription:this._near?this._near.r.experiment.instruction:s.mode==='roof'?'沿新增教学更道巡行；地面验证构件可收图鉴':'点金色标记可寻路，抵达后点此近观',playerRoom:room?room.name:currentRegion?currentRegion.name:s.mode==='roof'?'教学巡更更道':'院落之间',statsText:Number.isFinite(stats.fps)?Math.round(stats.fps)+' 帧/秒 · 实际采样':'帧率采样中',projectedHotspots};
  patch.currentRiddle=displayedRiddle;patch.exploreOnly=exploreOnly;patch.playerRoom=room?room.name.split('·').pop().trim():patch.playerRoom;
  if(this.data.debug)patch.debugText=this.debugString(frame);
  if(this.data.sphereView){const sphereState=this.sphere.getState();patch.sphereTargets=this.sphere.screenTargets(this._sphereYaw||0,{width:this.viewer.cssWidth,height:this.viewer.cssHeight}).filter(t=>t.visible).map(t=>({...t,x:t.left,y:t.top}));patch.sphereFound=sphereState.foundIds.length;}
  const delta={};Object.keys(patch).forEach(k=>{const serialized=JSON.stringify(patch[k]);if(force||this._lastData[k]!==serialized){this._lastData[k]=serialized;delta[k]=patch[k];}});if(Object.keys(delta).length)this.setData(delta);
  this.viewer.surfaceWetness=s.weather==='rain'?.82:renderLook.LOOK.wetness;
  this.fx.setState({scan:s.scan,weather:s.weather,unlocked:s.riddles.filter(r=>r.unlocked).map(r=>r.id),currentId:s.currentRiddle.id,mode:s.mode,completion:s.progress.complete});
  this.viewer.setDioramaTargets(targets.map(r=>({id:r.id,...r.groundAnchor,radius:.55,kind:r.unlocked?'done':'clue'})));
 },
 renderExtras(frame,time){let stats=this.fx?this.fx.render(frame,time):0;stats=typeof stats==='number'?{triangles:stats,drawCalls:stats?1:0}:stats||{triangles:0,drawCalls:0};if(this.data.sphereView&&this.sphere){const extra=this.sphere.render(frame,time,{width:this.viewer.cssWidth,height:this.viewer.cssHeight})||0;stats.triangles+=typeof extra==='number'?extra:extra.triangles||0;stats.drawCalls+=typeof extra==='number'?(extra?1:0):extra.drawCalls||0;}return stats;},
 switchMode(mode){if(!this.game||!CONFIG.modes.includes(mode))return;this.clearInput();this.closePanels(false);this.game.setMode(mode);this.controller.setMode(mode);this.refresh(true);this.save();this.notice(mode==='roof'?CONFIG.roofRoute.note:CONFIG.modeLabels[mode]+' · '+(mode==='overview'?'可切换正交和屋顶剖面':'点地行走，拖动观察'));},
 onModeTap(e){this.switchMode(e.currentTarget.dataset.mode);},
 onToggleScan(){if(!this.game)return;const r=this.game.toggleScan();this.refresh(true);this.viewer.requestRender();this.notice(r.message);},
 onCycleRenderQuality(){const renderQuality=renderLook.saveQuality(wx,renderLook.nextQuality(this.data.renderQuality));this.setData({renderQuality,renderQualityLabel:renderLook.QUALITY_LABELS[renderQuality]});if(this.viewer)this.viewer.setCinematicQuality(renderQuality);this.notice('已切换为'+renderLook.QUALITY_LABELS[renderQuality]+'画质，三个档位均保留阴影。');},
 refreshVisualControls(){if(!this.viewer)return;const s=this.viewer.getVisualState();this.setData({visualPreset:s.preset,visualEnabled:s.enabled,visualLowEffects:s.lowEffects,visualLowManual:!!this.viewer.visualLowEffects});if(this.viewer.paused)this.viewer.render();else this.viewer.requestRender();},
 onToggleVisualPreset(){if(!this.viewer)return;this.viewer.setVisualPreset(this.viewer.visualPreset==='night'?'day':'night');this.refreshVisualControls();},
 onToggleVisualEffects(){if(!this.viewer)return;this.viewer.setVisualEffectsEnabled(!this.viewer.visualEnabled);this.refreshVisualControls();},
 onToggleVisualLowEffects(){if(!this.viewer)return;this.viewer.setVisualLowEffects(!this.viewer.visualLowEffects);this.refreshVisualControls();},
 onToggleWeather(){if(!this.game)return;this.game.setWeather(this.game.weather==='rain'?'sun':'rain');this.refresh(true);this.viewer.requestRender();this.save();},
 onToggleXray(){if(!this.game)return;this.game.toggleXray();this.controller.setXray(this.game.xray);this.refresh(true);},
 onToggleProjection(){if(!this.game)return;this.game.setProjection(this.game.projection==='orthographic'?'perspective':'orthographic');this.controller.setProjection(this.game.projection);this.refresh(true);},
 onSelectRiddle(e){if(!this.game)return;const result=this.game.selectRiddle(idOf(e));this.refresh(true);this.notice(result.message);},
 onTrackRiddle(){if(!this.game)return;if(this.game.getProgress().solved===RIDDLES.length){const region=REGIONS.find(r=>!this.game.visitedRegions.includes(r.id));if(region){if(this.game.mode!=='ground')this.switchMode('ground');this.onRegionTap({currentTarget:{dataset:{id:region.id}}});}return;}this.onHotspotTap({currentTarget:{dataset:{id:this.game.currentRiddleId}}});},
 onHotspotTap(e){if(!this.game)return;const id=idOf(e),r=RIDDLES.find(v=>v.id===id);if(!r)return;this.game.selectRiddle(id);if(this.game.mode!=='ground'){this.controller.focusAt(r.focus);this.notice('观察'+r.title+'；切回地面，走近构件后验证。');this.refresh(true);return;}const check=this.game.canInspect(id,{player:this.viewer.game.player,mode:this.game.mode});if(check.ok){this.refresh(true);this.onInspect();return;}if(!this.controller.walkTo(r.groundAnchor))this.notice('该位置被墙体遮挡，请沿院门进入；也可用左下摇杆。');else this.notice('正沿可行走通路靠近'+r.title+'，抵达后点近观。');this.refresh(true);},
 onInspect(){if(!this.game||!this.viewer||this.data.showGuide)return;const id=this._near?this._near.r.id:this.game.currentRiddleId,result=this.game.inspect(id,{player:this.viewer.game.player,mode:this.game.mode});if(!result.ok){this.notice(result.message);return;}this.clearInput();this.controller.focusAt(result.focus);this._inspectionId=id;this.setData({showPuzzle:true,showInfo:false,puzzle:{question:result.riddle.question,options:result.riddle.options,feedback:'',instruction:result.experiment.instruction},infoEntry:null});this.refresh(true);},
 onAnswer(e){if(!this.game||!this._inspectionId)return;if(this._inspectionId==='A06'&&(!this.sphere||!this.sphere.getState().completed)){this.notice('先进入球面观察，找到三处方位标记与演示暗格，再作判断。');return;}
  const result=this.game.submitRiddle(this._inspectionId,idOf(e),{player:this.viewer.game.player,mode:this.game.mode});if(!result.ok){this.setData({'puzzle.feedback':result.message});return;}this._chooseNextAfterInfo=true;this.setData({showPuzzle:false,showInfo:true,infoEntry:result.atlasEntry,sphereView:false});this.refresh(true);this.save();if(result.justCompleted)this.showCompletion();else this.notice(result.message);
 },
 onClosePuzzle(){this.setData({showPuzzle:false,sphereView:false});if(this.controller)this.controller.clearFocus();this.refresh(true);},
 onToggleMap(){this.clearInput();this.setData({showMap:!this.data.showMap,showTools:false});},
 onToggleTools(){this.clearInput();this.setData({showTools:!this.data.showTools,showMap:false});},
 onCloseHudMenus(){this.clearInput();this.setData({showMap:false,showTools:false});},
 onToggleAtlas(){this.clearInput();this.setData({showMap:false,showTools:false,showAtlas:!this.data.showAtlas,showPuzzle:false,showInfo:false,sphereView:false});},
 onReviewEntry(e){const result=this.game.reviewEntry(idOf(e));if(!result.ok){this.notice(result.message);return;}this.clearInput();this.controller.focusAt(result.atlasEntry.focus);this.setData({showAtlas:false,showInfo:true,infoEntry:result.atlasEntry});this.refresh(true);},
 onCloseInfo(){this.setData({showInfo:false});this.controller.clearFocus();if(this._chooseNextAfterInfo){this._chooseNextAfterInfo=false;const next=RIDDLES.find(r=>!this.game.unlockedIds.includes(r.id));if(next)this.game.selectRiddle(next.id);}this.refresh(true);},
 onToggleGuide(){this.clearInput();this.setData({showMap:false,showTools:false,showGuide:!this.data.showGuide});this.save();},
 closePanels(refresh){if(this.data.showPlayerTools)this.onClosePlayerTools();this.clearInput();this.setData({showMap:false,showTools:false,showAtlas:false,showPuzzle:false,showInfo:false,showGuide:false,sphereView:false,completionVisible:false});if(this.controller)this.controller.clearFocus();if(refresh!==false)this.refresh(true);},
 onRegionTap(e){const r=REGIONS.find(r=>r.id===idOf(e));if(!r)return;this.onCloseHudMenus();if(this.game.mode==='ground'){if(this.controller.walkTo(r.center))this.notice('正沿可行走路径前往'+r.name+'，抵达后自动记录走访。');else this.notice('通路暂不可达，请沿院门用摇杆进入。');}else{this.controller.focusAt({target:[r.center.x,1.2,r.center.z],azimuth:.65,elevation:1.0,distance:r.kind==='axis'?55:29});this.notice(r.name+'：'+(this.game.visitedRegions.includes(r.id)?'已走访':'需地面走访')+'；切回地面可点图前往。');}},
 showCompletion(){this.clearInput();this.game.setMode('overview');this.controller.setMode('overview');this.controller.setProjection('orthographic');this.game.setProjection('orthographic');this.setData({completionVisible:true,showInfo:false,showPuzzle:false});this.refresh(true);this.save();},
 onContinueCompletion(){this.setData({completionVisible:false});this.refresh(true);},
 onToggleSphere(){if(!this._inspectionId||this._inspectionId!=='A06')return;if(this.data.sphereView){this.setData({sphereView:false,showPuzzle:true});return;}try{this.ensureSphere();}catch(e){console.warn('[球面观察]',e);this.notice('本机暂不能打开球面观察，院落探索仍可继续。');return;}this._sphereYaw=0;this.sphere.setYaw(0);this.setData({sphereView:true,showPuzzle:false});this.refresh(true);this.notice('教学球面缩像：拖动转向，点亮三处方位，再寻找演示暗格。');},
 onSphereTarget(e){if(!this.data.sphereView)return;const target=this.sphere.screenTargets(this._sphereYaw||0,{width:this.viewer.cssWidth,height:this.viewer.cssHeight}).find(t=>t.id===idOf(e));if(target)this.inspectSphereAt(target.left/100*this.viewer.cssWidth,target.top/100*this.viewer.cssHeight);},
 inspectSphereAt(x,y){const result=this.sphere.interact({x,y,yaw:this._sphereYaw||0,viewport:{width:this.viewer.cssWidth,height:this.viewer.cssHeight}});this.refresh(true);this.viewer.requestRender();if(result.completed){this.notice('已找到演示暗格。退出球面观察，回答凸曲面的空间作用。');}else if(result.message)this.notice(result.message);},
 onToggleDebug(){this.clearInput();const open=!this.data.debug;this.setData({showMap:false,showTools:false,debug:open});if(open&&!this.picker){this.setData({debugText:'正在准备坐标拾取，仅首次打开需要整理…'});this._debugTimer=setTimeout(()=>{if(!this._alive||!this.data.debug)return;try{this.ensurePicker();this.refresh(true);}catch(e){console.warn('[建筑拾取]',e);this.notice('本机暂不能建立拾取器，正常游玩不受影响。');}},40);}else this.refresh(true);},
 debugString(frame){const f=frame||this.viewer.cameraFrame(),h=this._hit;return ['游戏坐标 · 静态三角拾取','相机 '+JSON.stringify(round({x:f.eye[0],y:f.eye[1],z:f.eye[2]})),'焦点 '+JSON.stringify(round({x:f.target[0],y:f.target[1],z:f.target[2]})),h?'mesh: '+h.mesh.name:'点击模型获取 hitPoint / normal',h?'path: '+h.mesh.path:'',h?'hitPoint: '+JSON.stringify(round(h.hitPoint)):'',h?'normal: '+JSON.stringify(round(h.normal)):'',h?'triangle: '+h.triangleIndex+' · '+h.source:'',h&&h.room?'room: '+h.room.id:''].filter(Boolean).join('\n');},
 pickDebug(x,y){if(!this.picker){this.notice('坐标拾取器尚在准备，请稍后再点。');return;}const cut=this.controller.getCutaway(),hit=this.picker.pick(this.viewer.cameraFrame(),{width:this.viewer.cssWidth,height:this.viewer.cssHeight},x,y,{ignoreHit:h=>{if(h.mesh.id==='teaching-roof-patrol'&&this.game.mode!=='roof')return true;const p=h.hitPoint;return !h.mesh.id.startsWith('teaching-')&&cut&&p.x>cut.min[0]&&p.x<cut.max[0]&&p.y>cut.min[1]&&p.y<cut.max[1]&&p.z>cut.min[2]&&p.z<cut.max[2];}});this._hit=hit;console.info('[建筑拾取]',hit||'未命中');this.setData({debugText:this.debugString()});},
 onCopyDebug(){if(!this.viewer)return;const frame=this.viewer.cameraFrame(),data=cameraConfigSnapshot(frame,this.game.mode,this._hit),d=frame.eye.map((n,i)=>n-frame.target[i]),p=this.controller.mode==='roof'?this.controller.groundPosition:this.viewer.game.player;data.modelBasis=CONFIG.modelBasis.source;data.units='game-units-not-surveyed-meters';data.projection=frame.projectionType;data.teachingProxy=!!(this._hit&&this._hit.mesh.id.startsWith('teaching-'));data.configPatch={groundAnchor:{x:p.x,y:p.y,z:p.z},focusTarget:this._hit?{...this._hit.hitPoint}:{x:frame.target[0],y:frame.target[1],z:frame.target[2]},focus:{target:frame.target.slice(),azimuth:Math.atan2(d[0],d[2]),elevation:Math.atan2(d[1],Math.hypot(d[0],d[2])),distance:Math.hypot(...d)}};wx.setClipboardData({data:JSON.stringify(data,null,2),success:()=>this.notice('机位、焦点与可粘贴的配置字段 JSON 已复制。')});},
 canvasTouches(e){return Array.from(e.touches||[]).filter(t=>!this._stick||t.identifier!==this._stick.id);},
 onCanvasTouchStart(e){if(!this.data.ready||this.data.showGuide||this.data.showMap||this.data.showTools||this.data.showAtlas||this.data.completionVisible||this.data.error)return;const ts=this.canvasTouches(e);if(!ts.length)return;const a=touch(ts[0]);this._gesture={start:a,last:a,moved:false,id:ts[0].identifier};if(ts.length>1){const b=touch(ts[1]);this._gesture.pinch=Math.hypot(a.x-b.x,a.y-b.y);this._gesture.moved=true;}},
 onCanvasTouchMove(e){const g=this._gesture;if(!g)return;const ts=this.canvasTouches(e);if(!ts.length)return;const a=touch(ts[0]);if(ts.length>1){const b=touch(ts[1]),d=Math.hypot(a.x-b.x,a.y-b.y);if(g.pinch)this.controller.zoom(g.pinch/Math.max(d,1));g.pinch=d;g.moved=true;}else{const dx=a.x-g.last.x,dy=a.y-g.last.y;if(Math.hypot(a.x-g.start.x,a.y-g.start.y)>7)g.moved=true;if(g.moved){if(this.data.sphereView){this._sphereYaw=(this._sphereYaw||0)+dx*.009;this.sphere.setYaw(this._sphereYaw);this.viewer.requestRender();}else this.controller.rotate(dx,dy);}}g.last=a;},
 onCanvasTouchEnd(e){const g=this._gesture;if(!g)return;const ts=this.canvasTouches(e);if(ts.length){const a=touch(ts[0]);this._gesture={start:a,last:a,moved:true,id:ts[0].identifier};return;}this._gesture=null;if(g.moved)return;const x=g.last.x-(this.rect.left||0),y=g.last.y-(this.rect.top||0);if(this.data.sphereView){this.inspectSphereAt(x,y);return;}if(this.data.debug){this.pickDebug(x,y);return;}if(this.data.showPuzzle||this.data.showInfo)return;const ray=screenRay(this.viewer.cameraFrame(),{width:this.viewer.cssWidth,height:this.viewer.cssHeight},x,y);if(!ray||ray.direction[1]>=-.001)return;const plane=this.viewer.game.player.y,t=(plane-ray.origin[1])/ray.direction[1];if(t<=0)return;const p={x:ray.origin[0]+ray.direction[0]*t,y:plane,z:ray.origin[2]+ray.direction[2]*t};if(!this.controller.walkTo(p))this.notice(this.game.mode==='overview'?'切换游园漫游后可点地行走。':'此处不在可行走通路，请从院门进入。');},
 onCanvasTouchCancel(){this._gesture=null;},
 onJoystickStart(e){if(this.blocked()||this.game.mode==='overview'||this._stick)return;const t=(e.changedTouches||e.touches||[])[0];if(!t)return;this._stick={id:t.identifier,start:touch(t),travel:e.joystickTravel||32};this.updateStick(touch(t));},
 onJoystickMove(e){if(!this._stick)return;const t=Array.from(e.touches||[]).find(t=>t.identifier===this._stick.id);if(t)this.updateStick(touch(t));},
 updateStick(p){
  const s=this._stick;if(!s)return;
  const dx=p.x-s.start.x,dy=p.y-s.start.y,length=Math.hypot(dx,dy),range=s.travel;
  const scale=Math.min(1,range/(length||1)),x=dx*scale,y=dy*scale;
  const speed=Math.max(0,(Math.min(range,length)-3)/(range-3));
  this.controller.setMove(speed*dx/(length||1),-speed*dy/(length||1));
  this.setData({joyStyle:'transform:translate('+Math.round(x)+'px,'+Math.round(y)+'px)'});
 },
 onJoystickEnd(e){if(!this._stick)return;if(e&&e.changedTouches&&!Array.from(e.changedTouches).some(t=>t.identifier===this._stick.id))return;this._stick=null;this.controller.setMove(0,0);this.setData({joyStyle:''});},
 onBack(){this.save();this.clearInput();wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/entertainment/entertainment'})});},
 noOp(){},onShareAppMessage(){return {title:'在中堂·匠人寻迹｜用屋顶、台阶与水线读懂一座院',path:'/pages/qiaoarchitecture/qiaoarchitecture'};}
}));
const snow=attachSnowCase({...courtyardPage});
const missing=attachSnowCase({...courtyardPage},require('./missing-case'));
const architect=attachSnowCase({...courtyardPage},require('./architect-case'));
module.exports=Object.assign(snow,{forCase:id=>id==='architect-murder'?architect:id==='missing-cipher'?missing:snow});
