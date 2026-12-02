'use strict';

// A single WebGL1 batch of translucent floor markers. Animation lives entirely
// on the GPU: stable targets do not rebuild geometry or upload a buffer.
const SEGMENTS=28,VERTICES_PER_RING=SEGMENTS*6,FLOATS_PER_VERTEX=11;
const FLOATS_PER_RING=VERTICES_PER_RING*FLOATS_PER_VERTEX,TAU=Math.PI*2;
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const VERTEX=`
attribute vec3 aCenter;
attribute vec2 aRing;
attribute vec3 aColor;
attribute vec3 aParams;
uniform mat4 uViewProjection;
uniform float uTime;
varying vec2 vRing;
varying vec3 vColor;
varying float vOpacity;
void main(){
 float pulse=sin(uTime*1.8+aParams.y);
 float scale=aParams.x*(1.0+.035*pulse);
 vec3 position=aCenter+vec3(aRing.x*scale,.035,aRing.y*scale);
 gl_Position=uViewProjection*vec4(position,1.0);
 vRing=aRing;vColor=aColor;vOpacity=aParams.z*(.84+.16*pulse);
}`;
const FRAGMENT=`
precision mediump float;
varying vec2 vRing;
varying vec3 vColor;
varying float vOpacity;
void main(){
 float radial=length(vRing);
 float edge=smoothstep(.80,.865,radial)*(1.0-smoothstep(.945,1.0,radial));
 gl_FragColor=vec4(vColor,edge*vOpacity);
}`;
const noOp=()=>({supported:false,setTargets(){},render(){return 0;},destroy(){}});

function phaseFor(id){
 let hash=2166136261;const key=String(id);
 for(let i=0;i<key.length;i++){hash^=key.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return (hash>>>0)/4294967296*TAU;
}
function normalizeTargets(targets){
 const result=[];
 if(!Array.isArray(targets))return result;
 for(let i=0;i<targets.length;i++){
  const t=targets[i];
  if(!t||t.active===false||!Number.isFinite(t.x)||!Number.isFinite(t.z))continue;
  const kind=t.kind==='move'||t.kind==='hover'?t.kind:'clue';
  const fallback=kind==='clue'?[.95,.81,.54]:[1,1,1];
  const color=Array.isArray(t.color)&&t.color.length>=3&&t.color.slice(0,3).every(Number.isFinite)?
   t.color.slice(0,3).map(value=>clamp(value,0,1)):fallback;
  result.push({id:String(t.id===undefined?i:t.id),x:t.x,y:finite(t.y,0),z:t.z,
   radius:clamp(finite(t.radius,.7),.15,4),color,kind,
   opacity:kind==='clue'?.32:kind==='move'?.62:.58});
 }
 return result;
}
function equalTargets(a,b){
 if(a.length!==b.length)return false;
 for(let i=0;i<a.length;i++){
  const x=a[i],y=b[i];
  if(x.id!==y.id||x.x!==y.x||x.y!==y.y||x.z!==y.z||x.radius!==y.radius||x.kind!==y.kind||
   x.color[0]!==y.color[0]||x.color[1]!==y.color[1]||x.color[2]!==y.color[2])return false;
 }
 return true;
}
function writeGeometry(out,targets){
 let offset=0;
 const put=(t,angle,radial,phase)=>{
  out[offset++]=t.x;out[offset++]=t.y;out[offset++]=t.z;
  out[offset++]=Math.cos(angle)*radial;out[offset++]=Math.sin(angle)*radial;
  out[offset++]=t.color[0];out[offset++]=t.color[1];out[offset++]=t.color[2];
  out[offset++]=t.radius;out[offset++]=phase;out[offset++]=t.opacity;
 };
 for(let i=0;i<targets.length;i++){
  const t=targets[i],phase=phaseFor(t.id);
  for(let segment=0;segment<SEGMENTS;segment++){
   const a=segment*TAU/SEGMENTS,b=(segment+1)*TAU/SEGMENTS;
   // Counter-clockwise from above: still visible if the scene uses back-face
   // culling. An annulus avoids drawing large transparent screen-space disks.
   put(t,a,.80,phase);put(t,b,.80,phase);put(t,b,1,phase);
   put(t,a,.80,phase);put(t,b,1,phase);put(t,a,1,phase);
  }
 }
 return offset;
}

function createDioramaRings(gl){
 let program=null,buffer=null,vertex=null,fragment=null,destroyed=false,capacity=8;
 let attributes=[],matrixLocation=null,timeLocation=null,targets=[],count=0;
 let data=new Float32Array(capacity*FLOATS_PER_RING);
 const release=()=>{
  if(buffer){gl.deleteBuffer(buffer);buffer=null;}
  if(program){gl.deleteProgram(program);program=null;}
  if(vertex){gl.deleteShader(vertex);vertex=null;}
  if(fragment){gl.deleteShader(fragment);fragment=null;}
 };
 try{
  const compile=(kind,source)=>{
   const shader=gl.createShader(kind);
   if(!shader)throw new Error('Ring shader unavailable');
   if(kind===gl.VERTEX_SHADER)vertex=shader;else fragment=shader;
   gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('Ring shader compilation failed');
   return shader;
  };
  compile(gl.VERTEX_SHADER,VERTEX);compile(gl.FRAGMENT_SHADER,FRAGMENT);
  program=gl.createProgram();if(!program)throw new Error('Ring program unavailable');
  gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Ring shader linking failed');
  attributes=['aCenter','aRing','aColor','aParams'].map(name=>gl.getAttribLocation(program,name));
  if(attributes.some(location=>location<0))throw new Error('Ring attributes unavailable');
  matrixLocation=gl.getUniformLocation(program,'uViewProjection');timeLocation=gl.getUniformLocation(program,'uTime');
  if(matrixLocation===null||timeLocation===null)throw new Error('Ring uniforms unavailable');
  buffer=gl.createBuffer();if(!buffer)throw new Error('Ring buffer unavailable');
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  // Linked programs retain their shader executables; shader handles are no
  // longer needed and should not wait for scene disposal to be released.
  gl.deleteShader(vertex);vertex=null;gl.deleteShader(fragment);fragment=null;
 }catch(error){release();return noOp();}

 return {
  supported:true,
  setTargets(next){
   if(destroyed)return;
   const normalized=normalizeTargets(next);
   if(equalTargets(targets,normalized))return;
   targets=normalized;count=targets.length*VERTICES_PER_RING;
   if(!count)return;
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   if(targets.length>capacity){
    while(capacity<targets.length)capacity*=2;
    data=new Float32Array(capacity*FLOATS_PER_RING);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
   }
   const length=writeGeometry(data,targets);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,length));
  },
  render(viewProjection,time){
   if(destroyed||!count||!viewProjection||viewProjection.length!==16)return 0;
   gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   const stride=FLOATS_PER_VERTEX*4,sizes=[3,2,3,3],offsets=[0,3,5,8];
   for(let i=0;i<attributes.length;i++){
    gl.enableVertexAttribArray(attributes[i]);gl.vertexAttribPointer(attributes[i],sizes[i],gl.FLOAT,false,stride,offsets[i]*4);
   }
   gl.uniformMatrix4fv(matrixLocation,false,viewProjection);
   gl.uniform1f(timeLocation,finite(time,0)%4096);
   gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   try{gl.drawArrays(gl.TRIANGLES,0,count);}
   finally{
    gl.depthMask(true);gl.disable(gl.BLEND);
    for(let i=0;i<attributes.length;i++)gl.disableVertexAttribArray(attributes[i]);
   }
   return count/3;
  },
  destroy(){if(destroyed)return;destroyed=true;count=0;targets=[];data=null;release();}
 };
}

module.exports={createDioramaRings};
