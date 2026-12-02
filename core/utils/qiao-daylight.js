'use strict';
// A cached sun projection. Only entering a new area renders the shadow map;
// camera motion and leaf animation do not add a second world pass each frame.
const SUN_DIRECTION=[.433013,.707107,.559017];
function multiply(a,b){
 const out=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
 return out;
}
function sunMatrix(x,z,extent){
 const eye=[x+SUN_DIRECTION[0]*110,4+SUN_DIRECTION[1]*110,z+SUN_DIRECTION[2]*110];
 const target=[x,4,z],normal=a=>{const length=Math.hypot(...a)||1;return a.map(v=>v/length);};
 const backward=normal(eye.map((v,i)=>v-target[i]));
 const right=normal([backward[2],0,-backward[0]]);
 const up=[backward[1]*right[2]-backward[2]*right[1],backward[2]*right[0]-backward[0]*right[2],backward[0]*right[1]-backward[1]*right[0]];
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const view=new Float32Array([right[0],up[0],backward[0],0,right[1],up[1],backward[1],0,right[2],up[2],backward[2],0,-dot(right,eye),-dot(up,eye),-dot(backward,eye),1]);
 const near=.1,far=240,ortho=new Float32Array([2/extent,0,0,0,0,2/extent,0,0,0,0,-2/(far-near),0,0,0,-(far+near)/(far-near),1]);
 return multiply(ortho,view);
}
const vertexSource=`
attribute vec3 aPosition;
attribute float aMaterial;
uniform mat4 uSunVP;
varying mediump float vMaterial;
void main(){vMaterial=aMaterial;gl_Position=uSunVP*vec4(aPosition,1.0);}`;
const fragmentSource=`
precision highp float;
varying mediump float vMaterial;
void main(){
 if(vMaterial>.5&&vMaterial<1.5)discard;
 // Two-byte depth packing avoids huge float constants on WebGL1 mediump.
 float depth=min(gl_FragCoord.z,.99999),scaled=depth*255.0;
 gl_FragColor=vec4(0.0,0.0,fract(scaled),floor(scaled)/255.0);
}`;
module.exports={SUN_DIRECTION,sunMatrix,vertexSource,fragmentSource};
