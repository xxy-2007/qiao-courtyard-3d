'use strict';
const {upperGallery}=require('./qiao-court-fronts');
// First-pass volume calibration against the user's explanatory animation.
// Game units, not survey dimensions. Upper storeys are visual only: the ground
// room IDs, entrances and investigation anchors remain the walkable contract.
const VIDEO_PROFILE_VERSION='video-shape-20261102-v1';
const PROFILES={
 'ns-1-main':{group:'ningshou-back-row',eaveY:6.20,rise:1.15,upperWidth:.56,windows:4,evidence:'01:06–01:08; 01:34–01:37'},
'ns-2-main':{group:'ningshou-back-row',eaveY:6.20,rise:1.15,upperWidth:.56,windows:4,frontGallery:true,evidence:'Official Ningshoutang courtyard photograph; 01:06–01:08; 01:34–01:37'},
 'ns-3-main':{group:'ningshou-back-row',eaveY:6.20,rise:1.15,upperWidth:.56,windows:4,evidence:'01:06–01:08; 01:34–01:37'},
 'zz-home-2-main':{group:'zaizhong-north-main',eaveY:5.90,rise:1.05,upperWidth:0,windows:7,gallery:true,evidence:'01:16–01:21, higher main block / lower wings'},
'zz-home-3-main':{group:'zaizhong-old-main',eaveY:6.30,rise:1.18,upperWidth:0,windows:7,frontGallery:true,evidence:'01:16–01:21, higher main block / lower wings'},
 'by-1-main':{group:'baoyuan-back-row',eaveY:6.05,rise:1.10,upperWidth:.44,windows:4,evidence:'01:29–01:34'},
 'by-2-main':{group:'baoyuan-back-row',eaveY:6.05,rise:1.10,upperWidth:.44,windows:4,evidence:'01:29–01:34'},
 'dx-1-main':{group:'dexing-main',eaveY:6.05,rise:1.08,upperWidth:0,windows:4,evidence:'01:29–01:34, selective main-building hierarchy'}
};
const ROW_FACADES={
 'ningshou-back-row':{storeyBaseY:4.01,windowBaseY:4.30,windowTopY:5.80},
 'baoyuan-back-row':{storeyBaseY:4.01,windowBaseY:4.30,windowTopY:5.75}
};
function getBuildingProfile(id){const p=PROFILES[id];return p?{...(ROW_FACADES[p.group]||{}),...p}:null;}
function buildUpperBuilding(api,palette,w,d,lowerHeight,profile){
 const {box,quad,tri,at,roof}=api,C=palette,upperW=w+(profile.upperWidth||0),bottom=profile.storeyBaseY||lowerHeight+.06,top=profile.eaveY,thickness=.18;
 const stone=C.stone,wood=C.wood,trim=C.lightWood;
 // Treasure halls retained a taller playable ceiling in the older game.
 // A continuous exterior row still needs one upper-floor/window datum.
 if(bottom>lowerHeight+.08){const from=lowerHeight+.005,height=bottom-from;
  [-1,1].forEach(side=>{box(0,from,side*d/2,upperW,height,thickness,C.brick,'upper-wall');box(side*upperW/2,from,0,thickness,height,d,C.brick,'upper-wall');});
 }
 box(0,bottom-.075,0,upperW+.10,.13,d+.09,stone);
 [-1,1].forEach(side=>box(side*upperW/2,bottom,0,thickness,top-bottom,d,C.brick,'upper-wall'));
 function facade(){
  const n=profile.windows,pitch=(upperW-.34)/n,ww=Math.min(1.0,pitch*.66),radius=ww/2;
  const adaptiveHeight=Math.min(1.65,Math.max(1.12,(top-bottom)*.63)),base=Number.isFinite(profile.windowBaseY)?profile.windowBaseY:bottom+Math.min(.56,(top-bottom-adaptiveHeight)*.52),wh=Number.isFinite(profile.windowTopY)?profile.windowTopY-base:adaptiveHeight,spring=base+wh-radius,archTop=spring+radius;
  box(0,bottom,0,upperW,base-bottom,thickness,C.brick,'upper-wall');
  if(top>archTop)box(0,archTop,0,upperW,top-archTop,thickness,C.brick,'upper-wall');
  let previous=-upperW/2;
  for(let i=0;i<n;i++){
   const x=-upperW/2+.17+pitch*(i+.5),left=x-ww/2,right=x+ww/2;
   if(left>previous)box((previous+left)/2,base,0,left-previous,archTop-base,thickness,C.brick,'upper-wall');
   // Real mesh opening around a recessed glazed/latticed arch. The upper room
   // is deliberately not a new navigable space in this first volume pass.
   quad([left,base,-.065],[right,base,-.065],[right,spring,-.065],[left,spring,-.065],C.glass);
   const steps=10;
   for(let k=0;k<steps;k++){
    const a=k*Math.PI/steps,b=(k+1)*Math.PI/steps;
    const x0=x+Math.cos(a)*radius,x1=x+Math.cos(b)*radius,y0=spring+Math.sin(a)*radius,y1=spring+Math.sin(b)*radius;
    tri([x,spring,-.065],[x0,y0,-.065],[x1,y1,-.065],C.glass);
    quad([x0,y0,.095],[x1,y1,.095],[x1,archTop,.095],[x0,archTop,.095],C.brick);
    const outer=radius+.075;
    quad([x0,y0,.115],[x1,y1,.115],[x+Math.cos(b)*outer,spring+Math.sin(b)*outer,.115],[x+Math.cos(a)*outer,spring+Math.sin(a)*outer,.115],stone);
    quad([x0,y0,-.09],[x1,y1,-.09],[x1,y1,.09],[x0,y0,.09],stone);
   }
   [-1,1].forEach(s=>box(x+s*(ww/2+.034),base,.11,.065,spring-base,.11,stone));
   box(x,base-.045,.11,ww+.21,.09,.18,stone);
   for(let j=1;j<4;j++){const vx=left+ww*j/4,cap=spring+Math.sqrt(Math.max(0,radius*radius-(vx-x)*(vx-x)));box(vx,base,-.014,.025,cap-base,.045,wood);}
   for(let j=1;j<4;j++)box(x,base+(spring-base)*j/4,-.006,ww,.027,.05,wood);
   box(x,base-.02,.052,ww+.04,.045,.055,trim);
   previous=right;
  }
  if(previous<upperW/2)box((previous+upperW/2)/2,base,0,upperW/2-previous,archTop-base,thickness,C.brick,'upper-wall');
 }
 if(profile.frontGallery)upperGallery(api,upperW,d,bottom,top);
 else at(0,d/2,0,facade);
 at(0,-d/2,Math.PI,facade);
 // Narrow belt courses and restrained eaves keep the brick hierarchy legible.
 for(const side of[-1,1]){box(0,bottom+.12,side*(d/2+.06),upperW+.04,.095,.14,stone);box(0,top-.18,side*(d/2+.10),upperW+.18,.11,.17,C.dark);}
 if(profile.gallery){
  const z=d/2+.29,deckY=bottom+.10,railY=deckY+.86;
  box(0,deckY,z,upperW+.10,.12,.66,wood);box(0,railY,z+.27,upperW+.12,.065,.075,trim);
  const count=Math.ceil(upperW/.56);for(let i=0;i<=count;i++)box(-upperW/2+i*upperW/count,deckY+.12,z+.27,.045,.72,.055,wood);
  for(let i=0;i<=4;i++)box(-upperW/2+i*upperW/4,deckY+.12,d/2+.48,.10,top-deckY-.12,.10,wood);
 }
 roof(upperW,d,top,false,profile.rise);
 return{eaveY:top,roofY:top+profile.rise,upperWidth:upperW,lowerHeight,facadeStoreyBaseY:bottom,windowBaseY:profile.windowBaseY||null,windowTopY:profile.windowTopY||null,visualOnly:true,group:profile.group,evidence:profile.evidence};
}
module.exports={VIDEO_PROFILE_VERSION,PROFILES,ROW_FACADES,getBuildingProfile,buildUpperBuilding};
