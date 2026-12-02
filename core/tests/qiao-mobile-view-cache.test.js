'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {viewerMath:math,QiaoGameViewer}=require('../utils/qiao-game-viewer');
const {extractFrustum,boundsVisible}=require('../utils/qiao-render-chunks');
const guard=require('../utils/qiao-visibility-guard');
const {ArchitectureController}=require('../pages/qiaoarchitecture/architecture-controller');
const {CONFIG}=require('../pages/qiaoarchitecture/qiaoArchitectureConfig');
const {resolveVisualState}=require('../utils/qiao-atmosphere');
const budget=require('../utils/qiao-performance-config').rendering;

test('guarded visibility never drops exact visible bounds while walking, orbiting or jumping viewpoints',()=>{
 const groups=[];
 for(let x=-30;x<=30;x+=3)for(let z=-36;z<=30;z+=3){
  const a=(x+z)%2===0?.015:1.4;
  groups.push({min:[x,-.24,z],max:[x+a,1+(Math.abs(x-z)%9),z+1.6]});
 }
 const box=guard.extent(groups,.09),margin=.55;
 let previous=null,selected,reused=0,rebuilt=0;
 for(let i=0;i<400;i++){
  const angle=i<170?.02:i*.004,eye=[i<270?i*.026:3,3+Math.cos(i*.009),i<270?12:17];
  const fov=i>=310&&i<340?74:36,aspect=i<200?2.1:.85;
  const clip=math.multiply(math.perspective(aspect,fov),math.camera(eye,[eye[0]+Math.sin(angle),eye[1]-.2,eye[2]-Math.cos(angle)])),planes=extractFrustum(clip);
  if(!guard.covers(previous,planes,box,margin)){
   previous=planes;const expanded=guard.enlarge(planes,margin);
   selected=groups.map(g=>boundsVisible(g,expanded,.09));rebuilt++;
  }else reused++;
  for(let n=0;n<groups.length;n++)if(boundsVisible(groups[n],planes,.09))assert.ok(selected[n],`lost group ${n} on step ${i}`);
 }
 assert.ok(reused>80);assert.ok(rebuilt>10);
});

test('stationary external view reuses its frame while camera movement, focus, zoom and resize invalidate it',()=>{
 const controller=new ArchitectureController(CONFIG),v=Object.create(QiaoGameViewer.prototype);
 Object.assign(v,{sceneController:controller,cssWidth:844,cssHeight:390});
 controller.viewer=v;controller.mode='ground';controller.current={eye:[1,2,3],target:[0,.8,0]};
 const first=v.cameraFrame();controller.revision+=50;
 assert.equal(v.cameraFrame(),first,'simulation ticks alone are not camera movement');
 controller.current.eye[0]+=.01;const moved=v.cameraFrame();assert.notEqual(moved,first);
 controller.focus={};const focus=v.cameraFrame();assert.equal(focus.fov,CONFIG.cameras.ground.fov||32);
 controller.mode='overview';controller.distance=CONFIG.cameras.overview.distance;controller.orthoBlend=1;const overhead=v.cameraFrame();
 controller.distance*=1.2;const zoomed=v.cameraFrame();assert.notDeepEqual(zoomed.viewProjection,overhead.viewProjection);
 v.cssWidth=390;v.cssHeight=844;assert.notDeepEqual(v.cameraFrame().viewProjection,zoomed.viewProjection);
});

function mobileViewer(){
 const viewer=Object.create(QiaoGameViewer.prototype);
 return Object.assign(viewer,{
  options:{mobilePerformance:true},visualDeviceInfo:{platform:'android'},maxMobileSide:4096,
  canvas:{},gl:{viewport(){},bindBuffer(){},bufferData(){}},model:{bounds:{radius:1}},
  renderStats:{},mode:'walk',cinematicQuality:'balanced',resolutionScale:1,
  resolutionSlowWindows:0,resolutionRecoverWindows:0,requestRender(){}
 });
}

test('phones keep the full backing resolution but choose multisampling from hardware and the saved quality',()=>{
 const {contextAttributes}=require('../utils/qiao-performance-config');
 for(const [platform,level,quality,aa] of [
  ['android',-1,'balanced',false],['ios',5,'balanced',false],['ios',36,'balanced',true],
  ['android',-1,'high',true],['android',36,'smooth',false],['devtools',-1,'balanced',true]
 ])assert.deepEqual(contextAttributes({platform,benchmarkLevel:level},quality),{alpha:false,antialias:aa});
});

test('mobile backing sizes follow quality and stay inside the device and tablet budgets',()=>{
 const v=mobileViewer();
 for(const [quality,w,h] of [['smooth',844,390],['balanced',1266,585],['high',1688,780]]){
  v.cinematicQuality=quality;v.resize(844,390,3);
  assert.deepEqual([v.canvas.width,v.canvas.height],[w,h]);
  v.resize(390,844,3);
  assert.deepEqual([v.canvas.width,v.canvas.height],[h,w]);
 }
 v.resize(844,390,1);
 assert.deepEqual([v.canvas.width,v.canvas.height],[844,390]);
 v.resize(1366,1024,3);
 assert.ok(v.renderStats.renderPixels<=budget.maxPixels.high);
 v.maxMobileSide=1024;v.resize(844,390,3);
 assert.equal(v.canvas.width,1024);
 v.maxMobileSide=4096;v.lowResolutionBudget=true;v.resize(844,390,3);
 assert.deepEqual([v.canvas.width,v.canvas.height],[1266,585]);
 v.resize(1366,1024,3);
 assert.ok(v.renderStats.renderPixels<=budget.lowDevicePixels.high);
});

test('unknown mobile hardware keeps conservative effects without forcing the low resolution cap',()=>{
 const state=info=>resolveVisualState({deviceInfo:{platform:'android',...info}});
 for(const level of [undefined,null,'',-1]){
  assert.equal(state({benchmarkLevel:level}).hardwareLow,false);
  assert.equal(state({benchmarkLevel:level}).lowEffects,true);
 }
 assert.equal(state({benchmarkLevel:7}).hardwareLow,true);
 assert.equal(state({memorySize:1536}).hardwareLow,true);
});

test('ordinary stutters are filtered, sustained pressure scales down, and stable 30 fps restores detail',()=>{
 const v=mobileViewer();
 v.adaptMobileResolution(40);assert.equal(v.resolutionScale,1);
 v.adaptMobileResolution(33);v.adaptMobileResolution(40);assert.equal(v.resolutionScale,1);
 v.adaptMobileResolution(40);assert.equal(v.resolutionScale,.90);
 v.adaptMobileResolution(55);assert.equal(v.resolutionScale,.74);
 for(let i=0;i<10;i++)v.adaptMobileResolution(55);
 assert.equal(v.resolutionScale,budget.minScale.balanced);
 for(let i=1;i<budget.recoveryWindows;i++)v.adaptMobileResolution(1000/30);
 assert.equal(v.resolutionScale,budget.minScale.balanced);
 v.adaptMobileResolution(1000/30);assert.ok(v.resolutionScale>budget.minScale.balanced);
 for(let i=0;i<40;i++)v.adaptMobileResolution(1000/30);
 assert.equal(v.resolutionScale,1);
});

test('manual quality changes discard the prior slowdown and recapture a paused scene once',()=>{
 const v=mobileViewer();v.resize(844,390,3);
 let stills=0;
 Object.assign(v,{paused:true,render(){stills++;},applySurfaceAnisotropy(){},resolutionScale:.6,
  resolutionSlowWindows:1,resolutionRecoverWindows:2,frameQuality:{sum:942,count:23,warmup:0}});
 assert.equal(v.setCinematicQuality('high'),'high');
 assert.equal(v.resolutionScale,1);assert.equal(v.canvas.width,1688);assert.equal(stills,1);
 assert.deepEqual([v.resolutionSlowWindows,v.resolutionRecoverWindows,v.frameQuality.sum,v.frameQuality.count],[0,0,0,0]);
 v.paused=false;v.setCinematicQuality('smooth');assert.equal(stills,1);
});
