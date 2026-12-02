'use strict';
const DEFAULT_CONFIG=require('./qiao-visual-config');
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));

function resolveVisualState(options,config){
 options=options||{};config=config||DEFAULT_CONFIG;
 const enabled=options.enabled===undefined?config.enabled!==false:!!options.enabled;
 const preset=Object.prototype.hasOwnProperty.call(config.presets,options.preset)?options.preset:config.defaultPreset;
 const quality=['smooth','balanced','high'].includes(options.quality)?options.quality:'balanced';
 const info=options.deviceInfo||{},perf=config.performance||{},platform=String(info.platform||info.system||'').toLowerCase();
 const desktop=perf.desktopFullEffects!==false&&/devtools|windows|mac|linux/.test(platform);
 const benchmark=Number(info.benchmarkLevel),memory=Number(info.memorySize);
 const hasBenchmark=info.benchmarkLevel!=null&&info.benchmarkLevel!==''&&Number.isFinite(benchmark)&&benchmark>=0;
 const hasMemory=info.memorySize!==undefined&&Number.isFinite(memory)&&memory>0;
 const reasons=[];
 let deviceLow=false,hardwareLow=false;
 if(!desktop){
  if(hasBenchmark&&benchmark<=perf.benchmarkCeiling){deviceLow=true;reasons.push('设备性能分级偏低');}
  if(hasMemory&&memory<=perf.memoryCeilingMB){deviceLow=true;reasons.push('设备内存预算偏低');}
  hardwareLow=deviceLow;
  if(!hasBenchmark&&!hasMemory&&perf.unknownDeviceLowEffects!==false){deviceLow=true;reasons.push('设备分级未知，保守关闭雾');}
 }
 if(quality==='smooth')reasons.push('流畅画质');
 if(options.adaptiveLow)reasons.push('持续慢帧自动减效');
 if(options.lowEffects)reasons.push('手动低特效');
 const lowEffects=quality==='smooth'||deviceLow||!!options.adaptiveLow||!!options.lowEffects;
 const budget=config.budget||{},night=preset==='night';
 let pointLightLimit=quality==='high'?budget.maxPointLights:quality==='smooth'?budget.smoothPointLights:budget.balancedPointLights;
 // Unknown/low-end devices retain at most two cheap local lights; fog is off.
 if(lowEffects)pointLightLimit=Math.min(finite(budget.lowPointLights,budget.balancedPointLights),finite(pointLightLimit,0));
 pointLightLimit=enabled&&night&&options.cinematic!==false?limit(Math.floor(finite(pointLightLimit,0)),0,Math.min(4,finite(budget.maxPointLights,4))):0;
 return{enabled,preset,lowEffects,pointLightLimit,
  groundFogEnabled:enabled&&night&&!lowEffects&&config.groundFog.enabled!==false,
  sceneFogEnabled:enabled&&!lowEffects&&options.cinematic!==false&&config.presets[preset].sceneFog.maxMix>0,
  deviceLow,hardwareLow,reason:reasons.join('；')||'标准特效'};
}

function makeVisualLights(world,config){
 const rooms=new Map((world.rooms||[]).map(room=>[room.id,room])),defaults=config.lighting,lights=[];
 for(const lamp of config.lanterns||[]){
  let p,bounds=lamp.bounds;
  if(lamp.position&&lamp.position.length===3&&lamp.position.every(Number.isFinite))p=lamp.position.slice();
  else{
   const room=rooms.get(lamp.roomId);if(!room||!room.door)continue;
   const door=room.door,inside=room.visitPoint||{x:(room.bounds.minX+room.bounds.maxX)/2,z:(room.bounds.minZ+room.bounds.maxZ)/2};
   const length=Math.hypot(inside.x-door.x,inside.z-door.z)||1,dx=(inside.x-door.x)/length,dz=(inside.z-door.z)/length,offset=lamp.offset||{};
   p=[door.x+dx*finite(offset.inward,0)-dz*finite(offset.side,0),finite(room.floorY,.05)+finite(offset.height,2),door.z+dz*finite(offset.inward,0)+dx*finite(offset.side,0)];
   const b=room.bounds,pad=finite(defaults.roomBoundsPadding,0);
   bounds={minX:b.minX-pad,maxX:b.maxX+pad,minZ:b.minZ-pad,maxZ:b.maxZ+pad};
  }
  lights.push({id:lamp.id,x:p[0],y:p[1],z:p[2],radius:finite(lamp.radius,defaults.radius),energy:finite(lamp.energy,defaults.energy),color:(lamp.color||defaults.color).slice(),bounds:bounds?{...bounds}:{minX:p[0]-defaults.radius,maxX:p[0]+defaults.radius,minZ:p[2]-defaults.radius,maxZ:p[2]+defaults.radius}});
 }
 return lights;
}

const VERTEX=`
attribute vec3 aCenter;
attribute vec4 aCard;
attribute vec4 aColor;
attribute vec2 aParams;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uFade;
varying vec2 vUV;
varying vec4 vColor;
varying vec2 vParams;
void main(){
 vec3 position=aCenter;
 if(aParams.x<.5)position+=uRight*aCard.x*aCard.z+uUp*aCard.y*aCard.w;
 else position+=vec3(aCard.x*aCard.z,0.0,aCard.y*aCard.w);
 float fade=1.0-smoothstep(uFade.x,max(uFade.y,uFade.x+.001),length(uEye-position));
 vUV=aCard.xy;vColor=vec4(aColor.rgb,aColor.a*fade);vParams=aParams;
 gl_Position=uViewProjection*vec4(position,1.0);
}`;
const FRAGMENT=`
precision mediump float;
uniform float uTime;
uniform float uNightFade;
uniform vec3 uCoreColor;
uniform vec4 uFlow;
varying vec2 vUV;
varying vec4 vColor;
varying vec2 vParams;
void main(){
 float radius2=dot(vUV,vUV);
 if(radius2>=1.0)discard;
 vec3 color=vColor.rgb;float alpha;
 if(vParams.x<.5){
  float halo=exp(-4.5*radius2)*(1.0-smoothstep(uFlow.w,1.0,radius2));
  float core=(1.0-smoothstep(0.0,.045,radius2))*uFlow.z;
  color=mix(color,uCoreColor,core);alpha=halo*vColor.a;
 }else{
  float wave=.80+uFlow.y*sin(vUV.x*4.0+vUV.y*3.0+uTime*uFlow.x+vParams.y);
  alpha=(1.0-smoothstep(.10,1.0,radius2))*vColor.a*wave;
 }
 gl_FragColor=vec4(color,alpha*uNightFade);
}`;

// A private VAO prevents attribute-pointer state leaking into the main mesh or
// imported avatar. Older hosts without it retain moon/window/point lighting and
// safely omit these optional translucent cards.
function createAtmosphereFX(gl,world,config,interiorLights){
 config=config||DEFAULT_CONFIG;
 const lights=makeVisualLights(world,config).concat(interiorLights||[]),empty={drawCalls:0,triangles:0,glows:0,fogCards:0};
 let destroyed=false,program=null,buffer=null,vao=null,extension=null;
 const shaders=[],release=()=>{if(vao&&extension)extension.deleteVertexArrayOES(vao);if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);for(const shader of shaders)gl.deleteShader(shader);vao=buffer=program=null;shaders.length=0;};
 const noop=reason=>({supported:false,reason,lights,render(){return{...empty};},destroy(){if(!destroyed){destroyed=true;release();}}});
 let attributes=[],uniforms={},glowCount=0,fogCount=0;
 const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]],data=[];
 function card(center,size,color,alpha,kind,phase){for(const corner of corners)data.push(...center,corner[0],corner[1],size[0],size[1],...color,alpha,kind,phase);}
 for(const light of lights.slice(0,Math.max(0,config.budget.maxGlows))){card([light.x,light.y,light.z],config.glow.halfSize,light.color,config.glow.opacity,0,glowCount);glowCount++;}
 for(const fog of (config.groundFog.cards||[]).slice(0,Math.max(0,config.budget.maxFogCards))){if(!fog.position||!fog.halfSize)continue;card(fog.position,fog.halfSize,config.groundFog.color,config.groundFog.opacity,1,fogCount*1.71);fogCount++;}
 let previousBuffer=null,previousVAO=null;
 try{
  extension=gl.getExtension&&gl.getExtension('OES_vertex_array_object');if(!extension||!extension.createVertexArrayOES)return noop('Optional atmosphere cards require vertex array isolation');
  previousBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);previousVAO=gl.getParameter(extension.VERTEX_ARRAY_BINDING_OES);
  program=gl.createProgram();if(!program)throw Error('Atmosphere program unavailable');
  for(const [type,source]of[[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,FRAGMENT]]){const shader=gl.createShader(type);if(!shader)throw Error('Atmosphere shader unavailable');shaders.push(shader);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'Atmosphere shader compile');gl.attachShader(program,shader);}
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Atmosphere shader link');
  attributes=['aCenter','aCard','aColor','aParams'].map(name=>gl.getAttribLocation(program,name));if(attributes.some(a=>a<0))throw Error('Atmosphere attributes unavailable');
  for(const name of ['uViewProjection','uEye','uRight','uUp','uFade','uTime','uCoreColor','uFlow','uNightFade'])uniforms[name]=gl.getUniformLocation(program,name);
  buffer=gl.createBuffer();vao=extension.createVertexArrayOES();if(!buffer||!vao)throw Error('Atmosphere buffer unavailable');
  extension.bindVertexArrayOES(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  const sizes=[3,4,4,2],offsets=[0,3,7,11];for(let i=0;i<attributes.length;i++){gl.enableVertexAttribArray(attributes[i]);gl.vertexAttribPointer(attributes[i],sizes[i],gl.FLOAT,false,52,offsets[i]*4);}
  extension.bindVertexArrayOES(previousVAO);gl.bindBuffer(gl.ARRAY_BUFFER,previousBuffer);
  for(const shader of shaders)gl.deleteShader(shader);shaders.length=0;
 }catch(error){if(extension)extension.bindVertexArrayOES(previousVAO);if(gl.bindBuffer)gl.bindBuffer(gl.ARRAY_BUFFER,previousBuffer);release();return noop(String(error.message||error));}

 return{supported:true,lights,
  render(frame,timeSeconds,state){
   if(destroyed||!state||!state.enabled||state.preset!=='night'||!frame||!frame.viewProjection)return{...empty};
   const drawGlow=config.glow.enabled!==false&&glowCount>0,drawFog=state.groundFogEnabled&&fogCount>0;if(!drawGlow&&!drawFog)return{...empty};
   const old={program:gl.getParameter(gl.CURRENT_PROGRAM),buffer:gl.getParameter(gl.ARRAY_BUFFER_BINDING),vao:gl.getParameter(extension.VERTEX_ARRAY_BINDING_OES),blend:gl.isEnabled(gl.BLEND),depth:gl.isEnabled(gl.DEPTH_TEST),cull:gl.isEnabled(gl.CULL_FACE),depthWrite:gl.getParameter(gl.DEPTH_WRITEMASK),depthFunc:gl.getParameter(gl.DEPTH_FUNC),srcRGB:gl.getParameter(gl.BLEND_SRC_RGB),dstRGB:gl.getParameter(gl.BLEND_DST_RGB),srcAlpha:gl.getParameter(gl.BLEND_SRC_ALPHA),dstAlpha:gl.getParameter(gl.BLEND_DST_ALPHA),equationRGB:gl.getParameter(gl.BLEND_EQUATION_RGB),equationAlpha:gl.getParameter(gl.BLEND_EQUATION_ALPHA)};
   const eye=frame.eye||[0,0,0],forward=frame.forward||[0,0,-1],length=Math.hypot(forward[0],forward[2])||1,right=[-forward[2]/length,0,forward[0]/length],up=[right[1]*forward[2]-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]-right[1]*forward[0]];
   const stats={...empty};
   try{
    gl.useProgram(program);extension.bindVertexArrayOES(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendEquationSeparate(gl.FUNC_ADD,gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(uniforms.uViewProjection,false,frame.viewProjection);gl.uniform3fv(uniforms.uEye,eye);gl.uniform3fv(uniforms.uRight,right);gl.uniform3fv(uniforms.uUp,up);gl.uniform1f(uniforms.uTime,finite(timeSeconds,0)%4096);gl.uniform1f(uniforms.uNightFade,finite(state.nightAmount,1));gl.uniform3fv(uniforms.uCoreColor,config.glow.coreColor);gl.uniform4fv(uniforms.uFlow,[config.groundFog.flowSpeed,config.groundFog.flowAmount,config.glow.coreStrength,config.glow.edgeSoftness]);
    if(drawGlow){
     gl.uniform2fv(uniforms.uFade,[config.glow.fadeNear,config.glow.fadeFar]);
     let start=0;
     for(let i=0;i<=glowCount;i++){
      if(i<glowCount&&!lights[i].off)continue;
      if(i>start){gl.drawArrays(gl.TRIANGLES,start*6,(i-start)*6);stats.drawCalls++;stats.glows+=i-start;stats.triangles+=(i-start)*2;}
      start=i+1;
     }
    }
    if(drawFog){gl.uniform2fv(uniforms.uFade,[config.groundFog.fadeNear,config.groundFog.fadeFar]);gl.drawArrays(gl.TRIANGLES,glowCount*6,fogCount*6);stats.drawCalls++;stats.fogCards=fogCount;stats.triangles+=fogCount*2;}
   }finally{
    extension.bindVertexArrayOES(old.vao);gl.bindBuffer(gl.ARRAY_BUFFER,old.buffer);gl.useProgram(old.program);gl.depthMask(old.depthWrite);gl.depthFunc(old.depthFunc);gl.blendFuncSeparate(old.srcRGB,old.dstRGB,old.srcAlpha,old.dstAlpha);gl.blendEquationSeparate(old.equationRGB,old.equationAlpha);
    for(const [cap,enabled]of[[gl.BLEND,old.blend],[gl.DEPTH_TEST,old.depth],[gl.CULL_FACE,old.cull]])if(enabled)gl.enable(cap);else gl.disable(cap);
   }
   return stats;
  },
  destroy(){if(destroyed)return;destroyed=true;release();}
 };
}
module.exports={resolveVisualState,createAtmosphereFX,makeVisualLights};
