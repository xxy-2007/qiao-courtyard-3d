'use strict';
const {leafAngle}=require('./snow-interactables');
const {boundsVisible}=require('../../utils/qiao-render-chunks');
const {hiddenByWall}=require('../../utils/qiao-occlusion');
const {ENTRY_GATE_SPEC}=require('./entry-check');

// A cylinder around the hinge/model origin covers every possible yaw, including
// an open door. Animated limbs get their maximum shader displacement at draw time.
function propExtent(vertices){
 let radius2=0,minY=Infinity,maxY=-Infinity;
 for(let i=0;i<vertices.length;i+=10){
  radius2=Math.max(radius2,vertices[i]**2+vertices[i+2]**2);
  minY=Math.min(minY,vertices[i+1]);maxY=Math.max(maxY,vertices[i+1]);
 }
 return {radius:Math.sqrt(radius2),minY,maxY};
}
// Case-owned, low-poly props. The courtyard mesh and its collision/nav data are untouched.
const GOLD=[.78,.65,.40],INK=[.10,.11,.13],WOOD=[.27,.15,.09],PAPER=[.89,.84,.71];
function geometry(){
 const data=[];
 function tri(a,b,c,color,kind=0){const u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;for(const p of[a,b,c])data.push(...p,...n.map(q=>q/l),...color,kind);}
 function quad(a,b,c,d,color,kind){tri(a,b,c,color,kind);tri(a,c,d,color,kind);}
 function box(x,y,z,w,h,d,color,kind=0){const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;quad([a,y,e],[b,y,e],[b,t,e],[a,t,e],color,kind);quad([b,y,c],[a,y,c],[a,t,c],[b,t,c],color,kind);quad([b,y,e],[b,y,c],[b,t,c],[b,t,e],color,kind);quad([a,y,c],[a,y,e],[a,t,e],[a,t,c],color,kind);quad([a,t,e],[b,t,e],[b,t,c],[a,t,c],color,kind);quad([a,y,c],[b,y,c],[b,y,e],[a,y,e],color,kind);}
 function cylinder(x,y,z,r,h,color,kind=0,sides=8){for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2,b=(i+1)/sides*Math.PI*2,p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r],u=[p[0],y+h,p[2]],v=[q[0],y+h,q[2]];quad(p,q,v,u,color,kind);tri([x,y+h,z],u,v,color,kind);}}
 function ring(p,r,color,kind=1){for(let i=0;i<24;i++){const a=i/24*Math.PI*2,b=(i+1)/24*Math.PI*2,at=(t,d)=>[p.x+Math.cos(t)*d,p.y+.045,p.z+Math.sin(t)*d];quad(at(a,r),at(a,r+.025),at(b,r+.025),at(b,r),color,kind);}}
 return{data,tri,quad,box,cylinder,ring};
}
function buildSnowGeometry(targets){
 const solid=geometry(),rings=geometry(),hand=geometry();
 const colors=[[.25,.32,.50],[.35,.20,.16],[.28,.29,.26]];let npcIndex=0;
 for(const t of targets){
  const p=t.position,a=t.approach||t.position;if(!p||![p.x,p.y,p.z].every(Number.isFinite))continue;
  const prop=t.prop||t.visual||t.kind;
  if(t.kind==='npc'||prop==='npc'){
   const c=t.color||colors[npcIndex++%colors.length],skin=[.70,.54,.40];
   for(const dx of[-.09,.09])solid.cylinder(p.x+dx,p.y+.04,p.z,.07,.50,INK);
   solid.cylinder(p.x,p.y+.40,p.z,.22,.65,c);solid.box(p.x,p.y+.86,p.z,.43,.045,.39,GOLD);
   for(const dx of[-.27,.27]){solid.cylinder(p.x+dx,p.y+.64,p.z,.065,.38,c,-.25);solid.cylinder(p.x+dx,p.y+.58,p.z,.055,.09,skin,-.25);}
   solid.cylinder(p.x,p.y+1.05,p.z,.07,.13,skin);solid.cylinder(p.x,p.y+1.15,p.z,.15,.25,skin,-.125,10);solid.cylinder(p.x,p.y+1.38,p.z,.17,.08,INK,-.125,10);
   for(const dx of[-.055,.055])solid.box(p.x+dx,p.y+1.28,p.z-.145,.025,.023,.013,INK,-.125);
  }else if(prop==='abacus'){
   // Fifteen rods on the physical counter; the popup magnifies five money columns.
   const y=p.y+.76;solid.box(p.x,y-.11,p.z,1.15,.10,.62,WOOD);
   for(const dx of[-.48,.48])for(const dz of[-.23,.23])solid.box(p.x+dx,p.y,p.z+dz,.055,.65,.055,WOOD);
   for(const dx of[-.49,.49])solid.box(p.x+dx,y,p.z,.035,.06,.47,GOLD);
   for(const dz of[-.23,.10,.23])solid.box(p.x,y,p.z+dz,1.02,.055,.028,WOOD);
   for(let i=0;i<15;i++){const x=p.x-.455+i*.065;solid.box(x,y+.02,p.z,.009,.009,.45,GOLD);for(const z of[-.20,-.15,-.10,-.05,0,.15,.20])solid.box(x,y+.025,p.z+z,.043,.033,.034,[.36,.18,.10]);}
   solid.box(p.x+.58,y,p.z,.17,.015,.35,[.55,.10,.08]);
  }else if(prop==='bill'){
   const y=p.y+.83;solid.box(p.x,y-.07,p.z,.65,.07,.47,WOOD);solid.box(p.x,y,p.z,.37,.008,.25,PAPER);solid.box(p.x+.115,y+.01,p.z+.07,.065,.004,.06,[.65,.11,.08]);for(let i=0;i<5;i++)solid.box(p.x-.12+i*.042,y+.01,p.z-.025,.007,.005,.12,INK);
   if(t.transferDeed){
    solid.box(p.x-.14,y+.018,p.z+.07,.28,.006,.21,[.79,.72,.55]);
    for(const offset of [-.23,-.20,-.17])solid.box(p.x+offset,y+.026,p.z+.062,.008,.004,.11,INK);
    solid.box(p.x-.055,y+.027,p.z+.13,.05,.006,.045,[.64,.12,.08]);
   }
   for(const dx of[-.26,.26])for(const dz of[-.18,.18])solid.box(p.x+dx,p.y,p.z+dz,.045,.76,.045,WOOD);
  }else if(prop==='workshop'){
   solid.box(p.x,p.y+.56,p.z,.9,.08,.52,WOOD);for(const dx of[-.34,.34])for(const dz of[-.17,.17])solid.box(p.x+dx,p.y,p.z+dz,.055,.56,.055,WOOD);
   solid.box(p.x-.12,p.y+.65,p.z,.40,.05,.10,[.60,.39,.19]);solid.box(p.x+.14,p.y+.65,p.z+.12,.12,.09,.11,[.51,.31,.15]);
   // An empty ladder rack is visible beside the sample bench.
   for(const dx of[-.32,.32])solid.box(p.x+dx,p.y+.15,p.z+.5,.04,1.05,.045,WOOD);
   solid.box(p.x,p.y+.98,p.z+.5,.7,.04,.045,WOOD);
  }else if(prop==='watch'){
   const y=p.y+.065;
   for(let i=0;i<3;i++)solid.box(p.x-.9+i*.58,y,p.z,.49,.009,.06,[.55,.62,.60],6);
   solid.cylinder(p.x+.25,y,p.z+.19,.145,.037,GOLD,6,14);
   solid.cylinder(p.x+.25,y+.038,p.z+.19,.114,.012,PAPER,6,14);
   solid.box(p.x+.25,y+.052,p.z+.16,.013,.008,.085,INK,6);
   solid.box(p.x+.28,y+.053,p.z+.19,.06,.008,.012,INK,6);
  }else if(prop==='chain'){
   const sill=p.y+.46;
   // The wooden sill is part of the baked architectural mesh.
   for(let i=0;i<5;i++)solid.ring({x:p.x-.16+i*.052,y:sill-.039,z:p.z-.14},.026,GOLD,5);
   for(const dx of [-.24,.23])solid.box(p.x+dx,sill+.003,p.z-.12,.025,.006,.19,[.81,.65,.42],5);
  }else if(prop==='threshold'){
   solid.box(p.x,p.y+.025,p.z,.075,.006,.24,[.28,.40,.70],2);
  }else if(prop==='footprints'){
   for(let i=0;i<8;i++){const dx=(i%2?1:-1)*.12,z=p.z+(i-3.5)*.24;solid.box(p.x+dx,p.y+.03,z,.095,.006,.18,[.58,.65,.70],3);}
  }else if(prop==='shrineBook'){
   solid.box(p.x,p.y+.44,p.z,.62,.05,.40,WOOD);
   for(const dx of[-.17,0,.17])solid.box(p.x+dx,p.y+.48,p.z,.11,.02,.20,PAPER);
  }else if(prop==='heatLetter'){
   solid.box(p.x-.38,p.y+.02,p.z,.36,.02,.28,PAPER);
   solid.cylinder(p.x-.12,p.y+.02,p.z,.05,.09,GOLD,0,8);
  }else if(prop==='mirrorBox'){
   solid.box(p.x+.42,p.y+.24,p.z,.28,.12,.22,WOOD);
   solid.box(p.x+.42,p.y+.31,p.z+.06,.18,.03,.04,GOLD);
  }else if(prop==='globeReflect'){
   solid.cylinder(p.x,p.y-1.64,p.z,.16,.04,GOLD,0,12);
   rings.ring({x:p.x,y:p.y-1.64,z:p.z},.42,GOLD,4);
  }else if(prop==='pondHook'){
   solid.cylinder(p.x-.42,p.y+.02,p.z,.06,.11,[.32,.48,.62],0,10);
   solid.box(p.x-.15,p.y+.18,p.z+.12,1.25,.035,.035,WOOD);
  }else if(prop==='wallSightMark'){
   solid.cylinder(p.x,p.y+.02,p.z,.22,.05,GOLD,0,12);
   solid.box(p.x,p.y+.12,p.z,.34,.08,.08,WOOD);
  }else if(prop==='stepsDrain'){
   for(let i=0;i<3;i++){
    const z=p.z+.44-i*.24,h=.09+i*.08,tone=.39+i*.025;
    solid.box(p.x,p.y,z,1.26,h,.24,[tone,tone+.02,tone+.032]);
    solid.box(p.x,p.y+h-.018,z+.12,1.26,.018,.016,[.50,.51,.49]);
   }
  }else if(prop==='trussCrime'){
   rings.ring({x:p.x,y:p.y+.02,z:p.z},.55,[.78,.28,.22],1);
   solid.box(p.x,p.y+3.0,p.z,.025,.96,.045,[.72,.22,.16]);
   solid.box(p.x+.18,p.y+.06,p.z+.16,.14,.05,.09,WOOD);
  }else if(prop==='gutterFilter'){
   solid.box(p.x,p.y+.03,p.z,.56,.05,.22,[.38,.42,.44]);
   solid.box(p.x+.06,p.y+.07,p.z,.24,.04,.06,[.22,.16,.12]);
  }else if(prop==='pillarProbe'){
   solid.cylinder(p.x,p.y+.02,p.z,.22,.18,[.46,.46,.44],0,10);
   solid.box(p.x+.18,p.y+.10,p.z,.18,.14,.18,[.65,.22,.18]);
  }else if(prop==='xiTable'){
   solid.box(p.x,p.y+.48,p.z,.78,.06,.42,WOOD);
   for(const x of [-.24,0,.24])for(const z of [-.12,.12])solid.box(p.x+x,p.y+.54,p.z+z,.19,.035,.13,PAPER);
  }else if(prop==='mortiseLock'){
   solid.box(p.x,p.y+.46,p.z,.51,.15,.30,WOOD);
   solid.box(p.x,p.y+.61,p.z,.07,.34,.06,GOLD);
   solid.cylinder(p.x,p.y+.85,p.z,.18,.048,[.57,.50,.33],0,12);
  }else if(prop==='chimneyVent'){
   solid.cylinder(p.x,p.y+.24,p.z,.22,.04,GOLD);
   for(let i=0;i<6;i++)solid.box(p.x+.16*Math.cos(i*Math.PI/3),p.y+.28,p.z+.16*Math.sin(i*Math.PI/3),.04,.24,.04,WOOD);
   solid.cylinder(p.x,p.y+.52,p.z,.24,.045,GOLD);
   solid.box(p.x+.27,p.y+.16,p.z,.26,.012,.2,PAPER);
  }else if(prop==='bridgeCanal'){
   for(let i=0;i<6;i++)solid.box(p.x+.48,p.y+.025,p.z-.25+i*.1,.26,.03,.028,INK);
   solid.cylinder(p.x+.46,p.y+.06,p.z,.06,.035,GOLD);
  }else if(prop==='roofScuff'){
   solid.box(p.x,p.y+.11,p.z,.33,.055,.07,WOOD);
   solid.tri([p.x+.09,p.y+.17,p.z],[p.x+.27,p.y+.17,p.z+.14],[p.x+.36,p.y+.17,p.z+.04],[.50,.28,.16],6);
  }else if(prop==='sphereBeacon'){
   solid.cylinder(p.x,p.y-1.64,p.z,.16,.04,GOLD,0,12);
   rings.ring({x:p.x,y:p.y-1.64,z:p.z},.42,GOLD,4);
  }
  rings.ring(a,t.kind==='npc'?.40:.34,GOLD,t.mode==='roof'?3:(prop==='threshold'?2:prop==='chain'?5:1));
 }
 // The world-space lantern is used by detached shots and the overview.
 hand.cylinder(0,-.18,0,.105,.22,[1,.58,.20],4,6);hand.cylinder(0,-.20,0,.13,.025,GOLD,0,6);hand.cylinder(0,.04,0,.13,.025,GOLD,0,6);
 for(let i=0;i<6;i++){const a=i/6*Math.PI*2;hand.box(Math.cos(a)*.105,-.18,Math.sin(a)*.105,.012,.22,.012,WOOD);}
 hand.box(-.07,.06,0,.014,.10,.014,GOLD);hand.box(.07,.06,0,.014,.10,.014,GOLD);hand.box(0,.15,0,.15,.014,.014,GOLD);
 return{solid:new Float32Array(solid.data),rings:new Float32Array(rings.data),hand:new Float32Array(hand.data)};
}
function createSnowCaseScene(viewer,options){
 const gl=viewer.gl,targets=options.targets||[],buffers=[],shaders=[];let program=null,disposed=false;
 // Packaged scenes and the fallback builder have different doorstep heights.
 const anchored=targets.map(target=>{
  if(target.mode!=='ground'||!target.approach)return target;
  const a=target.approach;
  return {...target,approach:{...a,y:viewer.game.floorAt(a.x,a.z)}};
 });
 const data=buildSnowGeometry(anchored.filter(t=>t.kind!=='npc'&&t.prop!=='footprints'));
 const props=require('./snow-props').createProps(geometry,buildSnowGeometry,options.sim&&options.sim.script),names=Object.keys(props),propBuffers={},propCounts={};
 const vert=`attribute vec3 aPosition,aNormal,aColor;
 attribute float aKind;
 uniform mat4 uMatrix;
 uniform vec3 uHand;
 uniform vec4 uGuardLamp;
 uniform float uHandPass,uRotate,uFlakes,uGait,uClock;
 varying mediump vec3 vColor,vPos;
 varying mediump float vKind;
 void main(){
  vec3 p=aPosition;
  float wave=sin(uGait);
  if(uFlakes>.5){
   p.y=mod(p.y-uClock*1.15,7.);p.x+=.26*sin(uClock+p.z);
  }else if(aKind<-.5){
   float stride=wave*sign(p.x);
   if(aKind==-2.){
    p.z+=stride*max(.78-p.y,0.)*.29;
    p.y+=(max(stride,0.)*.055-abs(wave)*.033)*max(1.-p.y/.54,0.);
   }else if(aKind==-3.){
    p.z-=stride*max(1.35-p.y,0.)*.26;
   }else if(aKind==-4.){
    p.z+=wave*clamp(p.x/.18,-1.,1.)*max(.77-p.y,0.)*.19;
   }
  }else if(uGait!=0.&&p.y<.56){p.z+=wave*sign(p.x)*(.56-p.y)*.28;}
  float co=cos(uRotate),si=sin(uRotate);
  vPos=vec3(co*p.x+si*p.z,p.y,-si*p.x+co*p.z)+uHand*uHandPass;
  gl_PointSize=2.;vKind=aKind;
  if(aKind<-.5){
   vec3 n=vec3(co*aNormal.x+si*aNormal.z,aNormal.y,-si*aNormal.x+co*aNormal.z);
   float key=max(dot(n,normalize(vec3(-.45,.82,-.36))),0.);
   float fill=max(dot(aNormal,normalize(vec3(-.56,.30,-.77))),0.);
   vColor=aColor*(aKind==-5.?1.28:.57+.40*key+.22*fill);
   if(uGuardLamp.w>.5 && aKind!=-5.){
    vec3 toLamp=uGuardLamp.xyz-p;
    float bounce=max(dot(aNormal,normalize(toLamp)),0.)*max(1.-length(toLamp)/1.12,0.);
    vColor+=aColor*vec3(.73,.38,.13)*bounce;
   }
  }else{vColor=aColor*(aKind>0.5?1.0:(.46+.54*max(dot(aNormal,normalize(vec3(-.3,.9,.2))),0.0)));}
  gl_Position=uMatrix*vec4(vPos,1.);
 }`;
 const frag='precision mediump float;uniform float uTime;uniform float uLantern;uniform float uRoof;uniform float uRings;uniform float uDark;uniform float uLamp;uniform vec3 uPlayer;varying vec3 vColor;varying vec3 vPos;varying float vKind;void main(){if(vKind>4.5&&(uLantern<.5||distance(vPos.xz,uPlayer.xz)>3.6))discard;if(vKind>5.5&&uRoof<.5)discard;if(vKind>1.5&&vKind<3.5&&uLantern<.5&&(uDark>.45||vKind>2.5))discard;if(vKind>2.5&&vKind<3.5&&uRoof<.5)discard;if(uRings>.5&&distance(vPos.xz,uPlayer.xz)>11.0)discard;float pulse=.72+.22*sin(uTime*2.0);vec3 color=uLamp<0.0?vColor:mix(vColor,vec3(1.,.54,.18),uLamp*.85);gl_FragColor=vec4(color*(uRings>.5?1.12:(vKind< -4.5?1.0:mix(1.0,.67,uDark))),uRings>.5?pulse:.999);}';
 function release(){buffers.forEach(b=>gl.deleteBuffer(b));shaders.forEach(s=>gl.deleteShader(s));if(program)gl.deleteProgram(program);}
 try{program=gl.createProgram();for(const [type,code]of[[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('SNOW_PROP_SHADER: '+gl.getShaderInfoLog(s));gl.attachShader(program,s);}gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('SNOW_PROP_LINK');for(const values of[data.solid,data.rings,data.hand,...Object.values(props)]){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);}}catch(e){release();throw e;}
 const attrs=['aPosition','aNormal','aColor','aKind'].map(n=>gl.getAttribLocation(program,n)),u={};for(const n of['Matrix','Hand','HandPass','Time','Lantern','Roof','Rings','Player'])u[n]=gl.getUniformLocation(program,'u'+n);
 for(const n of ['Rotate','Flakes','Gait','Clock','Dark','Lamp','GuardLamp'])u[n]=gl.getUniformLocation(program,'u'+n);
 const entryGeo=geometry();entryGeo.ring(ENTRY_GATE_SPEC.approach,.42,GOLD,1);const entryRingData=new Float32Array(entryGeo.data),entryRingCount=entryRingData.length/10,entryRingBuf=gl.createBuffer();buffers.push(entryRingBuf);gl.bindBuffer(gl.ARRAY_BUFFER,entryRingBuf);gl.bufferData(gl.ARRAY_BUFFER,entryRingData,gl.STATIC_DRAW);
 const guardLamp=require('./missing-cast').guardLamp;
 const extents={},propBox={min:[0,0,0],max:[0,0,0]};
 names.forEach((name,i)=>{propBuffers[name]=buffers[i+3];propCounts[name]=props[name].length/10;extents[name]=propExtent(props[name]);delete props[name];});
 let lantern=false,mode='ground';
 return{
  update(state,settings){if(settings){lantern=!!settings.lantern;mode=settings.mode||mode;}},
  speakerMesh(id){
   const sim=options.sim,actor=sim&&sim.npcs.get(id);
   if(disposed||!actor||!actor.visible||!propBuffers[id])return null;
   const height=sim.missing?({SN_QIAN:.974,SN_CUI:.942,SN_GUARD:1.01}[id]||1):1;
   return {buffer:propBuffers[id],first:0,count:propCounts[id],position:actor,origin:[0,0,0],
    neck:((sim.missing||sim.npcs.arch)?1.46:1.14)*height,shoulder:((sim.missing||sim.npcs.arch)?1.35:1.01)*height,
    side:sim.missing&&id==='SN_CUI'?-1:1,top:((sim.missing||sim.npcs.arch)?1.77:1.46)*height};
  },
  targets(){return targets;},getStats(){return{triangles:(data.solid.length+data.rings.length+data.hand.length)/30,bufferCount:3};},
  render(frame,time){if(disposed||!frame)return{triangles:0,drawCalls:0};const p=viewer.game.player,hand=lantern?viewer.investigationLanternPosition():p;
   // In first person the hands own the following depth pass. Return directly
   // to its opaque baseline without reading eight states from the phone GPU.
   const foreground=viewer.firstPersonHands&&viewer.mode==='walk'&&viewer.sceneController&&!viewer.sceneController.focus;
   const depth=foreground||gl.isEnabled(gl.DEPTH_TEST),write=foreground||gl.getParameter(gl.DEPTH_WRITEMASK);
   const blend=!foreground&&gl.isEnabled(gl.BLEND),cull=!foreground&&gl.isEnabled(gl.CULL_FACE);
   const factors=foreground?[gl.ONE,gl.ZERO,gl.ONE,gl.ZERO]:[gl.getParameter(gl.BLEND_SRC_RGB),gl.getParameter(gl.BLEND_DST_RGB),gl.getParameter(gl.BLEND_SRC_ALPHA),gl.getParameter(gl.BLEND_DST_ALPHA)];
   gl.useProgram(program);gl.uniformMatrix4fv(u.Matrix,false,frame.viewProjection);gl.uniform3f(u.Player,p.x,p.y,p.z);gl.uniform3f(u.Hand,hand.x,hand.y,hand.z);gl.uniform1f(u.Time,(time||0)%100);gl.uniform1f(u.Lantern,lantern?1:0);gl.uniform1f(u.Roof,mode==='roof'?1:0);gl.uniform1f(u.Lamp,-1);gl.uniform1f(u.Rotate,0);gl.uniform1f(u.Flakes,0);gl.uniform1f(u.Gait,0);gl.uniform1f(u.Clock,time||0);gl.uniform1f(u.Dark,viewer.caseLighting?viewer.caseLighting.night:0);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
   let triangles=0,drawCalls=0;try{[data.solid,data.rings,data.hand].forEach((values,i)=>{if(!values.length||i===2&&(!lantern||viewer.firstPersonHands&&mode!=='overview'&&!viewer.sceneController?.focus))return;gl.uniform1f(u.HandPass,i===2?1:0);gl.uniform1f(u.Rings,i===1?1:0);gl.depthMask(i!==1);if(i===1){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);attrs.forEach((a,j)=>{if(a>=0){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,j===3?1:3,gl.FLOAT,false,40,j===3?36:j*12);}});gl.drawArrays(gl.TRIANGLES,0,values.length/10);triangles+=values.length/30;drawCalls++;});
    const sim=options.sim;if(sim){
     gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(u.HandPass,1);gl.uniform1f(u.Rings,0);
     function draw(name,x,y,z,angle=0,gait=0,emission=-1){
      if(name!=='snow'&&frame.planes){
       const size=extents[name],r=size.radius+(gait?.38:0);
       const lo=propBox.min,hi=propBox.max;
       lo[0]=x-r;hi[0]=x+r;lo[1]=y+size.minY-.06;hi[1]=y+size.maxY+.06;lo[2]=z-r;hi[2]=z+r;
       if(!boundsVisible(propBox,frame.planes,.09))return;
       const selection=viewer.cachedVisibility&&viewer.cachedVisibility.selection;
       if(selection&&selection.occluders&&frame.eye){
        for(const wall of selection.occluders)if(hiddenByWall(propBox,frame.eye,wall,.09))return;
       }
      }
      gl.uniform1f(u.Lamp,emission);
      gl.bindBuffer(gl.ARRAY_BUFFER,propBuffers[name]);
      attrs.forEach((a,j)=>{if(a>=0){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,j===3?1:3,gl.FLOAT,false,40,j===3?36:j*12);}});
      gl.uniform3f(u.Hand,x,y,z);gl.uniform1f(u.Rotate,angle);gl.uniform1f(u.Gait,gait);
      const flakes=name==='snow',count=propCounts[name];
      gl.uniform1f(u.Flakes,flakes?1:0);gl.drawArrays(flakes?gl.POINTS:gl.TRIANGLES,0,count);
      if(!flakes)triangles+=count/3;drawCalls++;
     }
     const {npcs,items,state}=sim;
     for(const a of npcs.actors)if(a.visible){
      const carriedLight=(sim.missing&&a.id==='SN_GUARD')||a.id==='ARCH_GUARD';
      if(carriedLight)gl.uniform4f(u.GuardLamp,guardLamp[0],guardLamp[1],guardLamp[2],1);
      draw(a.id,a.x,a.y+a.bob,a.z,a.yaw+Math.PI,a.bob?a.steps:0);
      if(carriedLight)gl.uniform4f(u.GuardLamp,0,0,0,0);
      if(a.id==='SN_GUARD'&&!sim.missing)draw('lamp1',a.x+.28*Math.cos(a.yaw),a.y+.71+a.bob,a.z-.28*Math.sin(a.yaw));
     }
     for(const item of items.doors.values()){const d=item.d;draw(d.sillHeight?'doorHigh':'door',d.hinge.x,d.hinge.y,d.hinge.z,leafAngle(d,item.fraction));}
     const gateOpenFrac=items.entryGateFraction!==undefined?items.entryGateFraction:(state.admitted?1:0);
     if(propBuffers.gateLeaf){
      draw('gateLeaf',28.58,.21,10.075,-Math.PI/2-gateOpenFrac*1.42);
      draw('gateLeaf',28.58,.21,12.325,Math.PI/2+gateOpenFrac*1.42);
     }
     if(!state.admitted){
      const keep=ENTRY_GATE_SPEC.keeperPosition;
      if(propBuffers.SN_GUARD&&!npcs.actors.some(a=>a.visible&&a.id==='SN_GUARD'))draw('SN_GUARD',keep.x,keep.y,keep.z,Math.PI*1.5);
      gl.uniform1f(u.HandPass,0);gl.uniform1f(u.Rings,1);gl.uniform1f(u.Rotate,0);gl.uniform1f(u.Gait,0);gl.uniform1f(u.Flakes,0);gl.uniform1f(u.Lamp,-1);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER,entryRingBuf);
      attrs.forEach((a,j)=>{if(a>=0){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,j===3?1:3,gl.FLOAT,false,40,j===3?36:j*12);}});
      gl.drawArrays(gl.TRIANGLES,0,entryRingCount);triangles+=entryRingCount/3;drawCalls++;
      gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(u.HandPass,1);gl.uniform1f(u.Rings,0);
     }
     for(const [index,lamp] of items.lamps.entries()){const p=lamp.position;draw('stand',p.x,0,p.z);draw('lamp0',p.x,2.2,p.z,0,0,sim.clock.value.night*(sim.lights[index].level||0));}
     if(sim.byId.has('CENSER')){const censer=sim.byId.get('CENSER').position;draw('censer',censer.x,censer.y,censer.z);
     const site=sim.byId.get('ASH_SITE').position;
     if(state.ash==='laid'||state.ash==='spent')draw('ash',site.x,site.y+.04,site.z);
     if(state.ash==='spent'&&lantern)draw('prints',site.x,site.y+.05,site.z);
     }else if(sim.missing){
      const opening=state.complete?(sim.rescue?Math.min(1,sim.rescue.elapsed/.85):1):0;
      draw('door',10.72,.05,6.48,Math.PI/2+opening*1.42);
      if(state.complete){
      const step=sim.rescue?sim.rescue.progress:1;
      const gait=step<1?step*16:0;
      draw('rescued',10.99+step*3.21,.05+Math.abs(Math.sin(gait))*.033,5.70,Math.PI*1.5,gait);
      }
     }
     if(sim.byId.has('CENSER')||sim.missing)draw('drawer',16.35,.61,-4.65+.32*items.drawer);
     if(!sim.npcs.arch&&sim.clock.value.night>.05&&!viewer.getVisualState().lowEffects&&viewer.cinematicQuality!=='smooth'&&!viewer.game.room)draw('snow',p.x,p.y,p.z);
    }}
   finally{attrs.forEach(a=>{if(a>=0)gl.disableVertexAttribArray(a);});gl.depthMask(write);gl.blendFuncSeparate(...factors);for(const [flag,on]of[[gl.DEPTH_TEST,depth],[gl.BLEND,blend],[gl.CULL_FACE,cull]])on?gl.enable(flag):gl.disable(flag);}
   return{triangles,drawCalls};
  },
  destroy(){if(disposed)return;disposed=true;release();}
 };
}
module.exports={createSnowCaseScene,buildSnowGeometry};
