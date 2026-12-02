'use strict';

const vertexSource = `
attribute vec2 aPosition;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uFrustum;
varying highp vec3 vRay;
void main() {
 vRay=uForward+uRight*aPosition.x*uFrustum.x+uUp*aPosition.y*uFrustum.y;
 gl_Position=vec4(aPosition,1.0,1.0);
}`;

const fragmentSource = `
precision highp float;
varying highp vec3 vRay;
uniform sampler2D uCloudField;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSun;
uniform vec3 uMoon;
uniform vec2 uCloudRange;
uniform vec4 uCloudScale;
uniform vec4 uCloudDrift;
uniform vec4 uWeather;
uniform vec3 uBodies;

float starHash(vec2 p) {
 vec3 h=fract(vec3(p.xyx)*vec3(.1031,.0973,.1099));
 h+=dot(h,h.yzx+19.19);
 return fract((h.x+h.y)*h.z);
}

void main() {
 vec3 ray=normalize(vRay);
 float height=max(0.0,ray.y);
 float night=uWeather.x,dawn=uWeather.y;
 vec3 sky=mix(uHorizon,uZenith,clamp(sqrt(height)*1.06,0.0,1.0));
 float sunDistance=length(ray-uSun),moonDistance=length(ray-uMoon);
 float sunGlow=1.0-smoothstep(.0,.94,sunDistance);
 float moonGlow=1.0-smoothstep(.0,.33,moonDistance);
 float sunDisk=1.0-smoothstep(uBodies.x*.82,uBodies.x*1.18,sunDistance);
 float moonDisk=1.0-smoothstep(uBodies.y*.86,uBodies.y*1.14,moonDistance);
 float haze=1.0-smoothstep(.0,.26,height);
 sky+=vec3(.21,.106,.041)*sunGlow*sunGlow*(.46+.54*haze)*(1.0-night);
 sky+=vec3(.12,.055,.014)*haze*dawn*(1.0-night);
 sky+=vec3(.135,.182,.242)*moonGlow*moonGlow*night;
 sky=mix(sky,vec3(1.0,.961,.831),sunDisk*(1.0-night));
 sky=mix(sky,vec3(.87,.91,.96),moonDisk*night);

 if(ray.y>.018){
  // The lower banks keep their rounded shape. The distant cirrus is
  // compressed more strongly by perspective and fades into the haze.
  vec2 bankPlane=ray.xz/(.60+.40*height);
  vec4 low=texture2D(uCloudField,bankPlane*uCloudScale.xy+uCloudDrift.xy);
  float lowOpacity=smoothstep(uCloudRange.x,uCloudRange.y,low.r);
  vec2 plane=ray.xz/(height+.28);
  vec2 cirrusPlane=vec2(.86*plane.x+.51*plane.y,.86*plane.y-.51*plane.x);
  float upper=texture2D(uCloudField,cirrusPlane*uCloudScale.zw+uCloudDrift.zw).a;
  float veil=smoothstep(.49,.72,upper)*smoothstep(.035,.43,height);
  float cloud=lowOpacity*smoothstep(.018,.24,height)*uWeather.z;

  if(night>.08 && height>.16 && uBodies.z>0.0){
   vec2 stars=ray.xz/(1.0+height)*154.0;
   float seed=starHash(floor(stars));
   vec2 center=.21+.58*fract(vec2(16.81,37.47)*seed);
   float star=1.0-smoothstep(.075,.24,length(fract(stars)-center));
   float clearGap=(1.0-cloud)*(1.0-veil)*(1.0-moonGlow);
   sky+=vec3(.56,.65,.83)*star*step(1.0-uBodies.z,seed)*clearGap*night*smoothstep(.16,.53,height);
  }

  vec3 highColour=mix(vec3(.93,.92,.90)+vec3(.07,.008,-.06)*dawn,
                      vec3(.20,.26,.34)+.10*moonGlow,night);
  sky=mix(sky,highColour,veil*mix(uWeather.w,uWeather.w*.61,night));

  vec2 slope=(low.gb-.5)*2.0;
  vec2 lightBearing=mix(uSun.xz,uMoon.xz,night);
  float facing=clamp(.5+dot(slope,lightBearing),0.0,1.0);
  float thickness=smoothstep(.50,.76,low.r);
  float lit=clamp(.80-.42*thickness+facing*.30+.20*sunGlow,0.0,1.0);
  vec3 dayCloud=mix(vec3(.55,.60,.66),vec3(.985,.975,.948),lit);
  dayCloud+=vec3(.11,.041,-.04)*dawn*(.45+.55*sunGlow);
  vec3 nightCloud=mix(vec3(.096,.131,.184),vec3(.33,.39,.49),
                      clamp(.11+.21*facing+.70*moonGlow-.17*thickness,0.0,1.0));
  vec3 cloudColour=mix(dayCloud,nightCloud,night);
  cloudColour=mix(sky,cloudColour,smoothstep(.03,.29,height));
  sky=mix(sky,cloudColour,cloud*(1.0-.21*night));
 }
 gl_FragColor=vec4(clamp(sky,0.0,1.0),1.0);
}`;

function grid(size,seed) {
 const values=new Float32Array(size*size);
 for(let i=0;i<values.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  values[i]=(seed>>>0)/4294967295;
 }
 return {size,values};
}

function sample(field,x,z) {
 const {size,values}=field;
 const px=(x-Math.floor(x))*size,pz=(z-Math.floor(z))*size;
 const ix=Math.floor(px),iz=Math.floor(pz),fx=px-ix,fz=pz-iz;
 const dx=fx*fx*(3-2*fx),dz=fz*fz*(3-2*fz);
 const x1=(ix+1)%size,z1=(iz+1)%size;
 const a=values[iz*size+ix],b=values[iz*size+x1];
 const c=values[z1*size+ix],d=values[z1*size+x1];
 const top=a+(b-a)*dx,bottom=c+(d-c)*dx;
 return top+(bottom-top)*dz;
}

// Cache a periodic density field. Its slope channels light cloud edges
// without having to march rays or recalculate noise in the sky pass.
let cloudTexture;
function makeCloudField(size) {
 if(cloudTexture?.size===size)return cloudTexture;
 const large=grid(7,0x4d3e5c17),medium=grid(14,0x49c54d33);
 const wisps=grid(28,0x6b3c81f9),detail=grid(56,0x9925d17b),fine=grid(112,0x51d4ac01);
 const data=new Uint8Array(size*size*4),density=new Float32Array(size*size);
 const byte=x=>Math.round(Math.min(1,Math.max(0,x))*255);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=(i+.5)/size,z=(j+.5)/size,idx=j*size+i;
  const u=x+.118*(sample(medium,x+.38,z+.29)-.5);
  const v=z+.118*(sample(large,x+.14,z+.71)-.5);
  const low=.38*sample(large,u,v)+.26*sample(medium,u,v)+.18*sample(wisps,u,v)
             +.12*sample(detail,u,v)+.06*sample(fine,u,v);
  density[idx]=low;data[idx*4]=byte(low);
  const high=.57*sample(medium,x,z*3+.37)+.28*sample(wisps,x+.12,z*3+.12)+.15*sample(detail,x,z*3);
  data[idx*4+3]=byte(high);
 }
 const value=(x,z)=>density[((z+size)%size)*size+(x+size)%size];
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const at=(j*size+i)*4;
  data[at+1]=byte(.5+2.25*(value(i-3,j)-value(i+3,j)));
  data[at+2]=byte(.5+2.25*(value(i,j-3)-value(i,j+3)));
 }
 cloudTexture={size,data};return cloudTexture;
}

function createSkyRenderer(gl,program,buffer,config) {
 const texture=gl.createTexture();
 if(!texture)throw Error('Sky texture allocation failed');
 try{
  const {size,data}=makeCloudField(config.textureSize);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.generateMipmap(gl.TEXTURE_2D);
  if(gl.getError()!==gl.NO_ERROR)throw Error('Sky texture upload failed');
 }catch(error){gl.deleteTexture(texture);throw error;}
 const uniforms={};
 for(const key of ['Forward','Right','Up','Frustum','CloudField','Horizon','Zenith','Sun','Moon','CloudRange','CloudScale','CloudDrift','Weather','Bodies']){
  uniforms[key]=gl.getUniformLocation(program,'u'+key);
 }
 const position=gl.getAttribLocation(program,'aPosition');
 const {sun,moon,cloudScale,cloudRange,cloudStrength,cirrusStrength,speed,starDensity}=config;
 gl.useProgram(program);
 gl.uniform1i(uniforms.CloudField,0);
 gl.uniform2fv(uniforms.CloudRange,cloudRange);gl.uniform4fv(uniforms.CloudScale,cloudScale);
 const moonLength=Math.hypot(...moon.direction);
 gl.uniform3f(uniforms.Moon,...moon.direction.map(n=>n/moonLength));
 let drift=0;
 return {
  draw(forward,right,up,aspect,tan,sky){
   const dawn=sky.dawn||0,night=sky.night||0,light=sun.direction;
   const height=light[1]+(sun.dawnHeight-light[1])*dawn,length=Math.hypot(light[0],height,light[2]);
   if(!sky.reducedMotion&&sky.time>0)drift=sky.time*.001;
   gl.useProgram(program);
   gl.uniform3fv(uniforms.Forward,forward);gl.uniform3fv(uniforms.Right,right);gl.uniform3fv(uniforms.Up,up);
   gl.uniform2f(uniforms.Frustum,aspect*tan,tan);
   gl.uniform3fv(uniforms.Horizon,sky.low);gl.uniform3fv(uniforms.Zenith,sky.high);
   gl.uniform3f(uniforms.Sun,light[0]/length,height/length,light[2]/length);
   gl.uniform4f(uniforms.Weather,night,dawn,cloudStrength,cirrusStrength);
   gl.uniform3f(uniforms.Bodies,sun.radius,moon.radius,sky.lowQuality?starDensity*.60:starDensity);
   gl.uniform4f(uniforms.CloudDrift,.26+(drift*speed[0])%1,.49+(drift*speed[1])%1,.12-(drift*speed[2])%1,.36+(drift*speed[3])%1);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,36,0);
   gl.drawArrays(gl.TRIANGLES,0,6);
  },
  destroy(){gl.deleteTexture(texture);gl.deleteProgram(program);}
 };
}

module.exports={vertexSource,fragmentSource,createSkyRenderer};
