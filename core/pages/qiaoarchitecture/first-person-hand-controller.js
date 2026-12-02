'use strict';

const {circleHits}=require('../../utils/qiao-adventure');

// x/y are normalized screen coordinates (-1..1); z and bob are in view space.
// Positive z retracts toward the eye. Rotations are in radians.
const HAND_EQUIP_POS={x:.79,y:-.52,z:0};
const HAND_HIDDEN_POS={x:.83,y:-1.82,z:.045};
const HAND_ROTATION={pitch:.035,yaw:.28,roll:-.12};
const MOTION={equipSeconds:.31,panelSeconds:.20,panelDrop:.37,actionSeconds:.40,
 breathAmplitude:.008,breathHz:1.8,bobX:.008,bobY:.0045,swayLimit:.018,scale:.76};
const lampPivot=[-.002,-.019,-.109],chimneyCenter=[-.007,-.173,-.114];
const tau=Math.PI*2;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const damp=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-rate*dt));
function approach(value,target,step){return value+clamp(target-value,-step,step);}

function foldedBasis(pitch,yaw,roll){
 const sx=Math.sin(pitch),cx=Math.cos(pitch),sy=Math.sin(yaw),cy=Math.cos(yaw),sz=Math.sin(roll),cz=Math.cos(roll);
 return [cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx].map(n=>n*MOTION.scale);
}

// Same pivot, rotations and projection as the foreground shader. This point
// supplies both the warm light on the skin and the world-space portable light.
function lampLocalCenter(pose){
 const [x,y,z]=chimneyCenter,[px,py,pz]=lampPivot;
 const s=Math.sin(pose.swing),c=Math.cos(pose.swing),sh=Math.sin(pose.hang),ch=Math.cos(pose.hang);
 const lx=px+c*(x-px)-s*(y-py),tiltedY=s*(x-px)+c*(y-py);
 const ly=py+ch*tiltedY-sh*(z-pz),lz=pz+sh*tiltedY+ch*(z-pz),b=pose.basis;
 return [b[0]*lx+b[3]*ly+b[6]*lz+pose.dx,b[1]*lx+b[4]*ly+b[7]*lz+pose.dy,b[2]*lx+b[5]*ly+b[8]*lz+pose.dz];
}
function lampVector(v,pose){
 const p=v.game.player,tan=Math.tan(v.sceneController.cameraFov()*Math.PI/360),aspect=v.cssWidth/v.cssHeight;
 const [x,y,z]=pose.center,right=(pose.x*.52*aspect+1.62*x)*tan,up=(pose.y*.52+1.62*y)*tan;
 const depth=.52-z,s=Math.sin(p.yaw),c=Math.cos(p.yaw),sp=Math.sin(p.pitch),cp=Math.cos(p.pitch);
 const along=depth*cp-up*sp;
 return {x:c*right+s*along,y:depth*sp+up*cp,z:s*right-c*along};
}

class FirstPersonHandController{
 constructor(){this.panel=false;this.reset();}
 reset(){
  this.pose=null;this.visible=false;this.equip=0;this.panelBlend=0;this.action=null;
  this.stride=0;this.phase=0;this.clock=0;this.swayX=0;this.swayY=0;this.swing=0;this.hang=0;
  this.wall=0;this.nearby=[];this.cacheX=Infinity;this.last=null;this.mode=null;
 }
 setPanel(open){this.panel=!!open;}
 play(action){if(action==='door'||action==='threshold')this.action={name:action,time:0};}
 get settling(){return this.visible&&(this.panelBlend!==Number(this.panel)||!!this.action||this.equip!==(this.wanted?1:0));}
 // Cache local collision references; door leaves keep updating in place.
 clearance(v,eye,delta){
  const boxes=v.game.world.colliders,p=v.game.player;
  if(Math.abs(p.x-this.cacheX)>.65||Math.abs(p.z-this.cacheZ)>.65||this.cacheCount!==boxes.length){
   this.cacheX=p.x;this.cacheZ=p.z;this.cacheCount=boxes.length;
   this.nearby=boxes.filter(box=>{
    const b=box.bounds||box;
    return b.minX<=p.x+2.6&&b.maxX>=p.x-2.6&&b.minZ<=p.z+2.6&&b.maxZ>=p.z-2.6;
   });
  }
  if(!this.nearby.length)return 1;
  for(let i=1;i<=6;i++){
   const t=i/6,x=eye[0]+delta.x*t,y=eye[1]+delta.y*t,z=eye[2]+delta.z*t;
   for(const b of this.nearby){
    if(y+.13>(b.minY??0)&&y-.13<(b.maxY??4)&&circleHits(x,z,.15,b))return (i-1)/6;
   }
  }
  return 1;
 }
 update(v,now){
  const p=v.game.player,mode=v.sceneController.mode;
  if(this.mode!==null&&mode!==this.mode)this.reset();
  this.mode=mode;
  const prev=this.last,dt=prev?clamp((now-prev.time)/1000,0,.08):0;
  const still=!!v.interactionPreferences?.reducedMotion,wanted=!!v.lanternRequested;
  this.wanted=wanted;
  this.equip=approach(this.equip,wanted?1:0,dt/MOTION.equipSeconds);
  this.panelBlend=approach(this.panelBlend,Number(this.panel),dt/MOTION.panelSeconds);
  let reach=0,inspect=0;
  if(this.action){
   this.action.time+=dt;
   const t=this.action.time/MOTION.actionSeconds;
   if(t>=1||still)this.action=null;
   else if(this.action.name==='door')reach=Math.sin(Math.PI*t)**2;
   else inspect=Math.sin(Math.PI*t)**2;
  }
  this.visible=!!(wanted||this.equip>0||this.action);
  const previousYaw=prev?.yaw,previousPitch=prev?.pitch,previousTime=prev?.time;
  const traveling=prev?Math.hypot(p.x-prev.x,p.z-prev.z):0;
  const sample=prev||(this.last={});
  sample.x=p.x;sample.z=p.z;sample.yaw=p.yaw;sample.pitch=p.pitch;sample.time=now;
  if(!this.visible){
   this.pose=null;this.stride=this.swayX=this.swayY=this.swing=this.hang=this.wall=0;
   return;
  }
  const continuous=prev&&now-previousTime<300&&traveling<.6&&!this.panel&&!still&&dt>0;
  const travel=continuous?traveling:0;
  this.stride=damp(this.stride,travel?clamp(travel/(dt*3.2),0,1):0,11,dt);
  this.clock=(this.clock+dt)%100;
  this.phase=(this.phase+travel*4.9)%tau;
  let vx=0,vy=0;
  if(continuous){
   const turn=p.yaw-previousYaw;
   vx=-clamp(Math.atan2(Math.sin(turn),Math.cos(turn))/dt*.009,-MOTION.swayLimit,MOTION.swayLimit);
   vy=-clamp((p.pitch-previousPitch)/dt*.010,-MOTION.swayLimit,MOTION.swayLimit);
  }
  this.swayX=still?0:damp(this.swayX,vx,14,dt);this.swayY=still?0:damp(this.swayY,vy,14,dt);
  const stride=still?0:this.stride,wave=Math.sin(this.phase)*stride,cross=Math.sin(this.phase*2)*stride;
  this.swing=still?0:damp(this.swing,.065*wave+this.swayX*3.4,8,dt);
  this.hang=still?0:damp(this.hang,-.42*clamp(p.pitch,-1,1)+cross*.024+this.swayY*2.4,8,dt);
  const lift=Math.max(smooth(this.equip),reach*.94),panel=smooth(this.panelBlend);
  const pose={item:wanted||this.equip>0?'lantern':null,
   basis:foldedBasis(HAND_ROTATION.pitch-inspect*.32+reach*.20,HAND_ROTATION.yaw,HAND_ROTATION.roll+this.swayX*3),
   x:mix(HAND_HIDDEN_POS.x,HAND_EQUIP_POS.x,lift)-reach*.08,
   y:mix(HAND_HIDDEN_POS.y,HAND_EQUIP_POS.y,lift)-panel*MOTION.panelDrop-inspect*.10,
   dx:wave*MOTION.bobX+this.swayX,dy:cross*MOTION.bobY+this.swayY+
    (still?0:Math.sin(tau*this.clock*MOTION.breathHz)*MOTION.breathAmplitude*(1-stride*.7)),
   dz:mix(HAND_HIDDEN_POS.z,HAND_EQUIP_POS.z,lift)-reach*.065,swing:this.swing,hang:this.hang,
   intensity:still?1:1+.016*Math.sin(this.clock*13)+.008*Math.sin(this.clock*21)};
  const eye=v.sceneController.current.eye;
  pose.center=lampLocalCenter(pose);
  const free=this.clearance(v,eye,lampVector(v,pose));
  this.wall=damp(this.wall,1-free,14,dt);
  pose.y-=this.wall*.18;pose.dz+=this.wall*.05;
  pose.center=lampLocalCenter(pose);
  const delta=lampVector(v,pose);
  // A uniform contraction towards the eye preserves the foreground projection.
  // The visual tuck eases, but the real light stays on our side of a moving door immediately.
  const safe=Math.min(1-this.wall,this.clearance(v,eye,delta));
  pose.light={x:eye[0]+delta.x*safe,y:eye[1]+delta.y*safe,z:eye[2]+delta.z*safe};
  this.pose=pose;
 }
}
module.exports={FirstPersonHandController,HAND_EQUIP_POS,HAND_HIDDEN_POS,HAND_ROTATION,MOTION,lampPivot};

