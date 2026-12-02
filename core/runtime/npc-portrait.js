'use strict';

// Draw the speaking character straight from the scene buffer, including the
// selected vertex range for characters batched with the architecture overlays.
const vertex=`
attribute vec3 p,n,color;
attribute float joint;
uniform vec3 origin;
uniform vec4 pose,rig;
uniform vec2 fit;
varying mediump vec3 tint;
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 vec3 q=p-origin, normal=n;
 if(joint==-1.5 || joint==-.125){
  vec3 pivot=vec3(0.,rig.x,-.01);
  q-=pivot;q.yz=spin(pose.x)*q.yz;q.xz=spin(-pose.y)*q.xz;q+=pivot;
  normal.yz=spin(pose.x)*normal.yz;normal.xz=spin(-pose.y)*normal.xz;
 }else if((joint==-3. || joint==-.25) && q.x*rig.z>0.){
  vec3 pivot=vec3(rig.z*(joint==-3.?.17:.27),rig.y,0.);
  q-=pivot;q.yz=spin(pose.z)*q.yz;q+=pivot;
  normal.yz=spin(pose.z)*normal.yz;
 }
 q.xz=spin(-pose.w)*q.xz;normal.xz=spin(-pose.w)*normal.xz;
 float light=joint==-5.?1.18:.68+.37*max(dot(normal,normalize(vec3(.45,.65,-.78))),0.);
 tint=color*light;
 gl_Position=vec4(-q.x*fit.x,(q.y-rig.w)*fit.y,q.z*.55,1.);
}`;
const fragment='precision mediump float;varying mediump vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}';

function createNpcPortrait(gl){
 const program=gl.createProgram(),shaders=[];
 try{
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type);shaders.push(shader);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
  }
  for(const [index,name] of ['p','n','color','joint'].entries())gl.bindAttribLocation(program,index,name);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 }catch(e){gl.deleteProgram(program);throw e;}
 finally{for(const shader of shaders)gl.deleteShader(shader);}
 const u={};for(const name of ['origin','rig','pose','fit'])u[name]=gl.getUniformLocation(program,name);
 const ext=gl.getExtension('OES_vertex_array_object'),vao=ext&&ext.createVertexArrayOES();
 let last=null;
 function bindMesh(mesh){
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);}
 }
 // Called within the compositor's state guard. Only attributes 1..3 and the
 // scissor rectangle/array binding require extra restoration here.
 function draw(frame,canvas){
  const {mesh,pose,rect}=frame;
  const sx=canvas.width/frame.width,sy=canvas.height/frame.height;
  const x=Math.round(rect.x*sx),y=Math.round(canvas.height-(rect.y+rect.h)*sy);
  const w=Math.max(1,Math.round(rect.w*sx)),h=Math.max(1,Math.round(rect.h*sy));
  const box=gl.getParameter(gl.SCISSOR_BOX),array=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  const previous=vao&&gl.getParameter(ext.VERTEX_ARRAY_BINDING_OES);
  const saved=[];
  if(!vao)for(let i=1;i<4;i++)saved.push({
   enabled:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_ENABLED),buffer:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),
   size:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_SIZE),type:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_TYPE),
   normalized:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),stride:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_STRIDE),
   offset:gl.getVertexAttribOffset(i,gl.VERTEX_ATTRIB_ARRAY_POINTER)
  });
  try{
   if(vao)ext.bindVertexArrayOES(vao);
   if(!vao||last!==mesh.buffer){bindMesh(mesh);last=mesh.buffer;}
   gl.viewport(x,y,w,h);gl.scissor(x,y,w,h);gl.enable(gl.SCISSOR_TEST);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
   gl.uniform3fv(u.origin,mesh.origin);
   gl.uniform4f(u.rig,mesh.neck,mesh.shoulder,mesh.side,mesh.top-.49);
   gl.uniform4f(u.pose,pose.pitch,pose.headYaw,pose.arm,pose.yaw);
   const scale=Math.min(1.85,1.95*w/h);
   gl.uniform2f(u.fit,scale*h/w,scale);
   gl.drawArrays(gl.TRIANGLES,mesh.first,mesh.count);
  }finally{
   if(vao)ext.bindVertexArrayOES(previous);
   else saved.forEach((a,j)=>{const i=j+1;if(a.buffer){gl.bindBuffer(gl.ARRAY_BUFFER,a.buffer);gl.vertexAttribPointer(i,a.size,a.type,a.normalized,a.stride,a.offset);}if(a.enabled)gl.enableVertexAttribArray(i);else gl.disableVertexAttribArray(i);});
   gl.scissor(...box);gl.bindBuffer(gl.ARRAY_BUFFER,array);
  }
 }
 return {draw,destroy(){if(vao)ext.deleteVertexArrayOES(vao);gl.deleteProgram(program);}};
}
module.exports={createNpcPortrait};
