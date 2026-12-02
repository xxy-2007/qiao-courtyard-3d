'use strict';
// Stage 1 is render-only. Neither this configuration nor its toggles enter a
// case snapshot. All positions below are game-space visual anchors.
const palette={nightSky:'#0E1A24',brick:'#3A4A4C',moon:'#8FB8D8',lantern:'#FF9A3C',vermilion:'#B3261E',gold:'#D9B25F',spirit:'#7FF0E0',paper:'#EFE4C8',ink:'#1C1B19'};
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const scale=(colour,amount)=>rgb(colour).map(v=>v*amount);
module.exports={
 version:'qiao-jiangxin-tiered-screen-20261112',enabled:true,defaultPreset:'night',palette,
 screenInscription:{
  enabled:true,origin:[32.2,0,11.2],rotation:Math.PI/2,centerY:1.95,
  surfaceDepth:.446,glyphHeight:1.45,reliefDepth:.030,
  faceColor:[.80,.61,.32],edgeColor:[.50,.35,.17],
  plaque:{enabled:true,bottom:3.095,width:.74,height:.15,surfaceDepth:.506,reliefDepth:.012}
 },
 presentation:{
  enabled:true,playerScale:.82,
  firstPerson:{fov:68,minFov:48,maxFov:80,yawPerPixel:.006,pitchPerPixel:.005,pitchLimit:1.32,maxSillRise:.055}
 },
 sky:{
  enabled:true,textureSize:256,
  cloudScale:[.223,.206,.154,.136],cloudRange:[.485,.619],cloudStrength:.94,cirrusStrength:.35,
  speed:[.00053,.00028,.00031,.00046],starDensity:.009,
  sun:{direction:[.76,.46,.22],radius:.0053,dawnHeight:.095},
  moon:{direction:[-.38,.72,-.46],radius:.0078},
  dawn:{skyLow:[.94,.73,.58],skyHigh:[.285,.48,.67]}
 },
 presets:{
  day:{skyLow:[.84,.83,.79],skyHigh:[.242,.468,.715],tint:[1,1,1],fallbackTint:[1,1,1],moonSun:[1.60,1.43,1.20],ambient:[.22,.275,.32],exposure:1.12,windowEmission:0,sceneFog:{near:34,far:100,maxMix:.10,color:[.63,.72,.76]}},
  night:{skyLow:[.123,.171,.229],skyHigh:[.026,.049,.098],tint:[.94,.985,1],fallbackTint:[.42,.56,.68],moonSun:scale(palette.moon,.34),ambient:scale(palette.moon,.20),exposure:1.04,windowEmission:.92,sceneFog:{near:20,far:83,maxMix:.42,color:rgb(palette.nightSky)}}
 },
 glassMatch:[.45,.61,.61,.052],glassScaleRange:[.70,1.15],windowColor:rgb(palette.lantern),
 performance:{benchmarkCeiling:10,memoryCeilingMB:2048,unknownDeviceLowEffects:true,desktopFullEffects:true,slowFrameMs:32,recoverFrameMs:23,slowWindows:2,recoverWindows:4},
 budget:{maxPointLights:4,balancedPointLights:2,lowPointLights:2,smoothPointLights:0,maxGlows:16,maxFogCards:8},
 lighting:{radius:5.2,energy:1.65,selectionIntervalMs:250,roomBoundsPadding:.12,color:rgb(palette.lantern)},
 glow:{enabled:true,halfSize:[.43,.57],opacity:.48,fadeNear:24,fadeFar:73,coreColor:rgb(palette.paper),coreStrength:.72,edgeSoftness:.90},
 // Each accessible room gets a physical fixture. Window transmission uses
 // the same room's lamp positions and shares the existing four light slots.
 interiorLighting:{
  // The bookkeeper works behind the west lattice window after dark.
  nightLitRooms:['zz-home-3-west-2'],
  enabled:true,roomSuffix:'',includeRooms:[],height:2.30,treasureHeight:2.60,
  inward:1.15,wideThreshold:10,wideSideFraction:.22,radius:7,energy:1.85,
  boundsInset:.075,bodyRadius:.17,bodyHeight:.32,
  bodyColor:[.26,.13,.065],paperColor:[1,.80,.49],trimColor:rgb(palette.gold),
  color:rgb(palette.lantern),
  transmission:{radius:7,energy:1.85,paperVariation:.045,incidenceFloor:.22}
 },
 entryLanterns:{
  enabled:true,radius:.30,height:.46,segments:12,bands:6,
  color:[.70,.09,.045],litColor:[1,.22,.055],trimColor:[.68,.43,.12],
  tasselLength:.22,hangHeight:3.55,paperShade:[.38,1,.60],mountOffset:[-.24,0,0]
 },
 lanterns:[
  {id:'entry-north',position:[28.9,2.75,9.45],radius:6.2,bounds:{minX:25.7,maxX:33,minZ:7.5,maxZ:11.2}},
  {id:'entry-south',position:[28.9,2.75,12.95],radius:6.2,bounds:{minX:25.7,maxX:33,minZ:11.2,maxZ:15}}
 ],
 groundFog:{
  enabled:true,color:rgb(palette.moon),opacity:.105,height:.14,fadeNear:15,fadeFar:62,flowSpeed:0,flowAmount:.20,
  cards:[
   {position:[-17.92,.14,19],halfSize:[3.4,2.0]},
   {position:[0,.14,19],halfSize:[3.4,2.0]},
   {position:[17.92,.14,19],halfSize:[3.4,2.0]},
   {position:[-17.92,.14,8.0],halfSize:[3.2,.72]},
   {position:[0,.14,8.0],halfSize:[3.2,.72]},
   {position:[17.92,.14,1.8],halfSize:[3.4,2.2]},
   {position:[16,.14,-18],halfSize:[.84,4.0]},
   {position:[-16,.14,-24],halfSize:[.95,2.8]}
  ]
 }
};
