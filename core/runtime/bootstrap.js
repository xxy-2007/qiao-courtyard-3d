'use strict';
const {createCompositor}=require('./compositor');
const {createGameUI}=require('./game-ui');
const performanceConfig=require('../utils/qiao-performance-config');
const {resolveCase,TITLES}=require('../utils/case-catalog');
const {SoundManager}=require('../utils/sound-manager');
function startGame(api,options){
 options=options||{};
 const caseId=resolveCase(options.caseId);
 const definition=options.definition&&options.definition.forCase?options.definition.forCase(caseId):options.definition;if(!definition)throw Error('缺少游戏页面配置');
 const canvas=options.canvas||api.createCanvas();
 // Mini-game canvas uses wx.createImage and global animation callbacks.
 if(!canvas.createImage)canvas.createImage=()=>api.createImage();
 if(!canvas.requestAnimationFrame)canvas.requestAnimationFrame=cb=>requestAnimationFrame(cb);
 if(!canvas.cancelAnimationFrame)canvas.cancelAnimationFrame=id=>cancelAnimationFrame(id);
 const info=()=>api.getWindowInfo?api.getWindowInfo():api.getSystemInfoSync();
 let windowInfo=info(),width=windowInfo.windowWidth||windowInfo.screenWidth,height=windowInfo.windowHeight||windowInfo.screenHeight;
 canvas.width=Math.round(width*Math.min(1.25,windowInfo.pixelRatio||1));canvas.height=Math.round(height*Math.min(1.25,windowInfo.pixelRatio||1));
 let device={};
 try{device=(api.getDeviceInfo?api.getDeviceInfo():api.getSystemInfoSync?.())||{};}catch(e){}
 const quality=require('../utils/qiao-render-look').readQuality(api);
 const gl=canvas.getContext('webgl',performanceConfig.contextAttributes(device,quality));if(!gl)throw Error('此设备无法创建游戏画面');
 const compositor=createCompositor(gl,canvas),uiCanvas=options.uiCanvas||api.createCanvas();
 const page={...definition,data:JSON.parse(JSON.stringify(definition.data))};

 const sound=new SoundManager({wx:api});
 page.sound=sound;
 const stride={mode:'',x:0,z:0,travel:0};
 function updateFootsteps(viewer){
  const player=viewer.game&&viewer.game.player;
  const mode=page.controller&&page.controller.mode;
  if(!player||!page.data.snowCase||!page.data.ready||viewer.paused||page.data.jxPanel||
     !sound.enabled||!sound.unlocked||(mode!=='ground'&&mode!=='roof')){
   stride.mode='';return;
  }
  if(stride.mode!==mode){
   stride.mode=mode;stride.x=player.x;stride.z=player.z;stride.travel=0;return;
  }
  const distance=Math.hypot(player.x-stride.x,player.z-stride.z);
  stride.x=player.x;stride.z=player.z;
  if(distance>1.5){stride.travel=0;return;}
  stride.travel+=distance;
  const length=mode==='roof'?.94:1.10;
  if(stride.travel>=length){stride.travel%=length;sound.playFootstep(mode==='roof');}
 }
 let ui=null,dirty=true,raf=null,visible=true,destroyed=false,wrapped=null,hasPaint=false,rendering=false;
 let actorTimer=null,animTimer=null;
 let uiTimer=null,lastUIPaint=0,immediateUI=false,lastHudWidth=0,lastHudHeight=0;
 const stats={worldFrames:0,uiPaints:0,uiUploads:0,cachedFrames:0};
 function paint(){
  const now=Date.now();
  if(!ui)return null;
  const resized=lastHudWidth!==canvas.width||lastHudHeight!==canvas.height;
  if(!resized&&!dirty&&!ui.needsMinimapFrame(now)&&!(ui.needsAnimationFrame&&ui.needsAnimationFrame(now)))return null;
  const viewer=page.viewer;
  const immediate=resized||immediateUI||!viewer||viewer.paused||!!page.data.jxPanel;
  const wait=performanceConfig.ui.frameIntervalMs-(now-lastUIPaint);
  if(!immediate&&lastUIPaint&&wait>0){
   // Preserve the final input update even if the world becomes idle before
   // the throttle window ends. Movement itself already reached the controller.
   if(uiTimer===null)uiTimer=setTimeout(()=>{uiTimer=null;requestUI();},wait);
   return null;
  }
  if(uiTimer!==null){clearTimeout(uiTimer);uiTimer=null;}
  ui.render(width,height);lastHudWidth=canvas.width;lastHudHeight=canvas.height;stats.uiPaints++;stats.uiUploads++;
  dirty=false;immediateUI=false;lastUIPaint=now;
  return uiCanvas;
 }
 function present(cached,capture){
  const source=paint(),speaker=ui&&ui.speakerFrame&&ui.speakerFrame();
  const v=page.viewer;
  compositor.present(source,cached,capture,speaker,v&&v.foregroundPassReady?v.program:null);
  if(speaker&&speaker.pose.moving&&visible&&actorTimer===null){
   actorTimer=setTimeout(()=>{actorTimer=null;scheduleFrame();},42);
  }
  if(visible&&!destroyed&&animTimer===null&&ui&&ui.needsAnimationFrame&&ui.needsAnimationFrame(Date.now()+90)){
   animTimer=setTimeout(()=>{animTimer=null;if(!destroyed&&visible&&ui&&ui.needsAnimationFrame&&ui.needsAnimationFrame(Date.now()))scheduleFrame();},v&&!v.paused?85:45);
  }
 }
 function wrapViewer(){const v=page.viewer;if(!v||v===wrapped)return;wrapped=v;const original=v.render.bind(v);
  v.render=function(){if(destroyed||rendering)return;rendering=true;try{original();updateFootsteps(v);stats.worldFrames++;hasPaint=true;
   const settling=v.paused&&!!page.data.jxPanel&&v.firstPersonHands?.controller.settling;
   present(false,!settling&&(v.paused||!!page.data.jxPanel));
   if(settling)scheduleFrame();}finally{rendering=false;}};
  const pause=v.pause.bind(v);v.pause=function(){pause();if(!page.data.ready||!visible)return; // Render one clean world still before caching, never a previously composited HUD.
   if(!rendering){v.render();}requestUI();};
 }
 function requestUI(immediate){dirty=true;immediateUI=immediateUI||immediate===true;scheduleFrame();}
 function scheduleFrame(){if(destroyed||!visible||raf!==null)return;raf=canvas.requestAnimationFrame(()=>{raf=null;if(destroyed||!visible)return;wrapViewer();const v=page.viewer;if(v&&!v.paused&&page.data.ready){v.requestRender();return;}if(v?.paused&&page.data.jxPanel&&v.firstPersonHands?.controller.settling){v.render();return;}present(true,false);stats.cachedFrames++;});}
 page.setData=function(patch,callback){
  let changed=false;
  for(const key of Object.keys(patch)){
   if(page.data[key]===patch[key])continue;
   page.data[key]=patch[key];changed=true;
  }
  wrapViewer();if(changed)requestUI();if(callback)callback();
 };
 page.createSelectorQuery=function(){const q={select(){return q;},fields(){return q;},node(){return q;},exec(callback){callback([{node:canvas,width,height,left:0,top:0}]);}};return q;};
 function exit(){page.save();page.clearInput();if(api.exitMiniProgram)api.exitMiniProgram({});else page.notice('调查进度已保存，可关闭窗口。');}
 page.onBack=exit;
 ui=createGameUI({canvas:uiCanvas,displayCanvas:canvas,page,wx:api,getSafeArea:()=>({info:info(),menu:api.getMenuButtonBoundingClientRect?api.getMenuButtonBoundingClientRect():null}),requestRender:requestUI,onExit:exit});
 function touches(e,ids){const filter=a=>Array.from(a||[]).filter(t=>!ids.has(t.identifier));return{...e,touches:filter(e.touches),changedTouches:filter(e.changedTouches)};}
 const scenePointers=new Set();
 function touch(type,event){if(destroyed||!visible)return;
  if(type==='touchStart'&&page.data.snowCase&&sound.enabled&&!sound.unlocked&&sound.supported!==false)sound.unlock();
  const e=event||{};const before=new Set(ui.getCapturedTouchIds?ui.getCapturedTouchIds():[]);const consumed=ui[type](e);const captured=new Set([...(ui.getCapturedTouchIds?ui.getCapturedTouchIds():[]),...before]);const filtered=touches(e,captured);
  if(type==='touchStart')for(const t of filtered.changedTouches||[])if(!consumed||captured.size)scenePointers.add(t.identifier);
  const forScene={...filtered,touches:(filtered.touches||[]).filter(t=>scenePointers.has(t.identifier)),changedTouches:(filtered.changedTouches||[]).filter(t=>scenePointers.has(t.identifier))};
  if(forScene.changedTouches.length||forScene.touches.length){const name={touchStart:'onCanvasTouchStart',touchMove:'onCanvasTouchMove',touchEnd:'onCanvasTouchEnd',touchCancel:'onCanvasTouchCancel'}[type];if(page[name])page[name](forScene);}
  if(type==='touchEnd'||type==='touchCancel')for(const t of e.changedTouches||[])scenePointers.delete(t.identifier);
 }
 const bindings=[];function listen(on,off,fn){if(typeof api[on]==='function'){api[on](fn);bindings.push(()=>{if(api[off])api[off](fn);});}}
 if(options.bindTouches!==false)for(const [suffix,type] of [['Start','touchStart'],['Move','touchMove'],['End','touchEnd'],['Cancel','touchCancel']])listen('onTouch'+suffix,'offTouch'+suffix,e=>touch(type,e));
 function hide(){visible=false;stride.mode='';if(actorTimer!==null){clearTimeout(actorTimer);actorTimer=null;}if(animTimer!==null){clearTimeout(animTimer);animTimer=null;}sound.suspend();if(raf!==null){canvas.cancelAnimationFrame(raf);raf=null;}if(uiTimer!==null){clearTimeout(uiTimer);uiTimer=null;}scenePointers.clear();ui.touchCancel();if(ui.suspend)ui.suspend();page.onHide();}
 function show(){visible=true;sound.resume();page.onShow();requestUI();}
 function resize(){windowInfo=info();width=windowInfo.windowWidth||windowInfo.screenWidth;height=windowInfo.windowHeight||windowInfo.screenHeight;page.onResize();ui.resize(width,height);compositor.invalidateScene();if(page.viewer)page.viewer.render();requestUI();}
 if(options.bindLifecycle!==false){listen('onHide','offHide',hide);listen('onShow','offShow',show);listen('onWindowResize','offWindowResize',resize);}
 if(api.setKeepScreenOn)api.setKeepScreenOn({keepScreenOn:true});
 if(api.showShareMenu)api.showShareMenu({withShareTicket:false,menus:['shareAppMessage']});
 if(api.onShareAppMessage)api.onShareAppMessage(()=>({title:TITLES[caseId],query:'case='+caseId}));
 const runtime={page,ui,canvas,uiCanvas,stats,requestUI,hide,show,resize,touch,destroy(){if(destroyed)return;hide();destroyed=true;bindings.forEach(off=>off());page.onUnload();sound.destroy();ui.destroy();compositor.destroy();}};
 if(typeof GameGlobal!=='undefined')GameGlobal.__QIAO_MINIGAME=runtime;
 if(typeof globalThis!=='undefined')globalThis.__QIAO_MINIGAME=runtime;
 page.onLoad({case:caseId,detective:options.detective});page.setData({nativeDesktopLayout:false});page.onReady();requestUI();
 return runtime;
}
module.exports={startGame};
