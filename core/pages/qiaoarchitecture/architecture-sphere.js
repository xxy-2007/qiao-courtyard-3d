'use strict';

// A convex mirror ray demonstration, not a captured real-time environment map.
// The six room planes and all mounted signs come from sphereDemo configuration.
const EPS=1e-8;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const norm=a=>{const l=Math.hypot(...a);return l>EPS?mul(a,1/l):[0,0,0];};
const rotateY=(a,yaw)=>[a[0]*Math.cos(yaw)+a[2]*Math.sin(yaw),a[1],-a[0]*Math.sin(yaw)+a[2]*Math.cos(yaw)];
const finite=(n,f)=>Number.isFinite(n)?n:f;
function demoConfig(config){const c=config&&config.sphereDemo||config;if(!c||!c.hall||!c.markers||!c.center)throw new Error('缺少球面教学配置。');return c;}
function viewportLayout(config,viewport){
  const c=demoConfig(config),v=viewport||{},width=Math.max(1,finite(v.width,844)),height=Math.max(1,finite(v.height,390));
  const center=(c.viewport||{}).center||[.5,.51],radius=Math.min(width,height)*finite(c.viewport&&c.viewport.radiusRatio,.405);
  return{width,height,cx:width*center[0],cy:height*center[1],radius};
}

// nx/ny are orthographic coordinates over the visible front hemisphere.
// The incoming light ray points from the observer toward the mirror (-Z).
function reflectSphereSample(nx,ny,yaw){
  if(!Number.isFinite(nx)||!Number.isFinite(ny)||nx*nx+ny*ny>1)return null;
  const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny)),normal=[nx,ny,nz],incident=[0,0,-1];
  const reflected=sub(incident,mul(normal,2*dot(incident,normal)));
  return{normal:rotateY(normal,finite(yaw,0)),localNormal:normal,direction:rotateY(reflected,finite(yaw,0))};
}
function projectDirection(direction,yaw){
  const d=rotateY(norm(direction),-finite(yaw,0)),h=add(d,[0,0,1]);
  if(Math.hypot(...h)<EPS)return null;
  const normal=norm(h);
  return{nx:normal[0],ny:normal[1],nz:normal[2],normal:rotateY(normal,finite(yaw,0))};
}
function castEnvironmentRay(origin,direction,config){
  const c=demoConfig(config),d=norm(direction),b=c.hall;
  if(!origin||!direction||Math.hypot(...d)<EPS)return null;
  let nearest=Infinity,axis=-1,side=0;
  for(let i=0;i<3;i++){
    if(Math.abs(d[i])<EPS)continue;
    const plane=d[i]>0?b.max[i]:b.min[i],t=(plane-origin[i])/d[i];
    if(t<=EPS||t>=nearest)continue;
    const hit=add(origin,mul(d,t));
    if(hit.every((v,j)=>j===i||v>=b.min[j]-1e-6&&v<=b.max[j]+1e-6)){nearest=t;axis=i;side=d[i]>0?1:-1;}
  }
  if(axis<0)return null;
  const position=add(origin,mul(d,nearest)),normal=[0,0,0];normal[axis]=-side;
  return{point:position,normal,axis,side,distance:nearest,plane:['x','y','z'][axis],face:axis===1?(side>0?'ceiling':'floor'):axis===0?(side>0?'east':'west'):(side>0?'south':'north')};
}
function targetHit(hit,target){
  if(!hit||hit.plane!==target.plane)return false;
  const a=target.plane==='x'?0:target.plane==='y'?1:2;
  const horizontal=a===0?2:0,vertical=a===1?2:1;
  return Math.abs(hit.point[a]-target.position[a])<.045&&
    Math.abs(hit.point[horizontal]-target.position[horizontal])<=target.halfSize[0]&&
    Math.abs(hit.point[vertical]-target.position[vertical])<=target.halfSize[1];
}
function allMarkersFound(c,ids){return c.markers.every(m=>ids.includes(m.id));}
function sampleAtPixel(config,input){
  const c=demoConfig(config),p=input||{},l=viewportLayout(c,p.viewport);
  const sample=reflectSphereSample((p.x-l.cx)/l.radius,(l.cy-p.y)/l.radius,p.yaw);
  if(!sample)return null;
  const origin=add(c.center,mul(sample.normal,c.radius));
  return{...sample,origin,hit:castEnvironmentRay(origin,sample.direction,c)};
}
function projectTarget(c,target,yaw,l){
  const view=rotateY([0,0,1],yaw);let normal=norm(add(norm(sub(target.position,c.center)),view));
  if(Math.hypot(...normal)<EPS)return null;
  // Finite-radius correction: the ray starts on the actual .24-unit sphere,
  // rather than at its center. Iteration converges for these wall-mounted signs.
  for(let i=0;i<18;i++){
    const origin=add(c.center,mul(normal,c.radius)),direction=norm(sub(target.position,origin));
    normal=norm(add(direction,view));
    if(Math.hypot(...normal)<EPS)return null;
  }
  const local=rotateY(normal,-yaw),x=l.cx+local[0]*l.radius,y=l.cy-local[1]*l.radius;
  const sample=sampleAtPixel(c,{x,y,yaw,viewport:{width:l.width,height:l.height}});
  return{nx:local[0],ny:local[1],nz:local[2],x,y,left:x/l.width*100,top:y/l.height*100,
    visible:local[2]>=finite(c.viewport&&c.viewport.grazingNormalThreshold,.20)&&!!sample&&targetHit(sample.hit,target),
    reflectedHit:sample&&sample.hit};
}
function screenTargets(config,yaw,viewport,foundIds){
  const c=demoConfig(config),l=viewportLayout(c,viewport),ids=Array.isArray(foundIds)?foundIds:[],ready=allMarkersFound(c,ids),angle=finite(yaw,0);
  return c.markers.concat(c.compartment?[c.compartment]:[]).map(target=>{
    const projection=projectTarget(c,target,angle,l),locked=target===c.compartment&&!ready;
    return{id:target.id,label:target.label,...(projection||{visible:false,left:0,top:0}),locked,
      visible:!!projection&&projection.visible&&!locked,found:ids.includes(target.id)};
  });
}
function interact(config,input){
  const c=demoConfig(config),p=input||{},known=c.markers.concat(c.compartment?[c.compartment]:[]).map(t=>t.id),ids=[...new Set((Array.isArray(p.foundIds)?p.foundIds:[]).filter(id=>known.includes(id)))],sample=sampleAtPixel(c,p);
  if(!sample)return{ok:false,reason:'outside-sphere',message:'请点镜球内的方位签。',foundIds:ids};
  if(sample.localNormal[2]<finite(c.viewport&&c.viewport.grazingNormalThreshold,.20))return{ok:false,reason:'grazing-angle',message:'这枚缩像太靠近球缘，拖动镜球让它转到清晰的位置。',foundIds:ids,sample};
  const marker=c.markers.find(target=>targetHit(sample.hit,target));
  if(marker){const alreadyFound=ids.includes(marker.id);if(!alreadyFound)ids.push(marker.id);return{ok:true,id:marker.id,alreadyFound,foundIds:ids,ready:allMarkersFound(c,ids),completed:false,message:marker.label+'：你点中的位置来自厅堂墙面的真实反射射线。',sample};}
  if(c.compartment&&targetHit(sample.hit,c.compartment)){
    if(!allMarkersFound(c,ids))return{ok:false,reason:'markers-required',message:'先在球面找到东、南、西三枚方位签。',foundIds:ids,sample};
    if(!ids.includes(c.compartment.id))ids.push(c.compartment.id);
    return{ok:true,id:c.compartment.id,foundIds:ids,ready:true,completed:true,message:'北墙演示暗格已找到。球面缩像把四周方向连成了一次观察。',sample};
  }
  return{ok:false,reason:'no-target',message:'这里映出厅堂表面。拖动改变方位，再点彩色方位签。',foundIds:ids,sample};
}

const VERTEX='attribute vec2 aPosition; varying vec2 vUv; void main(){vUv=aPosition*.5+.5;gl_Position=vec4(aPosition,0.,1.);}';
const FRAGMENT=`
precision mediump float;
varying vec2 vUv;
uniform vec4 uViewportData;uniform vec4 uLens;uniform vec4 uSphere;uniform vec3 uHallMin;uniform vec3 uHallMax;
uniform vec4 uTargetPosition[4];uniform vec4 uTargetShape[4];
vec3 targetColor(int i){if(i==0)return __TARGET0__;if(i==1)return __TARGET1__;if(i==2)return __TARGET2__;return __TARGET3__;}
vec3 turn(vec3 p){float c=cos(uLens.w),s=sin(uLens.w);return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);}
void main(){
 vec2 pixel=vec2(vUv.x*uViewportData.x,(1.-vUv.y)*uViewportData.y);
 vec2 q=vec2((pixel.x-uLens.x)/uLens.z,(uLens.y-pixel.y)/uLens.z);float rr=dot(q,q);
 if(rr>1.025){gl_FragColor=vec4(.018,.025,.035,.94);return;}
 float nz=sqrt(max(0.,1.-min(rr,1.)));vec3 n=vec3(q,nz);vec3 direction=turn(reflect(vec3(0.,0.,-1.),n));
 vec3 origin=uSphere.xyz+turn(n)*uSphere.w;
 vec3 safeDirection=sign(direction+vec3(.000001))*max(abs(direction),vec3(.00001));
 vec3 tA=(uHallMin-origin)/safeDirection,tB=(uHallMax-origin)/safeDirection;
 vec3 tFar=max(tA,tB);float t=min(tFar.x,min(tFar.y,tFar.z));vec3 hit=origin+direction*t;
 bool floorFace=tFar.y<=tFar.x&&tFar.y<=tFar.z;
 vec3 color=floorFace?(direction.y>0.?__CEILING__:__FLOOR__):__WALL__;
 float panel=step(.87,fract((hit.x+hit.z)*1.45));float seam=step(.94,fract(hit.y*3.0));
 color*=floorFace?(.82+.18*step(.06,fract(hit.x*1.3))*step(.06,fract(hit.z*1.3))):(.86+.14*(1.-panel*.55-seam*.25));
 float trim=1.-step(.055,abs(hit.y-1.05));color=mix(color,__TRIM__,trim*.8);
 for(int i=0;i<4;i++){
  vec4 p=uTargetPosition[i],s=uTargetShape[i];float axis=s.y;
  float planeDistance=axis<.5?abs(hit.x-p.x):axis<1.5?abs(hit.y-p.y):abs(hit.z-p.z);
  float hx=axis<.5?hit.z-p.z:hit.x-p.x;float hy=axis>0.5&&axis<1.5?hit.z-p.z:hit.y-p.y;
  float inSign=(1.-step(p.w,abs(hx)))*(1.-step(s.x,abs(hy)))*(1.-step(.055,planeDistance))*s.z*step(uViewportData.w,nz);
  float edge=max(abs(hx)/max(p.w,.001),abs(hy)/max(s.x,.001));
  vec3 signColor=targetColor(i)*(.60+.40*step(.72,edge));
  float cross=(1.-step(.026,abs(hx)))+(1.-step(.026,abs(hy)));
  signColor+=vec3(.16)*min(cross,1.);
  signColor*=s.w>.5?.78:(.93+.07*sin(uViewportData.z*1.7+float(i)));
  color=mix(color,signColor,inSign);
 }
 float rim=pow(1.-nz,3.);color=mix(color,vec3(.34,.48,.59),rim*.42);
 float shine=pow(max(dot(normalize(vec3(-.35,.58,1.)),n),0.),38.);color+=vec3(.6,.69,.76)*shine*.36;
 float outline=smoothstep(.985,1.01,rr);color=mix(color,vec3(.50,.59,.61),outline*.85);
 gl_FragColor=vec4(color,1.);
}`;
function fragmentSource(c){
  const literal=color=>'vec3('+color.map(v=>finite(v,0).toFixed(6)).join(',')+')';
  let source=FRAGMENT;['Wall','Floor','Ceiling','Trim'].forEach(name=>source=source.replace('__'+name.toUpperCase()+'__',literal(c.colors[name.toLowerCase()])));
  c.markers.concat(c.compartment?[c.compartment]:[]).forEach((target,i)=>source=source.replace('__TARGET'+i+'__',literal(target.color)));
  return source;
}
function shader(gl,type,source){const s=gl.createShader(type);try{gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error('球面观察着色器编译失败：'+gl.getShaderInfoLog(s));return s;}catch(error){if(s)gl.deleteShader(s);throw error;}}
function createSphereObservation(gl,config){
  const c=demoConfig(config);let program=null,buffer=null,vertex=null,fragment=null,position=-1,destroyed=false,yaw=0,foundIds=[],completed=false;
  const uniforms={};
  try{vertex=shader(gl,gl.VERTEX_SHADER,VERTEX);fragment=shader(gl,gl.FRAGMENT_SHADER,fragmentSource(c));program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    const maxAttributes=gl.getParameter(gl.MAX_VERTEX_ATTRIBS);position=gl.getAttribLocation(program,'aPosition');
    if(!Number.isInteger(position)||position<0||Number.isFinite(maxAttributes)&&position>=maxAttributes)throw new Error('球面观察缺少可用顶点属性。');
    ['ViewportData','Lens','Sphere','HallMin','HallMax','TargetPosition[0]','TargetShape[0]'].forEach(name=>uniforms[name]=gl.getUniformLocation(program,'u'+name));
    buffer=gl.createBuffer();const previousBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);try{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);}finally{gl.bindBuffer(gl.ARRAY_BUFFER,previousBuffer);}
  }catch(error){if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);if(vertex)gl.deleteShader(vertex);if(fragment)gl.deleteShader(fragment);throw error;}
  gl.deleteShader(vertex);gl.deleteShader(fragment);
  let lastViewport={width:844,height:390};
  function release(){if(destroyed)return;destroyed=true;gl.deleteBuffer(buffer);gl.deleteProgram(program);}
  function render(frame,time,viewport){
    if(destroyed)return{triangles:0,drawCalls:0};const f=frame||{};if(Number.isFinite(f.yaw))yaw=f.yaw;
    const v=viewport||f.viewport||{width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};lastViewport={width:v.width,height:v.height};
    const l=viewportLayout(c,lastViewport),targetList=c.markers.concat(c.compartment?[c.compartment]:[]),ready=allMarkersFound(c,foundIds);
    const previous={program:gl.getParameter(gl.CURRENT_PROGRAM),buffer:gl.getParameter(gl.ARRAY_BUFFER_BINDING),viewport:gl.getParameter(gl.VIEWPORT),depth:gl.isEnabled(gl.DEPTH_TEST),depthMask:gl.getParameter(gl.DEPTH_WRITEMASK),blend:gl.isEnabled(gl.BLEND),cull:gl.isEnabled(gl.CULL_FACE)};
    const attribute=gl.getVertexAttrib?{enabled:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_ENABLED),buffer:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),size:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_SIZE),type:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_TYPE),normalized:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),stride:gl.getVertexAttrib(position,gl.VERTEX_ATTRIB_ARRAY_STRIDE),offset:gl.getVertexAttribOffset(position,gl.VERTEX_ATTRIB_ARRAY_POINTER)}:null;
    // Interaction/lens uniforms stay in CSS pixels; rasterization must cover the
    // full physical buffer (e.g. 1055x488 for an 844x390 phone at DPR 1.25).
    const physicalWidth=Math.max(1,finite(gl.drawingBufferWidth,previous.viewport[2])),physicalHeight=Math.max(1,finite(gl.drawingBufferHeight,previous.viewport[3]));
    let failed=false;
    try{
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.viewport(0,0,physicalWidth,physicalHeight);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    gl.uniform4f(uniforms.ViewportData,l.width,l.height,finite(time,0),finite(c.viewport&&c.viewport.grazingNormalThreshold,.20));gl.uniform4f(uniforms.Lens,l.cx,l.cy,l.radius,yaw);
    gl.uniform4f(uniforms.Sphere,...c.center,c.radius);gl.uniform3fv(uniforms.HallMin,c.hall.min);gl.uniform3fv(uniforms.HallMax,c.hall.max);
    const positions=[],shapes=[];for(let i=0;i<4;i++){const t=targetList[i];positions.push(...t.position,t.halfSize[0]);shapes.push(t.halfSize[1],t.plane==='x'?0:t.plane==='y'?1:2,t===c.compartment&&!ready?0:1,foundIds.includes(t.id)?1:0);}
    gl.uniform4fv(uniforms['TargetPosition[0]'],positions);gl.uniform4fv(uniforms['TargetShape[0]'],shapes);gl.drawArrays(gl.TRIANGLES,0,6);
    return{triangles:2,drawCalls:1};
    }catch(error){failed=true;throw error;}finally{
    if(attribute&&attribute.buffer){gl.bindBuffer(gl.ARRAY_BUFFER,attribute.buffer);gl.vertexAttribPointer(position,attribute.size,attribute.type,attribute.normalized,attribute.stride,attribute.offset);}
    if(attribute&&!attribute.enabled)gl.disableVertexAttribArray(position);
    gl.bindBuffer(gl.ARRAY_BUFFER,previous.buffer);gl.useProgram(previous.program);gl.viewport(...previous.viewport);gl.depthMask(previous.depthMask);
    (previous.depth?gl.enable:gl.disable).call(gl,gl.DEPTH_TEST);(previous.blend?gl.enable:gl.disable).call(gl,gl.BLEND);(previous.cull?gl.enable:gl.disable).call(gl,gl.CULL_FACE);
    if(failed)release();
    }
  }
  return{render,
    setYaw(value){if(Number.isFinite(value))yaw=value;return yaw;},
    screenTargets(angle,viewport){return screenTargets(c,finite(angle,yaw),viewport||lastViewport,foundIds);},
    interact(input){const result=interact(c,{...(input||{}),yaw:finite(input&&input.yaw,yaw),viewport:input&&input.viewport||lastViewport,foundIds});foundIds=result.foundIds;if(result.completed)completed=true;return result;},
    getState(){return{yaw,foundIds:foundIds.slice(),ready:allMarkersFound(c,foundIds),completed,note:c.note,instruction:c.instruction};},
    reset(){yaw=0;foundIds=[];completed=false;},
    destroy:release
  };
}

module.exports={reflectSphereSample,projectDirection,castEnvironmentRay,targetHit,sampleAtPixel,screenTargets,interact,viewportLayout,createSphereObservation};
