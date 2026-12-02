'use strict';

// Walking records are independent of the murder case. Camera movement, the
// roof layer and pre-existing case saves never grant a surveyed floor plan.
const {REGIONS}=require('./qiaoArchitectureConfig');
const VERSION=1,CELL_SIZE=2,REVEAL_RADIUS=3.6,MAX_STEP=2.4,PLAYER_RADIUS=.2;
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const copyPoint=p=>({x:finite(p&&p.x),y:finite(p&&p.y,.05),z:finite(p&&p.z)});
const inside=(p,b,m=0)=>p.x>=b.minX+m&&p.x<=b.maxX-m&&p.z>=b.minZ+m&&p.z<=b.maxZ-m;
function boundsOf(world){const b=world.walkBounds||{},s=world.bounds||{},a=s.min||[-30,0,-37.5],z=s.max||[34,8,30.5];return{minX:finite(b.minX,a[0]),maxX:finite(b.maxX,z[0]),minZ:finite(b.minZ,a[2]),maxZ:finite(b.maxZ,z[2])};}
function floorAt(world,x,z){let y=.05;for(const s of world.surfaces||[]){if(!inside({x,z},s))continue;const a=s.axis==='x'?'X':'Z',d=s['max'+a]-s['min'+a],t=d?(a==='X'?x-s.minX:z-s.minZ)/d:0;y=Math.max(y,finite(s.y0,.05)+(finite(s.y1,.05)-finite(s.y0,.05))*t);}return y;}
function blocks(c,y,ignoreGates){return !(ignoreGates&&(c.caseGateId||c.kind==='jiangxin-gate'))&&finite(c.maxY,4)>y+.14&&finite(c.minY,0)<y+1.65;}
function canStand(world,p,ignoreGates){if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!inside(p,boundsOf(world),PLAYER_RADIUS))return false;const y=floorAt(world,p.x,p.z);return !(world.colliders||[]).some(c=>{if(!blocks(c,y,ignoreGates))return false;const b=c.bounds||c,dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);return dx*dx+dz*dz<PLAYER_RADIUS*PLAYER_RADIUS-1e-8;});}
function roomAt(world,p){return (world.rooms||[]).find(r=>inside(p,r.bounds,.06)&&Math.abs(finite(r.floorY,.05)-finite(p.y,.05))<.45)||null;}
function walkSegment(world,a,b){const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.15));for(let i=1;i<=steps;i++){const t=i/steps;if(!canStand(world,{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},false))return false;}return true;}
function lineClear(world,a,b){
 const y=finite(a.y,.05)+1.1,minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minZ=Math.min(a.z,b.z),maxZ=Math.max(a.z,b.z);
 for(const c of world.colliders||[]){if(!['wall','garden-partition','garden-door-jamb','jiangxin-gate'].includes(c.kind)||finite(c.minY,0)>y||finite(c.maxY,4)<y)continue;const r=c.bounds||c;if(r.maxX<minX||r.minX>maxX||r.maxZ<minZ||r.minZ>maxZ)continue;let lo=.001,hi=.999;
  for(const axis of ['X','Z']){const k=axis.toLowerCase(),d=b[k]-a[k],v=a[k];if(Math.abs(d)<1e-9){if(v<r['min'+axis]||v>r['max'+axis]){lo=2;break;}}else{let t0=(r['min'+axis]-v)/d,t1=(r['max'+axis]-v)/d;if(t0>t1)[t0,t1]=[t1,t0];lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(lo>hi)break;}}
  if(lo<=hi)return false;
 }return true;
}
function nearestStand(world,preferred,limit,roomBounds,openAir){
 const ok=p=>inside(p,limit,.22)&&(!roomBounds||inside(p,roomBounds,.22))&&canStand(world,p,true)&&(!openAir||!roomAt(world,p));
 const origin=copyPoint(preferred);origin.y=floorAt(world,origin.x,origin.z);if(ok(origin))return origin;
 for(let radius=.25;radius<=4;radius+=.25){const n=Math.max(12,Math.ceil(radius*20));for(let i=0;i<n;i++){const angle=i/n*Math.PI*2,p={x:origin.x+Math.cos(angle)*radius,z:origin.z+Math.sin(angle)*radius};p.y=floorAt(world,p.x,p.z);if(ok(p))return p;}}
 return null;
}
function buildCheckpoints(world){
 const result=[],walkBounds=boundsOf(world),rooms=world.rooms||[],groups=new Map();
 for(const room of rooms){const p=nearestStand(world,room.visitPoint||{x:(room.bounds.minX+room.bounds.maxX)/2,z:(room.bounds.minZ+room.bounds.maxZ)/2,y:room.floorY},walkBounds,room.bounds,false);
  // Keep every room represented. A bad authoring anchor is reported to callers
  // instead of silently removing a room and granting premature completion.
  result.push({id:'room:'+room.id,roomId:room.id,type:'room',label:room.name||room.id,position:p||copyPoint(room.visitPoint),bounds:{...room.bounds},radius:.92,valid:!!p});
  const match=room.id.match(/^(.*)-(?:main|(?:west|east)-\d+)$/);if(match){const list=groups.get(match[1])||[];list.push(room);groups.set(match[1],list);}
 }
 const addArea=(id,label,p,limit,radius=1.5)=>{const at=nearestStand(world,p,limit||walkBounds,null,true);if(at)result.push({id:'area:'+id,type:'area',label,position:at,radius,valid:true});};
 for(const [id,list] of groups){const region=REGIONS.find(r=>(r.roomPrefixes||[]).includes(id)),b={minX:Math.min(...list.map(r=>r.bounds.minX)),maxX:Math.max(...list.map(r=>r.bounds.maxX)),minZ:Math.min(...list.map(r=>r.bounds.minZ)),maxZ:Math.max(...list.map(r=>r.bounds.maxZ))},p=region?region.center:{x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,y:.05};const name=region?region.name:(list[0].name||id).split(' · ').slice(0,2).join(' · ');addArea(id,name+' · 院心',p,b);}
 const axis=REGIONS.find(r=>r.kind==='axis');if(axis){const b=axis.bounds;for(const [name,x] of [['东段',b.maxX-4],['中段',(b.minX+b.maxX)/2],['西段',b.minX+4]])addArea('axis-'+name,'东西甬道 · '+name,{x,y:.05,z:axis.center.z},b,1.8);}
 const garden=world.garden||{},selected=new Set(['garden-bridge-center','garden-gallery','garden-pergola','garden-hex-pavilion','garden-rockery']);for(const p of garden.inspectionPoints||[])if(selected.has(p.id))addArea(p.id,p.name||p.id,p,walkBounds,1.5);
 return result;
}
function createExploration(world,saved,migrate){
 world=world||{};const checkpoints=buildCheckpoints(world),byId=new Map(checkpoints.map(c=>[c.id,c])),visited=new Set(),cells=new Set(),limits=boundsOf(world),signature=checkpoints.map(c=>c.id+'@'+c.position.x.toFixed(2)+','+c.position.z.toFixed(2)).join('|');let previousPlanAward=false,answer='',last=null,revision=0,distance=0,cachedRevision=-1,cachedCells=[];
 const cellKey=(x,z)=>Math.floor(x/CELL_SIZE)+','+Math.floor(z/CELL_SIZE);
 const validCell=k=>{if(typeof k!=='string'||!/^[-]?\d+,[-]?\d+$/.test(k))return false;const a=k.split(',').map(Number);return inside({x:(a[0]+.5)*CELL_SIZE,z:(a[1]+.5)*CELL_SIZE},limits,-CELL_SIZE);};
 if(saved&&saved.version===VERSION&&saved.worldVersion===world.version&&(saved.signature===signature||migrate)){for(const id of Array.isArray(saved.visitedIds)?saved.visitedIds:[])if(byId.has(id))visited.add(id);for(let k of Array.isArray(saved.cells)?saved.cells:[]){
   if(migrate&&typeof k==='string'&&/^-?\d+,-?\d+$/.test(k)){const [x,z]=k.split(',').map(Number),p=migrate({x:(x+.5)*CELL_SIZE,z:(z+.5)*CELL_SIZE});k=cellKey(p.x,p.z);}
   if(validCell(k))cells.add(k);
  }distance=Math.max(0,finite(saved.distance));
  const priorIds=typeof saved.signature==='string'?saved.signature.split('|').map(k=>k.split('@')[0]):[];
  const oldComplete=migrate&&priorIds.length>=62&&priorIds.every(id=>visited.has(id));
  previousPlanAward=!!saved.previousPlanAward||!!oldComplete;
  if((previousPlanAward||visited.size===checkpoints.length&&checkpoints.length)&&saved.answer==='囍')answer='囍';
 }
 const complete=()=>previousPlanAward||checkpoints.length>0&&visited.size===checkpoints.length&&checkpoints.every(c=>c.valid);
 function reveal(p){let changed=false;const cx=Math.floor(p.x/CELL_SIZE),cz=Math.floor(p.z/CELL_SIZE),r=Math.ceil(REVEAL_RADIUS/CELL_SIZE);for(let ix=cx-r;ix<=cx+r;ix++)for(let iz=cz-r;iz<=cz+r;iz++){const q={x:(ix+.5)*CELL_SIZE,z:(iz+.5)*CELL_SIZE},k=ix+','+iz;if(cells.has(k)||!inside(q,limits,-CELL_SIZE)||Math.hypot(q.x-p.x,q.z-p.z)>REVEAL_RADIUS||!lineClear(world,p,q))continue;cells.add(k);changed=true;}const own=cellKey(p.x,p.z);if(validCell(own)&&!cells.has(own)){cells.add(own);changed=true;}return changed;}
 function visit(player,options){
  options=options||{};const eligible=options.mode==='ground'&&options.admitted!==false&&options.walking!==false&&player&&Number.isFinite(player.x)&&Number.isFinite(player.z)&&Math.abs(finite(player.y,.05)-floorAt(world,player.x,player.z))<.5;
  if(!eligible){last=null;return{changed:false,gained:[],complete:complete()};}const p=copyPoint(player),previous=last;last=p;if(!previous)return{changed:false,gained:[],complete:complete()};const delta=Math.hypot(p.x-previous.x,p.z-previous.z);
  if(delta<.015||delta>MAX_STEP||options.teleported||!walkSegment(world,previous,p))return{changed:false,gained:[],complete:complete()};distance+=delta;let changed=reveal(p);const gained=[];
  for(const c of checkpoints){if(visited.has(c.id)||!c.valid||Math.hypot(p.x-c.position.x,p.z-c.position.z)>c.radius||Math.abs(p.y-c.position.y)>.5)continue;if(c.type==='room'&&!inside(p,c.bounds,.08))continue;if(!lineClear(world,p,c.position))continue;visited.add(c.id);gained.push(c.id);changed=true;}
  if(changed)revision++;return{changed,gained,complete:complete()};
 }
 function state(){
  if(cachedRevision!==revision){cachedCells=[...cells].map(key=>{const [ix,iz]=key.split(',').map(Number);return{key,ix,iz,x:(ix+.5)*CELL_SIZE,z:(iz+.5)*CELL_SIZE,size:CELL_SIZE};});cachedRevision=revision;}
  const roomIds=checkpoints.filter(c=>c.type==='room'&&visited.has(c.id)).map(c=>c.roomId),areaIds=checkpoints.filter(c=>c.type==='area'&&visited.has(c.id)).map(c=>c.id),left=checkpoints.filter(c=>!visited.has(c.id));let next=left[0];if(last){let best=Infinity;for(const c of left){const dx=c.position.x-last.x,dz=c.position.z-last.z,dist=dx*dx+dz*dz;if(dist<best){best=dist;next=c;}}}
  return{version:VERSION,revision,visitedRoomIds:roomIds,visitedAreaIds:areaIds,revealedCells:cachedCells,cellSize:CELL_SIZE,roomCount:roomIds.length,roomTotal:checkpoints.filter(c=>c.type==='room').length,areaCount:areaIds.length,areaTotal:checkpoints.filter(c=>c.type==='area').length,visitedCount:visited.size,total:checkpoints.length,complete:complete(),answerSolved:!!answer,distance,invalidCheckpoints:checkpoints.filter(c=>!c.valid).map(c=>c.id),nextCheckpoint:next?{id:next.id,label:next.label,type:next.type,roomId:next.roomId||null,position:{...next.position}}:null};
 }
 function snapshot(){return{version:VERSION,worldVersion:world.version,signature,visitedIds:[...visited],cells:[...cells],answer,distance,previousPlanAward};}
 function validateAnswer(text){if(!complete())return{ok:false,code:'NOT_READY',message:'先亲自走完尚未到访的房间与院落，再观察完整院图。'};const normalized=String(text||'').normalize('NFKC').replace(/\s+/g,'');if(!['囍','喜喜'].includes(normalized))return{ok:false,code:'TRY_AGAIN',message:'再观察中轴甬道和两侧院落组成的轮廓，写下你看到的字。'};if(!answer){answer='囍';revision++;}return{ok:true,code:'SOLVED',message:'你用自己的脚步补全了院图，也辨认出了院落组合的字形。'};}
 return{visit,state,snapshot,validateAnswer,get revision(){return revision;},get distance(){return distance;}};
}
module.exports={VERSION,CELL_SIZE,buildCheckpoints,createExploration,canStand,lineClear};
