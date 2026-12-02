'use strict';
// Ground movement uses the existing collision solver. Roof movement stays on
// the patrol path, with the same eye-level look controls on both layers.
const {CONFIG}=require('./qiaoArchitectureConfig');
const {chooseDestination}=require('../../utils/qiao-cinematic-navigation');
const firstPerson=require('../../utils/qiao-visual-config').presentation.firstPerson;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const norm=v=>{const d=Math.hypot(...v)||1;return v.map(n=>n/d);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
function multiply(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[r+4]*b[c*4+1]+a[r+8]*b[c*4+2]+a[r+12]*b[c*4+3];return o;}
function viewMatrix(eye,target,azimuth){const z=norm(eye.map((v,i)=>v-target[i]));let x=cross([0,1,0],z);if(Math.hypot(...x)<.001)x=[Math.cos(azimuth||0),0,-Math.sin(azimuth||0)];x=norm(x);const y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function perspective(aspect,fov,n,z){const f=1/Math.tan(fov*Math.PI/360);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]);}
function orthographic(aspect,height,n,z){return new Float32Array([2/(height*aspect),0,0,0,0,2/height,0,0,0,0,-2/(z-n),0,0,0,-(z+n)/(z-n),1]);}
function projectPoint(frame,p,width,height){const m=frame.viewProjection,v=Array.isArray(p)?p:[p.x,p.y,p.z],c=[0,0,0,0];for(let i=0;i<4;i++)c[i]=m[i]*v[0]+m[i+4]*v[1]+m[i+8]*v[2]+m[i+12];if(c[3]<=0)return null;const x=(c[0]/c[3]*.5+.5)*width,y=(.5-c[1]/c[3]*.5)*height;return {x,y,visible:c[2]/c[3]>=-1&&c[2]/c[3]<=1&&x>=0&&x<=width&&y>=0&&y<=height};}
function nearestRoofPoint(point,route){let best=null;for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],dx=b[0]-a[0],dz=b[2]-a[2],t=clamp(((point.x-a[0])*dx+(point.z-a[2])*dz)/(dx*dx+dz*dz||1),0,1),p={x:a[0]+t*dx,y:mix(a[1],b[1],t),z:a[2]+t*dz},distance=Math.hypot(p.x-point.x,p.z-point.z);if(!best||distance<best.distance)best={...p,distance,segment:i-1,t};}return best;}
function roofFootY(p,route){return p.y+(route.footOffset===undefined?.10:route.footOffset);}
function roofArc(point,route){const p=nearestRoofPoint(point,route);let s=0;for(let i=0;i<p.segment;i++)s+=Math.hypot(route.points[i+1][0]-route.points[i][0],route.points[i+1][2]-route.points[i][2]);const a=route.points[p.segment],b=route.points[p.segment+1];return s+p.t*Math.hypot(b[0]-a[0],b[2]-a[2]);}
function routeLength(route){let s=0;for(let i=1;i<route.points.length;i++)s+=Math.hypot(route.points[i][0]-route.points[i-1][0],route.points[i][2]-route.points[i-1][2]);return s;}
function pointAtArc(s,route){const len=routeLength(route);s=((s%len)+len)%len;for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],d=Math.hypot(b[0]-a[0],b[2]-a[2]);if(s<=d)return {x:mix(a[0],b[0],s/d),y:mix(a[1],b[1],s/d),z:mix(a[2],b[2],s/d)};s-=d;}return {x:route.points[0][0],y:route.points[0][1],z:route.points[0][2]};}
function planGroundRoute(world,player,point){
 // Guided destinations can cross the estate. Use the same door-aware grid and
 // verified endpoint joins as nearby taps, including after the gate opens.
 return chooseDestination(world,player,point,Infinity);
}
class ArchitectureController{
 constructor(config,callbacks){
  this.config=config||CONFIG;
  this.callbacks=callbacks||{};
  this.mode='ground';this.projection='perspective';this.xray=false;
  this.azimuth=0;this.elevation=0;this.distance=this.config.cameras.overview.distance;
  this.fov=firstPerson.fov;this.revision=0;this.orthoBlend=0;this.elapsed=0;
  this.move={x:0,forward:0};this.focus=null;this.current=null;this.needsCamera=true;
 }
 attach(viewer){
  this.viewer=viewer;
  viewer.startWalk();
  Object.assign(viewer.game.player,this.config.spawn);
  viewer.game.updateLocation();
  this.groundPosition={...viewer.game.player};
  this.tick(0,0);
 }
 setMode(mode){
  if(!this.viewer||!this.config.modes.includes(mode))return false;
  const v=this.viewer,p=v.game.player,old=this.mode,route=this.config.roofRoute;
  if(v.game.thresholdCrossing)return false;
  this.cancelInput();this.focus=null;
  if(old==='ground')this.groundPosition={...p};
  if(old==='roof'&&mode!=='roof'){
   this.roofPose={...p,arc:this.roofArc};
   Object.assign(p,this.groundPosition||this.config.spawn);
   v.game.settlePlayer?.();
  }
  this.mode=mode;v.game.thresholdStep=null;
  v.game.reservedGround=mode==='roof'?this.groundPosition:null;
  v.mode=mode==='overview'?'overview':'walk';
  v.game.suspended=mode!=='ground';
  if(mode==='roof'&&old!=='roof'){
   const spot=nearestRoofPoint(p,route);
   if(old==='overview'&&this.roofPose){
    const {arc,...pose}=this.roofPose;
    Object.assign(p,pose);this.roofArc=arc;
   }else{
    this.roofArc=roofArc(spot,route);
    const a=route.points[spot.segment],b=route.points[spot.segment+1];
    let yaw=Math.atan2(b[0]-a[0],a[2]-b[2]);
    if(Math.cos(yaw-p.yaw)<-0.001)yaw+=Math.PI;
    Object.assign(p,{x:spot.x,y:roofFootY(spot,route),z:spot.z,yaw,pitch:0});
   }
   this.clearRoofLanding();
  }else if(mode==='overview'){
   if(old==='ground')this.roofPose=null;
   const shot=this.config.cameras.overview;
   this.distance=shot.distance;this.elevation=shot.elevation;this.azimuth=shot.azimuth;
   this.overviewTarget=shot.target.slice();
  }
  v.game.updateLocation();
  if(mode!=='overview'){this.orthoBlend=0;this.updateEyeView();}
  this.needsCamera=true;this.revision++;v.requestRender();return true;
 }
 setProjection(value){this.projection=value==='orthographic'?'orthographic':'perspective';this.needsCamera=true;this.viewer.requestRender();}
 setXray(value){this.xray=!!value;this.revision++;this.viewer.requestRender();}
 setMove(x,forward){this.clearFocus();this.move={x:Number.isFinite(x)?x:0,forward:Number.isFinite(forward)?forward:0};this.roofDestination=null;if(this.mode==='ground')this.viewer.setMove(x,forward);this.viewer.requestRender();}
 walkTo(point){this.clearFocus();if(this.mode==='ground'){const v=this.viewer,route=planGroundRoute(v.model,v.game.player,point);if(!route.active)return false;v.cancelNavigation();v.navigation=route;v.targetRing={id:'move',...route.destination,radius:.45,kind:'move'};v.requestRender();return true;}if(this.mode!=='roof')return false;const nearest=nearestRoofPoint(point,this.config.roofRoute);if(nearest.distance>8)return false;this.roofFreeLook=false;this.roofDestination=roofArc(nearest,this.config.roofRoute);this.move={x:0,forward:0};this.viewer.targetRing={id:'move',...nearest,y:nearest.y+.13,radius:.4,kind:'move'};this.viewer.requestRender();return true;}
 rotate(dx,dy){
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
  if(this.mode==='overview')this.azimuth-=dx*firstPerson.yawPerPixel;
  else{
   const v=this.viewer,p=v.game.player;
   p.yaw=(p.yaw+dx*firstPerson.yawPerPixel)%(Math.PI*2);
   p.pitch=clamp((p.pitch||0)-dy*firstPerson.pitchPerPixel,-firstPerson.pitchLimit,firstPerson.pitchLimit);
   if(v.navigation?.active)v.navigation.freeLook=true;
   if(this.roofDestination!=null)this.roofFreeLook=true;
  }
  this.focus=null;this.needsCamera=true;this.viewer.requestRender();
 }
 zoom(scale){
  if(!Number.isFinite(scale)||scale<=0)return;
  if(this.mode==='overview')this.distance=clamp(this.distance*scale,65,330);
  else this.fov=clamp(this.fov*scale,firstPerson.minFov,firstPerson.maxFov);
  this.focus=null;this.needsCamera=true;this.viewer.requestRender();
 }
 focusAt(shot){if(!shot)return;this.cancelInput();this.focus={target:shot.target.slice(),azimuth:shot.azimuth||0,elevation:shot.elevation===undefined?.7:shot.elevation,distance:shot.distance||10};this.needsCamera=true;this.viewer.requestRender();}
 // A paused reading panel needs one focused still, without simulating walking
 // or scheduling a long camera tween behind the dialogue.
 settleCamera(){this.cancelInput();this.current=null;this.orthoBlend=this.mode==='overview'&&this.projection==='orthographic'&&!this.focus?1:0;this.tick(0,this.elapsed*1000);}
 clearFocus(){if(this.focus){this.focus=null;this.needsCamera=true;}}
 recenter(){
  this.cancelInput();this.focus=null;this.fov=firstPerson.fov;
  if(this.mode==='overview'){
   const shot=this.config.cameras.overview;
   this.azimuth=shot.azimuth;this.elevation=shot.elevation;this.distance=shot.distance;this.overviewTarget=shot.target.slice();
  }else this.viewer.game.player.pitch=0;
  this.needsCamera=true;this.viewer.requestRender();
 }
 cancelInput(){this.move={x:0,forward:0};this.roofDestination=null;if(this.viewer)this.viewer.cancelNavigation();}
 clearRoofLanding(){
  const game=this.viewer.game,p=game.player,route=this.config.roofRoute;
  if(!game.bodyAt?.(p.x,p.z,p.y))return;
  const length=routeLength(route);
  for(let i=1;i<=Math.ceil(length/.25);i++)for(const sign of [1,-1]){
   const arc=(this.roofArc+sign*i*.25+length)%length,next=pointAtArc(arc,route),y=roofFootY(next,route);
   if(!game.bodyAt(next.x,next.z,y)){this.roofArc=arc;Object.assign(p,{x:next.x,z:next.z,y});return;}
  }
 }
 tickRoof(dt){
  const v=this.viewer,p=v.game.player,route=this.config.roofRoute,length=routeLength(route);
  let delta=0;
  const automatic=this.roofDestination!=null;
  if(automatic){
   const diff=((this.roofDestination-this.roofArc+length*1.5)%length)-length*.5;
   delta=clamp(diff,-3.2*dt,3.2*dt);
   if(Math.abs(diff)<.06){this.roofDestination=null;v.targetRing=null;}
  }else{
   // Test both outgoing directions, including at right-angle roof bends.
   const m=this.move,lengthInput=Math.max(1,Math.hypot(m.x,m.forward));
   const dx=(Math.cos(p.yaw)*m.x+Math.sin(p.yaw)*m.forward)/lengthInput;
   const dz=(Math.sin(p.yaw)*m.x-Math.cos(p.yaw)*m.forward)/lengthInput;
   const along=sign=>{
    const next=pointAtArc(this.roofArc+sign*.1,route);
    return ((next.x-p.x)*dx+(next.z-p.z)*dz)*10;
   };
   const ahead=along(1),back=along(-1);
   delta=(ahead>=back?Math.max(0,ahead):-Math.max(0,back))*3.2*dt;
  }
  if(!delta)return;
  const arc=((this.roofArc+delta)%length+length)%length,next=pointAtArc(arc,route);
  if(v.game.bodyAt?.(next.x,next.z,roofFootY(next,route),p))return;
  this.roofArc=arc;
  if(automatic&&!this.roofFreeLook){
   const diff=Math.atan2(next.x-p.x,p.z-next.z)-p.yaw;
   p.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-12*dt));
  }
  Object.assign(p,{x:next.x,y:roofFootY(next,route),z:next.z});
 }
 updateEyeView(){
  const game=this.viewer.game,p=game.player,pitch=clamp(p.pitch||0,-firstPerson.pitchLimit,firstPerson.pitchLimit);
  const step=game.thresholdStep;
  const rise=step&&!this.viewer.interactionPreferences?.reducedMotion
   ? Math.min(firstPerson.maxSillRise,step.height*.25)*Math.max(0,1-(step.d/.83)**2)**2 : 0;
  const eye=[p.x,p.y+game.eyeHeight+rise,p.z],cp=Math.cos(pitch);
  this.azimuth=-p.yaw;
  this.current={eye,target:[p.x+Math.sin(p.yaw)*cp,eye[1]+Math.sin(pitch),p.z-Math.cos(p.yaw)*cp]};
  this.orthoBlend=0;this.needsCamera=false;
 }
 tick(dt,time){
  const v=this.viewer;if(!v)return;
  dt=clamp(dt||0,0,.05);this.elapsed+=dt;
  if(this.mode==='ground')v.tickWalk(dt);
  else if(this.mode==='roof')this.tickRoof(dt);
  if(!this.focus&&this.mode!=='overview')this.updateEyeView();
  else{
   const shot=this.focus||{target:this.overviewTarget||this.config.cameras.overview.target,azimuth:this.azimuth,elevation:this.elevation,distance:this.distance};
   const {target,azimuth,elevation,distance}=shot,h=Math.cos(elevation)*distance;
   const eye=[target[0]+Math.sin(azimuth)*h,target[1]+Math.sin(elevation)*distance,target[2]+Math.cos(azimuth)*h];
   const alpha=this.current?1-Math.exp(-7.5*dt):1;
   if(!this.current)this.current={eye:eye.slice(),target:target.slice()};
   let error=0;
   for(let i=0;i<3;i++){
    this.current.eye[i]=mix(this.current.eye[i],eye[i],alpha);
    this.current.target[i]=mix(this.current.target[i],target[i],alpha);
    error+=Math.abs(this.current.eye[i]-eye[i])+Math.abs(this.current.target[i]-target[i]);
   }
   const wanted=this.mode==='overview'&&this.projection==='orthographic'&&!this.focus?1:0;
   this.orthoBlend=mix(this.orthoBlend,wanted,alpha);
   if(Math.abs(this.orthoBlend-wanted)<.0001)this.orthoBlend=wanted;
   this.needsCamera=error>.002||this.orthoBlend!==wanted;
  }
  this.revision++;if(this.callbacks.onTick)this.callbacks.onTick(dt,time);
 }
 // The actor can keep breathing while the actual view stays fixed. Use the
 // values that determine the view, rather than the simulation tick number.
 getCameraInputs(){if(!this.current)return null;const {eye,target}=this.current,o=this.config.cameras.overview;
  return [this.mode,this.viewer.cssWidth,this.viewer.cssHeight,...eye,...target,this.azimuth,this.orthoBlend,this.cameraFov(),o.orthographicScale*this.distance/o.distance];
 }
 cameraFov(){return !this.focus&&this.mode!=='overview'?this.fov:this.config.cameras[this.mode].fov||32;}
 getCameraFrame(){if(!this.current)return null;const v=this.viewer,{eye,target}=this.current,aspect=v.cssWidth/v.cssHeight,fov=this.cameraFov(),blend=this.orthoBlend,dist=Math.hypot(...eye.map((n,i)=>n-target[i]));
  // In the aerial view the paving and grass can be centimetres apart hundreds
  // of metres from the lens. Clip empty air above the tallest roof to preserve
  // depth-buffer precision; keep the ground camera's close inspection range.
  const top=v.model?.bounds?.max?.[1]??8,near=this.mode==='overview'?Math.max(.045,(eye[1]-top)*.45):.045;
  const far=this.mode==='overview'?Math.max(350,dist+(v.model?.bounds?.radius||100)+12):350;
  const p=perspective(aspect,fov,near,far),o=orthographic(aspect,Math.max(16,this.config.cameras.overview.orthographicScale*this.distance/this.config.cameras.overview.distance),near,far);
  // Normalize the perspective clip vector before interpolation. This keeps
  // both endpoints invertible and the target plane's scale continuous.
  const projection=new Float32Array(16);for(let i=0;i<16;i++)projection[i]=mix(p[i]/Math.max(1,dist),o[i],blend);
  return {eye:eye.slice(),target:target.slice(),forward:norm(target.map((n,i)=>n-eye[i])),fov,projection,projectionType:blend===1?'orthographic':blend===0?'perspective':'transition',viewProjection:multiply(projection,viewMatrix(eye,target,this.azimuth))};
 }
 getCutaway(){if(this.mode==='overview'&&this.xray){
  if(this.config.estateCutaway){const b=this.viewer.model.bounds;return {min:[b.min[0]-.5,1.45,b.min[2]-.5],max:[b.max[0]+.5,b.max[1]+2,b.max[2]+.5]};}
  const rs=this.config.regions.filter(r=>r.kind==='court');return {min:[Math.min(...rs.map(r=>r.bounds.minX))-.4,1.18,Math.min(...rs.map(r=>r.bounds.minZ))-.4],max:[Math.max(...rs.map(r=>r.bounds.maxX))+.4,12,Math.max(...rs.map(r=>r.bounds.maxZ))+.4]};}return null;}
 isAnimating(){return this.needsCamera||this.mode==='roof'&&(this.roofDestination!==null&&this.roofDestination!==undefined||Math.hypot(this.move.x,this.move.forward)>.001)||!!(this.callbacks.hasAnimation&&this.callbacks.hasAnimation());}
 renderOverlay(frame,time){return this.callbacks.render?this.callbacks.render(frame,time):0;}
 destroy(){this.cancelInput();if(this.callbacks.destroy)this.callbacks.destroy();this.viewer=null;}
}
module.exports={ArchitectureController,roofFootY,nearestRoofPoint,roofArc,pointAtArc,routeLength,projectPoint,viewMatrix,multiply,orthographic,perspective,planGroundRoute};
