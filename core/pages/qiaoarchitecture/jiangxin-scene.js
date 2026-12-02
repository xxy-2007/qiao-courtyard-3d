'use strict';
// Small case-owned meshes share the existing native renderer's world space.
// The authored architectural mesh, avatar and animation buffers stay untouched.
const {REGIONS}=require('./qiaoArchitectureConfig');
const {buildWallOccluders}=require('../../utils/qiao-occlusion');
const {ENTRY_GATE,entryPassed,withEntryGate,guardSchedule}=require('./jiangxin-entry-gate');
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const point=p=>({x:finite(p&&p.x),y:finite(p&&p.y,.05),z:finite(p&&p.z)});
const ids=v=>v instanceof Set?v:new Set(Array.isArray(v)?v:[]);
function phaseOf(state){return state&&state.phase==='NIGHT'?'NIGHT':'DAY';}
function gateOpen(gate,state){
 if(gate.id===ENTRY_GATE.id)return entryPassed(state);
 if(state&&typeof state.gateOpen==='function')return !!state.gateOpen(gate.id);
 const flags=ids(state&&state.flags),permits=ids(state&&state.permits),opened=ids(state&&state.openedGates);
 const result=gate.onUnlock||(gate.validCombinations&&gate.validCombinations[0]&&gate.validCombinations[0].result)||{};
 return opened.has(gate.id)||!!(result.permitId&&permits.has(result.permitId))||(result.grantsFlags||[]).some(f=>flags.has(f));
}
function buildTargets(config,state){
 config=withEntryGate(config);
 const phase=phaseOf(state),locations=new Map(config.locations.map(l=>[l.id,l])),targets=[];
 for(const npc of config.npcs.concat((config.supportCharacters||[]).filter(n=>n.schedule))){const schedule=guardSchedule(npc,state,npc.schedule.find(s=>s.phase===phase)||npc.schedule[0]);if(!schedule)continue;
  const p=point(schedule.position);targets.push({id:npc.id,type:'npc',kind:'npc',label:npc.name,description:npc.role,position:{...p,y:p.y+1.25},interactionAnchor:p,radius:2.6,roomId:schedule.roomId||null,state:schedule.state,activity:schedule.activity||'',halfSize:[.35,.9,.35]});
 }
 for(const gate of config.gates){const loc=locations.get(gate.approachLocationId),p=point(gate.position),anchor=point(loc?loc.position:gate.position);targets.push({id:gate.id,type:'gate',kind:'door',label:gate.name,position:{...p,y:p.y+1.15},interactionAnchor:anchor,radius:2.45,roomId:null,open:gateOpen(gate,state),guardId:gate.guardId||null,halfSize:[Math.max(.25,(gate.collider.maxX-gate.collider.minX)/2),1.15,Math.max(.25,(gate.collider.maxZ-gate.collider.minZ)/2)]});}
 for(const clue of config.clues){const p=point(clue.position),location=locations.get(clue.locationId),target=clue.target&&clue.target.position;const status=state&&state.clueStates&&state.clueStates[clue.id];targets.push({id:clue.id,type:'clue',kind:'clue',label:clue.name,position:target?point(target):{...p,y:p.y+.48},interactionAnchor:p,radius:2.65,roomId:clue.roomId||location&&location.roomId||null,deep:status==='DEEP_UNLOCKED',structure:clue.structure||'',halfSize:clue.target&&clue.target.halfSize||[.3,.4,.3]});}
 return targets;
}
function insideGate(gate,player,world){
 if(!player||Math.abs(finite(player.y)-.05)>1)return false;
 let b;if(gate.roomId){const room=(world.rooms||[]).find(r=>r.id===gate.roomId);b=room&&room.bounds;}else{const region=REGIONS.find(r=>r.id===gate.regionId);b=region&&region.bounds;}
 if(!b||player.x<=b.minX+.03||player.x>=b.maxX-.03||player.z<=b.minZ+.03||player.z>=b.maxZ-.03)return false;
 // The region bounds extend beyond its actual gate plane. Restrict temporary
 // egress to the interior side, otherwise an outside approach would open it.
 if(!gate.roomId)return player.z<gate.position.z-.06;
 return true;
}
function buildOverlayGeometry(config,state,egress){
 config=withEntryGate(config);
 const opaque=[],rings=[],speakers=new Map();let joint=0;
 const gold=[.98,.77,.34],jade=[.30,.76,.69];
 const push=(array,p,n,c,pulse)=>array.push(...p,...n,...c,pulse||0);
 function tri(array,a,b,c,color,pulse){const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],d=Math.hypot(...n)||1;for(const p of[a,b,c])push(array,p,n.map(x=>x/d),color,array===opaque?joint:pulse);}
 function box(x,y,z,w,h,d,color){const v=[];for(const dy of[0,h])for(const dz of[-d/2,d/2])for(const dx of[-w/2,w/2])v.push([x+dx,y+dy,z+dz]);for(const f of[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]){tri(opaque,v[f[0]],v[f[1]],v[f[2]],color,0);tri(opaque,v[f[0]],v[f[2]],v[f[3]],color,0);}}
 function cylinder(x,y,z,r,h,color,sides=10){for(let i=0;i<sides;i++){const a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides,p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r],u=[p[0],y+h,p[2]],v=[q[0],y+h,q[2]];tri(opaque,p,q,v,color);tri(opaque,p,v,u,color);tri(opaque,[x,y+h,z],u,v,color);}}
 function ring(p,r,color,pulse){for(let i=0;i<28;i++){const a=i*Math.PI/14,b=(i+1)*Math.PI/14,at=(angle,radius)=>[p.x+Math.cos(angle)*radius,p.y+.035,p.z+Math.sin(angle)*radius],v=[at(a,r),at(a,r+.045),at(b,r+.045),at(b,r)];tri(rings,v[0],v[1],v[2],color,pulse);tri(rings,v[0],v[2],v[3],color,pulse);}}
 const colors=[[.28,.36,.49],[.40,.22,.22],[.19,.34,.32],[.49,.38,.24],[.31,.27,.43],[.26,.32,.34]],targets=buildTargets(config,state);
 targets.filter(t=>t.type==='npc').forEach((npc,index)=>{const p=npc.interactionAnchor,c=colors[index%colors.length],skin=[.73,.56,.40],dark=[.08,.08,.09];
  // Narrow natural stance: two legs, long coat, hands, neck/head and Qing-style
  // cap. Distinct clothing/sash palettes identify roles without a new GLB.
  const first=opaque.length/10;
  cylinder(p.x-.095,p.y+.04,p.z,.075,.54,dark,7);cylinder(p.x+.095,p.y+.04,p.z,.075,.54,dark,7);
  cylinder(p.x,p.y+.38,p.z,.225,.68,c,10);box(p.x,p.y+.86,p.z,.45,.055,.40,[.57,.48,.31]);
  joint=-.25;
  cylinder(p.x-.29,p.y+.66,p.z,.065,.36,c,7);cylinder(p.x+.29,p.y+.66,p.z,.065,.36,c,7);
  cylinder(p.x-.29,p.y+.59,p.z,.06,.09,skin,7);cylinder(p.x+.29,p.y+.59,p.z,.06,.09,skin,7);
  joint=0;cylinder(p.x,p.y+1.05,p.z,.08,.13,skin,8);
  joint=-.125;cylinder(p.x,p.y+1.15,p.z,.15,.27,skin,10);cylinder(p.x,p.y+1.37,p.z,.17,.12,dark,10);
  box(p.x-.055,p.y+1.29,p.z-.144,.025,.024,.014,dark);box(p.x+.055,p.y+1.29,p.z-.144,.025,.024,.014,dark);
  joint=0;speakers.set(npc.id,{first,count:opaque.length/10-first,position:p,origin:[p.x,p.y,p.z],neck:1.14,shoulder:1.01,side:1,top:1.49});
  ring(p,.39,index===2||index===5?jade:gold,.75);
 });
 for(const gate of config.gates){const b=gate.collider,isOpen=gateOpen(gate,state)||(egress&&egress.has(gate.id)),cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,w=b.maxX-b.minX,d=b.maxZ-b.minZ,h=b.maxY-b.minY;
  if(!isOpen){box(cx,b.minY,cz,w,h,d,[.27,.14,.10]);if(w>d){for(const x of[-.32,.32])box(cx+x,b.minY+h*.43,cz+d*.51,.12,.17,.04,gold);box(cx,b.minY+h*.15,cz+d*.55,w*.9,.08,.045,[.12,.12,.14]);}else{for(const z of[-.28,.28])box(cx+w*.51,b.minY+h*.43,cz+z,.04,.17,.12,gold);}}
  const loc=config.locations.find(l=>l.id===gate.approachLocationId);ring(point(loc?loc.position:gate.position),.46,isOpen?jade:gold,isOpen?.3:1);
 }
 const clueTargets=targets.filter(t=>t.type==='clue');
 const seen=new Set();for(const clue of clueTargets){const p=clue.interactionAnchor,key=p.x.toFixed(2)+','+p.z.toFixed(2);if(!seen.has(key)){ring(p,.31,clue.deep?jade:gold,.5);seen.add(key);}}
 // Authored non-load-bearing demonstration sleeve, never pries apart the roof.
 const dou=config.clues.find(c=>c.id==='CLUE_DOUGONG_RECORD');if(dou&&dou.target){const p=dou.target.position;box(p.x,p.y-.16,p.z,.34,.23,.43,[.39,.24,.13]);box(p.x-.04,p.y+.07,p.z,.27,.09,.34,gold);box(p.x+.18,p.y-.12,p.z,.022,.16,.22,[.81,.76,.61]);ring({...p,y:p.y+.14},.27,gold,1);}
 // Freestanding relief sample placed against the existing wall at its surveyed
 // game anchor. The dark inset and carved branches make the panel identifiable.
 const brick=config.clues.find(c=>c.id==='CLUE_BRICK_CACHE');if(brick&&brick.target){const p=brick.target.position;box(p.x,p.y-.36,p.z,.19,.72,.87,[.36,.37,.35]);box(p.x-.115,p.y-.29,p.z,.035,.59,.69,[.22,.25,.24]);for(let i=0;i<4;i++){box(p.x-.14,p.y-.24+i*.12,p.z-.18+i*.1,.035,.16,.035,[.58,.55,.45]);box(p.x-.15,p.y-.16+i*.12,p.z-.1+i*.1,.038,.05,.13,gold);}ring({...p,x:p.x-.23,y:p.y-.37},.29,gold,.9);}
 // Worktable, ink line tool, tagged sample timber and the archive packet give
 // structural evidence tangible local context rather than only floating text.
 const work=config.locations.find(l=>l.id==='L_WORKSHOP');if(work){const p=work.position;box(p.x-.38,p.y+.55,p.z+.30,.85,.10,.52,[.36,.22,.12]);for(const dx of[-.32,.32])for(const dz of[-.17,.17])box(p.x-.38+dx,p.y,p.z+.30+dz,.065,.55,.065,[.25,.17,.11]);box(p.x-.52,p.y+.66,p.z+.23,.28,.035,.07,[.12,.12,.13]);box(p.x-.19,p.y+.65,p.z+.4,.38,.05,.12,[.55,.36,.18]);}
 return {opaque:new Float32Array(opaque),rings:new Float32Array(rings),targets,speakers,triangles:(opaque.length+rings.length)/30};
}
function createJiangxinScene(viewer,config){
 if(!viewer||!viewer.gl||!config)throw Error('JIANGXIN_SCENE_ARGUMENT');
 config=withEntryGate(config);
 const gl=viewer.gl,world=viewer.model,owned=new Set(),buffers=[],shaders=[];let program=null,destroyed=false,state={phase:'DAY'},key='',data=null,lastPhase=null,egress=new Set();
 const previousLighting=viewer.storyLighting?{phase:viewer.storyLighting.phase,target:viewer.storyLighting.target}:null;
 function release(){for(const b of buffers)gl.deleteBuffer(b);for(const s of shaders)gl.deleteShader(s);if(program)gl.deleteProgram(program);buffers.length=shaders.length=0;program=null;}
 try{program=gl.createProgram();if(!program)throw Error('JIANGXIN_PROGRAM');for(const [type,source]of[[gl.VERTEX_SHADER,'attribute vec3 aPosition;attribute vec3 aNormal;attribute vec3 aColor;attribute float aPulse;uniform mat4 uMatrix;uniform mediump float uTime;uniform float uNight;varying vec3 vColor;void main(){float shade=.48+.52*max(dot(normalize(aNormal),normalize(vec3(-.4,.9,-.3))),0.0);float pulse=(.72+.28*sin(uTime*2.4))*max(0.0,aPulse);vColor=aColor*mix(shade,1.05,pulse);vColor*=mix(1.0,.84,uNight*(1.0-max(0.0,aPulse)));gl_Position=uMatrix*vec4(aPosition,1.0);}'],[gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.0);}']]){const s=gl.createShader(type);if(!s)throw Error('JIANGXIN_SHADER');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('JIANGXIN_COMPILE');gl.attachShader(program,s);}gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('JIANGXIN_LINK');for(let i=0;i<2;i++){const b=gl.createBuffer();if(!b)throw Error('JIANGXIN_BUFFER');buffers.push(b);}}catch(error){release();throw error;}
 const attributes=['aPosition','aNormal','aColor','aPulse'].map(n=>gl.getAttribLocation(program,n)),uniforms={matrix:gl.getUniformLocation(program,'uMatrix'),time:gl.getUniformLocation(program,'uTime'),night:gl.getUniformLocation(program,'uNight')};
 function invalidateCollision(){viewer.chaseObstacles=null;viewer.wallOccluders=buildWallOccluders(world.colliders);viewer.cachedVisibility=null;viewer.requestRender();}
 function synchronize(){
  const nextEgress=new Set(config.gates.filter(g=>g.egressAlwaysAllowed&&insideGate(g,viewer.game&&viewer.game.player,world)).map(g=>g.id));
  const nextKey=phaseOf(state)+'|'+config.gates.map(g=>(gateOpen(g,state)?'1':'0')+(nextEgress.has(g.id)?'e':'-')).join('')+'|'+Object.entries(state.clueStates||{}).filter(([,s])=>s==='DEEP_UNLOCKED').map(([id])=>id).sort().join(',');
  if(nextKey===key)return;key=nextKey;egress=nextEgress;let changed=false;
  for(const gate of config.gates){const current=Array.from(owned).find(c=>c.id===gate.collider.id),shouldClose=!gateOpen(gate,state)&&!egress.has(gate.id);if(shouldClose&&!current){const c={...gate.collider,kind:'jiangxin-gate',caseGateId:gate.id};owned.add(c);world.colliders.push(c);changed=true;}else if(!shouldClose&&current){const i=world.colliders.indexOf(current);if(i>=0)world.colliders.splice(i,1);owned.delete(current);changed=true;}}
  if(changed)invalidateCollision();data=buildOverlayGeometry(config,state,egress);
  if(viewer.game){
   data.bodies=data.targets.filter(t=>t.type==='npc').map(t=>t.interactionAnchor);
   viewer.game.characterBodies=data.bodies;viewer.game.settlePlayer?.();
  }
  for(let i=0;i<2;i++){gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.bufferData(gl.ARRAY_BUFFER,i?data.rings:data.opaque,gl.STATIC_DRAW);}
 }
 const api={
  update(next){if(destroyed)return;state=next||state;const phase=phaseOf(state);if(phase!==lastPhase){lastPhase=phase;if(viewer.setStoryLighting)viewer.setStoryLighting(phase==='NIGHT'?{phase:'night',target:{id:'jiangxin-night',...point(viewer.game&&viewer.game.player)}}:null);}synchronize();},
  tick(){if(!destroyed)synchronize();},
  targets(){return buildTargets(config,state);},
  getData(){return data;},
  speakerMesh(id){const s=!destroyed&&data&&data.speakers.get(id);return s?{...s,buffer:buffers[0]}:null;},
  isAnimating(){return !destroyed;},
  render(frame,time){if(destroyed||!data||!frame)return {triangles:0,drawCalls:0};gl.useProgram(program);gl.uniformMatrix4fv(uniforms.matrix,false,frame.viewProjection);gl.uniform1f(uniforms.time,finite(time)%1000);gl.uniform1f(uniforms.night,phaseOf(state)==='NIGHT'?1:0);
   const previousDepth=typeof gl.isEnabled==='function'?gl.isEnabled(gl.DEPTH_TEST):true,previousCull=typeof gl.isEnabled==='function'?gl.isEnabled(gl.CULL_FACE):false,previousWrite=gl.DEPTH_WRITEMASK!==undefined?gl.getParameter(gl.DEPTH_WRITEMASK):true;gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.depthMask(true);
   let drawCalls=0;for(let j=0;j<2;j++){const a=j?data.rings:data.opaque;if(!a.length)continue;if(j)gl.depthMask(false);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[j]);attributes.forEach((attribute,index)=>{if(attribute<0)return;gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,index===3?1:3,gl.FLOAT,false,40,index===3?36:index*12);});gl.drawArrays(gl.TRIANGLES,0,a.length/10);drawCalls++;}
   attributes.forEach(a=>{if(a>=0)gl.disableVertexAttribArray(a);});gl.depthMask(previousWrite);if(previousDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);if(previousCull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);return {triangles:data.triangles,drawCalls};
  },
  destroy(){if(destroyed)return;destroyed=true;if(viewer.game&&viewer.game.characterBodies===data?.bodies)viewer.game.characterBodies=null;for(const c of owned){const i=world.colliders.indexOf(c);if(i>=0)world.colliders.splice(i,1);}owned.clear();if(!viewer.disposed){invalidateCollision();if(viewer.setStoryLighting)viewer.setStoryLighting(previousLighting);}release();data=null;}
 };
 api.update(state);return api;
}
module.exports={createJiangxinScene,buildTargets,gateOpen,insideGate,buildOverlayGeometry};
