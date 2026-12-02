'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ArchitectureController}=require('../pages/qiaoarchitecture/architecture-controller');
const {CONFIG}=require('../pages/qiaoarchitecture/qiaoArchitectureConfig');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {QiaoGameViewer}=require('../utils/qiao-game-viewer');
const {makeHand,makeTool,makeLantern}=require('../pages/qiaoarchitecture/first-person-hands');
const {FirstPersonHandController,HAND_EQUIP_POS,MOTION}=require('../pages/qiaoarchitecture/first-person-hand-controller');
const near=(a,b)=>assert.ok(Math.abs(a-b)<0.00001,`${a} vs ${b}`);

function setup(){
 const model={spawn:{x:0,y:.05,z:0,yaw:0},walkBounds:{minX:-35,minZ:-35,maxX:35,maxZ:35},
  rooms:[],colliders:[],surfaces:[],treasureSpots:[],exit:{x:29,z:29},thresholds:[]};
 const v=Object.assign(Object.create(QiaoGameViewer.prototype),{model,game:new QiaoAdventure(model),cssWidth:844,cssHeight:390,
  sceneController:null,walkCamera:'first',mode:'walk',chaseOptions:{},requestRender(){},startWalk(){this.game.start();}});
 const c=new ArchitectureController({...CONFIG,spawn:model.spawn});v.sceneController=c;c.attach(v);
 return {v,c,p:v.game.player};
}
test('first-person joystick follows the gaze and strafing or backing up preserves heading',()=>{
 const {v,c,p}=setup();c.rotate(Math.PI/2/.006,-30);c.setMove(0,1);c.tick(.05,10);
 near(p.x,.185);near(p.z,0);near(c.current.eye[0],p.x);near(c.current.eye[1],p.y+v.game.eyeHeight);
 const yaw=p.yaw;c.setMove(1,0);c.tick(.05,60);near(p.z,.185);
 c.setMove(0,-1);c.tick(.05,110);near(p.x,0);near(p.yaw,yaw);assert.ok(c.getCameraFrame().forward[1]>0);
 const eye=c.current.eye.slice();c.zoom(.1);c.tick(0,110);assert.deepEqual(c.current.eye,eye);assert.equal(c.cameraFov(),48);
});
test('tap navigation still arrives, allows free look and yields immediately to the joystick',()=>{
 const {v,c,p}=setup();assert.equal(c.walkTo({x:3,z:0}),true);c.tick(.05,30);assert(p.x>0);assert(p.yaw>0);
 c.rotate(-40,0);const yaw=p.yaw;for(let i=0;i<50;i++)c.tick(.05,60+i*50);
 near(p.x,3);near(p.yaw,yaw);assert.equal(v.targetRing,null);
 c.walkTo({x:5,z:0});c.setMove(0,-1);assert.equal(v.navigation,null);
 v.model.colliders.push({minX:3.4,maxX:3.5,minZ:-4,maxZ:4,minY:0,maxY:3});p.yaw=Math.PI/2;c.setMove(0,1);
 for(let i=0;i<20;i++)c.tick(.05,0);
 assert(p.x<=3.4-v.game.radius+.0001);near(c.current.eye[0],p.x);
});
test('roof gaze, aerial overview, focus and sill movement use the right reference frame',()=>{
 const {v,c,p}=setup();c.rotate(38,-10);c.tick(.05,0);const ground={...p};
 c.setMode('roof');c.setMove(0,1);const previous=[p.x,p.z],heading=p.yaw;c.tick(.05,0);
 assert(Math.hypot(p.x-previous[0],p.z-previous[1])>.14);near(c.current.eye[1],p.y+v.game.eyeHeight);near(heading,p.yaw);
 c.rotate(21,10);c.tick(0,0);const roof={...p};c.setMode('overview');c.setProjection('orthographic');c.settleCamera();assert(c.current.eye[1]>100);
 c.setMode('roof');assert.deepEqual(p,roof);assert.equal(c.getCameraFrame().projectionType,'perspective');
 c.setMode('ground');assert.deepEqual(p,ground);c.focusAt({target:[2,1,-2],distance:4});c.settleCamera();c.clearFocus();c.tick(0,0);
 near(c.current.eye[2],p.z);assert.equal(c.getCutaway(),null);
 v.game.thresholdStep={d:0,height:.46};c.tick(0,0);assert(c.current.eye[1]>p.y+v.game.eyeHeight);
 v.interactionPreferences={reducedMotion:true};c.tick(0,0);near(c.current.eye[1],p.y+v.game.eyeHeight);
});
function handsFixture(){
 const {v,c,p}=setup(),h=new FirstPersonHandController();
 v.firstPersonHands={controller:h};let now=0;
 function frame(){now+=20;c.updateEyeView();h.update(v,now);}
 function run(frames){for(let i=0;i<frames;i++)frame();}
 frame();return {v,c,p,h,frame,run};
}
test('empty even when moving or looking down; equipping, reversing and holstering share one right-hand pose',()=>{
 const {v,p,h,frame,run}=handsFixture();
 p.pitch=-1.2;p.x+=.15;frame();
 assert.equal(h.visible,false);assert.equal(h.pose,null);
 v.setInvestigationLantern(true);frame();const lifting=h.pose.y;
 run(6);assert(h.pose.y>lifting);const before=h.equip;
 v.setInvestigationLantern(false);frame();assert(h.equip<before);assert(v.investigationLantern);assert.equal(h.pose.item,'lantern');
 v.setInvestigationLantern(true);run(20);assert.equal(h.equip,1);near(h.pose.y,HAND_EQUIP_POS.y);
 assert.equal(v.investigationLanternPosition(),h.pose.light);
 v.setInvestigationLantern(false);run(20);assert.equal(h.visible,false);assert.equal(h.pose,null);
});
test('a paused tool lowers the lantern and settles; closing it restores the grip',()=>{
 const {v,h,frame,run}=handsFixture();
 v.setInvestigationLantern(true);run(18);const equipped=h.pose.y;
 h.setPanel(true);frame();assert(h.settling);assert(h.pose.y<equipped);
 run(12);near(h.pose.y,equipped-MOTION.panelDrop);assert.equal(h.settling,false);
 h.setPanel(false);run(12);near(h.pose.y,equipped);
 h.play('threshold');run(10);assert(h.pose.y<equipped);run(11);near(h.pose.y,equipped);
});
test('door reach ends within 400ms and reduced motion suppresses bob, roll and flicker',()=>{
 const {v,h,p,frame,run}=handsFixture();
 h.play('door');run(10);assert(h.visible);assert.equal(h.pose.item,null);assert(h.pose.y>-.8);
 run(11);assert.equal(h.visible,false);
 v.interactionPreferences={reducedMotion:true};v.setInvestigationLantern(true);run(18);
 const still=h.pose;p.yaw+=.2;p.pitch-=.3;p.x+=.12;frame();
 assert.deepEqual(h.pose.basis,still.basis);near(h.pose.swing,0);near(h.pose.dy,0);near(h.pose.intensity,1);
});
test('travel and turn inertia decay after stopping, including crossing the yaw wrap',()=>{
 const {v,h,p,frame,run}=handsFixture();
 p.yaw=Math.PI-.01;v.setInvestigationLantern(true);run(20);
 p.yaw=-Math.PI+.01;p.pitch+=.1;p.x+=.06;frame();
 assert(h.swayX<0&&h.swayX>-.004);assert(h.swayY<0);assert(h.stride>.1);assert(h.pose.swing!==0);
 run(55);assert(Math.abs(h.swayX)<.00001);assert(h.stride<.001);
});
test('a solid wall or moving door retracts the light before it can cross; a roof clears low colliders',()=>{
 const {v,h,p,run}=handsFixture();p.yaw=0;
 v.setInvestigationLantern(true);run(20);const far=h.pose.light.z;
 const door={minX:-1,maxX:1,minZ:-.33,maxZ:-.30,minY:0,maxY:3};
 v.model.colliders.push(door);run(15);assert(far<door.minZ);assert(h.pose.light.z>door.maxZ);assert(h.wall>.3);
 door.minZ=-2;door.maxZ=-1.98;run(50);near(h.wall,0);
 door.minZ=-.33;door.maxZ=-.30;p.y=4;run(22);near(h.wall,0);
});
test('both detective sleeve styles, distinct grips and every portable prop have valid 3D geometry',()=>{
 const a=makeHand('male','rest'),b=makeHand('female','rest');assert.notDeepEqual(a,b);
 for(const data of [a,b,makeHand('female','lamp'),makeHand('male','grip'),makeLantern(),...['abacus','dial','ash'].map(makeTool)]){
  assert.equal(data.length%30,0);assert(data.length>300);assert(data.every(Number.isFinite));assert(data.length/30<2000);
 }
});
