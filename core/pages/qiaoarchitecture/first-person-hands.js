'use strict';

const {sculpt}=require('./missing-cast');
const brass=0xb48c4e, bronze=0x615039, walnut=0x512d20;
const unitStyle={width:1,height:1,lean:0};
const tau=Math.PI*2;
const {FirstPersonHandController,lampPivot}=require('./first-person-hand-controller');

// Sections follow the bones, keeping the wide axis across the knuckles even
// where a curled fingertip points back towards the wrist.
function skinSurface(g,rows,color){
 const rings=rows.map(([x,y,z,w,h],i)=>{
  const prev=rows[Math.max(0,i-1)],next=rows[Math.min(rows.length-1,i+1)];
  const dy=next[1]-prev[1],dz=next[2]-prev[2],l=Math.hypot(dy,dz)||1;
  return Array.from({length:12},(_,j)=>{
   const a=j*tau/12;
   return [x+w*Math.cos(a),y-h*Math.sin(a)*dz/l,z+h*Math.sin(a)*dy/l];
  });
 });
 g.surface(rings,color,-1);
}
function makeHand(profile,grip){
 const g=sculpt(unitStyle),female=profile==='female',rest=grip==='rest',lamp=grip==='lamp';
 const cloth=female?0x354a49:0x384452,trim=female?0x566762:0x57616b;
 const skin=female?0xdba788:0xc99070,nail=female?0xd8a492:0xc39382;
 // The elbow starts outside the frame. The cuff follows the forearm, while
 // the wrist bends independently into the open, carrying, and pinch grips.
 g.sweep([[.177,-.195,.22],[.123,-.129,.134],[.065,-.066,.073],[.029,-.032,.036],[.006,-.010,.011]],
  [.073,.064,.051,.044,.040],[.061,.055,.045,.040,.036],cloth,-1,14);
 g.sweep([[.026,-.028,.033],[.014,-.017,.020],[.005,-.008,.010]],
  [.046,.044,.041],[.041,.039,.037],trim,-1,14);
 g.sweep([[.019,-.023,.026],[.016,-.020,.023]],[.045,.045],[.040,.040],0x917f60,-1,14);

 skinSurface(g,[[.011,-.012,.022,.028,.020],[.002,-.005,.002,.027,.020],
  [-.004,.001,-.022,.031,.021],[-.007,.004,-.047,.041,.021],
  [-.005,.006,-.071,.042,.019],[-.003,.005,-.085,.037,.014]],skin);
 // Index through little finger. In the resting hand the pinky flexes first.
 const lens=[.070,.078,.071,.056];
 for(let i=0;i<4;i++){
  const x=-.035+i*.0208,baseZ=-.081+Math.abs(i-1)*.0035,baseY=.007-i*.0018;
  const length=lens[i],splay=rest?(1.35-i)*.0024:(i-1.35)*.0017,r=[.0102,.0106,.0098,.0084][i];
  const bend=rest?[.10+.05*i,.30+.075*i,.47+.085*i]:
   lamp?[.22+.03*i,1.63+.09*i,2.70+.05*i]:[.31+.08*i,1.29+.11*i,2.28+.11*i];
  let y=baseY,z=baseZ;
  const rows=[[x,baseY,baseZ+.011,r*.94,r],[x,baseY,baseZ,r,r*.94]];
  for(let j=0;j<3;j++){
   const d=length*[.44,.33,.23][j];
   y-=Math.sin(bend[j])*d;z-=Math.cos(bend[j])*d;
   rows.push([x+splay*(j+1)/3,y,z,r*(1-.10*j),r*(.86-.09*j)]);
  }
  const end=rows[4],angle=bend[2],dx=end[0];
  rows.push([dx,y-.003*Math.sin(angle),z-.003*Math.cos(angle),r*.40,r*.36]);
  skinSurface(g,rows,skin);
  const nailBase=rows[3],nailOffset=r*.68;
  const nailRow=t=>[dx,nailBase[1]*(1-t)+y*t+Math.cos(angle)*nailOffset,nailBase[2]*(1-t)+z*t-Math.sin(angle)*nailOffset];
  skinSurface(g,[[...nailRow(.20),r*.35,.0008],[...nailRow(.48),r*.62,.0010],[...nailRow(.85),r*.48,.0007]],nail);
 }
 const thumb=lamp?[[-.022,-.003,-.024],[-.044,-.003,-.045],[-.051,-.005,-.068],[-.037,-.005,-.089],[-.018,-.008,-.100]]:
  rest?[[-.022,-.004,-.022],[-.039,-.006,-.037],[-.047,-.009,-.056],[-.049,-.013,-.076],[-.045,-.017,-.088]]:
  [[-.023,-.003,-.025],[-.043,.003,-.044],[-.052,.003,-.066],[-.047,-.004,-.086],[-.033,-.007,-.097]];
 g.sweep(thumb,[.017,.015,.013,.010,.007],[.017,.014,.012,.010,.0065],skin,-1,10);
 return g.finish();
}

// Preserve the brass grip and pivot. The chimney, wire guards and oil reservoir
// share a mesh; only the chimney carries the flame material.
function makeLantern(){
 const g=sculpt(unitStyle),z=-.114;
 // A straight grip crosses all four curled fingers. The two metal bails
 // meet the top cap below the hand, so the lamp can swing from the grip.
 for(const side of [-1,1]){
  const x=lampPivot[0];
  g.cord([[x+side*.032,lampPivot[1],lampPivot[2]],[x+side*.048,-.020,z],[x+side*.062,-.041,z],
   [x+side*.060,-.076,z],[x+side*.045,-.112,z]],.0032,brass);
 }
 g.cord([[-.042,lampPivot[1],lampPivot[2]],[.040,lampPivot[1],lampPivot[2]]],.006,walnut,-1,10);
 const row=(y,r)=>[y,r,r,z,-.007];
 g.loft([row(-.223,.032),row(-.207,.050),row(-.177,.056),row(-.148,.046),row(-.122,.035)],0xffbe78,12,2);
 for(const side of [-1,1]){
  g.cord([[side*.042,-.224,z],[side*.062,-.204,z],[side*.067,-.155,z],[side*.045,-.116,z]],.004,bronze);
  g.cord([[side*.042,-.208,z+.032],[side*.020,-.172,z+.052],[-side*.034,-.135,z+.030]],.0018,brass);
 }
 g.loft([row(-.258,.041),row(-.253,.060),row(-.240,.066),row(-.220,.055),row(-.214,.034)],bronze,12);
 g.loft([row(-.247,.065),row(-.244,.067)],brass,12);
 g.oval(.042,-.223,z+.021,.011,.005,.010,brass);
 g.loft([row(-.129,.055),row(-.120,.057),row(-.110,.042),row(-.098,.029)],bronze,12);
 g.loft([row(-.102,.035),row(-.098,.036),row(-.092,.025)],brass,12);
 return g.finish();
}
function makeTool(id){
 const g=sculpt(unitStyle),x=id==='abacus'?-.090:-.070,y=-.010,z=-.109;
 if(id==='abacus'){
  for(const dx of [-.090,.090])g.slab(x+dx,y,z,.012,.133,.019,walnut);
  for(const dy of [-.064,.020,.064])g.slab(x,y+dy,z,.186,.009,.019,walnut);
  for(let col=0;col<5;col++){
   const xx=x+(col-2)*.034;
   g.slab(xx,y,z,.003,.121,.005,brass);
   for(const yy of [-.053,-.040,-.027,-.014,.046])
    g.oval(xx,y+yy,z,.013,.0058,.010,0xa66842,-1,8);
  }
 }else if(id==='dial'){
  const cy=y+.012;
  g.oval(x,cy,z,.071,.071,.013,brass,-1,20);
  g.hoop(x,cy,z+.007,.068,.068,.004,bronze);
  g.hoop(x,cy,z+.011,.046,.046,.002,bronze);
  for(let i=0;i<12;i++){
   const a=i*tau/12;
   g.cord([[x+.052*Math.cos(a),cy+.052*Math.sin(a),z+.012],[x+.061*Math.cos(a),cy+.061*Math.sin(a),z+.012]],.0016,bronze);
  }
  g.cord([[x,cy-.018,z+.015],[x,cy+.041,z+.015]],.003,0xa72f24);
 }else{
  g.slab(x,y,z,.102,.080,.040,0xb19c75);
  g.cord([[x-.049,y+.038,z+.021],[x,y,z+.023],[x+.049,y+.038,z+.021]],.002,0x715643);
  g.slab(x,y,z+.023,.097,.004,.003,0x6e5040);
 }
 return g.finish();
}

const vertex=`
 attribute vec3 pos, normal, color;
 attribute float material;
 uniform mat3 basis;
 uniform vec3 offset, pivot, lampCenter;
 uniform vec2 place;
 uniform vec4 pendulum;
 uniform float aspect, night, lit;
 varying vec3 shade;
 void main(){
  mat2 swing=mat2(pendulum.x,pendulum.y,-pendulum.y,pendulum.x);
  mat2 hang=mat2(pendulum.z,pendulum.w,-pendulum.w,pendulum.z);
  vec3 local=pos-pivot;
  local.xy=swing*local.xy;
  local.yz=hang*local.yz;
  local+=pivot;
  vec3 p=basis*local+offset;
  float depth=.52-p.z;
  vec2 clip=vec2(p.x*1.62/aspect,p.y*1.62)+place*.52;
  gl_Position=vec4(clip,depth*.8-.32,depth);
  vec3 rotated=vec3(swing*normal.xy,normal.z);
  rotated.yz=hang*rotated.yz;
  vec3 n=normalize(basis*rotated);
  float diffuse=max(dot(n,normalize(vec3(-.32,.75,.55))),0.);
  vec3 light=mix(vec3(.66+diffuse*.43),vec3(.43,.45,.49)+diffuse*.29,night);
  vec3 toLamp=lampCenter-p;
  float d2=dot(toLamp,toLamp);
  light+=lit*vec3(.46,.26,.105)*(.14+max(0.,dot(n,toLamp*inversesqrt(max(.0001,d2)))))/(1.+8.*d2);
  shade=color*light;
  if(material>1.5){
   float core=1.-smoothstep(0.,.092,length(vec2(pos.x+.007,(pos.y+.173)*1.45)));
   shade=mix(color*.60,mix(vec3(.91,.47,.15),vec3(1.,.89,.56),core),lit);
  }
 }`;
const fragment='precision mediump float; varying vec3 shade; void main(){gl_FragColor=vec4(shade,1.);}';
function createFirstPersonHands(gl,profile){
 const program=gl.createProgram(),shaders=[],buffers=new Map();
 function destroy(){for(const mesh of buffers.values())gl.deleteBuffer(mesh.buffer);buffers.clear();gl.deleteProgram(program);}
 let uniforms;
 try{
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(program,s);
  }
  ['pos','normal','color','material'].forEach((name,i)=>gl.bindAttribLocation(program,i,name));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  uniforms=Object.fromEntries(['basis','offset','pivot','lampCenter','place','pendulum','aspect','night','lit'].map(n=>[n,gl.getUniformLocation(program,n)]));
 }catch(error){destroy();throw error;}finally{for(const s of shaders)gl.deleteShader(s);}
 function mesh(id){
  if(!buffers.has(id)){
   const data=['rest','lamp','grip'].includes(id)?makeHand(profile,id):id==='lantern'?makeLantern():makeTool(id);
   const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   buffers.set(id,{buffer,count:data.length/10});
  }
  return buffers.get(id);
 }
 const controller=new FirstPersonHandController();
 function draw(viewer,night){
  const arm=controller.pose;
  // The mobile HUD fast path expects this terminal GL state, even with no hands.
  gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
  if(!arm){
   for(let i=0;i<4;i++)gl.disableVertexAttribArray(i);
   gl.useProgram(viewer.program);
   return {triangles:0,drawCalls:0};
  }
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);gl.uniform1f(uniforms.aspect,viewer.cssWidth/viewer.cssHeight);
  gl.uniform1f(uniforms.night,night);gl.uniform1f(uniforms.lit,arm.item?arm.intensity:0);
  gl.uniform3fv(uniforms.lampCenter,arm.center);
  let triangles=0,calls=0;
  function part(id){
   const m=mesh(id);gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);
   for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);}
   gl.drawArrays(gl.TRIANGLES,0,m.count);triangles+=m.count/3;calls++;
  }
  gl.uniform3fv(uniforms.pivot,lampPivot);
  gl.uniformMatrix3fv(uniforms.basis,false,arm.basis);
  gl.uniform2f(uniforms.place,arm.x,arm.y);gl.uniform3f(uniforms.offset,arm.dx,arm.dy,arm.dz);
  gl.uniform4f(uniforms.pendulum,1,0,1,0);
  part(arm.item?'lamp':'rest');
  if(arm.item){
   gl.uniform4f(uniforms.pendulum,Math.cos(arm.swing),Math.sin(arm.swing),Math.cos(arm.hang),Math.sin(arm.hang));
   part(arm.item);
  }
  for(let i=0;i<4;i++)gl.disableVertexAttribArray(i);
  gl.useProgram(viewer.program);
  return {triangles,drawCalls:calls};
 }
 return {draw,destroy,controller};
}
module.exports={createFirstPersonHands,makeHand,makeLantern,makeTool};
