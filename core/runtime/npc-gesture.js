'use strict';
const eastGate=require('../utils/qiao-estate').plots.find(plot=>plot.id==='zaizhong').gate;
const labels=Object.freeze({nod:'点头',shake:'摇头',face_player:'转向你',point_gate:'指出东大门'});
const lengthMs=2000;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function startGesture(name,now){
 return typeof name==='string' && Object.prototype.hasOwnProperty.call(labels,name)?{name,started:now}:null;
}
function sampleGesture(gesture,now,position,player){
 // The conversational camera is on the player's side of the witness.
 const rest=.32;
 const pose={pitch:0,headYaw:0,arm:0,yaw:rest,moving:false};
 if(!gesture)return pose;
 const t=clamp((now-gesture.started)/lengthMs);
 if(t>=1)return pose;
 pose.moving=true;
 const lift=ease(t/.24)*(1-ease((t-.73)/.27));
 pose.yaw=rest*(1-lift);
 if(gesture.name==='nod')pose.pitch=-.38*lift*(.5-.5*Math.cos(t*4*Math.PI));
 if(gesture.name==='shake')pose.headYaw=.56*lift*Math.sin(t*4*Math.PI);
 if(gesture.name==='point_gate'){
  const towards=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
  const turn=angle(towards(position,eastGate)-towards(position,player));
  pose.yaw+=turn*lift;pose.arm=1.34*lift;
 }
 return pose;
}
module.exports={labels,startGesture,sampleGesture,lengthMs};
