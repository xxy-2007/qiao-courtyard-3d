'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const manifest=require('../pages/qiaoarchitecture/architecture-scene-manifest');
const root=path.join(__dirname,'..'),raw=Buffer.concat(manifest.parts.map(part=>zlib.brotliDecompressSync(fs.readFileSync(path.join(root,part.filePath)))));
const section=manifest.sections.metadata;
function world(){const w=JSON.parse(raw.subarray(section.offset,section.offset+section.byteLength).toString('utf16le')).world;w.walkerRadius=.35;w.walkerHeight=1.72;return w;}
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {validateGameWorld}=require('../utils/qiao-game-world');
const {chooseDestination,followRoute}=require('../utils/qiao-cinematic-navigation');
const {buildMinimapGeometry,mapViewport,projectMapPoint}=require('../pages/qiaoarchitecture/jiangxin-minimap');
const {atlasLabels}=require('../pages/qiaoarchitecture/snow-atlas-labels');
const {solvePlayerPose}=require('../utils/qiao-player-motion');
const {Investigation}=require('../pages/qiaoarchitecture/snow-investigation');
const {CaseState}=require('../pages/qiaoarchitecture/missing-case');
const script=require('../pages/qiaoarchitecture/missing-script').SCRIPT_DATA;
function investigation(w){const state=new CaseState();return new Investigation({snState:state,viewer:{model:w,game:new QiaoAdventure(w),setVisualPreset(){}}},script,[],true);}
test('baked four halls: north edges, freestanding walls and street access at detective radius',()=>{
 const w=world(),g=new QiaoAdventure(w),plots=Object.fromEntries(w.plots.map(p=>[p.id,p]));
 assert.ok(plots.dexing.bounds.maxX<plots.zaizhong.bounds.minX&&plots.garden.bounds.maxZ<plots.zaizhong.bounds.minZ);
 assert.ok(plots.baoyuan.center.x<plots.ningshou.center.x&&plots.baoyuan.center.z<plots.dexing.center.z);
 assert.equal(plots.dexing.outline.length,6);assert.equal(plots.garden.outline.length,12);
 assert.deepEqual(w.rooms.filter(r=>/^zz-home-\d-main$/.test(r.id)).map(r=>r.bounds.minZ),[-6.72,-6.72,-6.72]);
 assert.ok(!g.canStand(-28,11.2,.05));assert.equal(w.rooms.find(r=>r.id==='ancestral').door.x,-25.45);
 assert.equal(w.rooms.length,83);assert.equal(w.entrances.length,7);assert.equal(w.thresholds.length,13);
 const result=validateGameWorld(w,.20);assert.equal(result.playerRadius,.35);assert.deepEqual(result.unreachableRooms,[]);assert.deepEqual(result.doorwayFailures,[]);
 for(const door of w.entrances){const east=door.face==='east';for(const d of [-.55,0,.55])assert.ok(g.canStand(door.x+(east?d:0),door.z+(east?0:d),.05),door.id);}
});
test('one north-up 2D transform maps every entrance onto its 3D trigger and room opening',()=>{
 const w=world(),sim=investigation(w),geometry=buildMinimapGeometry(w),labels=atlasLabels(w);
 const view=mapViewport(geometry.bounds,{x:0,y:0,w:400,h:245},{},{follow:false});
 for(const door of w.entrances){const label=labels.find(a=>a.id===(door.id==='zaizhong-entry'?'gate':door.id)),target=sim.targets().find(a=>a.id===door.id);
  assert.deepEqual(projectMapPoint(view,label),projectMapPoint(view,target.approach));assert.equal(label.vertical,door.face==='east');
 }
 assert.equal(geometry.plan.plots.length,5);assert.equal(geometry.plan.water.length>0,true);
 assert.equal(w.galleryRuns.length,24);assert.deepEqual(geometry.plan.galleries,w.galleryRuns);
 for(const bay of w.galleryRuns){
   const x=(bay.minX+bay.maxX)/2,z=(bay.minZ+bay.maxZ)/2;
   assert.ok(sim.page.viewer.game.canStand(x,z,.05),bay.plot+' clear gallery');
   assert.ok(w.colliders.some(c=>c.kind==='gallery-column'&&c.minX>=bay.minX&&c.maxX<=bay.maxX&&c.minZ>=bay.minZ&&c.maxZ<=bay.maxZ));
 }
 const bridge=w.garden.inspectionPoints.find(p=>p.id==='garden-bridge-center');assert.ok(Math.abs(sim.page.viewer.game.floorAt(bridge.x,bridge.z)-bridge.y)<.02);
 for(const d of sim.desks)assert.equal(sim.page.viewer.game.canStand((d.minX+d.maxX)/2,(d.minZ+d.maxZ)/2,.05),false);
 sim.destroy();assert.equal(w.colliders.filter(c=>c.kind==='case-door'||c.kind==='evidence-desk').length,0);
});
test('six lane fronts and four rear arches preserve openings at the positions drawn on the atlas',()=>{
 const w=world(),g=new QiaoAdventure(w),map=buildMinimapGeometry(w);
 const gates=w.courtRoofs.filter(r=>r.passage);
 assert.equal(gates.filter(r=>r.id.endsWith('-front')).length,6);
 assert.equal(gates.filter(r=>r.id.endsWith('-crossgate')).length,4);
 assert.deepEqual(map.plan.courtRoofs,w.courtRoofs);
 for(const r of gates){
  const door=r.passage,x=(door.x1+door.x2)/2,z=(door.z1+door.z2)/2;
  assert.ok(map.plan.doors.includes(door));
  for(const dz of [-.8,0,.8])assert.ok(g.canStand(x,z+dz,.05),r.id+' open');
  assert.equal(g.canStand(Math.min(door.x1,door.x2)-.18,z,.05),false,r.id+' solid jamb');
 }
});
test('photographed hall fronts leave the hall doors, veranda bays and narrow court passable',()=>{
 const w=world(),g=new QiaoAdventure(w),plan=buildMinimapGeometry(w).plan;
 const front=id=>{const r=plan.courtRoofs.find(r=>r.id===id);assert.ok(r,id);return r;};
 const by=w.rooms.find(r=>r.id==='by-front-hall'),ns=w.rooms.find(r=>r.id==='ns-2-main');
 const veranda=front('by-front-veranda');
 assert.ok(veranda.minX<by.door.x&&veranda.maxX>by.door.x);
 for(const side of ['west','east']){
  const r=front('by-front-'+side+'-return'),x=(r.minX+r.maxX)/2;
  assert.ok(Math.abs(r.minZ-veranda.maxZ)<.001);
  for(let z=r.minZ;z<=r.maxZ;z+=.10)assert.ok(g.canStand(x,z,.05),side+' aisle');
  assert.ok(w.colliders.some(c=>c.kind==='gallery-column'&&c.minX>=r.minX&&c.maxX<=r.maxX&&c.minZ>=r.minZ&&c.maxZ<=r.maxZ));
 }
 for(const room of [by,ns])for(let t=-.40;t<=2;t+=.05)assert.ok(g.canStand(room.door.x,room.door.z+t,.05),room.id);
 const hood=front('ns-2-main-hood');
 assert.ok(ns.door.x>hood.minX&&ns.door.x<hood.maxX);
 assert.ok(front('ns-2-main-upper-gallery').maxZ>ns.door.z+.8);
 const wings=plan.courtRoofs.filter(r=>/^ns-2-(west|east)-\d+-eaves$/.test(r.id));
 assert.equal(wings.length,4);
 for(const r of wings){
  const z=(r.minZ+r.maxZ)/2;
  assert.ok(r.maxX-r.minX<.46&&g.canStand(ns.door.x,z,.05));
 }
});
test('the old court iron vat leaves its aisle and all walking directions around the rim clear',()=>{
 const w=world(),g=new QiaoAdventure(w);
 const x=19.14,z=2.08,axis=w.rooms.find(r=>r.id==='zz-home-3-main').door.x;
 assert.equal(g.canStand(x,z,.05),false);
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24;
  assert.ok(g.canStand(x+1.05*Math.cos(a),z+1.05*Math.sin(a),.05),'walk around vat '+i);
 }
 for(let dz=-2;dz<=2;dz+=.08)assert.ok(g.canStand(axis,z+dz,.05),'axial approach');
});
test('all sills stop joystick and navigation in both directions; one tap completes a two-foot step from rest',()=>{
 const w=world();
 for(const t of w.thresholds)for(const dir of [-1,1]){
  const g=new QiaoAdventure(w);g.start();const yaw=Math.atan2(dir*t.nx,-dir*t.nz);
  Object.assign(g.player,{x:t.x-1.02*dir*t.nx,z:t.z-1.02*dir*t.nz,y:t.y,yaw});
  const end={x:t.x+1.02*dir*t.nx,z:t.z+1.02*dir*t.nz,y:t.y};
  let route;if(dir===1){route=chooseDestination(w,g.player,end);assert.ok(route.active,t.id);}else g.setMove(0,1);
  for(let i=0;i<100;i++){if(route)route=followRoute(g,route,.02);else g.tick(.02);}
  if(route)assert.equal(route.status,'threshold',t.id);
  assert.equal(g.nearbyThreshold()?.id,t.id);
  assert.ok(((g.player.x-t.x)*t.nx+(g.player.z-t.z)*t.nz)*dir<-.6);
  assert.ok(!g.thresholdStep);g.stop();
  assert.equal(g.crossThreshold('unrelated-door'),false);
  assert.ok(g.crossThreshold(t.id));assert.equal(g.crossThreshold(t.id),false);
  const peaks=[0,0];let crossed=false,between=false;
  for(let i=0;i<80;i++){
   g.tick(.02);
   const q=g.thresholdStep;if(q){crossed=true;const pose=solvePlayerPose({thresholdStep:q,renderYaw:yaw,rigScale:1});
    [pose.leftFoot,pose.rightFoot].forEach((foot,k)=>{peaks[k]=Math.max(peaks[k],foot[1]);const at=q.d-foot[0]*dir;
     if(Math.abs(at)<t.depth/2+.09)assert.ok(foot[1]>=t.height,t.id+' sole clearance');});
    if(Math.abs(pose.leftFoot[1]-pose.rightFoot[1])>t.height*.7)between=true;
   }
   if(crossed&&!q)break;
  }
  assert.ok(crossed&&between&&peaks.every(v=>v>t.height),t.id+' two-foot crossing');assert.ok(!g.thresholdStep,t.id+' release');assert.equal(g.player.y,.05);
  assert.ok(((g.player.x-t.x)*t.nx+(g.player.z-t.z)*t.nz)*dir>.9);
 }
});
test('closed story door blocks the crossing and its open leaf remains solid',()=>{
 const w=world(),sim=investigation(w),g=sim.page.viewer.game,d=sim.items.doors.get('MAIN_DOOR');
 Object.assign(g.player,{x:17.92,y:.05,z:-1.65});for(let i=0;i<35;i++)g.moveBy(0,-.05);
 g.start();assert.equal(g.nearbyThreshold(),null);assert.equal(g.crossThreshold('zz-home-3-main'),false);
 assert.ok(g.player.z>-2.72);assert.ok(!g.thresholdStep);assert.ok(!sim.items.toggleDoor(d.d.id,{x:17.8,y:.05,z:-3.15}));
 assert.ok(sim.items.toggleDoor(d.d.id,{x:17.92,y:.05,z:-1.6}));sim.items.tick(1,[],g.player);
 assert.equal(d.fraction,1);const s=d.blocker.leaf;assert.equal(g.canStand(s.x+.85*s.ux,s.z+.85*s.uz,.05),false);sim.destroy();
});

test('the square visitor grounds connect both sides of the screen to an unobstructed frontal view',()=>{
 const w=world(),b=w.walkBounds,map=buildMinimapGeometry(w),court=w.streets.find(street=>street.kind==='screen-forecourt');
 assert.deepEqual(map.bounds,b);assert.equal(b.maxX-b.minX,b.maxZ-b.minZ);
 assert.ok(court.maxX>50);assert.ok(!w.colliders.some(c=>c.kind==='ground-edge'));
 for(const z of [6.6,15.8]){
  const g=new QiaoAdventure(w);g.start();
  for(const [x,tz] of [[30,11.2],[30,z],[43.5,z],[43.5,11.2],[53,11.2]]){
   const route=chooseDestination(w,g.player,{x,z:tz});assert.ok(route.active,'approach '+[x,tz]);
   let current=route;
   for(let i=0;i<350&&current.active;i++){
    current=followRoute(g,current,.05);
    if(current.status==='threshold'){
     assert.ok(g.crossThreshold(current.thresholdId));
     while(g.thresholdCrossing)g.tick(.05);
     current=chooseDestination(w,g.player,{x,z:tz});
    }
   }
   assert.ok(Math.hypot(g.player.x-x,g.player.z-tz)<.12,'arrive '+[x,tz]);
  }
  assert.equal(g.canStand(32.2,11.2,.05),false);
  assert.equal(g.canStand(b.maxX+.1,11.2,.05),false);
 }
});

test('roof patrol corners share their coping and have no detached chimney markers',()=>{
 const route=script.roofRoute;
 const fx=require('../pages/qiaoarchitecture/architecture-fx').buildArchitectureFXData({roofRoute:route,roofBearingWalls:world().colliders});
 assert.equal(fx.roofSurfaces.length,route.points.length-1);
 let top=-Infinity;
 const edges=new Map(),v=fx.roof;
 for(let i=0;i<v.length;i+=12){
  top=Math.max(top,v[i+1]);
  if(Math.abs(v[i+1]-route.points[0][1])<.001&&v[i+4]>.99){
   const key=v[i].toFixed(3)+','+v[i+2].toFixed(3);
   edges.set(key,1+(edges.get(key)||0));
  }
 }
 assert.equal(edges.size,2*(route.points.length-1));
 assert.ok([...edges.values()].every(n=>n===3));
 assert.ok(top<=route.points[0][1]+.24);
});

test('the shipped scene packages resolve in both hosts and the map follows the walkable garden paving',()=>{
 const app=require('../app.json'),gameConfig=require('../game.json'),project=require('../project.config.json');
 for(const part of manifest.parts){
  const pack=app.subpackages.find(p=>p.name===part.packageName);
  assert.equal(pack.root,part.root);
  assert.ok(fs.existsSync(path.join(root,pack.root,pack.pages[0]+'.js')));
  assert.ok(gameConfig.subpackages.some(p=>p.name===part.packageName&&p.root===part.root+'/'));
  assert.ok(project.packOptions.include.some(r=>r.value===part.filePath));
  const data=fs.readFileSync(path.join(root,part.filePath));
  assert.equal(require('node:crypto').createHash('sha256').update(data).digest('hex'),part.sha256);
  assert.ok(data.length<2*1024*1024-8192);
 }
 const w=world(),g=new QiaoAdventure(w),plan=buildMinimapGeometry(w).plan;
 g.start();assert.deepEqual(plan.lawns.map(b=>b.id),['inner-pool','west-pool']);
 for(const bed of plan.lawns){
  const water=bed.water,half=water.length/2;
  for(let i=1;i<half;i++){
   const a=water[i],b=water[water.length-i];
   assert.equal(g.canStand((a.x+b.x)/2,(a.z+b.z)/2,.05),false,bed.id+' water');
  }
  for(const path of bed.paths){
   const steps=path.loop?[...path.line,path.line[0]]:path.line;
   Object.assign(g.player,steps[0],{y:.05});g.thresholdStep=null;
   for(const p of steps){
    for(let frame=0;frame<70;frame++){
     const dx=p.x-g.player.x,dz=p.z-g.player.z,d=Math.hypot(dx,dz);
     if(d<.005)break;
     const portion=Math.min(1,.075/d);g.moveBy(dx*portion,dz*portion);
    }
    assert.ok(Math.hypot(g.player.x-p.x,g.player.z-p.z)<.01,path.id);
   }
   for(const [a,b] of path.edges)for(const t of [.2,.8])assert.ok(g.canStand(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,.05),path.id);
  }
 }
});
