'use strict';
// Independent short release motion. Velocities are CSS pixels per millisecond;
// integration uses elapsed time, so 30/60/120 Hz do not change its travel.
const MAX_AGE=350,DECAY=.014,STOP_SPEED=.012,MAX_SPEED=1.6;
function createOrbitMotion(vx,vy){
 if(!Number.isFinite(vx)||!Number.isFinite(vy))return null;
 const speed=Math.hypot(vx,vy);if(speed<.035)return null;
 const scale=Math.min(1,MAX_SPEED/speed);
 // Solve the stop threshold once rather than checking velocity after each
 // frame. Otherwise a 30 Hz device travels one frame farther than 120 Hz.
 const duration=Math.min(MAX_AGE,Math.log(speed*scale/STOP_SPEED)/DECAY);
 return{vx:vx*scale,vy:vy*scale,age:0,lastTime:null,duration};
}
function stepOrbitMotion(motion,time){
 if(!motion||!Number.isFinite(time))return{dx:0,dy:0,active:false};
 if(motion.lastTime===null){motion.lastTime=time;return{dx:0,dy:0,active:true};}
 const elapsed=Math.max(0,time-motion.lastTime);motion.lastTime=time;
 const remaining=Math.max(0,motion.duration-motion.age),travelTime=Math.min(elapsed,50,remaining);
 // A stalled frame ages/decays the motion without applying a large catch-up
 // jump when the device becomes responsive again.
 const integral=(1-Math.exp(-DECAY*travelTime))/DECAY;
 const dx=motion.vx*integral,dy=motion.vy*integral;
 const attenuation=Math.exp(-DECAY*elapsed);motion.vx*=attenuation;motion.vy*=attenuation;motion.age+=elapsed;
 return{dx,dy,active:motion.age<motion.duration};
}
module.exports={createOrbitMotion,stepOrbitMotion};
