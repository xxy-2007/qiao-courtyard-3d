'use strict';
(()=>{
 const el=id=>document.getElementById(id),stage=el('stage'),lobby=el('lobby');
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const nativeApp=location.protocol==='file:'||location.hostname==='appassets.androidplatform.net';
 let runtime=null,hidden=false,area=null;
 const asset=path=>new URL(path.replace(/^\/+/,''),document.baseURI).href;
 const api={
  getWindowInfo(){
   if(!area){const css=getComputedStyle(el('insets')),n=key=>parseFloat(css[key])||0;
    area={left:n('paddingLeft'),right:innerWidth-n('paddingRight'),top:n('paddingTop'),bottom:innerHeight-n('paddingBottom')};}
   return {windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio||1,safeArea:area};
  },
  getDeviceInfo(){return {platform:ios?'ios':'android',model:navigator.userAgent,benchmarkLevel:-1};},
  getSystemInfoSync(){return {...this.getDeviceInfo(),...this.getWindowInfo()};},
  getStorageSync(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch{return null;}},
  setStorageSync(k,v){localStorage.setItem(k,JSON.stringify(v));}, removeStorageSync(k){localStorage.removeItem(k);},
  createCanvas(){const c=document.createElement('canvas');c.createImage=api.createImage;
   const origGetContext=c.getContext.bind(c);
   c.getContext=function(type,attrs){
    if((type==='webgl'||type==='experimental-webgl')&&globalThis.THREE){
     const gl2=origGetContext('webgl2',attrs);
     if(gl2)return gl2;
    }
    return origGetContext(type,attrs);
   };
   return c;},
  createOffscreenCanvas({width,height}){const c=document.createElement('canvas');c.width=width;c.height=height;return c;},
  createImage(){const img=new Image(),src=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
   Object.defineProperty(img,'src',{get(){return src.get.call(this);},set(v){src.set.call(this,v.startsWith('/')?asset(v):v);}});return img;},
  base64ToArrayBuffer(text){const raw=atob(text),data=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);return data.buffer;},
  getFileSystemManager(){return fs;},
  setClipboardData(o){if(navigator.clipboard)navigator.clipboard.writeText(o.data).then(()=>o.success?.({}),e=>o.fail?.(e));else api.showModal({title:'诊断信息',content:o.data,success:o.success});},
  vibrateShort(){navigator.vibrate?.(30);},
  showModal(o){
   const box=el('ask'),field=box.querySelector('input');box.querySelector('h2').textContent=o.title||'匠心';
   box.querySelector('p').textContent=o.content||'';field.hidden=!o.editable;field.value=o.editable?(o.content||''):'';field.placeholder=o.placeholderText||'';
   box.returnValue='cancel';box.onclose=()=>{box.onclose=null;o.success?.({confirm:box.returnValue==='ok',cancel:box.returnValue!=='ok',content:field.value});};
   box.showModal();if(o.editable)field.focus();
  },
  redirectTo(o){if(o.url.startsWith('/pages/launch/'))return exit();o.fail?.({errMsg:'未知入口'});},
  exitMiniProgram(){exit();},navigateBack(){exit();},switchTab(){exit();}
 };
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(Audio)api.createWebAudioContext=()=>new Audio();
 const pending=new Map();
 window.receiveScenePart=(name,length,text)=>{
  const job=pending.get(name);if(!job)return;
  try{
   const packed=new Uint8Array(api.base64ToArrayBuffer(text));
   const data=qiaoRequire('utils/vendor/pako-inflate.min.js').inflate(packed);
   if(data.byteLength!==length)throw Error('场景资源长度不符');
   job.resolve({data:data.buffer});
  }catch(e){job.reject(e);}
 };
 const fs={readCompressedFile(o){
  const name=o.filePath.replace(/^\/+/,''),allowed=/^qiao_scene_([abc])\/assets\/scene-\1\.br$/;
  if(!allowed.test(name)){o.fail?.({errMsg:'无此场景资源'});return;}
  let job=pending.get(name);
  if(!job){
   const script=document.createElement('script');let resolve,reject;
   const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
   job={promise,resolve,reject};pending.set(name,job);
   script.src=asset(name+'.js');script.onerror=()=>reject(Error('无法读取本机建筑资源'));
   const clean=()=>{pending.delete(name);script.remove();};promise.then(clean,clean);document.head.append(script);
  }
  job.promise.then(o.success,e=>o.fail?.({errMsg:e.message}));
 }};
 window.wx=api;
 function exit(){if(runtime){runtime.destroy();runtime=null;}stage.replaceChildren();stage.hidden=true;lobby.hidden=false;document.body.classList.remove('playing');el('enter').disabled=false;}
 function visibility(value){if(value===hidden)return;hidden=value;if(runtime){if(hidden)runtime.hide();else runtime.show();}}
 window.qiaoVisible=on=>visibility(!on);
 window.addEventListener('pagehide',()=>visibility(true));window.addEventListener('pageshow',()=>visibility(document.hidden));
 document.addEventListener('visibilitychange',()=>visibility(document.hidden));
 let resizeFrame=0;window.addEventListener('resize',()=>{area=null;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>runtime?.resize());});
 const detective=api.getStorageSync('qiao-detective-profile-v1');
 if(['male','female'].includes(detective))document.querySelector('input[value="'+detective+'"]').checked=true;
 const last=api.getStorageSync('qiao-mobile-case');if(last&&[...el('story').options].some(o=>o.value===last))el('story').value=last;
 if(!nativeApp&&ios&&!navigator.standalone){el('install').hidden=false;el('install').textContent='在 Safari 点「分享」→「添加到主屏幕」，下次可点匠心图标进入。';}
 if(!nativeApp&&'serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 let pendingGlb=null;
 const glbInput=el('glbFile'),glbLabel=el('glbLabel'),engineInfo=el('engineInfo');
 if(engineInfo&&globalThis.QiaoThree)engineInfo.textContent='已启用 '+globalThis.QiaoThree.version+' 3D 渲染管线（支持 .glb 模型与实时阴影）';
 if(glbInput)glbInput.onchange=()=>{pendingGlb=glbInput.files&&glbInput.files[0]||null;if(glbLabel)glbLabel.textContent=pendingGlb?'待挂载：'+pendingGlb.name:'';};
 el('enter').onclick=()=>{
  el('enter').disabled=true;el('error').textContent='';
  try{
   const actor=document.querySelector('input[name="actor"]:checked').value,caseId=el('story').value;
   api.setStorageSync('qiao-detective-profile-v1',actor);api.setStorageSync('qiao-mobile-case',caseId);
   const canvas=api.createCanvas(),uiCanvas=api.createCanvas();
   stage.replaceChildren(canvas);stage.hidden=false;lobby.hidden=true;document.body.classList.add('playing');
   if(globalThis.QiaoThree)globalThis.QiaoThree.attach(qiaoRequire('utils/qiao-game-viewer.js').QiaoGameViewer);
   runtime=qiaoRequire('runtime/bootstrap.js').startGame(api,{canvas,uiCanvas,definition:qiaoRequire('pages/qiaoarchitecture/qiaoarchitecture.js'),caseId,detective:actor,bindTouches:false,bindLifecycle:false});
   if(pendingGlb&&globalThis.QiaoThree){
    const waitMount=setInterval(()=>{
     if(!runtime||runtime.page.data.error){clearInterval(waitMount);return;}
     if(runtime.page.data.ready){clearInterval(waitMount);globalThis.QiaoThree.loadGLBFromFile(pendingGlb,{position:[29.6,.05,12.8],rotationY:Math.PI/2,targetHeight:1.82}).catch(err=>console.warn('[GLB挂载失败]',err));}
    },120);
   }
   for(const kind of ['start','move','end','cancel']){
    canvas.addEventListener('touch'+kind,e=>{
     e.preventDefault();
     runtime?.touch('touch'+kind[0].toUpperCase()+kind.slice(1),{
      touches:Array.from(e.touches),changedTouches:Array.from(e.changedTouches)
     });
    },{passive:false});
   }
   for(const [event,type] of [['pointerdown','touchStart'],['pointermove','touchMove'],['pointerup','touchEnd'],['pointercancel','touchCancel']]){
    canvas.addEventListener(event,e=>{if(e.pointerType!=='mouse'||event==='pointermove'&&!e.buttons)return;
     if(event==='pointerdown')canvas.setPointerCapture(e.pointerId);
     const point={identifier:e.pointerId,clientX:e.clientX,clientY:e.clientY};
     runtime?.touch(type,{touches:event==='pointerup'||event==='pointercancel'?[]:[point],changedTouches:[point]});
    });
   }
  }catch(e){exit();el('error').textContent='启动失败：'+e.message;}
 };
})();
