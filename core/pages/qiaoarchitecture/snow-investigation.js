'use strict';
const {SCRIPT_DATA}=require('./snow-script');
const {TimeSystem}=require('./snow-time');
const {NPCManager}=require('./snow-npcs');
const {Interactables,roomLampPrefix}=require('./snow-interactables');
const {positionGuardLight}=require('./missing-cast');
const {ALL_TARGETS}=require('./snow-case-engine');
const {ENTRY_GATE_SPEC}=require('./entry-check');
const {resolveLoreTargets}=require('./courtyard-lore');
class Investigation{
 constructor(page,script=SCRIPT_DATA,allTargets=ALL_TARGETS,missing=false){
  this.script=script;this.missing=missing;
  this.page=page;this.state=page.snState;this.clock=new TimeSystem(this.state.phase);
  this.npcs=new NPCManager(page.viewer.model,script,page.viewer.game);this.items=new Interactables(page.viewer.model,this.state,script.objects);
  const simulation=this;
  if(script.actors.some(a=>a.id==='SN_GUARD')){
   this.npcs.keeper={...ENTRY_GATE_SPEC.keeperPosition,get visible(){return !simulation.state.admitted&&!simulation.npcs.get('SN_GUARD')?.visible;}};
  }
  if(missing){
   this.rescuedBody={y:.05,z:5.70,get visible(){return simulation.state.complete;},
    get x(){return 10.99+3.21*(simulation.rescue?simulation.rescue.progress:1);}};
  }
  page.viewer.game.characterBodies=this.npcs.bodies;
  this.byId=new Map(script.objects.map(o=>[o.id,o]));
  this.physical=allTargets.filter(t=>t.kind!=='npc'&&(missing||t.id!=='SN_ROOF'));
  this.loreTargets=resolveLoreTargets(page.viewer&&page.viewer.model);
  this.portals=(page.viewer.model.entrances||[]).map(g=>({id:g.id,kind:'environment',mode:'ground',label:g.name,verb:'辨认门庭',position:g,approach:g,radius:1.35,face:g.face}));
  this.desks=[];
  if(missing)for(const t of script.clues.filter(c=>c.prop==='abacus'||c.prop==='bill')){
    const {x,y,z}=t.position,[w,d]=t.prop==='abacus'?[1.15,.62]:[.65,.47];
    const box={minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y,maxY:y+.84,kind:'evidence-desk'};
    page.viewer.model.colliders.push(box);this.desks.push(box);
  }
  this.lights=this.items.lamps.map(o=>({id:o.id,x:o.position.x,y:2.19,z:o.position.z,radius:5,energy:1.8,color:[1,.49,.19]}));
  this.lights.push({id:'guard',x:0,y:.82,z:0,radius:4.4,energy:1.5,color:[1,.57,.25]});
  const viewer=page.viewer;
  for(const [key,on] of Object.entries(this.state.lamps)){
   if(key.startsWith(roomLampPrefix))viewer.setRoomLight(key.slice(roomLampPrefix.length),on);
  }
  viewer.caseLights=(viewer.atmosphereFX?viewer.atmosphereFX.lights:[]).concat(this.lights);
  this.setPhase(this.state.phase);viewer.caseLighting=this.clock.value;
 }
 setPhase(phase){
  this.state.phase=phase;this.clock.set(phase);this.npcs.setPhase(phase);
  if(this.rescuedBody&&!this.npcs.bodies.includes(this.rescuedBody))this.npcs.bodies.push(this.rescuedBody);
  this.page.viewer.game.settlePlayer?.();
  this.page.viewer.setVisualPreset(phase==='NIGHT'?'night':'day');
  this.page.viewer.localLightsSelected=null;
  this.nightSeconds=0;this.birdSeconds=4;
  if(this.page.sound)this.page.sound.setEnvironment(phase);
 }
 locationName(p){
  const plot=(this.page.viewer.model.plots||[]).find(({bounds:b})=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ);
  if(plot&&plot.id==='zaizhong'&&Math.abs(p.z-11.2)<1.8)return '东西甬道';
  return plot?plot.name:'院外街巷';
 }
 roomLampTarget(){
  const {viewer,controller}=this.page,room=viewer.game.room;
  if(this.state.phase!=='NIGHT'||controller.mode!=='ground'||!room)return null;
  const circuit=viewer.interiorLighting?.rooms.get(room.id);
  if(!circuit||!circuit.lights.length)return null;
  const player=viewer.game.player;
  let lamp=circuit.lights[0],distance=Infinity;
  for(const l of circuit.lights){
   const d=Math.hypot(player.x-l.x,player.z-l.z);
   if(d<distance){distance=d;lamp=l;}
  }
  if(distance>1.65)return null;
  return {id:roomLampPrefix+room.id,roomId:room.id,kind:'environment',mode:'ground',
   verb:circuit.on?'关室内灯':'开室内灯',label:'室内吊灯',position:lamp,
   approach:{x:lamp.x,y:room.floorY??.05,z:lamp.z},radius:1.65};
 }
 targets(){
  const list=this.physical.concat(this.portals,this.items.targets(this.state.phase),this.npcs.targets(),this.state.admitted?this.loreTargets:[]);
  if(!this.state.admitted)list.push({id:ENTRY_GATE_SPEC.id,kind:ENTRY_GATE_SPEC.kind,mode:ENTRY_GATE_SPEC.mode,label:ENTRY_GATE_SPEC.label,verb:ENTRY_GATE_SPEC.verb,position:ENTRY_GATE_SPEC.position,approach:ENTRY_GATE_SPEC.approach,radius:ENTRY_GATE_SPEC.radius});
  const lamp=this.roomLampTarget();if(lamp)list.push(lamp);return list;
 }
 get busy(){return this.whisper!=null||this.discovery!=null||!!this.dawn;}
 tick(dt){
  const page=this.page,viewer=page.viewer,g=this.state,player=viewer.game.player;
  viewer.caseLighting=this.clock.tick(dt);this.items.tick(dt,this.npcs.actors,player);
  const events=this.npcs.tick(dt,{gate:this.items.entryGateBlocked?this.items.entryGateCollider:null,doors:this.items.doors,player,mode:page.controller.mode,lantern:g.lantern,witness:g.clues.has('SN_WITNESS'),lit:p=>this.items.illuminated(p)});
  for(const light of this.lights){
   if(light.id==='guard'){const a=this.npcs.get('SN_GUARD')||this.npcs.get('ARCH_GUARD');light.off=!a;if(a){
    if(this.missing||this.script.id==='architect-murder')positionGuardLight(light,a);
    else {light.x=a.x+.28*Math.cos(a.yaw);light.z=a.z-.28*Math.sin(a.yaw);}
   }}
   else {
    if(light.level==null)light.level=g.lamps[light.id]?1:0;
    light.level+=((g.lamps[light.id]?1:0)-light.level)*Math.min(1,dt*8);
    light.off=light.level<.01;light.energy=1.8*light.level;
   }
  }
  for(const event of events){
   if(event==='alert')page.notice('钱贵回头冷笑：“开灯照路，照样暴露自己。” 他转身回了客房。');
   if(event==='cross'&&g.ash==='laid'){g.ash='spent';page.save();}
   if(event==='witness'&&g.unlock('SN_WITNESS')){
    page.snPublishCase();
    const rec=g.record('SN_WITNESS');
    if(rec&&!this.busy&&typeof page.snPanelOpen==='function')page.snPanelOpen('clue',{snTarget:rec,snFeedback:'偷看确认：钱贵躲在照壁后避开巡逻，已记入案卷。'});
    else page.notice('新证据 · 照壁旁偷看发现');
    if(page.sound)page.sound.playClueFound();
    page.save();
   }
  }
  if(g.phase==='NIGHT'){this.nightSeconds+=dt;if(this.nightSeconds>=25){this.nightSeconds-=25;if(page.sound)page.sound.watchKnock();}}
  else{this.birdSeconds-=dt;if(this.birdSeconds<=0){this.birdSeconds=11;if(page.sound)page.sound.birds();}}
  if(this.rescue){
   const r=this.rescue;
   r.elapsed=Math.min(3.8,r.elapsed+dt);
   if(r.elapsed>.65&&r.progress<1){
    const next=Math.min(1,r.progress+dt/2.2),body=this.rescuedBody;
    if(!this.npcs.obstacle(body,10.99+3.21*next,body.z,body.y,player,body))r.progress=next;
   }
  }
  if(this.dawn&&this.clock.elapsed>=1.2&&(!this.rescue||this.rescue.elapsed>=3.8)){const message=this.dawn;this.dawn=null;page.controller.clearFocus();page.setData({snSubtitle:''});page.snPanelOpen('ending',{snFeedback:message});}
  if(this.discovery!=null){
   this.discovery+=dt;
   if(this.discovery>=.9){this.discovery=null;page.controller.clearFocus();page.snPanelOpen('clue',{snTarget:g.record('SN_ABACUS')});}
  }
  if(this.whisper!=null){this.whisper+=dt;
   const subtitle=this.script.whispers[this.whisper<3.3?0:1];if(page.data.snSubtitle!==subtitle)page.setData({snSubtitle:subtitle});
   if(this.whisper>=6.8){
    this.whisper=null;
    let gained=false;
    if(this.missing){g.overheard=true;g.heard.add('SN_CUI');}
    else gained=g.unlock('SN_EAVES');
    if(page.controller&&page.controller.clearFocus)page.controller.clearFocus();
    page.setData({snSubtitle:''});page.snPublishCase();
    if(page.sound)page.sound.playClueFound();
    page.save();
    if(typeof page.snPanelOpen==='function'){
     if(this.missing){
      const cui=typeof page.snBuildNpcTarget==='function'?page.snBuildNpcTarget('SN_CUI'):g.record('SN_CUI');
      page.snPanelOpen('npc',{snTarget:cui,snFeedback:'偷听确认：崔先生对过三张修缮单，实际只花了1万两。'});
     }else{
      page.snPanelOpen('clue',{snTarget:g.record('SN_EAVES'),snFeedback:gained?'窗下偷听已记入案卷。':'重新查看偷听记录。'});
     }
    }else page.notice(this.missing?'崔先生自言自语已记入证词':'新证据 · 西厢窗下偷听');
   }
  }
 }
 startRescue(reply){
  const p=this.page,door=this.items.doors.get('WEST_DOOR');
  this.rescue={elapsed:0,progress:0};
  this.setPhase('DAWN');door.open=true;this.state.doors.WEST_DOOR=true;
  this.dawn=reply;
  p.snPanelOpen('');p.controller.focusAt({target:[13.18,1.0,5.7],azimuth:Math.PI/2,elevation:.11,distance:3.2});
  p.setData({snSubtitle:'护院拆开西厢夹间木板，里面的人走出来挡住了早晨的阳光。'});
  if(p.sound)p.sound.doorCreak();
 }
 interact(id){
  const p=this.page,g=this.state,sound=p.sound;
  const portal=this.portals.find(g=>g.id===id);
  if(portal){const description=portal.id==='ancestral-entry'?'大门朝东，正对着主路，后面是封死的西墙。':portal.face==='north'?'穿过北门，过街能到宁守堂。':portal.face==='east'?'从这里出门，绕过照壁就能去南街。':'大门朝南，跨过门槛就能进出院子。';
   return p.notice(portal.label+' · '+description);}
  if(this.items.doors.has(id)){
   if(!this.items.toggleDoor(id,p.viewer.game.player))return p.notice('请先退半步再关门。');
   p.viewer.firstPersonHands?.controller.play('door');
   if(sound)sound.doorCreak();
  }else if(id.startsWith(roomLampPrefix)){
   const target=this.roomLampTarget();
   if(!target||target.id!==id)return;
   const on=!p.viewer.interiorLighting.rooms.get(target.roomId).on;
   p.viewer.setRoomLight(target.roomId,on);g.lamps[id]=on;
   if(sound)sound.lampClick();
  }else if(id.startsWith('LAMP')){
   g.lamps[id]=!g.lamps[id];p.viewer.localLightsSelected=null;if(sound)sound.lampClick();
  }else if(id==='CENSER'){
   if(g.ash==='empty'){g.ash='held';p.viewer.setHeldInvestigationTool('ash');p.notice('抓了一把香灰装进纸包。');}else p.notice('香炉里有你拿过的灰痕。');
  }else if(id==='ASH_SITE'){
   if(g.ash==='held'){g.ash='laid';if(p.viewer.heldInvestigationTool==='ash')p.viewer.setHeldInvestigationTool(null);if(sound)sound.scatter();p.notice('你在后屋顶铺下一道香灰。');}
   else if(g.ash==='spent'){
    const r=g.inspect('SN_ROOF');if(!r.panel)return p.notice(r.message);
    if(r.gained&&sound)sound.playClueFound();p.snPanelOpen('clue',{snTarget:g.record('SN_ROOF')});
   }else p.notice(g.ash==='laid'?'香灰还没被踩过。':'屋顶太滑留不住印，可以先铺香灰。');
  }else if(id==='WINDOW'){
   if(this.whisper==null){
    p.clearInput();clearTimeout(p._toastTimer);p.setData({toast:''});this.whisper=0;
    p.controller.focusAt({target:[13.19,1.53,4.02],azimuth:Math.PI/2,elevation:.13,distance:2.9});
    if(sound)sound.heartbeat();
   }
  }else if(id==='SCREEN_HIDE'){
   const phaseTip=g.phase!=='NIGHT'?'白天没人夜巡，先点顶部「夜晚」，再来照壁暗处蹲守。':g.lantern?'手灯还亮着，先点底部「风灯」关灯。':this.items.illuminated(p.viewer.game.player)?'门口灯笼还亮着，先关掉门灯再躲这里。':'已躲好！保持关灯等 3 秒，钱贵过来就会现身。';
   p.notice(phaseTip);
  }
  p.snRefreshField(true);p.snPublishCase();p.save();
 }
 destroy(){const game=this.page.viewer.game;if(game.characterBodies===this.npcs.bodies)game.characterBodies=null;for(const b of this.desks){const arr=this.page.viewer.model.colliders,i=arr.indexOf(b);if(i>=0)arr.splice(i,1);}this.items.destroy();this.page.viewer.caseLights=null;this.page.viewer.caseLighting=null;}
}
module.exports={Investigation};
