'use strict';
const {decodeBase64,decodePackedPlayerMesh}=require('./qiao-player-packed');
// Native subpackage bytes and CanvasImage do not always share the same package
// path resolver. Keep this adapter independent from mesh decoding and WebGL.
let sequence=0;
function createPlayerResourceLoader(api,source,options,callback){
 options=options||{};source=source||{};
 const clock=options.clock||{},now=clock.now||Date.now,schedule=clock.setTimeout||setTimeout,unschedule=clock.clearTimeout||clearTimeout;
 const started=now(),timeouts=options.timeouts||{},duration=(value,fallback)=>Number.isFinite(value)&&value>0?Math.min(value,300000):fallback;
 const packageWait=duration(timeouts.package,90000),fileWait=duration(timeouts.file,15000);
 const userRoot=api&&api.env&&typeof api.env.USER_DATA_PATH==='string'?api.env.USER_DATA_PATH.replace(/\/+$/,''):'';
 const loadId=started.toString(36)+'-'+(++sequence),owned=new Set(),operations=new Set(),attempts=[];
 let stopped=false,released=false,finished=false,endedAt=null,task=null,fs=null,fileSerial=0,stage='package',progress=null,code='',detail='';
 const live=()=>!stopped&&!released&&!finished;
 const scrub=value=>{
  let text=String(value===undefined?'Unknown native resource error':value);
  if(userRoot)text=text.split(userRoot).join('[user]');
  return text.replace(/\b(?:sk|ark)-[A-Za-z0-9_-]{6,}/gi,'[redacted]')
   .replace(/\bBearer\s+[^\s,"'}]+/gi,'Bearer [redacted]')
   .replace(/((?:api[_-]?key|access[_-]?token|token|secret|authorization)\s*[=:]\s*)["']?[^\s&"',}]+/gi,'$1[redacted]').slice(0,400);
 };
 const nativeDetail=error=>scrub(error&&(error.errMsg||error.message)||error);
 const mode=path=>userRoot&&String(path).startsWith(userRoot+'/')?'user-file':String(path).charAt(0)==='/'?'package-root':'package-relative';
 const state=()=>({stage,progress,source:source.embedded?'embedded-package-js':'package-files',attempts:attempts.map(a=>({...a})),code,detail,elapsedMs:Math.max(0,(endedAt===null?now():endedAt)-started),completed:finished&&!code,cancelled:stopped,released});
 const notify=()=>{if(typeof options.onStage==='function')try{options.onStage(state());}catch(e){/* Progress cannot interrupt native resource ownership. */}};
 const setStage=value=>{stage=value;progress=null;notify();};
 const record=(method,path,error)=>{attempts.push({method,pathMode:mode(path),errMsg:nativeDetail(error)});if(attempts.length>32)attempts.shift();notify();};
 const paths=value=>{const relative=String(value||'').replace(/^\/+/, '');return relative?[relative,'/'+relative]:[];};
 const colorFallback=()=>{const p=paths(source.color);return p.length?[p[1],p[0]]:[];};
 function remove(filePath){
  if(!owned.has(filePath)||!fs||typeof fs.unlink!=='function')return;
  // Cleanup is bounded too, and a late write calls it again after creating its
  // file. Only exact paths allocated by this loader are ever passed to unlink.
  let settled=false;const timer=schedule(()=>{settled=true;},fileWait);
  const complete=()=>{if(settled)return;settled=true;unschedule(timer);};
  try{fs.unlink({filePath,success:complete,fail:complete});}catch(e){complete();}
 }
 const cleanup=()=>{for(const filePath of owned)remove(filePath);};
 const stopOperations=()=>{for(const op of Array.from(operations))op.cancel();};
 const abortTask=()=>{if(task&&typeof task.abort==='function')try{task.abort();}catch(e){}task=null;};
 function fail(failureCode,error){
  if(!live())return;finished=true;endedAt=now();code=failureCode;detail=nativeDetail(error||failureCode);stopOperations();abortTask();cleanup();notify();
  const failure=new Error(detail);failure.code=code;failure.stage=stage;failure.attempts=state().attempts;callback(failure,null);
 }
 function succeed(data,colorPaths){
  if(!live())return;finished=true;endedAt=now();stopOperations();task=null;const result={data,colorPaths:Array.from(new Set(colorPaths)),release:handle.release};callback(null,result);
 }
 function invoke(target,method,args,wait,done,temporary){
  if(!live())return;
  let outcome=null,timer=null;const path=args.srcPath||args.filePath||source.packageName||'';
  const op={cancel(){if(outcome!==null)return;outcome='cancelled';unschedule(timer);operations.delete(op);}};
  operations.add(op);
  const finish=(error,result,kind)=>{
   if(outcome!==null){
    if(!error&&temporary&&(outcome!=='success'||stopped||released||code))remove(temporary);
    return;
   }
   outcome=kind;unschedule(timer);operations.delete(op);
   if(!live()){if(!error&&temporary)remove(temporary);return;}
   if(error)record(method,path,error);
   if(live())done(error||null,result);
  };
  timer=schedule(()=>finish({errMsg:method+': timeout after '+wait+'ms'},null,'timeout'),wait);
  try{
   if(!target||typeof target[method]!=='function')throw Error(method+': API unavailable');
   const returned=target[method]({...args,success:result=>finish(null,result,'success'),fail:error=>finish(error||{errMsg:method+': failed'},null,'failure')});
   return returned;
  }catch(error){finish(error,null,'failure');}
 }
 function tryPaths(candidates,action,done){
  let index=0,lastError=null;
  const next=()=>{
   if(!live())return;
   if(index>=candidates.length){done(lastError||Error('No available resource path'));return;}
   const filePath=candidates[index++];action(filePath,(error,value)=>{if(!live())return;if(error){lastError=error;next();}else done(null,value);});
  };next();
 }
 function arrayBuffer(value){
  if(value&&Object.prototype.toString.call(value)==='[object ArrayBuffer]')return value;
  if(value&&ArrayBuffer.isView(value))return value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);
  throw Error('Native file did not return an ArrayBuffer');
 }
 function read(filePath,done){
  invoke(fs,'readFile',{filePath},fileWait,(error,result)=>{
   if(error)return done(error);
   let data;try{data=arrayBuffer(result&&result.data);}catch(e){record('readFile',filePath,e);done(e);return;}done(null,data);
  });
 }
 function temporary(extension){const filePath=userRoot+'/qiao-player-'+loadId+'-'+(++fileSerial)+extension;owned.add(filePath);return filePath;}
 function copy(candidates,extension,done){
  if(!userRoot||!fs||typeof fs.copyFile!=='function'){done(Error('Native package copy unavailable'));return;}
  tryPaths(candidates,(srcPath,next)=>{
   const destPath=temporary(extension);
   invoke(fs,'copyFile',{srcPath,destPath},fileWait,(error)=>{if(error){remove(destPath);next(error);}else next(null,destPath);},destPath);
  },done);
 }
 function writeColor(candidates,done){
  if(!userRoot||!fs||typeof fs.readFile!=='function'||typeof fs.writeFile!=='function'){done(Error('Native file bridge unavailable'));return;}
  tryPaths(candidates,(filePath,next)=>read(filePath,(error,data)=>{
   if(error)return next(error);const destPath=temporary('.jpg');
   invoke(fs,'writeFile',{filePath:destPath,data},fileWait,error=>{if(error){remove(destPath);next(error);}else next(null,destPath);},destPath);
  }),done);
 }
 function loadColor(data){
  if(!live())return;setStage('color');const fallback=colorFallback();
  if(!fallback.length){fail('PLAYER_COLOR_PATH_MISSING','人物贴图路径未配置');return;}
  if(!userRoot){succeed(data,fallback);return;}
  const candidates=paths(source.color);
  copy(candidates,'.jpg',(error,filePath)=>{
   if(!live())return;
   if(!error){succeed(data,[filePath,...fallback]);return;}
   writeColor(candidates,(error,written)=>{if(!live())return;succeed(data,error?fallback:[written,...fallback]);});
  });
 }
 function loadMesh(){
  if(!live())return;
  if(!source.mesh){loadColor(null);return;}
  setStage('mesh');const candidates=paths(source.mesh);
  if(!fs||typeof fs.readFile!=='function'){fail('PLAYER_FILE_SYSTEM','人物模型文件读取接口不可用');return;}
  tryPaths(candidates,read,(error,data)=>{
   if(!live())return;
   if(!error){loadColor(data);return;}
   copy(candidates,'.bin',(copyError,filePath)=>{
    if(!live())return;
    if(copyError){fail('PLAYER_READ_FAILED',copyError);return;}
    read(filePath,(readError,buffer)=>{remove(filePath);if(!live())return;if(readError)fail('PLAYER_READ_FAILED',readError);else loadColor(buffer);});
   });
  });
 }
 function loadEmbedded(){
  // Real-phone debugging can execute the package's JS while refusing every
  // read/copy of its .bin resource. This route never reads a packaged file.
  const pack=source.embedded;let data,texture,imageBytes;
  try{
   setStage('mesh');data=source.mesh?decodePackedPlayerMesh(pack.mesh,api):null;
   setStage('color');texture=pack.textures[/512/.test(source.color||'')?'512':'1024'];
   if(!texture||texture.mime!=='image/jpeg'||!texture.data)throw Error('Embedded player texture is unavailable');
   imageBytes=decodeBase64(texture.data,api);
  }catch(e){fail('PLAYER_EMBEDDED_INVALID',e);return;}
  const dataURL='data:image/jpeg;base64,'+texture.data,fallback=source.embeddedOnly?[dataURL]:[dataURL,...colorFallback()];
  if(!userRoot||!fs||typeof fs.writeFile!=='function'){succeed(data,fallback);return;}
  const filePath=temporary('.jpg');
  invoke(fs,'writeFile',{filePath,data:arrayBuffer(imageBytes)},fileWait,error=>{
   if(!live())return;if(error){remove(filePath);succeed(data,fallback);}else succeed(data,[filePath,...fallback]);
  },filePath);
 }
 const handle={
  cancel(){if(stopped||released)return;stopped=true;endedAt=endedAt===null?now():endedAt;if(!finished){code='PLAYER_CANCELLED';detail='人物资源加载已取消';}stopOperations();abortTask();cleanup();},
  release(){if(released)return;released=true;if(!finished){stopped=true;endedAt=now();code='PLAYER_RELEASED';detail='人物资源已释放';stopOperations();abortTask();}cleanup();},
  snapshot:state
 };
 try{fs=api&&typeof api.getFileSystemManager==='function'?api.getFileSystemManager():null;}catch(e){fail('PLAYER_FILE_SYSTEM',e);return handle;}
 if(!api){fail('PLAYER_FILE_SYSTEM','人物资源运行接口不可用');return handle;}
 if(source.embedded){loadEmbedded();return handle;}
 const packageMethod=typeof api.loadSubpackage==='function'?'loadSubpackage':typeof api.loadSubPackage==='function'?'loadSubPackage':null;
 if(!packageMethod){loadMesh();return handle;}
 notify();
 task=invoke(api,packageMethod,{name:source.packageName},packageWait,(error)=>{if(error)fail('PLAYER_PACKAGE_FAILED',error);else loadMesh();});
 if(stopped||released||code)abortTask();
 else if(!finished&&task&&typeof task.onProgressUpdate==='function')try{task.onProgressUpdate(value=>{
  if(!live()||stage!=='package'||!value||!Number.isFinite(value.progress))return;
  const next=Math.max(0,Math.min(100,Math.floor(value.progress)));if(next===progress)return;progress=next;notify();
 });}catch(e){record('onProgressUpdate','',e);}
 if(finished&&!code)task=null;
 return handle;
}
module.exports={createPlayerResourceLoader};
