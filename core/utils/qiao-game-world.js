/*
 * A walkable, fictional interior treatment of the existing video-reference model.
 * Four independent halls and one garden share a north-up street plan.
 * Horizontal dimensions are enlarged by 1.6 for play. These are game units,
 * NOT measured historic dimensions, verified exhibits, or a real security layout.
 */
'use strict';
const estate=require('./qiao-estate');
const photo=require('./qiao-photo-details');
const courtFronts=require('./qiao-court-fronts');
const { buildDetailedGate, buildDetailedScreen } = require('./qiao-gate');
const { buildGateInscription } = require('./qiao-gate-inscription');
const { buildStyledWall } = require('./qiao-walls');
const { buildDetailedGarden } = require('./qiao-garden');
const { buildEstateGardens, buildEstateGround } = require('./qiao-west-garden');
const { buildWindowDetail, buildRoomDetail, pairedWindow } = require('./qiao-lived-details');
const { buildGardenPlants } = require('./qiao-garden-plants');
const { createVertexStore } = require('./qiao-vertex-store');
const {VIDEO_PROFILE_VERSION,getBuildingProfile,buildUpperBuilding}=require('./qiao-building-profiles');

function createGameWorld(options) {
  options=options||{};
  const renderDetail=options.renderDetail==='clear'?'clear':'detailed';
  const data=createVertexStore(), rooms=[], colliders=[], treasureSpots=[], windRanges=[], materialRanges=[],visualBuildings=[];
  const wallRepairs={courtyardEnclosureSegments:0,highRearRoofClosures:0,gateJambs:0};
  const wallStyle={version:"gate-masonry-1",outerSegments:0,courtyardSegments:0,length:0,triangles:0};
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  const thresholds=[],entrances=[],lawns=[],courtRoofs=[];
  // Shared plan footprints come from the same local pose as the rendered bays.
  function footprint(id,x,z,w,d,opening=0){
    const a=p(x-w/2,0,z-d/2),b=p(x+w/2,0,z+d/2);
    const bounds={id,minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),minZ:Math.min(a[2],b[2]),maxZ:Math.max(a[2],b[2])};
    if(opening){const l=p(x-opening/2,0,z),r=p(x+opening/2,0,z);bounds.passage={x1:l[0],z1:l[2],x2:r[0],z2:r[2]};}
    courtRoofs.push(bounds);
  }
  function sill(id,x,z,angle,width,height){
    at(x,z,angle,()=>{
      const q=p(0,.05,0); thresholds.push({id,x:q[0],y:q[1],z:q[2],nx:Math.sin(pose.a),nz:Math.cos(pose.a),width,height,depth:.18});
      box(0,.05,0,width,height,.18,C.wood);
    });
  }
  let pose={x:0,z:0,a:0,c:1,s:0};
  const C={brick:[.49,.51,.50],stone:[.57,.56,.51],pale:[.80,.75,.64],
    plaster:[.78,.73,.63],floor:[.51,.48,.42],wood:[.32,.14,.09],red:[.57,.14,.095],
    lightWood:[.53,.29,.16],dark:[.14,.18,.18],roof:[.25,.29,.29],tile:[.39,.43,.42],
    glass:[.45,.61,.61],gold:[.75,.56,.26],cloth:[.48,.25,.20],green:[.33,.43,.28],water:[.20,.43,.50]};
  function p(x,y,z) { const c=pose.c,s=pose.s; return [pose.x+x*c+z*s,y,pose.z-x*s+z*c]; }
  function tri(a,b,c,color) {
    a=p(a[0],a[1],a[2]);b=p(b[0],b[1],b[2]);c=p(c[0],c[1],c[2]);
    const u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(n[0],n[1],n[2]);
    if(l<1e-8)return;
    [a,b,c].forEach(q=>{
      q.forEach((v,i)=>{min[i]=Math.min(min[i],v);max[i]=Math.max(max[i],v);});
      const vertexColor=typeof color==='function'?color(q):color;
      data.push(q[0],q[1],q[2],n[0]/l,n[1]/l,n[2]/l,vertexColor[0],vertexColor[1],vertexColor[2]);
    });
  }
  function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);}
  // Keep the slope of each ring but interpolate the circumference under the light.
  function roundShade(x,z,emit){
    const center=p(x,0,z),start=data.length;emit();
    for(let i=start;i<data.length;i+=9){
      const dx=data.get(i)-center[0],dz=data.get(i+2)-center[2],r=Math.hypot(dx,dz);
      if(r<.0001)continue;
      const radial=Math.hypot(data.get(i+3),data.get(i+5))/r;
      data.set(i+3,dx*radial);data.set(i+5,dz*radial);
    }
  }
  function obstacle(x,y,z,w,h,d,kind) {
    const pts=[p(x-w/2,y,z-d/2),p(x+w/2,y,z-d/2),p(x-w/2,y,z+d/2),p(x+w/2,y,z+d/2)];
    colliders.push({minX:Math.min.apply(null,pts.map(q=>q[0])),maxX:Math.max.apply(null,pts.map(q=>q[0])),
      minZ:Math.min.apply(null,pts.map(q=>q[2])),maxZ:Math.max.apply(null,pts.map(q=>q[2])),minY:y,maxY:y+h,kind:kind||'wall'});
  }
  function box(x,y,z,w,h,d,color,kind) {
    if(w<=0||h<=0||d<=0)return;
    const a=x-w/2,b=x+w/2,e=z-d/2,f=z+d/2,t=y+h;
    quad([a,y,f],[b,y,f],[b,t,f],[a,t,f],color);quad([b,y,e],[a,y,e],[a,t,e],[b,t,e],color);
    quad([b,y,f],[b,y,e],[b,t,e],[b,t,f],color);quad([a,y,e],[a,y,f],[a,t,f],[a,t,e],color);
    quad([a,t,f],[b,t,f],[b,t,e],[a,t,e],color);quad([a,y,e],[b,y,e],[b,y,f],[a,y,f],color);
    if(kind)obstacle(x,y,z,w,h,d,kind);
  }
  function at(x,z,a,fn){const old=pose,q=p(x,0,z),angle=old.a+a;pose={x:q[0],z:q[2],a:angle,c:Math.cos(angle),s:Math.sin(angle)};fn();pose=old;}
  function cylinder(x,y,z,r,h,color,sides){sides=sides||10;for(let i=0;i<sides;i++){
    const a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides;
    quad([x+r*Math.cos(a),y,z+r*Math.sin(a)],[x+r*Math.cos(b),y,z+r*Math.sin(b)],
      [x+r*Math.cos(b),y+h,z+r*Math.sin(b)],[x+r*Math.cos(a),y+h,z+r*Math.sin(a)],color);
    tri([x,y+h,z],[x+r*Math.cos(a),y+h,z+r*Math.sin(a)],[x+r*Math.cos(b),y+h,z+r*Math.sin(b)],color);
  }}
  function roof(w,d,h,single,riseOverride) {
    const ex=w/2+(single?.075:.22),ez=d/2+.26,rise=Number.isFinite(riseOverride)?riseOverride:single?.65:.90;
    const tiles=Math.max(1,Math.round(2*ex/.32)),tileX=i=>-ex+(i+.5)*2*ex/tiles;
    if(single){quad([-ex,h+rise,-ez],[-ex,h,ez],[ex,h,ez],[ex,h+rise,-ez],C.roof);
      for(let i=0;i<tiles;i++){const x=tileX(i);quad([x-.025,h+rise+.025,-ez],[x-.025,h+.025,ez],[x+.025,h+.025,ez],[x+.025,h+rise+.025,-ez],C.tile);}
      const high=h+rise*(.5+d/(4*ez)),low=2*h+rise-high;
      [-1,1].forEach(s=>quad([s*w/2,h,-s*d/2],[s*w/2,s===1?high:low,-s*d/2],[s*w/2,s===1?low:high,s*d/2],[s*w/2,h,s*d/2],C.brick));
      // The high back edge needs a vertical wall, not only a sloping tile sheet.
      // Its collider sits above the occupied room and never blocks the doorway.
      box(0,h-.02,-d/2,w+.10,high-h+.02,.18,C.brick,'wall');
      wallRepairs.highRearRoofClosures++;
      box(0,h+rise-.04,-ez,2*ex,.065,.12,C.tile);
    }else{
      [-1,1].forEach(s=>{quad([-s*ex,h+rise,0],[-s*ex,h,s*ez],[s*ex,h,s*ez],[s*ex,h+rise,0],C.roof);
        for(let i=0;i<tiles;i++){const x=tileX(i);quad([x-s*.023,h+rise+.027,0],[x-s*.023,h+.027,s*ez],[x+s*.023,h+.027,s*ez],[x+s*.023,h+rise+.027,0],C.tile);}
        tri([s*w/2,h,s*ez],[s*w/2,h,-s*ez],[s*w/2,h+rise,0],C.brick);});
      box(0,h+rise,0,w+.50,.14,.22,C.tile);
    }
    [-1,1].forEach(s=>box(0,h-.11+(single&&s<0?rise:0),s*ez,2*ex,.14,.12,C.dark));
  }
  function windowPanel(x,z,y,w,h,inside,pattern) {
    box(x,y,z,w,h,.038,C.glass);
    [-1,1].forEach(s=>box(x+s*w/2,y-.06,z,.065,h+.12,.10,C.wood));
    box(x,y-.03,z,w,.065,.10,C.wood);box(x,y+h-.03,z,w,.065,.10,C.wood);
    if(inside)box(x,y-.16,z,w+.18,.10,.24,C.wood);
    const sash={x,z,y,width:w,height:h,inside,pattern};
    if(pattern){pairedWindow({quad},sash);return;}
    for(let i=1;i<4;i++)box(x-w/2+w*i/4,y,z,.030,h,.062,C.lightWood);
    for(let i=1;i<4;i++)box(x,y+h*i/4,z,w,.032,.062,C.lightWood);
    buildWindowDetail({quad},sash);
  }
  function table(x,z,w,d) {
    box(x,.76,z,w,.10,d,C.wood);box(x,.64,z,w-.1,.12,d-.1,C.lightWood);
    [-1,1].forEach(s=>[-1,1].forEach(t=>box(x+s*(w/2-.11),.05,z+t*(d/2-.11),.11,.71,.11,C.wood)));
    obstacle(x,.05,z,w,.83,d,'furniture');
  }
  function chair(x,z,a) {at(x,z,a,()=>{
    box(0,.46,0,.49,.09,.50,C.wood);box(0,.55,-.22,.49,.62,.065,C.lightWood);
    [-1,1].forEach(s=>[-1,1].forEach(t=>box(s*.19,.05,t*.19,.07,.44,.07,C.wood)));
    obstacle(0,.05,0,.53,1.12,.55,'furniture');
  });}
  function shelf(x,z,w,h,books) {
    box(x,.05,z-.12,w,h,.10,C.wood);[-1,1].forEach(s=>box(x+s*(w/2-.04),.05,z,.08,h,.34,C.wood));
    for(let i=0;i<=3;i++)box(x,.10+(h-.16)*i/3,z,w,.06,.36,C.lightWood);
    for(let k=0;k<3;k++)for(let j=0;j<Math.floor(w/.15)-1;j++){
      const bx=x-w/2+.17+j*.15,by=.17+(h-.16)*k/3;
      if(books)box(bx,by,z,.105,.27+(j%3)*.025,.23,[C.cloth,C.pale,C.green,C.gold][(j+k)%4]);
      else if(j%3===0)cylinder(bx,by,z,.08,.26,C.pale,7);
    }
    obstacle(x,.05,z,w,h,.38,'furniture');
  }
  const descriptions={study:'书案、书架与格窗组成阅读空间；室内布局为游戏创作。',accounts:'账册、柜台和货签展示晋商记账主题；路线为虚构设计。',
    bedroom:'木榻、衣柜和案几表现起居用途；家具位置未经实景测绘。',reception:'围绕会客礼序布置坐椅、条案与陈设。',tea:'小桌、茶器与坐椅构成休憩空间。',
    storage:'木箱与置物架提示货物收纳用途。',kitchen:'灶台、碗架与备餐案展示日常生活主题。',exhibit:'陈列台与图板介绍宅院文化；展品位置为游戏编排。'};
  const themes=['study','accounts','bedroom','reception','tea','storage','kitchen','exhibit'];
  const themeNames={study:'书房',accounts:'账房',bedroom:'卧房',reception:'会客厅',tea:'茶室',storage:'库房',kitchen:'厨房',exhibit:'陈列室'};
  function furnish(w,d,theme,treasure) {
    const compact=d<2.6||w<3.2,back=-d/2+.36;
    if(treasure){
      // Keep a broad empty central approach to the supplied artefact anchor.
      const sx=Math.min(1.55,w*.28);shelf(-sx,back,Math.min(1.10,w*.21),1.45,theme==='study');
      if(w>5.5)chair(sx,back+.20,0);
      box(0,.07,-.35,1.65,.018,1.8,C.cloth);
      return;
    }
    if(compact){
      // Narrow wing rooms use shallow furniture, leaving >1.1 units clear.
      shelf(-w*.25,back,Math.min(1.4,w*.35),1.50,theme==='study'||theme==='accounts');
      if(w>3.8)box(w*.27,.05,back,Math.min(1.0,w*.23),.58,.40,theme==='bedroom'?C.cloth:C.lightWood,'furniture');
      return;
    }
    const side=-w*.25,fw=Math.min(1.6,w*.30);
    switch(theme){
      case 'study':case 'accounts':
        shelf(-w*.28,back,Math.min(1.8,w*.34),1.90,true);table(w*.24,-.1,fw,.74);
        box(w*.24,.87,-.1,.44,.03,.33,C.pale);box(w*.24+.28,.87,-.1,.08,.15,.08,C.dark);
        chair(w*.24,-.8,0);break;
      case 'bedroom':
        box(side,.05,back+.65,Math.min(1.7,w*.34),.38,1.65,C.wood,'furniture');
        box(side,.43,back+.66,Math.min(1.55,w*.32),.10,1.53,C.cloth);
        box(side,.54,back+.13,.70,.10,.32,C.pale);
        box(w*.31,.05,back+.17,Math.min(1.15,w*.23),1.85,.61,C.wood,'furniture');
        box(w*.31,.18,back+.485,.045,1.5,.04,C.gold);break;
      case 'reception':case 'tea':
        table(side,-.1,fw,.88);chair(side,-.88,0);chair(side,.70,Math.PI);
        cylinder(side,.87,-.1,.10,.15,C.pale,10);[-1,1].forEach(s=>cylinder(side+s*.3,.87,-.1,.055,.055,C.pale,8));
        shelf(w*.28,back,Math.min(1.50,w*.28),1.40,false);break;
      case 'storage':
        shelf(side,back,Math.min(1.65,w*.31),1.8,false);
        [0,1].forEach(i=>{box(w*.27,.05,back+.25+i*.82,Math.min(1.1,w*.23),.65,.66,C.lightWood,'furniture');
          box(w*.27,.58,back+.25+i*.82,Math.min(1.15,w*.24),.09,.69,C.wood);});break;
      case 'kitchen':
        box(side,.05,back+.20,Math.min(1.6,w*.32),.83,.92,C.brick,'furniture');
        cylinder(side,.89,back+.2,.30,.11,C.dark,12);cylinder(side,.99,back+.2,.20,.15,C.dark,12);
        shelf(w*.28,back,Math.min(1.50,w*.28),1.70,false);table(w*.28,.45,Math.min(1.20,w*.24),.60);break;
      default:
        [-1,1].forEach(s=>{box(s*w*.28,.05,back+.25,Math.min(1.3,w*.25),.77,.78,C.wood,'furniture');
          cylinder(s*w*.28,.84,back+.25,.16,.35,C.pale,10);});
        box(0,1.08,-d/2+.145,Math.min(1.45,w*.3),1.0,.045,C.wood);
        box(0,1.16,-d/2+.18,Math.min(1.29,w*.28),.84,.016,C.pale);
    }
    // Framed wall panels distinguish furnished interiors without invented writing.
    box(0,1.38,-d/2+.137,Math.min(1.1,w*.22),.70,.045,C.wood);
    box(0,1.44,-d/2+.168,Math.min(.94,w*.19),.57,.018,C.pale);
  }
  function room(id,name,region,theme,w,d,options) {
    options=options||{};const floor=.05,h=options.treasure?3.95:3.0,t=.18,opening=Math.max(1.34,Math.min(1.6,w*.36)),front=d/2;
    box(0,.005,0,w,.045,d,C.floor);
    // Ceiling and roof are visual geometry only: no invisible floor/roof obstacles.
    box(0,h-.08,0,w,.08,d,C.wood);
    box(0,floor,-d/2,w,h-floor,t,C.plaster,'wall');
    [-1,1].forEach(s=>box(s*w/2,floor,0,t,h-floor,d,C.plaster,'wall'));
    const sideW=(w-opening)/2;
    [-1,1].forEach(s=>box(s*(opening/2+sideW/2),floor,front,sideW,h-floor,t,C.plaster,'wall'));
    box(0,2.32,front,opening,h-2.32,t,C.plaster,'wall');
    const windowPattern=id==='by-front-hall'?'straight':/^(zz-home-3|ns-2)-/.test(id)?'octagon':null;
    // There is no door slab across the opening. Folded leaves sit against jambs.
    [-1,1].forEach(s=>{
      box(s*(opening/2+.025),floor,front,.065,2.27,.24,C.wood,'wall');
      box(s*(opening/2+.12),floor,front+.13,.08,2.17,.40,C.wood,'wall');
      if(sideW>.78){
        const bays=id==='by-front-hall'?3:1,pitch=sideW/bays,width=Math.min(bays===3?2.10:1.35,pitch-.25);
        for(let i=0;i<bays;i++){
          const x=s*(opening/2+(i+.5)*pitch);
          windowPanel(x,front+.109,.85,width,1.18,false,windowPattern);
          windowPanel(x,front-.109,.85,width,1.18,true,windowPattern);
        }
      }
    });
    box(0,2.30,front,opening+.18,.13,.26,C.wood);
    if(id==='zz-home-3-main'||id==='zz-home-3-west-2'){
      // Fixed transom over the two hinged case doors; the moving leaf tops out at 2.20.
      box(0,2.205,front,opening,.102,.10,C.wood);
      for(const side of [-1,1])box(0,2.219,front+side*.058,opening-.10,.022,.018,C.lightWood);
    }
    box(0,.01,front+.1,opening,.065,.40,C.stone);
    if(estate.sills[id])sill(id,0,front+(id==='zz-home-3-main'?-.12:0),0,opening,estate.sills[id]);
    box(0,h-.15,front+.115,w,.12,.15,C.wood);
    // Grey-brick exteriors and warm plaster interiors are separate visible faces.
    quad([-w/2,.07,-d/2-.096],[w/2,.07,-d/2-.096],[w/2,h,-d/2-.096],[-w/2,h,-d/2-.096],C.brick);
    // Continue the exterior facing across the existing wall above the door head.
    // The wooden lintel projects in front of it and the opening stays clear.
    const head=2.32, left=-opening/2, right=opening/2;
    quad([left,head,front+.096],[right,head,front+.096],[right,h,front+.096],[left,h,front+.096],C.brick);
    for(let y=.38;y<h;y+=.34){
      if(y>=head)quad([left,y,front+.099],[right,y,front+.099],[right,y+.012,front+.099],[left,y+.012,front+.099],C.stone);
    }
    [-1,1].forEach(s=>{
      const x=s*(w/2+.096);
      quad([x,.07,-d/2],[x,.07,d/2],[x,h,d/2],[x,h,-d/2],C.brick);
      const from=s<0?-w/2:opening/2,to=s<0?-opening/2:w/2;
      quad([from,.07,front+.096],[to,.07,front+.096],[to,h,front+.096],[from,h,front+.096],C.brick);
      for(let y=.38;y<h;y+=.34){
        quad([from,y,front+.099],[to,y,front+.099],[to,y+.012,front+.099],[from,y+.012,front+.099],C.stone);
        quad([x+s*.002,y,-d/2],[x+s*.002,y,d/2],[x+s*.002,y+.012,d/2],[x+s*.002,y+.012,-d/2],C.stone);
      }
    });
    for(let x=-w/2+.4;x<w/2;x+=.6)box(x,h-.28,0,.08,.09,d-.15,C.lightWood);
    const profile=getBuildingProfile(id);
    let visualBuilding=null;
    if(profile){visualBuilding=buildUpperBuilding({box,quad,tri,at,roof,cylinder,roundShade},C,w,d,h,profile);visualBuildings.push({id,...visualBuilding});}
    else roof(w,d,h,!!options.wing);
    if(id==='zz-home-3-main'||id==='zz-home-2-main'||id==='ns-2-main'){
      const span=id==='ns-2-main'?3.70:Math.min(4.3,w*.35);
      courtFronts.hallEntrance({at,box,quad,cylinder,roundShade},front,span,id==='ns-2-main'?.46:0);
      footprint(id+'-hood',0,front+.48,span,1.48);
      if(id!=='ns-2-main')for(const side of [-1,1])windowPanel(side*w*.397,front+.109,.87,1.18,1.18,false,windowPattern);
    }
    if(options.wing&&(id.startsWith('zz-')||id.startsWith('ns-2-'))){
      const projection=id.startsWith('ns-2-')?.45:.87;
      courtFronts.wingEaves({box,quad,tri,markMaterial},w,front,h,projection,!!windowPattern);
      footprint(id+'-eaves',0,front+(.065+projection)/2,w,projection-.065);
    }
    if(profile&&profile.frontGallery)footprint(id+'-upper-gallery',0,front+.38,(visualBuilding.upperWidth||w)+.20,1.25);
    if(id==='ancestral')photo.plaque({box,quad},'ancestral',2.36,front+.18,1.36);
    if(/^(zz-home-3|inner-north-[12]|ns-2|by-1)-(west|east)/.test(id)){
      for(const side of [-1,1])photo.lantern({box,cylinder,quad,roundShade},side*w*.31,2.20,front+.33,.94);
    }
    furnish(w,d,theme,options.treasure);
    buildRoomDetail({box,tri,quad},{id,w,height:h,opening,front});
    const corners=[p(-w/2,0,-d/2),p(w/2,0,-d/2),p(-w/2,0,d/2),p(w/2,0,d/2)],door=p(0,floor,front),visit=p(0,floor,Math.max(-.15,front-.72));
    rooms.push({id:id,name:name,region:region,theme:theme,description:descriptions[theme],
      bounds:{minX:Math.min.apply(null,corners.map(q=>q[0])),maxX:Math.max.apply(null,corners.map(q=>q[0])),minZ:Math.min.apply(null,corners.map(q=>q[2])),maxZ:Math.max.apply(null,corners.map(q=>q[2]))},
      floorY:floor,door:{x:door[0],z:door[2],y:floor,width:opening-.12},visitPoint:{x:visit[0],z:visit[2],y:floor},...(visualBuilding?{wallHeight:h,visualBuilding,roofCutBounds:{minX:Math.min.apply(null,corners.map(q=>q[0]))-.45,maxX:Math.max.apply(null,corners.map(q=>q[0]))+.45,minZ:Math.min.apply(null,corners.map(q=>q[2]))-.65,maxZ:Math.max.apply(null,corners.map(q=>q[2]))+.65}}:{})});
    if(options.treasure){const q=p(0,options.treasure==='mirror'?.08:options.treasure==='ball'?1.7:.65,-d*.23);
      treasureSpots.push({id:options.treasure,roomId:id,x:q[0],y:q[1],z:q[2],rotation:pose.a});}
  }
  function court(id,region,x,z,w,d,opt) {
    opt=opt||{};at(x,z,opt.reverse?Math.PI:0,()=>{
      const mainD=Math.min(4.0,d*.38),wingD=Math.min(3.2,w*.255),mainW=w-.38;
      if(id==='zz-home-3'||id==='ns-2')courtFronts.courtPavement({quad,markMaterial},w,d,wingD);
      else{
        box(0,.015,0,w,.025,d,C.stone);
        for(let pz=-d/2;pz<d/2;pz+=1)box(0,.042,pz,w,.003,.017,C.floor);
      }
      if(id==='zz-home-3')at(1.22,.72,0,()=>courtFronts.ironVat({quad,tri,obstacle}));
      const number=Number(id.slice(id.lastIndexOf('-')+1)),numberName=['一','二','三'][number-1]||String(number);
      const courtName=id.indexOf('zz-office')===0?'商事'+numberName+'院':id.indexOf('zz-home')===0?'起居'+numberName+'院':numberName+'院';
      const prefix=region+' · '+courtName+' · ';
      at(0,-d/2+mainD/2,0,()=>room(id+'-main',prefix+(opt.mainName||'正厅'),region,opt.theme||'reception',mainW,mainD,{treasure:opt.treasure}));
      const start=-d/2+mainD+.55,end=d/2-1.12,length=end-start;
      if(length>1.30){const segments=opt.wingBays||(length>7?2:1),part=length/segments-.15;
        [-1,1].forEach(s=>{for(let j=0;j<segments;j++){
          const theme=themes[(rooms.length+j+(s>0?3:0))%themes.length];
          at(s*(w/2-wingD/2-.09),start+(j+.5)*length/segments,s<0?Math.PI/2:-Math.PI/2,
            ()=>room(id+(s<0?'-west':'-east')+'-'+(j+1),prefix+(s<0?'西':'东')+(j+1)+themeNames[theme],region,theme,part,wingD,{wing:true}));
        }});
      }
      // Courtyard front is a real open gate, not a closed facade or teleport trigger.
      const gz=d/2-.48,gate=2.0;
      if(id==='zz-home-1'||id==='zz-home-2')sill(id+'-gate',0,gz,0,gate,.22);
      // Continuous enclosure closes the gaps beside main halls and between wing
      // rooms. The side/rear walls meet at corners; only the front gate is open.
      function enclosureWall(wx,wz,ww,wd){
        styledWall(wx,wz,ww,wd,2.77,false);
        wallRepairs.courtyardEnclosureSegments++;
      }
      const sideDepth=d-.48,sideCenter=-.24,wallT=.20;
      [-1,1].forEach(s=>enclosureWall(s*w/2,sideCenter,wallT,sideDepth+wallT));
      enclosureWall(0,-d/2,w+wallT,wallT);
      const frontLength=w/2-gate/2;
      [-1,1].forEach(s=>enclosureWall(s*(gate/2+frontLength/2),gz,frontLength,wallT));
      [-1,1].forEach(s=>{box(s*(gate/2+.13),.05,gz,.22,2.45,.24,C.wood,'wall');
        if(w>9)box(s*(w/2-.75),.05,gz,.95,.42,.56,C.stone,'furniture');});
      if(id.startsWith('zz-')){
        at(0,gz,0,()=>courtFronts.gateFront({box,quad,at},w,gate));
        footprint(id+'-front',0,gz,w,1.83,gate);
      }else{
        box(0,2.5,gz,2.8,.16,.80,C.wood);at(0,gz,0,()=>roof(2.9,.90,2.70,false));
      }
    });
  }

  const base=estate.floor,mid=estate.center(base);
  function markMaterial(kind,fn){
    const start=data.length/9;fn();materialRanges.push({start,count:data.length/9-start,kind});
  }
  buildEstateGround({quad,markMaterial},estate);
  for(const street of estate.streets){
    const c=estate.center(street),w=street.maxX-street.minX,d=street.maxZ-street.minZ;
    box(c.x,0,c.z,w,.043,d,[.38,.405,.41]);
    if(street.kind==='screen-forecourt'){
      // A flush stone border frames the viewing court without blocking either side of the screen.
      for(const side of [-1,1])box(c.x,.043,c.z+side*(d/2-.12),w,.01,.24,C.stone);
      box(street.maxX-.12,.043,c.z,.24,.01,d-.48,C.stone);
      continue;
    }
    // Flush transverse brick joints, batched into the static road mesh.
    for(let t=1;t<(w>d?w:d);t+=1.2){
      if(w>d)box(street.minX+t,.043,c.z,.024,.002,d,C.floor);
      else box(c.x,.043,street.minZ+t,w,.002,.024,C.floor);
    }
  }
  [-17.92,0,17.92].forEach((x,i)=>court('zz-office-'+(i+1),'在中堂',x,20,16.16,13.6,{reverse:true,mainName:['议事厅','账务厅','商事厅'][i],theme:['reception','accounts','study'][i]}));
  estate.north.forEach((c,i)=>court(c.id,'在中堂',c.x,c.z,c.w,c.d,{wingBays:i<2?1:2,mainName:['起居厅','家塾厅','家宴厅'][i],theme:['bedroom','study','reception'][i]}));
  for(const [id,region,x,z,w,d,mainName,theme,treasure] of ['ns','by','dx'].flatMap(group=>estate.roomCourts.filter(row=>row[0].startsWith(group)))) court(id,region,x,z,w,d,{mainName,theme,treasure});
  // Secondary ranges in the photographed plan use the same grey roofs, open
  // timber doors and floor anchors as the furnished story rooms.
  function sideRange(id,region,x,z,w,d){
    at(x,z,0,()=>{
      box(0,.012,0,w,.032,d,C.stone);
      const hallD=Math.min(3.25,d*.37);
      at(0,-d/2+hallD/2,0,()=>room(id+'-hall',region+' · 后进正房',region,'study',w-.32,hallD,{}));
      if(id==='by-front'){
        const front=-d/2+hallD,depth=1.48,width=w-.32;
        const api={box,quad,tri,cylinder,obstacle,markMaterial,roundShade};
        at(0,front+depth/2-.10,0,()=>{
          courtFronts.paintedVeranda(api,width,depth,5);
          footprint(id+'-veranda',0,0,width,depth);
        });
        // Join the hall eave to the north edges of the two traced cross galleries.
        // Derive each join from its corresponding footprint, including its roof overhang.
        for(const side of [-1,1]){
          const sideDepth=1.96,sideX=side*(width-sideDepth)/2,end=front+depth-.10;
          const cross=estate.galleryRuns.find(r=>r.plot==='baoyuan'&&x+sideX>r.minX&&x+sideX<r.maxX&&r.minZ>z+end&&r.minZ<z+d/2);
          if(!cross)continue;
          const length=cross.minZ-.26-z-end;
          at(sideX,end+length/2,side*Math.PI/2,()=>{
            courtFronts.paintedVeranda(api,length,sideDepth,1,true);
            footprint(id+(side<0?'-west-return':'-east-return'),0,0,length,sideDepth);
          });
        }
      }
      if(d<8)return;
      const wingD=Math.min(2.7,w*.25),wingW=d-hallD-1.8;
      for(const side of [-1,1])at(side*(w-wingD)/2,hallD/2,side<0?Math.PI/2:-Math.PI/2,
        ()=>room(id+(side<0?'-west':'-east'),region+' · '+(side<0?'西':'东')+'厢',region,'bedroom',wingW,wingD,{wing:true}));
      if(d>=20){
        const span=w-2*wingD+.05,waistZ=d*.22;
        at(0,waistZ,0,()=>courtFronts.crossGate({at,box,quad,obstacle},span));
        footprint(id+'-crossgate',0,waistZ,span+.14,.99,2.32);
        // 德兴堂南进 already terminates in an existing street-front gallery.
        if(id!=='dx-south'){
          const entryZ=d/2+.02,rangeW=w-.28,opening=2.65,bay=(rangeW-opening)/2;
          at(0,entryZ,0,()=>courtFronts.entryBays({at,box,quad},rangeW));
          for(const side of [-1,1])footprint(id+(side<0?'-entry-west':'-entry-east'),side*(opening+bay)/2,entryZ,bay+.10,1.83);
        }
      }
    });
  }
  for(const row of estate.annexes)sideRange(...row);
  // Timber bays under a continuous tiled roof. Ground-level space between the
  // stone plinths stays traversable. These ranges add no dynamic scene nodes.
  for(const footprint of estate.galleryRuns){
    const c=estate.center(footprint),w=footprint.maxX-footprint.minX,d=footprint.maxZ-footprint.minZ;
    const span=Math.max(w,d),depth=Math.min(w,d),bayCount=Math.max(2,Math.round(span/3.2));
    at(c.x,c.z,w>=d?0:Math.PI/2,()=>{
      box(0,.012,0,span,.04,depth,C.stone);
      roof(span,depth,2.83,false,.47);
      for(const side of [-1,1]){
        const edge=side*(depth/2-.25);
        box(0,2.50,edge,span,.24,.19,C.wood);
        for(let i=0;i<=bayCount;i++){
          const x=.28-span/2+(span-.56)*i/bayCount;
          box(x,.05,edge,.34,.16,.34,C.stone,'gallery-column');
          box(x,.21,edge,.19,2.35,.19,C.red,'gallery-column');
          box(x,2.46,edge,.39,.16,.27,C.wood);
        }
      }
    });
  }
  const shrine=estate.shrine;
  at(shrine.x,shrine.z,Math.PI/2,()=>room(shrine.id,shrine.name,'在中堂','exhibit',shrine.w,shrine.d,{}));
  const shrineRoom=rooms[rooms.length-1];
  entrances.push({id:'ancestral-entry',name:'乔家祠堂门',face:'east',...shrineRoom.door});
  // Photo-informed garden; dimensions remain a playable interpretation.
  const gardenStart=data.length;
  const gardenApi={box,tri,quad,at,cylinder,obstacle,renderDetail,markWind:fn=>{
    const start=data.length/9;fn();const count=data.length/9-start;
    if(count){windRanges.push({start,count});materialRanges.push({start,count,kind:4});}
  },markMaterial:(kind,fn)=>{
    const start=data.length/9;fn();const count=data.length/9-start;
    if(count){materialRanges.push({start,count,kind});
      // Smooth adjacent rock facets while retaining the authored cavities.
      if(kind===2){const sums=new Map();
        for(let i=start*9;i<(start+count)*9;i+=9){const key=[data.get(i),data.get(i+1),data.get(i+2)].map(q=>Math.round(q*10000)).join(','),n=sums.get(key)||[0,0,0];
          n[0]+=data.get(i+3);n[1]+=data.get(i+4);n[2]+=data.get(i+5);sums.set(key,n);}
        for(let i=start*9;i<(start+count)*9;i+=9){const key=[data.get(i),data.get(i+1),data.get(i+2)].map(q=>Math.round(q*10000)).join(','),n=sums.get(key),len=Math.hypot(...n);
          if(len>.001){data.set(i+3,n[0]/len);data.set(i+4,n[1]/len);data.set(i+5,n[2]/len);}}
      }
    }
  }};
  lawns.push(...buildEstateGardens(gardenApi,estate.innerGarden));
  const shift=estate.gardenOrigin;
  let garden,gardenPlants;
  at(shift.x,shift.z,-Math.PI/2,()=>{garden=buildDetailedGarden(gardenApi);gardenPlants=buildGardenPlants(gardenApi,garden.planting);});
  for(const p of garden.inspectionPoints){Object.assign(p,estate.gardenPoint(p));p.yaw+=Math.PI/2;}
  for(const r of garden.surfaces){const a=estate.gardenPoint({x:r.minX,z:r.maxZ}),b=estate.gardenPoint({x:r.maxX,z:r.minZ});
    Object.assign(r,{minX:a.x,maxX:b.x,minZ:a.z,maxZ:b.z,axis:'z'});}
  const gt=garden.landmarks.garden.target,gp=estate.gardenPoint({x:gt[0],z:gt[2]});gt[0]=gp.x;gt[2]=gp.z;
  garden.plantingOrigin={...shift,rotation:-Math.PI/2};
  const gardenDetail={...garden.stats,plants:gardenPlants,triangles:(data.length-gardenStart)/27,
    reference:'Five user-supplied garden images and public descriptions; interpreted layout, not survey dimensions'};

  // Enclosing walls and gateway share geometry with their actual collision boxes.
  function styledWall(x,z,w,d,height,isOuter){
    const start=data.length,length=Math.max(w,d),thickness=Math.min(w,d);
    at(x,z,w>=d?0:Math.PI/2,()=>buildStyledWall({box,tri,quad,at,cylinder,obstacle,renderDetail},{length,height,thickness,outer:isOuter,baseY:.05}));
    wallStyle[isOuter?'outerSegments':'courtyardSegments']++;
    wallStyle.length+=length;wallStyle.triangles+=(data.length-start)/27;
  }
  function outer(x,z,w,d){styledWall(x,z,w,d,3.55,true);}
  for(const plot of estate.plots){
    const gates=[plot.gate,...(plot.passages||[])],poly=plot.outline;
    for(const g of gates)entrances.push({...g,y:.05});
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],horizontal=Math.abs(a.z-b.z)<.0001;
      const axis=horizontal?'x':'z',fixed=horizontal?'z':'x',lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis]);
      const segment=(from,to)=>{if(to-from<.001)return;const mid=(from+to)/2;
        if(horizontal)outer(mid,a.z,to-from,.35);else outer(a.x,mid,.35,to-from);};
      const doors=gates.filter(g=>(g.face==='east'?!horizontal:horizontal)&&Math.abs(g[fixed]-a[fixed])<.001&&g[axis]>lo&&g[axis]<hi).sort((a,b)=>a[axis]-b[axis]);
      let start=lo;
      for(const g of doors){const gap=plot.id==='zaizhong'?12.6:g.width;segment(start,g[axis]-gap/2);start=g[axis]+gap/2;}
      segment(start,hi);
    }
    for(const g of gates){
      if(g.face!=='east')at(g.x,g.z,0,()=>{for(const side of [-1,1])box(side*(g.width/2+.07),.05,0,.18,2.9,.55,C.red,'door-jamb');
        box(0,2.85,0,g.width+.75,.2,.65,C.wood);roof(g.width+1.15,1.28,3.1,false);
        at(0,0,g.face==='north'?Math.PI:0,()=>photo.gateTrim({box,cylinder,quad,roundShade},plot.id,g.width));});
      sill(g.id,g.x,g.z,g.face==='east'?Math.PI/2:0,g.width,plot.id==='garden'?.10:.18);
    }
  }
  const gateStart=data.length,gateApi={box,tri,quad,at,cylinder,obstacle};
  at(28,11.2,Math.PI/2,()=>{buildDetailedGate(gateApi);buildGateInscription(gateApi);});
  at(32.2,11.2,Math.PI/2,()=>buildDetailedScreen(gateApi));
  wallRepairs.gateJambs=2;
  const gateTriangles=(data.length-gateStart)/27;
  const spawn={...estate.spawn};
  const walkBounds={...base};
  const vertices=data.finish();
  const landmarks=Object.fromEntries(estate.plots.map(row=>[row.id,{target:[row.center.x,1.8,row.center.z],radius:Math.max(row.bounds.maxX-row.bounds.minX,row.bounds.maxZ-row.bounds.minZ)*.53}]));
  landmarks.gate={target:[estate.plots[0].gate.x,3,estate.plots[0].gate.z],radius:8.7};
  landmarks.ancestral={target:[shrine.x,1.4,shrine.z],radius:3};
  const result={version:'qiao-adventure-1',layoutVersion:estate.version,plots:estate.plots,streets:estate.streets,galleryRuns:estate.galleryRuns,courtRoofs,lawns,entrances,thresholds,
    vertices,vertexCount:vertices.length/9,bounds:{min,max,target:[mid.x,1.8,mid.z],radius:Math.hypot((max[0]-min[0])/2,(max[2]-min[2])/2)},landmarks,
    colliders:colliders,rooms:rooms,spawn:spawn,treasureSpots:treasureSpots,exit:{x:30,y:.05,z:11.2,radius:1.2},walkBounds:walkBounds,surfaces:garden.surfaces||[],windRanges:windRanges,materialRanges:materialRanges,garden:garden,gardenGeometry:{start:gardenStart/9,count:gardenDetail.triangles*3},
    stats:{roomCount:rooms.length,triangles:vertices.length/27,bytes:vertices.byteLength,hallGroups:4,gardens:1,horizontalScale:1.6,schematic:true,fictionalInteriors:true,upperFloorRooms:0,videoProfileVersion:VIDEO_PROFILE_VERSION,upperVisualBuildings:visualBuildings.length,visualUpperStoriesNotPlayable:true,visualBuildings,wallRepairs:wallRepairs,wallStyle:wallStyle,gardenDetail:gardenDetail,gateDetail:{version:'photo-reference-2',triangles:gateTriangles,reference:'User-supplied gate image; interpreted proportions, not surveyed dimensions'},source:'Fictional playable interior design with video-evidence building-volume calibration; game units, not a surveyed or real exhibit/security layout.'}};
  return result;
}

// Optional authoring check. Not called during gameplay. A conservative .20-radius
// raster verifies that room visit points and treasure approaches share the spawn's
// connected floor component; it never removes collision or teleports a player.
function validateGameWorld(world,step) {
  step=step||.16;const b=world.walkBounds,r=world.walkerRadius||.20,nx=Math.floor((b.maxX-b.minX)/step)+1,nz=Math.floor((b.maxZ-b.minZ)/step)+1;
  const blocked=new Uint8Array(nx*nz),seen=new Uint8Array(nx*nz),queue=new Int32Array(nx*nz);
  const clamp=(v,a,c)=>Math.max(a,Math.min(c,v));
  const floorAt=(x,z)=>{
    let y=.05;
    (world.surfaces||[]).forEach(s=>{
      if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ)return;
      const t=s.axis==='x'?(x-s.minX)/(s.maxX-s.minX):(z-s.minZ)/(s.maxZ-s.minZ);
      y=Math.max(y,s.y0+(s.y1-s.y0)*t);
    });return y;
  };
  const highestFloor=Math.max(.05,...(world.surfaces||[]).map(s=>Math.max(s.y0,s.y1)));
  world.colliders.forEach(c=>{
    if(c.minY>=highestFloor+1.65||c.maxY<=.19)return;
    const ix0=clamp(Math.ceil((c.minX-r-b.minX)/step),0,nx-1),ix1=clamp(Math.floor((c.maxX+r-b.minX)/step),0,nx-1);
    const iz0=clamp(Math.ceil((c.minZ-r-b.minZ)/step),0,nz-1),iz1=clamp(Math.floor((c.maxZ+r-b.minZ)/step),0,nz-1);
    for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
      const y=floorAt(b.minX+ix*step,b.minZ+iz*step);
      if(c.minY<y+1.65&&c.maxY>y+.14)blocked[iz*nx+ix]=1;
    }
  });
  const index=q=>clamp(Math.round((q.z-b.minZ)/step),0,nz-1)*nx+clamp(Math.round((q.x-b.minX)/step),0,nx-1);
  let head=0,tail=0;const si=index(world.spawn);if(!blocked[si]){seen[si]=1;queue[tail++]=si;}
  while(head<tail){const i=queue[head++],x=i%nx,z=Math.floor(i/nx);
    [x>0?i-1:-1,x<nx-1?i+1:-1,z>0?i-nx:-1,z<nz-1?i+nx:-1].forEach(j=>{if(j>=0&&!seen[j]&&!blocked[j]){seen[j]=1;queue[tail++]=j;}});
  }
  const unreachableRooms=world.rooms.filter(room=>!seen[index(room.visitPoint)]).map(room=>room.id);
  const doorwayFailures=world.rooms.filter(room=>room.door.width<1.1||!seen[index(room.door)]).map(room=>room.id);
  const treasureApproaches=world.treasureSpots.map(t=>{
    const room=world.rooms.find(q=>q.id===t.roomId),rb=room.bounds;let distance=Infinity;
    for(let i=0;i<tail;i++){const k=queue[i],x=b.minX+(k%nx)*step,z=b.minZ+Math.floor(k/nx)*step;
      if(x>rb.minX+.2&&x<rb.maxX-.2&&z>rb.minZ+.2&&z<rb.maxZ-.2)distance=Math.min(distance,Math.hypot(x-t.x,z-t.z));}
    return{id:t.id,roomId:t.roomId,nearestReachableDistance:distance,reachable:distance<2.5};
  });
  return{ok:!unreachableRooms.length&&!doorwayFailures.length&&treasureApproaches.every(t=>t.reachable),roomCount:world.rooms.length,reachableRooms:world.rooms.length-unreachableRooms.length,
    gridStep:step,playerRadius:r,spawnClear:!blocked[si],reachableFloorCells:tail,unreachableRooms:unreachableRooms,doorwayFailures:doorwayFailures,treasureApproaches:treasureApproaches};
}

module.exports={createGameWorld:createGameWorld,validateGameWorld:validateGameWorld};
