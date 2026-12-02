'use strict';
// The game uses one visible WebGL canvas. A small 2D canvas supplies native-game
// text and buttons; paused dialogue redraws the cached courtyard, not its meshes.
const {createNpcPortrait}=require('./npc-portrait');
function createCompositor(gl, canvas) {
 let portrait=null;
 const shaders=[];
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));shaders.push(s);return s;}
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=p*.5+.5;}'));
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 uv;uniform sampler2D image;uniform float flip;void main(){gl_FragColor=texture2D(image,vec2(uv.x,mix(uv.y,1.-uv.y,flip)));}'));
 gl.bindAttribLocation(program,0,'p');gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));shaders.forEach(s=>gl.deleteShader(s));
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const sampler=gl.getUniformLocation(program,'image'),flip=gl.getUniformLocation(program,'flip');
 function texture(){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;}
 const hud=texture(),scene=texture();let sceneWidth=0,sceneHeight=0,hudWidth=0,hudHeight=0,hasScene=false,hasHud=false,destroyed=false;
 // Isolate the HUD quad so drawing it does not require querying six actor
 // attribute properties and an offset from the mobile driver every frame.
 const ext=gl.getExtension&&gl.getExtension('OES_vertex_array_object');
 const vao=ext&&ext.createVertexArrayOES&&ext.createVertexArrayOES();
 if(vao){const previous=gl.getParameter(ext.VERTEX_ARRAY_BINDING_OES);ext.bindVertexArrayOES(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);ext.bindVertexArrayOES(previous);}
 function withState(fn,uploads){
  const active=gl.getParameter(gl.ACTIVE_TEXTURE),oldProgram=gl.getParameter(gl.CURRENT_PROGRAM),array=!vao&&gl.getParameter(gl.ARRAY_BUFFER_BINDING),fb=gl.getParameter(gl.FRAMEBUFFER_BINDING),viewport=gl.getParameter(gl.VIEWPORT),mask=gl.getParameter(gl.DEPTH_WRITEMASK),blend=gl.isEnabled(gl.BLEND),depth=gl.isEnabled(gl.DEPTH_TEST),cull=gl.isEnabled(gl.CULL_FACE),scissor=gl.isEnabled(gl.SCISSOR_TEST),srcRGB=gl.getParameter(gl.BLEND_SRC_RGB),dstRGB=gl.getParameter(gl.BLEND_DST_RGB),srcA=gl.getParameter(gl.BLEND_SRC_ALPHA),dstA=gl.getParameter(gl.BLEND_DST_ALPHA),flipY=uploads&&gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),premul=uploads&&gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
  const previousVAO=vao&&gl.getParameter(ext.VERTEX_ARRAY_BINDING_OES);
  const a=!vao&&{enabled:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_ENABLED),buffer:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),size:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_SIZE),type:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_TYPE),normalized:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),stride:gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_STRIDE),offset:gl.getVertexAttribOffset(0,gl.VERTEX_ATTRIB_ARRAY_POINTER)};
  gl.activeTexture(gl.TEXTURE0);const bound=gl.getParameter(gl.TEXTURE_BINDING_2D);
  try{fn();}finally{
   gl.bindTexture(gl.TEXTURE_2D,bound);gl.activeTexture(active);if(uploads){gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flipY);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,premul);}
   if(vao){ext.bindVertexArrayOES(previousVAO);}else{if(a.buffer){gl.bindBuffer(gl.ARRAY_BUFFER,a.buffer);gl.vertexAttribPointer(0,a.size,a.type,a.normalized,a.stride,a.offset);}a.enabled?gl.enableVertexAttribArray(0):gl.disableVertexAttribArray(0);
   gl.bindBuffer(gl.ARRAY_BUFFER,array);}gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(...viewport);gl.depthMask(mask);gl.blendFuncSeparate(srcRGB,dstRGB,srcA,dstA);for(const [cap,on] of [[gl.BLEND,blend],[gl.DEPTH_TEST,depth],[gl.CULL_FACE,cull],[gl.SCISSOR_TEST,scissor]])on?gl.enable(cap):gl.disable(cap);gl.useProgram(oldProgram);
  }
 }
 function captureScene(){
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,scene);
  if(sceneWidth!==canvas.width||sceneHeight!==canvas.height){
   sceneWidth=canvas.width;sceneHeight=canvas.height;
   gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,sceneWidth,sceneHeight,0);
  }else gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,sceneWidth,sceneHeight);
  hasScene=true;
 }
 function uploadHud(source){
  gl.bindTexture(gl.TEXTURE_2D,hud);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  if(hasHud&&hudWidth===source.width&&hudHeight===source.height){
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
  }else{
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
   hudWidth=source.width;hudHeight=source.height;
  }
  hasHud=true;
 }
 function drawLayers(cached,textureUnit=0){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.depthMask(false);gl.useProgram(program);if(vao){ext.bindVertexArrayOES(vao);}else{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);}gl.uniform1i(sampler,textureUnit);
   if(cached){gl.disable(gl.BLEND);if(hasScene){gl.bindTexture(gl.TEXTURE_2D,scene);gl.uniform1f(flip,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}else{gl.clearColor(.035,.065,.075,1);gl.clear(gl.COLOR_BUFFER_BIT);}}
   if(hasHud){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindTexture(gl.TEXTURE_2D,hud);gl.uniform1f(flip,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
 }
 function capture(){if(!destroyed)withState(captureScene);}
 function upload(source){if(!destroyed)withState(()=>uploadHud(source),true);}
 function draw(cached){if(!destroyed)withState(()=>drawLayers(cached));}
 function present(source,cached,captureBeforeDraw,speaker,worldProgram){
  if(destroyed)return;
  if(worldProgram&&!cached&&!captureBeforeDraw&&!speaker){
   // Terminal pass directly after the foreground hands. That pass leaves the
   // default framebuffer/VAO, depth writes on and blending/culling off.
   // Unit 4 belongs only to the HUD; world textures stay on units 0..3.
   gl.activeTexture(gl.TEXTURE4);
   try{
    if(source)uploadHud(source);
    drawLayers(false,4);
   }finally{
    if(vao)ext.bindVertexArrayOES(null);else gl.disableVertexAttribArray(0);
    gl.activeTexture(gl.TEXTURE0);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ZERO);gl.useProgram(worldProgram);
   }
   return;
  }
  // A HUD refresh and its draw share one state snapshot. The scene/character
  // attributes, blend settings and texture bindings are still restored exactly.
  withState(()=>{
   if(captureBeforeDraw)captureScene();
   if(source)uploadHud(source);
   drawLayers(cached);
   if(speaker){if(!portrait)portrait=createNpcPortrait(gl);portrait.draw(speaker,canvas);}
  },!!source);
 }
 return{capture,upload,draw,present,invalidateScene(){hasScene=false;},destroy(){destroyed=true;if(portrait)portrait.destroy();if(vao)ext.deleteVertexArrayOES(vao);gl.deleteTexture(hud);gl.deleteTexture(scene);gl.deleteBuffer(buffer);gl.deleteProgram(program);}};
}
module.exports={createCompositor};
