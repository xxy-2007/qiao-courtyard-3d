'use strict';
const {REGIONS,CONFIG}=require('./qiaoArchitectureConfig');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function mapBounds(world){const b=world&&world.bounds||CONFIG.modelBasis.bounds,min=b.min||[-30,-.24,-37.5],max=b.max||[34,8,30.5];return {minX:min[0],maxX:max[0],minZ:min[2],maxZ:max[2]};}
function mapPoint(bounds,p){return {x:clamp((p.x-bounds.minX)/(bounds.maxX-bounds.minX)*100,1,99),y:clamp((p.z-bounds.minZ)/(bounds.maxZ-bounds.minZ)*100,1,99)};}
function rectStyle(bounds,b){const x=(b.minX-bounds.minX)/(bounds.maxX-bounds.minX)*100,y=(b.minZ-bounds.minZ)/(bounds.maxZ-bounds.minZ)*100;return 'left:'+x.toFixed(2)+'%;top:'+y.toFixed(2)+'%;width:'+((b.maxX-b.minX)/(bounds.maxX-bounds.minX)*100).toFixed(2)+'%;height:'+((b.maxZ-b.minZ)/(bounds.maxZ-bounds.minZ)*100).toFixed(2)+'%;';}
function rectangle(b){return b&&['minX','maxX','minZ','maxZ'].every(k=>Number.isFinite(b[k]))&&b.maxX>b.minX&&b.maxZ>b.minZ?{minX:b.minX,maxX:b.maxX,minZ:b.minZ,maxZ:b.maxZ}:null;}
function buildMinimapGeometry(world){
 const bounds=mapBounds(world),rooms=(world.rooms||[]).map(r=>({id:r.id,bounds:rectangle(r.bounds),style:rectStyle(bounds,r.bounds)}));
 const plan={plots:world.plots||[],lawns:world.lawns||[],streets:world.streets||[],rooms:rooms.filter(r=>r.bounds).map(r=>r.bounds),walls:[],water:[],bridges:[],features:[],doors:[]};
 plan.galleries=world.galleryRuns||[];
 plan.courtRoofs=world.courtRoofs||[];
 for(const roof of plan.courtRoofs)if(roof.passage)plan.doors.push(roof.passage);
 // Curved pools supply surveyed-in-game outlines. Other water (including the
 // bridge crossing) continues to use its original collision strips.
 const pools=plan.lawns.filter(b=>b.water&&b.water.length).map(b=>{
  const xs=b.water.map(p=>p.x),zs=b.water.map(p=>p.z);
  return {minX:Math.min(...xs)-.001,maxX:Math.max(...xs)+.001,minZ:Math.min(...zs)-.001,maxZ:Math.max(...zs)+.001};
 });
 // Use physical footprints once, without expanding or traversing render vertices.
 for(const c of world.colliders||[]){const b=rectangle(c.bounds||c);if(!b||c.caseGateId)continue;const kind=c.kind||'';
  if(kind==='garden-water'){
   if(!pools.some(p=>b.minX>=p.minX&&b.maxX<=p.maxX&&b.minZ>=p.minZ&&b.maxZ<=p.maxZ))plan.water.push(b);
  }
  else if(['garden-rock','garden-tree','garden-shrub'].includes(kind))plan.features.push({...b,kind});
  else if(['wall','partition','door-jamb','garden-bank','garden-bridge-rail','garden-column'].includes(kind)&&(c.minY||0)<1.65&&(c.maxY===undefined||c.maxY>.18))plan.walls.push(b);
 }
 for(const s of world.surfaces||[]){const b=rectangle(s);if(b&&s.kind==='garden-bridge')plan.bridges.push(b);}
 for(const r of world.rooms||[]){const d=r.door,b=r.bounds;if(!d||!b)continue;
  const alongX=Math.min(Math.abs(d.z-b.minZ),Math.abs(d.z-b.maxZ))<=Math.min(Math.abs(d.x-b.minX),Math.abs(d.x-b.maxX));
  const half=(d.width||1)/2;plan.doors.push({x1:d.x-(alongX?half:0),z1:d.z-(alongX?0:half),x2:d.x+(alongX?half:0),z2:d.z+(alongX?0:half)});
 }
 return {bounds,rooms,plan,regions:REGIONS.map(r=>{const p=mapPoint(bounds,r.center);return {id:r.id,label:r.shortName,style:rectStyle(bounds,r.bounds),labelStyle:'left:'+p.x+'%;top:'+p.y+'%;'};})};
}
function minimapState(bounds,player,targets,destinationId){const p=mapPoint(bounds,player),yaw=Number.isFinite(player.yaw)?player.yaw*180/Math.PI:0,destination=targets.find(t=>t.id===destinationId);return {playerStyle:'left:'+p.x.toFixed(2)+'%;top:'+p.y.toFixed(2)+'%;transform:translate(-50%,-50%) rotate('+yaw.toFixed(1)+'deg);',playerPoint:p,playerWorld:{x:player.x,z:player.z,yaw:player.yaw||0},target:destination?{id:destination.id,label:destination.label,position:{x:destination.position.x,z:destination.position.z},style:'left:'+mapPoint(bounds,destination.position).x.toFixed(2)+'%;top:'+mapPoint(bounds,destination.position).y.toFixed(2)+'%;'}:null,people:targets.filter(t=>t.kind==='npc').map(t=>{const a=mapPoint(bounds,t.position);return {id:t.id,label:t.label.split(' · ')[0],position:{x:t.position.x,z:t.position.z},style:'left:'+a.x.toFixed(2)+'%;top:'+a.y.toFixed(2)+'%;'};})};}
// Equal X/Z scale preserves the model's proportions. Follow mode deliberately
// does not clamp at the perimeter: the player stays centered at exterior gates.
function mapViewport(bounds,rect,player,options){options=options||{};const follow=options.follow!==false,radius=options.radius||18,zoom=options.zoom||1,pan=options.pan||{x:0,y:0};const scale=follow?Math.min(rect.w,rect.h)/(radius*2):Math.min(rect.w/(bounds.maxX-bounds.minX),rect.h/(bounds.maxZ-bounds.minZ))*zoom;return {scale,centerX:rect.x+rect.w/2+(follow?0:pan.x||0),centerY:rect.y+rect.h/2+(follow?0:pan.y||0),worldX:follow?player.x:(bounds.minX+bounds.maxX)/2,worldZ:follow?player.z:(bounds.minZ+bounds.maxZ)/2};}
function projectMapPoint(view,p){return{x:view.centerX+(p.x-view.worldX)*view.scale,y:view.centerY+(p.z-view.worldZ)*view.scale};}
module.exports={mapBounds,mapPoint,rectStyle,buildMinimapGeometry,minimapState,mapViewport,projectMapPoint};
