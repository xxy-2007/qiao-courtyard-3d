'use strict';
// Small, allocation-free pose solver for the imported static Tripo mesh.
// Distances are metres. The source has no skeleton, so these virtual joints
// stay within its existing limb masks; the courtyard renderer remains intact.
const {poseFoot}=require('./qiao-threshold-step');
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(v)?v:f;
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const RIG={hip:.84,knee:.45,ankle:.115,shoulder:1.29,elbow:1.015,legInset:.09,insetFoot:.14,insetHip:.80};
// Repose the source's wide A-stance. Whole soles translate inward together,
// leaving shoe width intact, while the inset fades out toward the pelvis.
function legInsetAtHeight(y){return RIG.legInset*(1-smooth((y-RIG.insetFoot)/(RIG.insetHip-RIG.insetFoot)));}
function gaitForSpeed(speed,reuse){
 const jog=smooth((Math.max(0,speed)-1.6)/1.7);
 const reach=.255+.055*jog;
 // Shortening reach must not create a rapid shuffle at intermediate speeds.
 const stance=Math.min(.60-.27*jog,3.95*reach/Math.max(.1,speed));
 const out=reuse||{};out.jog=jog;out.reach=reach;out.stance=stance;out.cycleDistance=2*reach/stance;return out;
}
function createMotionState(player){
 const p=player||{},yaw=finite(p.yaw,0);
 return {phase:0,stride:0,x:finite(p.x,0),y:finite(p.y,0),z:finite(p.z,0),yaw,facingYaw:yaw,renderYaw:yaw,
  moving:false,travelled:0,speed:0,clock:0,turn:0,stopTime:.24,stopStride:0};
}
function stepMotionState(previous,player,deltaSeconds){
 const p=player||{},b=previous||createMotionState(p),dt=clamp(finite(deltaSeconds,0),0,.1);
 const x=finite(p.x,b.x),y=finite(p.y,b.y),z=finite(p.z,b.z),yaw=finite(p.yaw,b.yaw);
 const moved=Math.hypot(x-b.x,z-b.z),jump=moved>1.5||Math.abs(y-b.y)>.65||(dt===0&&moved>.001);
 if(jump){const reset=createMotionState({x,y,z,yaw});reset.travelled=finite(b.travelled,0);reset.clock=finite(b.clock,0);return reset;}
 const travel=dt>0?moved:0,rawSpeed=dt>0?travel/dt:0,moving=rawSpeed>.035;
 const speed=finite(b.speed,0)+(rawSpeed-finite(b.speed,0))*(1-Math.exp(-10*dt));
 // facingYaw is the navigation heading; renderYaw is its damped visual pose.
 // Keeping them separate prevents animation lag from changing collision/pathing.
 const facingYaw=moving?Math.atan2(x-b.x,-(z-b.z)):finite(b.facingYaw,yaw);
 const oldYaw=finite(b.renderYaw,finite(b.facingYaw,yaw)),diff=angleDelta(oldYaw,facingYaw);
 let renderYaw=oldYaw+diff*(1-Math.exp(-18*dt));
 if(Math.abs(angleDelta(renderYaw,facingYaw))<.0005)renderYaw=facingYaw;
 const turnGoal=moving&&dt>0?clamp(angleDelta(oldYaw,renderYaw)/dt,-5,5)*.011:0;
 let turn=finite(b.turn,0)+(turnGoal-finite(b.turn,0))*(1-Math.exp(-9*dt));
 if(!moving&&Math.abs(turn)<.0001)turn=0;
 let stride=finite(b.stride,0),phase=finite(b.phase,0),stopTime=finite(b.stopTime,.24),stopStride=finite(b.stopStride,0);
 if(moving){
  const goal=clamp(rawSpeed/.95,0,1);stride+=(goal-stride)*(1-Math.exp(-15*dt));stopTime=0;stopStride=stride;
  const gait=gaitForSpeed(rawSpeed);
  // A fast pace becomes a longer jogging gait, not tiny five-step-per-second shuffling.
  phase+=travel*TAU/(gait.cycleDistance*Math.max(.3,goal));
 }else if(stride>0){
  if(b.moving){stopTime=0;stopStride=stride;}
  stopTime=Math.min(.24,stopTime+dt);stride=stopStride*(1-smooth(stopTime/.24));
  if(stopTime>=.24){stride=0;phase=0;}
 }
 return {phase:((phase%TAU)+TAU)%TAU,stride,x,y,z,yaw,facingYaw,renderYaw,moving,
  travelled:finite(b.travelled,0)+travel,speed:moving||speed>.001?speed:0,clock:(finite(b.clock,0)+dt)%120,turn,stopTime,stopStride};
}
function createPose(){return {leftLeg:new Float32Array(3),rightLeg:new Float32Array(3),leftArm:new Float32Array(3),rightArm:new Float32Array(3),body:new Float32Array(3),leftFoot:new Float32Array(3),rightFoot:new Float32Array(3),gait:{},breath:0,sway:0};}
function footTarget(out,phase,stride,gait){
 const u=((phase/TAU)%1+1)%1,A=gait.reach*stride,stance=gait.stance;
 let z,lift=0,pitch=0;
 if(u<stance){z=-A+2*A*u/stance;}
 else{
  const t=(u-stance)/(1-stance),s=Math.sin(Math.PI*t),t2=t*t,t3=t2*t;
  // Limit the return tangent: the old long arc overshot the reach by 22%,
  // spreading the feet to almost .9m. A small roll-through keeps it compact.
  const tangent=2*A*(1-stance)/stance*.22;
  z=A*(1-2*smooth(t))+tangent*(2*t3-3*t2+t);
  lift=(.065+.025*gait.jog)*s*s*stride;pitch=.10*s*stride;
 }
 out[0]=z;out[1]=lift;out[2]=pitch;
}
function solveLeg(out,foot,drop){
 const z=foot[0],lift=foot[1],pitch=foot[2],upper=RIG.hip-RIG.knee,lower=RIG.knee-RIG.ankle;
 const down=RIG.hip+drop-RIG.ankle-lift,d=Math.min(upper+lower,Math.hypot(down,z));
 const knee=-Math.acos(clamp((d*d-upper*upper-lower*lower)/(2*upper*lower),-1,1));
 const hip=Math.atan2(-z,down)+Math.acos(clamp((upper*upper+d*d-lower*lower)/(2*upper*Math.max(.001,d)),-1,1));
 out[0]=hip;out[1]=knee;out[2]=-hip-knee+pitch;
}
function solvePlayerPose(animation,reuse){
 const a=animation||{},out=reuse||createPose(),stride=clamp(finite(a.stride,0),0,1),phase=finite(a.phase,0);
 const gait=gaitForSpeed(finite(a.speed,2.3),out.gait),c=Math.cos(phase);
 footTarget(out.leftFoot,phase,stride,gait);footTarget(out.rightFoot,phase+Math.PI,stride,gait);
 if(a.thresholdStep){
  poseFoot(out.leftFoot,a.thresholdStep,-1,a.renderYaw||0,a.rigScale||1);
  poseFoot(out.rightFoot,a.thresholdStep,1,a.renderYaw||0,a.rigScale||1);
 }
 // Constrain the pelvis by each foot's reach. A fixed bob alone can leave a
 // planted boot floating near toe-off. Smooth minimum avoids a hip-height snap.
 const length=RIG.hip-RIG.ankle,k=.012*stride;
 let drop=-stride*(.016+.016*c*c);
 for(let i=0;i<2;i++){
  const foot=i?out.rightFoot:out.leftFoot;
  const limit=RIG.ankle+foot[1]+Math.sqrt(Math.max(.01,length*length-foot[0]*foot[0]))-RIG.hip;
  drop=(drop+limit-Math.sqrt((drop-limit)*(drop-limit)+k*k))*.5;
 }
 const twist=Math.sin(phase)*.027*stride;
 solveLeg(out.leftLeg,out.leftFoot,drop);solveLeg(out.rightLeg,out.rightFoot,drop);
 for(let side=0;side<2;side++){
  const arm=side?out.rightArm:out.leftArm,leg=side?out.rightLeg:out.leftLeg;
  arm[0]=-leg[0]*.47*stride;
  arm[1]=.10+(.10+.13*gait.jog)*stride+Math.max(0,arm[0])*.22;
  arm[2]=(side?-1:1)*.035;
 }
 out.body[0]=drop;out.body[1]=-(.035+.025*gait.jog)*stride;out.body[2]=twist;
 out.breath=Math.sin(finite(a.clock,0)*TAU/3.8)*.003*(1-.65*stride);
 out.sway=clamp(finite(a.turn,0),-.06,.06);
 return out;
}
module.exports={RIG,legInsetAtHeight,gaitForSpeed,angleDelta,createMotionState,stepMotionState,createPose,solvePlayerPose};
