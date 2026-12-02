'use strict';
// Lightweight, labelled reconstruction geometry on the SAME world coordinates.
// One dynamic buffer upload per changed condition; one draw call per frame.
function geometry(site,choice){
 const out=[],gold=[1,.78,.36],red=[1,.30,.22],blue=[.35,.88,1];let arc=0;
 function line(a,b,color){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz);let side=[-dz,0,dx],n=Math.hypot(...side);if(n<.001){side=[1,0,0];n=1;}side=side.map(v=>v/n*.045);const corners=[a.map((v,i)=>v+side[i]),a.map((v,i)=>v-side[i]),b.map((v,i)=>v-side[i]),b.map((v,i)=>v+side[i])];for(const i of[0,1,2,0,2,3])out.push(...corners[i],...color,arc+(i>1?length:0));arc+=length;}
 function path(points,color){for(let i=1;i<points.length;i++)line(points[i-1],points[i],color);}
 function box(x,y,z,w,h,d,color){const ps=[];for(const dy of[0,h])for(const dz of[-d/2,d/2])for(const dx of[-w/2,w/2])ps.push([x+dx,y+dy,z+dz]);for(const [a,b]of[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]])line(ps[a],ps[b],color);}
 if(!site||!choice)return new Float32Array();const p=site.groundAnchor;
 if(site.kind==='sight'){if(choice==='outside'){path([[35,1.55,11.2],[32.3,1.55,11.2]],gold);box(32.3,1.15,11.2,.15,.8,.8,red);}else path([[33,1.55,15.2],[29.5,1.55,15.2],[27,1.55,11.2]],blue);}
 if(site.kind==='steps'){box(18.85,.07,-1.85,2.4,.02,2.4,blue);box(18.85,choice==='high'?.65:.07,-1.85,.65,.55,.55,gold);path([[18,.08,-1.0],[18,.65,-1.0]],gold);}
 if(site.kind==='roof'){if(choice==='low')path([[-5,3.1,7],[-5,3.1,3.9],[-3.5,3.1,3.9]],blue);else{path([[-3.5,3.1,3.9],[0,3.1,3.9]],gold);path([[0,3.1,3.9],[0,5.6,3.9]],red);box(0,5.6,3.9,.5,.1,.5,red);}}
 if(site.kind==='water'){if(choice==='eave')path([[-26.08,3.68,7.03],[-24.32,3.36,7.03],[-22.45,3.02,7.03],[-22.45,.1,7.03],[-20.8,.08,7.03]],blue);else{path([[-27.6,3.7,7.03],[-28.4,.1,7.03]],red);}}
 if(site.kind==='width'){box(p.x,.08,p.z,choice==='crate'?2.6:.6,choice==='crate'?1.1:.65,.75,choice==='crate'?gold:blue);path([[-.93,.12,14.3],[-.93,1.7,14.3]],red);path([[.93,.12,14.3],[.93,1.7,14.3]],red);}
 if(site.kind==='box'){box(p.x,.12,p.z-1,1.5,.95,.9,gold);box(p.x,choice==='lid'?1.1:.23,p.z-1,1.3,.1,.72,blue);if(choice==='base')box(p.x,.34,p.z-1,.65,.08,.45,gold);}
 return new Float32Array(out);
}
function createCaseFX(gl){let program,buffer,shaders=[],destroyed=false,count=0;const vs='attribute vec3 p;attribute vec3 c;attribute float a;uniform mat4 m;varying vec3 color;varying float arc;void main(){color=c;arc=a;gl_Position=m*vec4(p,1.0);}',fs='precision mediump float;varying vec3 color;varying float arc;uniform float t;void main(){float pulse=pow(max(0.0,1.0-abs(fract(arc*.22-t*.45)-.5)*2.0),8.0);gl_FragColor=vec4(mix(color*.65,vec3(1.0),pulse*.7),1.0);}';
 const release=()=>{if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);shaders.forEach(s=>gl.deleteShader(s));buffer=program=null;shaders=[];};
 try{program=gl.createProgram();for(const [kind,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(kind);shaders.push(s);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('CASE_SHADER');gl.attachShader(program,s);}gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('CASE_LINK');buffer=gl.createBuffer();if(!buffer)throw Error('CASE_BUFFER');}catch(e){release();throw e;}
 const attr=['p','c','a'].map(n=>gl.getAttribLocation(program,n)),m=gl.getUniformLocation(program,'m'),t=gl.getUniformLocation(program,'t');
 return {set(site,choice){if(destroyed)return;const v=geometry(site,choice);count=v.length/7;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);},clear(){count=0;},render(frame,time){if(destroyed||!count)return {triangles:0,drawCalls:0};const depth=gl.isEnabled(gl.DEPTH_TEST),cull=gl.isEnabled(gl.CULL_FACE),write=gl.getParameter(gl.DEPTH_WRITEMASK);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.depthMask(false);gl.useProgram(program);gl.uniformMatrix4fv(m,false,frame.viewProjection);gl.uniform1f(t,time%80);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);attr.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===2?1:3,gl.FLOAT,false,28,i*12);});gl.drawArrays(gl.TRIANGLES,0,count);attr.forEach(a=>gl.disableVertexAttribArray(a));gl.depthMask(write);if(depth)gl.enable(gl.DEPTH_TEST);if(cull)gl.enable(gl.CULL_FACE);return {triangles:count/3,drawCalls:1};},destroy(){if(destroyed)return;destroyed=true;release();}};
}
module.exports={geometry,createCaseFX};
