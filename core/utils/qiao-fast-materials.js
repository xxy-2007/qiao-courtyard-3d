'use strict';
const groundMaterial=require('./qiao-ground-material');
// Mobile material finish: one atlas read and one cached sun lookup, no extra pass.
// Six varying vectors (seven with the story cutaway) fit WebGL1's minimum of eight.
// Wet stone and leaves are vertex lit; only water evaluates a smooth ripple normal.
const vertexSource=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aWind;
attribute float aMaterial;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uForward;
uniform vec3 uSkyScale;
uniform vec3 uSkyRight;
uniform vec3 uSkyUp;
uniform highp vec3 uSunDirection;
uniform float uWalk;
uniform highp float uTime;
uniform float uSky;
uniform float uIndoorAmbient;
uniform mat4 uShadowVP;
uniform float uShadowBias;
varying mediump vec3 vColor;
varying mediump vec3 vDirect;
varying highp vec4 vAtlas;
varying highp vec3 vShadow;
varying mediump vec4 vFinish;
varying mediump vec3 vSheen;
void main(){
 vec3 p=aPosition;
 vAtlas=vec4(0.0);vFinish=vec4(0.0);vSheen=vec3(0.0);vDirect=vec3(0.0);vShadow=vec3(0.0);
 if(uSky>.5){
  vec3 direction=normalize(uForward+uSkyRight*p.x*uSkyScale.x+uSkyUp*p.y*uSkyScale.y);
  float altitude=clamp(direction.y*.85+.16,0.0,1.0);
  vColor=mix(vec3(.70,.78,.81),vec3(.28,.49,.68),altitude);
  gl_Position=vec4(p.xy,.9999,1.0);return;
 }
 // A single low-amplitude vertex wave keeps the garden alive without per-pixel wind.
 if(aWind>.5)p.x+=min(max(p.y-.25,0.0)*.005,.035)*sin(uTime*.9+p.x*.55+p.z*.3);
 vec3 n=normalize(aNormal);
 float sunlight=max(dot(n,uSunDirection),0.0);
 float skyAccess=.78+.22*max(n.y,0.0);
 vec3 ambient=vec3(.32,.385,.44)*skyAccess+vec3(.17,.135,.10)*uIndoorAmbient;
 vec3 direct=vec3(.98,.80,.57)*sunlight;
 vec3 light=ambient+direct;
 vec3 base=aColor;float m=aMaterial;
 // x: material, y: fog, z: nearby detail blend, w: wet paving mask.
 // Distance fades small contrast before it can become a shimmering far-view grid.
 vFinish.x=m;
 if(m>10.5){vAtlas.xy=p.xz;vFinish.z=1.-smoothstep(5.,20.,length(uEye-p));}
 // m0 is the original vertex colour, including all three treasures and the HUD.
 if((m>4.5&&m<9.5)||(m>1.5&&m<3.5)){
  vec3 a=abs(n);vec2 plane;
  if(a.y>a.x&&a.y>a.z)plane=p.xz;
  else if(a.x>a.z)plane=vec2(p.z,p.y);
  else plane=p.xy;
  vec2 quadrant=vec2(0.0);vec2 meters=plane*vec2(.48,1.02);
  if(m>1.5&&m<2.5){quadrant=vec2(1.0);meters=plane*.56;}
  else if((m>2.5&&m<3.5)||(m>6.5&&m<7.5)||m>8.5){quadrant=vec2(0.0,1.0);meters=vec2(plane.x*1.4,plane.y*.40);}
  else if((m>5.5&&m<6.5)||(m>7.5&&m<8.5)){quadrant=vec2(1.0,0.0);meters=p.xz*.44;}
  vAtlas=vec4(meters,quadrant);
  vec3 toEye=uEye-p;float distanceToEye=length(toEye);
  vFinish.z=1.0-smoothstep(14.0,62.0,distanceToEye);
  bool paving=(m>5.5&&m<6.5)||(m>7.5&&m<8.5);
  if(paving&&p.y<.35&&n.y>.77){
   vec3 view=toEye/max(distanceToEye,.001);
   // Broad, fixed damp patches only on low courtyard paving, never on roof tiles.
   float patch=.5+.5*sin(p.x*.37+p.z*.21)*sin(p.z*.24-p.x*.19);
   float wet=.22+.68*patch;
   vFinish.w=wet;
   base*=mix(vec3(1.0),vec3(.79,.84,.83),wet);
   float grazing=1.0-clamp(dot(n,view),0.0,1.0);
   vSheen=vec3(.43,.55,.60)*(.018+.15*grazing*grazing)*wet;
   vec3 halfway=normalize(uSunDirection+view);
   float gloss=max(dot(n,halfway),0.0);gloss*=gloss;gloss*=gloss;gloss*=gloss;gloss*=gloss;
   direct+=vec3(.55,.49,.36)*gloss*wet;
   light=ambient+direct;
  }else if(m>4.5&&m<5.5){
   // A restrained damp plinth grades the wall into its existing contact shade.
   float plinth=1.0-smoothstep(.12,1.15,p.y);
   base*=mix(vec3(1.0),vec3(.90,.94,.91),plinth);
  }
 }
 if(m>3.5&&m<4.5){
  // Two-sided leaf illumination is independent of fragment front-face state.
  float back=max(-dot(n,uSunDirection),0.0);
  // Broad variation and diffuse back-light preserve a soft leaf surface, not gloss.
  float canopy=.94+.06*sin(p.x*1.3+p.y*1.7+p.z*.9);
  base*=canopy;
  direct=vec3(.72,.76,.48)*(sunlight*.77+back*.46);
  light=ambient*.92+direct;
 }else if(m>.5&&m<1.5){
  // The large water triangles carry phases and view direction to the fragment
  // stage. Computing a ripple there avoids a flat result between distant vertices.
  // No scene reflection target is rendered; the sky sheen is an approximation.
  vec3 view=normalize(uEye-p);
  float phase=mod(uTime*.64,6.2831853);
  float waveA=p.x*1.35+p.z*.75+phase,waveB=p.z*1.12-p.x*.54-phase;
  base=vec3(.050,.171,.145);
  vSheen=vec3(1.0); // The shared line below converts this into the story tint.
  direct=vec3(.20);
  light=vec3(.69)+direct;
  // Phases stay small even on devices that fall back to mediump fragments.
  vAtlas=vec4(waveA,waveB,view.x,view.z);vFinish.z=view.y;
 }
 vColor=base*light;vDirect=base*direct;
 // The story adapter grades vColor immediately above this line. Carry the same
 // grade to the environment sheen so deep-night water never reflects a noon sky.
 if((m>.5&&m<1.5)||vFinish.w>.0)vSheen*=vColor/max(base*light,vec3(.001));
 // The sun camera is orthographic: its homogeneous w is exactly one.
 // Keep the angle bias in the vertex stage and reuse the static depth target.
 vShadow=(uShadowVP*vec4(p,1.0)).xyz*.5+.5;
 vShadow.z-=max(uShadowBias,.00045)+.001*(1.0-sunlight);
 if(uWalk>.5)vFinish.y=clamp((length(p-uEye)-30.0)/190.0,0.0,.22);
 gl_Position=uViewProjection*vec4(p,1.0);
}`;
const fragmentSource=`
precision highp float;
${groundMaterial}
uniform sampler2D uSurfaceAtlas;
uniform float uHasSurfaceAtlas;
uniform sampler2D uShadow;
uniform float uHasShadow;
uniform highp vec3 uSunDirection;
varying mediump vec3 vColor;
varying mediump vec3 vDirect;
varying highp vec4 vAtlas;
varying highp vec3 vShadow;
varying mediump vec4 vFinish;
varying mediump vec3 vSheen;
void main(){
 vec3 color=vColor;
 float visibility=1.0;
 // One unfiltered depth lookup only attenuates direct light. Warm room bounce
 // and sky fill stay readable, including on mediump-only WebGL1 devices.
 if(uHasShadow>.5&&max(vDirect.r,max(vDirect.g,vDirect.b))>.001&&
    vShadow.x>.001&&vShadow.x<.999&&vShadow.y>.001&&vShadow.y<.999&&vShadow.z>0.0&&vShadow.z<1.0){
  highp vec4 depthColor=texture2D(uShadow,vShadow.xy);
  highp float storedDepth=depthColor.a+depthColor.b/255.0;
  visibility=step(vShadow.z,storedDepth);
  color-=vDirect*(1.0-visibility);
 }
 float m=vFinish.x;
 if(uHasSurfaceAtlas>.5&&((m>4.5&&m<9.5)||(m>1.5&&m<3.5))){
  // Mirrored repeat keeps the photographic detail stable across non-tileable edges.
  vec2 repeated=abs(fract(vAtlas.xy*.5)*2.0-1.0);
  vec2 uv=(clamp(repeated,.003,.997)+vAtlas.zw)*.5;
  vec3 surface=texture2D(uSurfaceAtlas,uv).rgb;
  // Preserve the atlas joints and pores instead of clipping most pale stone to
  // one value. The small detail-contrast boost fades out smoothly with distance.
  bool wood=(m>2.5&&m<3.5)||(m>6.5&&m<7.5)||m>8.5;
  float midpoint=wood?.36:(m>1.5&&m<2.5?.61:(m>4.5&&m<5.5?.43:.59));
  float strength=1.12+.66*vFinish.z;
  vec3 detail=clamp((surface-vec3(midpoint))*strength+vec3(.98),vec3(.56),vec3(1.24));
  color*=detail;
  // Existing photographic cracks mask the sheen; mortar remains matte.
  float reflectMask=smoothstep(.30,.66,dot(surface,vec3(.30,.59,.11)));
  color+=vSheen*reflectMask;
 }else if(m>.5&&m<1.5){
  // Two broad waves stay visible on the existing large water triangles. There is
  // no fine sparkle, fractal noise or extra sample to shimmer at phone resolution.
  vec3 n=normalize(vec3(.072*cos(vAtlas.x),1.0,.054*cos(vAtlas.y)));
  vec3 view=normalize(vec3(vAtlas.z,vFinish.z,vAtlas.w));
  float grazing=1.0-clamp(dot(n,view),0.0,1.0);
  float fresnel=.12+.72*grazing*grazing;
  vec3 sky=mix(vec3(.24,.37,.43),vec3(.62,.69,.70),grazing);
  vec3 halfway=normalize(uSunDirection+view);
  float gloss=max(dot(n,halfway),0.0);gloss*=gloss;gloss*=gloss;gloss*=gloss;gloss*=gloss;gloss*=gloss;
  color+=vSheen*(sky*fresnel+vec3(1.08,.84,.48)*gloss*visibility);
 }else{
  color+=vSheen;
 }
 if(vFinish.x>11.5)color*=courtBrickFinish(vAtlas.xy,vFinish.z);
 else if(vFinish.x>10.5)color*=groundFinish(vAtlas.xy,vFinish.z);
 color=mix(color,vec3(.63,.72,.76),vFinish.y);
 gl_FragColor=vec4(clamp(color,0.0,1.0),1.0);
}`;
module.exports={vertexSource,fragmentSource};
