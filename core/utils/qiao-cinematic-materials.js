'use strict';
const groundMaterial=require('./qiao-ground-material');
// Native courtyard material renderer. Six varying vectors, one colour pass,
// cached sun shadows, and no screen-sized postprocessing render targets.
// The caller owns profile selection, local-light placement and texture loading.
// Colour images/vertex colours are display encoded. Surface lighting is computed
// in an approximate gamma-2 linear space, then compressed and encoded once.
const vertexSource=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aWind;
attribute float aMaterial;
uniform mat4 uViewProjection;
uniform highp vec3 uEye;
uniform vec3 uForward;
uniform vec3 uSkyScale;
uniform vec3 uSkyRight;
uniform vec3 uSkyUp;
uniform highp vec3 uSunDirection;
uniform float uWalk;
uniform highp float uTime;
uniform float uSky;
uniform highp float uIndoorAmbient;
uniform mat4 uShadowVP;
uniform float uShadowBias;
uniform highp float uStoryEnabled;
uniform highp vec3 uStoryTint;
uniform highp float uCharacter;
uniform vec3 uStorySkyLow;
uniform vec3 uStorySkyHigh;
varying highp vec3 vWorldPos;
varying mediump vec3 vNormal;
varying mediump vec3 vAlbedo;
varying highp vec4 vAtlas;
varying highp vec3 vShadow;
varying mediump vec4 vFinish;
void main(){
 vec3 p=aPosition;
 vec3 n=aNormal/max(length(aNormal),.0001);
 float m=aMaterial;
 vWorldPos=p;vNormal=n;vAlbedo=aColor;vAtlas=vec4(0.0);
 vShadow=vec3(0.0);vFinish=vec4(m,0.0,0.0,0.0);
 if(uSky>.5){
  vec3 direction=normalize(uForward+uSkyRight*p.x*uSkyScale.x+uSkyUp*p.y*uSkyScale.y);
  float altitude=clamp(direction.y*.85+.16,0.0,1.0);
  vAlbedo=mix(vec3(.70,.78,.81),vec3(.28,.49,.68),altitude);
  if(uStoryEnabled>.5)vAlbedo=mix(uStorySkyLow,uStorySkyHigh,altitude);
  vFinish.w=2.0;gl_Position=vec4(p.xy,.9999,1.0);return;
 }
 if(aWind>.5)p.x+=min(max(p.y-.25,0.0)*.005,.035)*sin(uTime*.9+p.x*.55+p.z*.3);
 vWorldPos=p;
 if(m>9.5&&m<10.5){vFinish.w=1.0;gl_Position=uViewProjection*vec4(p,1.0);return;}
 // Untextured roofs, mouldings and treasures still receive the same sun shadow
 // and material lighting. Only explicit m10 overlays bypass scene lighting.
 if((m>4.5&&m<9.5)||(m>1.5&&m<3.5)){
  vec3 a=abs(n);vec2 plane;
  if(a.y>a.x&&a.y>a.z)plane=p.xz;
  else if(a.x>a.z)plane=vec2(p.z,p.y);
  else plane=p.xy;
  vec2 quadrant=vec2(0.0),meters=plane*vec2(.48,1.02);
  if(m>1.5&&m<2.5){quadrant=vec2(1.0);meters=plane*.56;}
  else if((m>2.5&&m<3.5)||(m>6.5&&m<7.5)||m>8.5){quadrant=vec2(0.0,1.0);meters=vec2(plane.x*1.4,plane.y*.40);}
  else if((m>5.5&&m<6.5)||(m>7.5&&m<8.5)){quadrant=vec2(1.0,0.0);meters=p.xz*.44;}
  vAtlas=vec4(meters,quadrant);
 }
 // On untextured window faces, the unused wind stream stores a quantized
 // same-room fixture offset. The existing atlas varying carries that source.
 if(aWind<-.5){
  float encodedOffset=-aWind-1.0;
  float qx=floor(encodedOffset/65536.0);
  float remainder=encodedOffset-qx*65536.0;
  float qy=floor(remainder/256.0),qz=remainder-qy*256.0;
  vec3 lampOffset=vec3(qx/255.0*32.0-16.0,qy/255.0*8.0-4.0,qz/255.0*32.0-16.0);
  vAtlas=vec4(p+lampOffset,-1.0);
 }else if(aWind<0.0){
  vAtlas.w=2.0;
 }
 vFinish.z=1.0-smoothstep(12.0,58.0,length(uEye-p));
 if(uWalk>.5)vFinish.y=clamp((length(p-uEye)-30.0)/190.0,0.0,.22);
 float sunlight=max(dot(n,uSunDirection),0.0);
 vShadow=(uShadowVP*vec4(p,1.0)).xyz*.5+.5;
 vShadow.z-=max(uShadowBias,.00045)+.001*(1.0-sunlight);
 gl_Position=uViewProjection*vec4(p,1.0);
}`;

const fragmentSource=`
precision highp float;
uniform sampler2D uSurfaceAtlas;
uniform float uHasSurfaceAtlas;
uniform sampler2D uShadow;
uniform float uHasShadow;
uniform vec2 uShadowTexel;
uniform highp vec3 uSunDirection;
uniform highp vec3 uEye;
uniform highp float uTime;
uniform highp float uIndoorAmbient;
uniform highp float uStoryEnabled;
uniform highp vec3 uStoryTint;
uniform highp float uCharacter;
uniform float uStoryReveal;
uniform float uNightAmount;
uniform float uCinematicQuality;
uniform vec4 uRenderLook;
uniform vec3 uLookSun;
uniform vec3 uLookSky;
// Stage-one uniforms are session-local presentation controls. With x=0 the
// original material path below remains unchanged, including its legacy fog.
uniform vec4 uAtmosSettings;
uniform vec3 uAtmosFogColor;
uniform vec4 uAtmosWindow;
uniform vec4 uAtmosGlass;
uniform vec2 uAtmosGlassRange;
uniform vec3 uAtmosNightSun;
uniform vec3 uAtmosNightSky;
uniform vec4 uAtmosTransmission;
uniform vec4 uLocalLightPos[4];
uniform vec3 uLocalLightColor[4];
uniform vec4 uLocalLightBounds[4];
uniform float uLocalLightCount;
uniform vec3 uChaseCutBoxMin;
uniform vec3 uChaseCutBoxMax;
uniform float uChaseEnabled;
uniform float uRoomInteriorCut;
uniform float uRoomRoofY;
varying highp vec3 vWorldPos;
varying mediump vec3 vNormal;
varying mediump vec3 vAlbedo;
varying highp vec4 vAtlas;
varying highp vec3 vShadow;
varying mediump vec4 vFinish;
vec3 safeNormal(vec3 v){return v*inversesqrt(max(dot(v,v),.0001));}
float shadowTap(vec2 uv){
 highp vec4 depthSample=texture2D(uShadow,uv);
 return step(vShadow.z,depthSample.a+depthSample.b/255.0);
}
float sunVisibility(){
 if(uHasShadow<.5||vShadow.x<.001||vShadow.x>.999||vShadow.y<.001||vShadow.y>.999||vShadow.z<0.0||vShadow.z>1.0)return 1.0;
 float result=shadowTap(vShadow.xy);
 // All profiles retain shadows. Balanced uses two taps and high uses three;
 // both reuse the cached map without rendering the scene a second time.
 if(uCinematicQuality>.5){
  result+=shadowTap(vShadow.xy+uShadowTexel*vec2(-.65,.65));
  result*=.5;
 }
 if(uCinematicQuality>1.5){
  result=(result*2.0+shadowTap(vShadow.xy+uShadowTexel*vec2(.65,-.65)))/3.0;
 }
 return result;
}
vec3 sheen(vec3 n,vec3 view,vec3 direction,float roughness){
 vec3 halfway=safeNormal(view+direction);
 float h=max(dot(n,halfway),0.0),g2=h*h,g4=g2*g2,g8=g4*g4,g16=g8*g8,g32=g16*g16;
 float gloss=mix(g8,g32,clamp((.85-roughness)*1.8,0.0,1.0));
 float grazing=1.0-max(dot(n,view),0.0);float f2=grazing*grazing;
 float fresnel=.035+.40*f2*f2*grazing;
 return vec3(gloss*fresnel*(.32+1.8*(1.0-roughness)));
}
vec3 localLight(vec4 source,vec3 lightColor,vec4 bounds,vec3 p,vec3 n,vec3 view,vec3 albedo,float roughness){
 vec3 delta=source.xyz-p;
 float radius=max(source.w,.001),distance2=dot(delta,delta);
 if(distance2>=radius*radius||p.x<bounds.x-.04||p.z<bounds.y-.04||p.x>bounds.z+.04||p.z>bounds.w+.04)return vec3(0.);
 float distanceToLight=sqrt(distance2),attenuation=1.0-distanceToLight/radius;
 attenuation*=attenuation;
 vec3 direction=delta/max(distanceToLight,.001);
 float diffuse=max(dot(n,direction),0.0);
 // Light colour contains linear energy. Radius <=0 and zero colour disable a
 // slot. Authored x/z bounds keep this light from colouring the next room.
 return lightColor*attenuation*(albedo*diffuse+sheen(n,view,direction,roughness)*diffuse);
}
#ifdef QIAO_BUMP
vec3 surfaceNormal(vec3 n,float height,float meters){
 // Surface-gradient bump works directly in world space, so mirrored atlas
 // coordinates and all three dominant projection planes retain their signs.
 // It needs no tangent/UV vertex stream and uses the colour sample already read.
 highp vec3 dpdx=dFdx(vWorldPos),dpdy=dFdy(vWorldPos);
 highp vec3 r1=cross(dpdy,n),r2=cross(n,dpdx);
 highp float determinant=dot(dpdx,r1);
 highp vec3 gradient=(dFdx(height)*r1+dFdy(height)*r2)*sign(determinant)/max(abs(determinant),.0001);
 gradient*=meters;
 gradient*=min(1.0,.60/max(length(gradient),.0001));
 return safeNormal(n-gradient);
}
#endif
${groundMaterial}
vec3 displayColour(vec3 linearColour){
 // Compact filmic highlight compression, followed by one gamma-2 encode.
 vec3 x=max(linearColour,vec3(0.0))*uRenderLook.x;
 vec3 compressed=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
 return sqrt(clamp(compressed,0.0,1.0));
}
void main(){
 vec3 p=vWorldPos;float m=vFinish.x;
 if(vFinish.w>1.5&&vFinish.w<2.5){gl_FragColor=vec4(clamp(vAlbedo,0.0,1.0),1.0);return;}
 if(uCharacter<.5&&uRoomInteriorCut>.5&&p.y>uRoomRoofY&&p.x>uChaseCutBoxMin.x-.25&&p.x<uChaseCutBoxMax.x+.25&&p.z>uChaseCutBoxMin.z-.25&&p.z<uChaseCutBoxMax.z+.25)discard;
 if(uCharacter<.5&&uStoryReveal>.5&&p.x> -27.0&&p.x< -12.0&&p.z> -34.5&&p.z< -24.0&&p.y>1.25)discard;
 if(uCharacter<.5&&uChaseEnabled>.5&&p.x>uChaseCutBoxMin.x&&p.x<uChaseCutBoxMax.x&&
    p.z>uChaseCutBoxMin.z&&p.z<uChaseCutBoxMax.z&&p.y>mix(max(.95,uChaseCutBoxMin.y),uChaseCutBoxMin.y,step(.5,uRoomInteriorCut))&&p.y<uChaseCutBoxMax.y){
  if(uRoomInteriorCut<.5||p.y>uRoomRoofY||p.x<uChaseCutBoxMin.x+.60||p.x>uChaseCutBoxMax.x-.60||p.z<uChaseCutBoxMin.z+.60||p.z>uChaseCutBoxMax.z-.60)discard;
 }
 if(vFinish.w>.5){gl_FragColor=vec4(clamp(vAlbedo,0.0,1.0),1.0);return;}
 vec3 n=safeNormal(vNormal),view=safeNormal(uEye-p),base=vAlbedo;
 if(vAtlas.w>1.5)base*=mix(1.0,.32,clamp(uNightAmount*uAtmosSettings.x,0.0,1.0));
 // Match only the original vertical glass faces, before texture/bump changes.
 // Material zero also contains many props and must never glow as a whole.
 float windowMask=0.0;
 if(uAtmosSettings.x>.5&&uAtmosWindow.a>0.0&&uCharacter<.5&&m<.5&&abs(n.y)<.75&&vAtlas.w<-.5){
  // Cached eave/contact shading scales the original vertex colour. Match its
  // chromaticity so shaded ground-floor windows retain the same warm glow.
  vec3 glassChroma=uAtmosGlass.rgb/max(length(uAtmosGlass.rgb),.0001);
  vec3 surfaceChroma=vAlbedo/max(length(vAlbedo),.0001);
  windowMask=1.0-smoothstep(0.0,max(uAtmosGlass.w,.0001),length(surfaceChroma-glassChroma));
  float glassScale=length(vAlbedo)/max(length(uAtmosGlass.rgb),.0001);
  windowMask*=step(uAtmosGlassRange.x,glassScale)*step(glassScale,uAtmosGlassRange.y);
 }
 float roughness=.86,wet=0.0;
 bool water=m>.5&&m<1.5;
 bool wood=(m>2.5&&m<3.5)||(m>6.5&&m<7.5)||(m>8.5&&m<9.5);
 if(m>11.5)base*=courtBrickFinish(p.xz,1.-smoothstep(5.,18.,length(uEye-p)));
 else if(m>10.5)base*=groundFinish(p.xz,vFinish.z);
 bool textured=(m>4.5&&m<9.5)||(m>1.5&&m<3.5);
 bool paving=((m>5.5&&m<6.5)||(m>7.5&&m<8.5))&&p.y<.35&&n.y>.77;
 if(wood)roughness=.80;
 if(m>1.5&&m<2.5)roughness=.96;
 if(textured&&uHasSurfaceAtlas>.5){
  vec2 repeated=abs(fract(vAtlas.xy*.5)*2.0-1.0);
  vec2 uv=(clamp(repeated,.003,.997)+vAtlas.zw)*.5;
  vec3 surface=texture2D(uSurfaceAtlas,uv).rgb;
  float luminance=dot(surface,vec3(.30,.59,.11));
  float midpoint=wood?.36:(m>1.5&&m<2.5?.61:(m>4.5&&m<5.5?.43:.59));
  vec3 detail=clamp((surface-vec3(midpoint))*(1.15+.58*vFinish.z)+vec3(.98),vec3(.53),vec3(1.30));
  base*=detail;
  #ifdef QIAO_BUMP
  if(uCinematicQuality>.5){
   float depth=wood?.014:(m>4.5&&m<5.5?.045:(m>1.5&&m<2.5?.055:.028));
   n=surfaceNormal(n,luminance,depth*vFinish.z*uRenderLook.z);
  }
  #endif
  if(paving){
   float patch=.5+.5*sin(p.x*.37+p.z*.21)*sin(p.z*.24-p.x*.19);
   wet=uRenderLook.y*(.25+.75*patch)*smoothstep(.24,.66,luminance);
   roughness=mix(.72,.26,wet);base*=mix(vec3(1.0),vec3(.77,.83,.83),wet);
  }
 }
 if(m>4.5&&m<5.5)base*=mix(vec3(.90,.94,.91),vec3(1.0),smoothstep(.12,1.15,p.y));
 if(water){
  float phase=mod(uTime*.64,6.2831853);
  n=safeNormal(vec3(.072*cos(p.x*1.35+p.z*.75+phase),1.0,.054*cos(p.z*1.12-p.x*.54-phase)));
  base=vec3(.095,.255,.205);roughness=.22;
 }
 vec3 albedo=clamp(base,0.0,1.0);albedo*=albedo;
 float night=clamp(uNightAmount,0.0,1.0);
 float skyAccess=.65+.35*max(n.y,0.0);
 vec3 nightSky=uAtmosSettings.x>.5?uAtmosNightSky:vec3(.080,.105,.155);
 vec3 ambient=mix(uLookSky,nightSky,night)*skyAccess;
 ambient+=vec3(.045,.035,.024)*(1.0-max(n.y,0.0))*(1.0-night);
 ambient+=vec3(.065,.08,.10)*uCharacter*night;
 ambient+=vec3(.052,.034,.020)*uIndoorAmbient;
 vec3 nightSun=uAtmosSettings.x>.5?uAtmosNightSun:vec3(.10,.14,.22);
 vec3 sunColour=mix(uLookSun,nightSun,night);
 float diffuse=max(dot(n,uSunDirection),0.0);
 if(m>3.5&&m<4.5){
  diffuse=diffuse*.76+max(-dot(n,uSunDirection),0.0)*.42;
  albedo*=.95+.05*sin(p.x*1.3+p.y*1.7+p.z*.9);
 }
 float visibility=sunVisibility();
 vec3 colour=albedo*ambient+sunColour*visibility*(albedo*diffuse+sheen(n,view,uSunDirection,roughness)*diffuse);
 if(uLocalLightCount>.5){
  colour+=localLight(uLocalLightPos[0],uLocalLightColor[0],uLocalLightBounds[0],p,n,view,albedo,roughness);
  if(uLocalLightCount>1.5)colour+=localLight(uLocalLightPos[1],uLocalLightColor[1],uLocalLightBounds[1],p,n,view,albedo,roughness);
  if(uCinematicQuality>1.5){
   if(uLocalLightCount>2.5)colour+=localLight(uLocalLightPos[2],uLocalLightColor[2],uLocalLightBounds[2],p,n,view,albedo,roughness);
   if(uLocalLightCount>3.5)colour+=localLight(uLocalLightPos[3],uLocalLightColor[3],uLocalLightBounds[3],p,n,view,albedo,roughness);
  }
 }
 if(water||wet>.001){
  float grazing=1.0-max(dot(n,view),0.0),fresnel=.04+.72*grazing*grazing;
  vec3 sky=mix(vec3(.17,.28,.34),vec3(.53,.62,.66),grazing);
  sky*=mix(vec3(1.0),vec3(.16,.23,.39),night);
  colour+=sky*sky*fresnel*(water?1.8:wet*.32)*uRenderLook.w;
 }
 if(uStoryEnabled>.5)colour*=mix(vec3(1.0),uStoryTint,.22);
 if(uAtmosSettings.x>.5&&windowMask>0.0){
  vec3 toLamp=vAtlas.xyz-p;
  float lampDistance=max(length(toLamp),.001);
  float falloff=max(1.0-lampDistance/max(uAtmosTransmission.x,.001),0.0);
  falloff*=falloff;
  float incidence=mix(uAtmosTransmission.w,1.0,abs(dot(n,toLamp/lampDistance)));
  float paper=1.0+uAtmosTransmission.z*sin(p.y*43.0+p.x*31.0)*sin(p.z*39.0-p.y*27.0);
  colour+=uAtmosWindow.rgb*uAtmosWindow.rgb*(uAtmosWindow.a*windowMask*night*falloff*incidence*paper*uAtmosTransmission.y);
 }
 vec3 display=displayColour(colour);
 if(uAtmosSettings.x>.5){
  float fogEnd=max(uAtmosSettings.z,uAtmosSettings.y+.001);
  float fogAmount=smoothstep(uAtmosSettings.y,fogEnd,length(uEye-p))*clamp(uAtmosSettings.w,0.0,1.0);
  gl_FragColor=vec4(mix(display,uAtmosFogColor,fogAmount),1.0);return;
 }
 vec3 fog=mix(vec3(.63,.72,.76),vec3(.16,.22,.32),night);
 gl_FragColor=vec4(mix(display,fog,vFinish.y),1.0);
}`;

const uniformNames=[
 'uViewProjection','uEye','uForward','uWalk','uTime','uSky','uSkyScale','uSkyRight','uSkyUp',
 'uSurfaceAtlas','uHasSurfaceAtlas','uShadow','uShadowVP','uHasShadow','uShadowTexel','uShadowBias',
 'uSunDirection','uIndoorAmbient','uStoryEnabled','uStoryTint','uStorySkyLow','uStorySkyHigh','uStoryReveal',
 'uNightAmount','uCinematicQuality','uRenderLook','uLookSun','uLookSky','uLocalLightPos','uLocalLightColor','uLocalLightBounds','uLocalLightCount','uChaseCutBoxMin','uChaseCutBoxMax','uChaseEnabled','uCharacter',
 'uAtmosSettings','uAtmosFogColor','uAtmosWindow','uAtmosGlass','uAtmosGlassRange','uAtmosNightSun','uAtmosNightSky','uAtmosTransmission'
];
module.exports={vertexSource,fragmentSource,uniformNames};
