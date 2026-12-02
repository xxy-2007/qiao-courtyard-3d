'use strict';
const estate=require('../../utils/qiao-estate');
// The case owns only rules and lightweight overlays. The original renderer,
// collision-aware walking, imported avatar and camera controller remain active.
const {JiangxinCase,DATA,actionLabels}=require('./jiangxin-engine');
const {createJiangxinScene}=require('./jiangxin-scene');
const {ENTRY_GATE,ENTRY_SPAWN,entryPassed}=require('./jiangxin-entry-gate');
const {createExploration}=require('./jiangxin-exploration');
const {projectPoint}=require('./architecture-controller');
const {screenRay}=require('./architecture-picker');
const {buildMinimapGeometry,minimapState,mapViewport}=require('./jiangxin-minimap');
const eventId=e=>e&&e.currentTarget&&e.currentTarget.dataset.id;
const find=(list,id)=>list.find(o=>o.id===id);
const json=v=>JSON.stringify(v);
const initialFinal=()=>({killer:'',routeId:'',purpose:'',recordMeaning:'',evidenceIds:[]});
const emptyExploration=()=>({revision:0,revealedCells:[],cellSize:2,visitedRoomIds:[],visitedAreaIds:[],roomCount:0,roomTotal:0,areaCount:0,areaTotal:0,visitedCount:0,total:0,complete:false,answerSolved:false,nextCheckpoint:null});
const EXPLORATION_INTRO='老匠人顾怀木离世后，修缮交接留下了疑点。你以核验员林砚的身份来到乔家大院，随身只有临时工牌和尺寸核对单。\n先在正门外向护院说明身份与差事，获准后再进入各院调查。你还没有整院地图：每条巷道、每个房间都要亲自走到，沿途见闻才会记入踏勘草图。待走遍全院，再把这些片段拼成完整院图。';
const nodeLayout={MAP_EAST:[81,19],MAP_COURT:[72,54],MAP_EAVE:[49,27],MAP_DOOR:[31,54],MAP_WORKSHOP:[10,25],MAP_OUTSIDE:[65,88]};
function shot(p,high){return {target:[p.x,p.y+(high?2.7:1.1),p.z],azimuth:.85,elevation:high?.32:.72,distance:high?8:10};}
function rayBox(ray,target){const p=target.position,h=target.halfSize||[.35,.5,.35],o=ray.origin,d=ray.direction,c=[p.x,p.y,p.z];let low=0,high=Infinity;for(let i=0;i<3;i++){const a=c[i]-h[i],b=c[i]+h[i];if(Math.abs(d[i])<1e-8){if(o[i]<a||o[i]>b)return null;continue;}let l=(a-o[i])/d[i],r=(b-o[i])/d[i];if(l>r)[l,r]=[r,l];low=Math.max(low,l);high=Math.min(high,r);if(low>high)return null;}return high>0?low:null;}
function nextTarget(g){
 if(!entryPassed(g))return ENTRY_GATE.id;
 if(!g.flags.has('FLAG_PASSED_INNER'))return 'GATE_INNER';
 if(g.clueState('CLUE_WORKSHOP_USE')!=='DEEP_UNLOCKED')return 'CLUE_WORKSHOP_USE';
 if(!g.items.has('ITEM_KEY_ARCHIVE'))return 'NPC_CLERK';
 if(!g.gateOpen('GATE_ARCHIVE'))return 'GATE_ARCHIVE';
 if(g.clueState('CLUE_ARCHIVE_REGISTER')!=='DEEP_UNLOCKED')return 'CLUE_ARCHIVE_REGISTER';
 if(!g.items.has('ITEM_MIRROR'))return 'NPC_YOUNG';
 if(g.clueState('CLUE_DOUGONG_RECORD')!=='DEEP_UNLOCKED')return 'CLUE_DOUGONG_RECORD';
 if(!g.items.has('ITEM_LEDGER_SLIP'))return 'NPC_CLERK';
 if(!g.gateOpen('GATE_PATTERN'))return 'GATE_PATTERN';
 if(g.clueState('CLUE_BRICK_CACHE')!=='DEEP_UNLOCKED')return 'CLUE_BRICK_CACHE';
 if(g.clueState('CLUE_CRAFTSMEN_NAMES')!=='DEEP_UNLOCKED')return 'CLUE_CRAFTSMEN_NAMES';
 for(const id of ['CLUE_DOOR_DIRECTION','CLUE_GATE_SCOPE','CLUE_EAVE_ROUTE','CLUE_SCREEN_SIGHT'])if(g.clueState(id)!=='DEEP_UNLOCKED')return id;
 if(!g.conclusions.has('CONCLUSION_TRUE_ROUTE'))return '@map';
 const unheard=DATA.testimonies.find(t=>!g.flags.has(t.hearing.grantFlag));
 if(unheard)return unheard.npcId;
 const t=DATA.testimonies.find(t=>!g.conclusions.has(t.refutation.grantsConclusionId)&&g.check(t.refutation.conditions));
 if(t)return t.npcId;
 if(!g.flags.has('FLAG_TOOL_SURRENDER_ORDER'))return 'NPC_MASTER';
 for(const id of ['CLUE_INJURY_FRAGMENT','CLUE_BROKEN_RULER','CLUE_CUSTODY_RECEIPT'])if(g.clueState(id)!=='DEEP_UNLOCKED')return id;
 for(const n of DATA.npcs){if(n.id==='NPC_STEWARD')continue;const a=DATA.npcInteractions.find(a=>a.npcId===n.id&&['ASK_CONTINUOUS_TIME','ASK_SEAL_AND_LAMP'].includes(a.topicId));if(a&&!g.check(a.effects.grantFlags?{flagsAll:a.effects.grantFlags}:{}))return n.id;}
 const record=DATA.recordVerifications.find(r=>!g.check({flagsAll:r.effects.grantFlags}));
 if(record)return 'RECORD_'+record.id;
 if(g.clueState('CLUE_ALIBI_RECORDS')!=='DEEP_UNLOCKED')return 'CLUE_ALIBI_RECORDS';
 const remaining=DATA.testimonies.find(t=>!g.conclusions.has(t.refutation.grantsConclusionId));
 return remaining?remaining.npcId:'@final';
}
function mapLines(patches){
 const lines=[['MAP_EAST','MAP_COURT',true],['MAP_COURT','MAP_OUTSIDE',true],['MAP_EAVE','MAP_DOOR',!!patches.MAP_FIX_PATH],['MAP_DOOR','MAP_WORKSHOP',!!patches.MAP_FIX_DOOR],['MAP_COURT','MAP_EAVE',!!patches.MAP_FIX_PATH]];
 return lines.map(([a,b,done])=>{const x=nodeLayout[a],y=nodeLayout[b],dx=y[0]-x[0],dy=(y[1]-x[1])*.5;return {id:a+b,done,style:'left:'+x[0]+'%;top:'+x[1]+'%;width:'+Math.hypot(dx,dy)+'%;transform:rotate('+Math.atan2(dy,dx)+'rad);'};});
}
function attachJiangxinPage(base){
 const original={...base};
 base.data={...base.data,jiangxinMode:false,jxPanel:'',jxStarted:false,jxTitle:DATA.title,jxIntro:DATA.opening.text,jxBoundary:DATA.authoring.contentBoundary,jxTime:'',jxPhase:'DAY',jxCount:0,jxMapCount:0,jxRefuted:0,jxObjective:'',jxNear:null,jxPins:[],jxLocations:[],jxBookClues:[],jxPeople:[],jxItems:[],jxEvidence:[],jxFeedback:'',jxTarget:null,jxActions:[],jxTopics:[],jxText:'',jxKnowledge:'',jxDeep:false,jxMissing:[],jxIdentities:DATA.identityOptions,jxPretexts:DATA.pretextOptions,jxIdentity:'',jxPretext:'',jxGate:null,jxTestimony:null,jxTestimonyOptions:[],jxLine:'',jxSelectedEvidence:[],jxMapNodes:[],jxMapLines:[],jxCorrections:[],jxCorrection:null,jxMapPair:[],jxMapValue:'',jxFinalQuestions:DATA.finale.questions.map(q=>({id:q.id,prompt:q.prompt,options:q.options})),jxFinal:initialFinal(),jxFinalReady:false,jxFinalMissing:[],jxRouteOptions:[{id:DATA.map.correctedRoute.id,label:'东房 → 本院院心／檐下 → 朝院内的西厢门 → 工房'},{id:'ROUTE_OUTSIDE',label:'东房 → 上锁的院外甬道 → 西厢外墙'},{id:'ROUTE_ROOF',label:'东房 → 跳越高屋顶 → 工房'}],jxEndingTitle:'',jxEndingLines:[],jxEndingIndex:0,jxEndingLine:'',jxEndingSpeaker:'',jxEndingDone:false,jxSignature:'后来人',jxSigned:false,jxActiveRecord:null,jxRecords:[],jxBookTab:'clues',jxMode:'ground'};
 Object.assign(base.data,{jxNearby:[],jxShowAll:false,jxTimeline:[],jxMiniRooms:[],jxMiniRegions:[],jxMiniPeople:[],jxMiniPlayerStyle:'',jxMiniTarget:null,jxMiniZoom:1,jxMiniTransform:'',jxMiniPlace:'院落导航'});
 Object.assign(base.data,{jxExploration:emptyExploration(),jxMapVisible:false,jxWholeMapAvailable:false,jxPlanAnswer:'',jxPlanFeedback:'',jxPlanScope:'在中堂核心六院',jxPlanQuestion:'在中堂核心六院的整体布局像什么字？'});
 base.data.jxIntro=EXPLORATION_INTRO;
 Object.assign(base,{
  onLoad(options){const caseEntry=options&&['jiangxin-act1','jiangxin','1'].includes(options.case);original.onLoad.call(this,caseEntry?{...options,case:'jiangxin-act1'}:options);if(caseEntry){let saved,signature;try{saved=wx.getStorageSync(DATA.storageKey);signature=wx.getStorageSync(DATA.storageKey+'-signature');}catch(e){}this._jxSaved=saved;this._jxRestored=false;this.jiangxinExploration=null;this.jiangxinGame=new JiangxinCase(saved);this._jxNeedsEntryPrompt=this.jiangxinGame.started&&!entryPassed(this.jiangxinGame);this._jxResumeEnding=this.jiangxinGame.complete;this._jxCache={};this.setData({jiangxinMode:true,caseMode:false,showGuide:false,jxSignature:typeof signature==='string'?signature.slice(0,20):'后来人',jxSigned:!!signature,jxStarted:this.jiangxinGame.started,jxPanel:this.jiangxinGame.started?'':'intro',jxExploration:emptyExploration(),jxMapVisible:false,jxWholeMapAvailable:false,jxPlanAnswer:'',jxPlanFeedback:''});}},
  refresh(force){if(!this.data.jiangxinMode)return original.refresh.call(this,force);if(!this.viewer||!this.controller||!this.game)return;this.jxEnsureScene();this.refreshJiangxin(force);if(this.data.jxPanel)this.jxSyncPanelRendering(!!force);},
  onFrame(){if(!this.data.jiangxinMode)return original.onFrame.call(this);if(!this._alive||!this._visible||!this.data.ready||!this.viewer||!this.controller||!this.jiangxinGame)return;if(this.data.jxPanel){if(!this.viewer.paused)this.jxSyncPanelRendering(false);return;}const now=Date.now();if(now-this._lastUI<170)return;this._lastUI=now;this.jxEnsureScene();if(this.data.jxPanel)return;const gained=this.jiangxinGame.visit(this.jxContext());if(gained.length)this.notice('实地路线已记录：'+gained.map(id=>actionLabels[id]).join('、'));this.jxVisitExploration();this.refreshJiangxin(false);if(this.jxMaybePromptPlan())return;if(now-this._lastSaved>5000)this.save();},
  renderExtras(frame,time){const stats=original.renderExtras.call(this,frame,time);if(this.jiangxinScene){this.jiangxinScene.tick(.016,time);const s=this.jiangxinScene.render(frame,time)||{};stats.triangles+=s.triangles||0;stats.drawCalls+=s.drawCalls||0;}return stats;},
  save(){if(!this.data.jiangxinMode)return original.save.call(this);if(this.jiangxinGame)try{const p=this.controller&&this.controller.mode==='roof'?this.controller.groundPosition:(this.viewer?.game?.groundSavePosition?.()||this.viewer?.game?.player),exploration=this.jiangxinExploration?this.jiangxinExploration.snapshot():this._jxSaved&&this._jxSaved.exploration;const saved={...this.jiangxinGame.snapshot(),layoutVersion:this.viewer&&this.viewer.model?this.viewer.model.layoutVersion:this._jxSaved&&this._jxSaved.layoutVersion,...(p?{player:{...p}}:{}),...(exploration?{exploration}: {})};if(!p&&this._jxSaved&&this._jxSaved.player)saved.player=this._jxSaved.player;wx.setStorageSync(DATA.storageKey,saved);this._jxSaved=saved;this._lastSaved=Date.now();}catch(e){this.notice('调查进度未能保存，请保留当前页面。');}},
  disposeScene(){if(this.data.jiangxinMode&&this.jiangxinGame)this.save();this.jxCancelPanelPreview();this._jxPausedViewer=null;this.jxStopEnding();if(this.jiangxinScene)this.jiangxinScene.destroy();this.jiangxinScene=null;this.jiangxinExploration=null;this._jxMinimap=null;this._jxRestored=false;this._jxEndingLit=false;this._jxPlanPrompted=false;this._jxCache={};original.disposeScene.call(this);},
  onHide(){this.jxCancelPanelPreview();this.jxStopEnding();original.onHide.call(this);},
  onShow(){original.onShow.call(this);if(this.data.jiangxinMode){this.jxSyncPanelRendering(true);if(this.data.jxPanel==='ending'&&!this.data.jxEndingDone)this.jxScheduleEnding();}},
  blocked(){return original.blocked.call(this)||this.data.jiangxinMode&&(!this.jiangxinGame||!this.jiangxinGame.started||!!this.data.jxPanel);},
  closePanels(refresh){if(this.data.jiangxinMode)return this.jxClose();return original.closePanels.call(this,refresh);},
  onInspect(){if(this.data.jiangxinMode)return this.jxInspectNear();return original.onInspect.call(this);},
  switchMode(mode){if(this.data.jiangxinMode)return this.jxSetMode(mode);return original.switchMode.call(this,mode);},
  onToggleScan(){if(this.data.jiangxinMode){this.setData({jxShowAll:!this.data.jxShowAll});this.refreshJiangxin(false);return;}return original.onToggleScan.call(this);},
  onCanvasTouchStart(e){if(this.data.jiangxinMode&&this.data.jxPanel)return;return original.onCanvasTouchStart.call(this,e);},
  onCanvasTouchEnd(e){if(!this.data.jiangxinMode)return original.onCanvasTouchEnd.call(this,e);const g=this._gesture;if(this.data.jxPanel){this._gesture=null;return;}if(g&&!g.moved&&!this.canvasTouches(e).length){const x=g.last.x-(this.rect.left||0),y=g.last.y-(this.rect.top||0),target=this.jxPickTarget(x,y);if(target){this._gesture=null;this.jxHandleTarget(target.id);return;}}return original.onCanvasTouchEnd.call(this,e);},
  onShareAppMessage(){return this.data.jiangxinMode?{title:'匠心遗恨｜亲历乔家大院的建筑推理',path:'/pages/qiaoarchitecture/qiaoarchitecture?case=jiangxin-act1'}:original.onShareAppMessage.call(this);},
  jxContext(extra){return {...{player:this.viewer&&this.viewer.game.player,mode:this.controller&&this.controller.mode,world:this.viewer&&this.viewer.model},...(this._jxViaGate?{viaGateId:this._jxViaGate}:{}),...(extra||{})};},
  jxEnsureScene(){if(!this._jxRestored){const v=this.viewer,s=this._jxSaved&&(this._jxSaved.layoutVersion===estate.version?this._jxSaved.player:estate.migratePoint(this._jxSaved.player)),valid=s&&[s.x,s.y,s.z].every(Number.isFinite)&&v.game.canStand(s.x,s.z,v.game.floorAt(s.x,s.z)),p=!entryPassed(this.jiangxinGame)?ENTRY_SPAWN:valid?s:this.jiangxinGame.location('L_ENTRY').position;this.game.setMode('ground');this.controller.setMode('ground');if(this.game.toggleXray)this.game.toggleXray(false);if(this.controller.setXray)this.controller.setXray(false);Object.assign(v.game.player,p,{y:v.game.floorAt(p.x,p.z)});v.game.updateLocation();this.controller.groundPosition={...v.game.player};this.controller.current=null;this._jxRestored=true;}if(!this.jiangxinScene){this.jiangxinScene=createJiangxinScene(this.viewer,DATA);const oldAnimation=this.controller.callbacks.hasAnimation;this.controller.callbacks.hasAnimation=()=>!!(oldAnimation&&oldAnimation())||!!(this.jiangxinScene&&this.jiangxinGame.started&&this.jiangxinScene.isAnimating());}this.jiangxinScene.update(this.jiangxinGame);if(!this.jiangxinExploration){this.jiangxinExploration=createExploration(this.viewer.model,this._jxSaved&&this._jxSaved.exploration,this._jxSaved&&this._jxSaved.layoutVersion!==estate.version?estate.migratePoint:null);this._jxPlanPrompted=this.jiangxinExploration.state().answerSolved;}if(this._jxNeedsEntryPrompt&&this.jiangxinGame.started&&!entryPassed(this.jiangxinGame)){this._jxNeedsEntryPrompt=false;this.jxHandleTarget(ENTRY_GATE.id);}if(this._jxResumeEnding&&entryPassed(this.jiangxinGame)&&this.jxExplorationState().complete&&this.jxExplorationState().answerSolved&&!this.data.jxPanel){this._jxResumeEnding=false;this.jxPrepareEnding(false);}},
  jxExplorationState(){return this.jiangxinExploration?this.jiangxinExploration.state():emptyExploration();},
  jxVisitExploration(){if(!this.jiangxinExploration||!this.viewer||!this.controller)return;const before=this.jxExplorationState(),r=this.jiangxinExploration.visit(this.viewer.game.player,{mode:this.controller.mode,admitted:!!(this.jiangxinGame.started&&entryPassed(this.jiangxinGame))});if(r.complete&&!before.complete)this.save();return r;},
  jxMaybePromptPlan(){const s=this.jxExplorationState();if(this.data.jxPanel||this._jxPlanPrompted||!entryPassed(this.jiangxinGame)||!s.complete||s.answerSolved)return false;this._jxPlanPrompted=true;this.setData({jxPlanFeedback:'你已亲自走遍各处，完整院图已经绘成。请聚焦在中堂核心六院，观察它们的组合布局，再输入你的发现。'});this.jxOpenMinimap();return true;},
  jxTargets(){const g=this.jiangxinGame;if(!g)return [];const targets=g.targets();return entryPassed(g)?targets:targets.filter(t=>t.id===ENTRY_GATE.id||t.id===ENTRY_GATE.guardId);},
  jxPickTarget(x,y){const frame=this.viewer.cameraFrame(),ray=screenRay(frame,{width:this.viewer.cssWidth,height:this.viewer.cssHeight},x,y);if(!ray)return null;const p=this.viewer.game.player,targets=this.jxTargets(),visual=this.jiangxinScene?this.jiangxinScene.targets():[],hits=visual.map(t=>({t,distance:rayBox(ray,t)})).filter(h=>h.distance!==null&&targets.some(t=>t.id===h.t.id)).sort((a,b)=>a.distance-b.distance);if(hits.length)return targets.find(t=>t.id===hits[0].t.id);let best=null;for(const t of targets){const a=t.position,q=projectPoint(frame,{x:a.x,y:a.y+(t.kind==='npc'?1:.5),z:a.z},this.viewer.cssWidth,this.viewer.cssHeight);if(!q||!q.visible||Math.hypot(q.x-x,q.y-y)>25)continue;const d=Math.hypot(q.x-x,q.y-y),near=Math.hypot(a.x-p.x,a.z-p.z);if(!best||d<best.distance)best={...t,distance:d,near};}return best;},
  refreshJiangxin(force){const g=this.jiangxinGame,s=g.getState(),ctx=this.jxContext(),frame=this.viewer.cameraFrame(),p=ctx.player,targets=this.jxTargets();
   const nearby=targets.map(t=>({...t,distance:Math.hypot(t.position.x-p.x,t.position.z-p.z)})).filter(t=>t.distance<2.25).sort((a,b)=>a.distance-b.distance);
   const valid=nearby.filter(t=>g.canInteract(t.id,ctx).ok),next=nextTarget(g),near=valid.find(t=>t.id===this._jxPreferred)||valid.find(t=>t.id===next)||valid.find(t=>t.kind==='gate'&&!g.gateOpen(t.id))||valid[0];
   const pins=targets.filter(t=>t.id===next||t.id===this._jxDestination||this.data.jxShowAll&&Math.hypot(t.position.x-p.x,t.position.z-p.z)<15||near&&near.id===t.id).slice(0,7).map(t=>{const q=projectPoint(frame,{x:t.position.x,y:t.position.y+(t.kind==='npc'?1.9:.8),z:t.position.z},this.viewer.cssWidth,this.viewer.cssHeight);return q&&q.visible&&q.y>82&&q.y<this.viewer.cssHeight-105&&!(q.y<220&&(q.x<172||q.x>this.viewer.cssWidth-235))?{id:t.id,label:t.label,near:!!(near&&near.id===t.id),style:'left:'+Math.round(q.x)+'px;top:'+Math.round(q.y)+'px;'}:null;}).filter(Boolean);
   const patch={jxStarted:s.started,jxPhase:s.phase,jxTime:'第'+s.day+'日 · '+s.time+' '+s.timeLabel,jxCount:s.clueCount,jxMapCount:s.mapCount,jxRefuted:s.refutedCount,jxObjective:s.objective,jxNear:near?{id:near.id,label:near.label,kind:near.kind}:null,jxNearby:valid.map(t=>({id:t.id,label:t.label,kind:t.kind})),jxPins:pins,jxItems:s.items,jxBookClues:s.clues.map(c=>({...c,stateLabel:c.state==='DEEP_UNLOCKED'?'已核实':'待深入',deep:c.state==='DEEP_UNLOCKED'})),jxPeople:s.npcs.map(n=>({...n,place:(g.location(g.npc(n.id).locationId)||{}).name||'院内'})),jxEvidence:s.evidence.map(a=>({...a,selected:this.data.jxSelectedEvidence.includes(a.id),finalSelected:this.data.jxFinal.evidenceIds.includes(a.id)})),jxFinalReady:s.finalReady,jxFinalMissing:s.missingFinal,jxMode:this.controller.mode,jxTestimonyOptions:DATA.testimonies.map(t=>({id:t.id,title:t.title,npcId:t.npcId,name:g.npc(t.npcId).name,heard:g.flags.has(t.hearing.grantFlag),done:g.conclusions.has(t.refutation.grantsConclusionId)})),jxLocations:targets.filter(t=>t.kind==='gate'||t.kind==='record'||t.kind==='observation').map(t=>({id:t.id,label:t.label,kind:t.kind}))};
   patch.jxTimeline=s.timeline||[];
   if(!this._jxMinimap){this._jxMinimap=buildMinimapGeometry(this.viewer.model);patch.jxMiniRooms=this._jxMinimap.rooms;patch.jxMiniRegions=this._jxMinimap.regions;}
   const mapState=minimapState(this._jxMinimap.bounds,p,targets,this._jxDestination||next);
   patch.jxMiniPlayerStyle=mapState.playerStyle;patch.jxMiniPlayerWorld=mapState.playerWorld;patch.jxMiniTarget=mapState.target;patch.jxMiniPeople=mapState.people;
   patch.jxMiniPlace=(this.viewer.game.room&&this.viewer.game.room.name)||'院落导航';
   const exploration=this.jxExplorationState();patch.jxExploration=exploration;patch.jxMapVisible=entryPassed(g)&&exploration.revealedCells.length>0;patch.jxWholeMapAvailable=entryPassed(g)&&exploration.complete;
   const explorationMissing=[];if(!exploration.complete)explorationMissing.push('尚需亲自踏勘全部房间与院落');else if(!exploration.answerSolved)explorationMissing.push('尚未回答完整院图的字形问题');
   patch.jxFinalMissing=s.missingFinal.concat(explorationMissing);patch.jxFinalReady=s.finalReady&&exploration.complete&&exploration.answerSolved;
   patch.jxSill=this.controller.mode==='ground'&&entryPassed(g)?this.viewer.game.nearbyThreshold?.()?.id||'':'';
   if(entryPassed(g)&&next==='@map'&&!exploration.complete)patch.jxObjective='继续踏勘未到访的房间与院落，再据整院图核对案图。';
   this._jxCache=this._jxCache||{};const delta={};for(const k of Object.keys(patch)){const value=json(patch[k]);if(force||this._jxCache[k]!==value){delta[k]=patch[k];this._jxCache[k]=value;}}if(Object.keys(delta).length)this.setData(delta);
   if(this.fx)this.fx.setState({scan:false,weather:'sun',currentId:'',mode:this.controller.mode,unlocked:[],completion:false});
   // New scene draws shared breathing rings in one batch. Do not allocate or
   // replace the original renderer's target meshes on every UI refresh.
   if(this.jiangxinScene)this.jiangxinScene.update(g);
  },
  jxBegin(){this.jiangxinGame.start();this.game.setMode('ground');this.controller.setMode('ground');this.setData({jxPanel:'',showGuide:false});this.jxSyncPanelRendering(false);this.jxEnsureScene();this.refreshJiangxin(false);this.save();if(!entryPassed(this.jiangxinGame)){this._jxNeedsEntryPrompt=false;this.jxHandleTarget(ENTRY_GATE.id);this.notice('先在大院正门外报身份、核对差事，登记后才能入院。');}else this.notice('登记已完成。点地行走，走近金色标记后轻触调查。');},
  jxClose(){this.jxStopEnding();this.clearInput();this._jxViaGate=null;this._jxDestination=null;if(this.controller)this.controller.clearFocus();this.setData({jxPanel:'',jxFeedback:'',jxSelectedEvidence:[],jxTarget:null});this.jxSyncPanelRendering(false);if(this.viewer)this.refreshJiangxin(false);},
  jxCancelPanelPreview(){clearTimeout(this._jxPanelFrameTimer);this._jxPanelFrameTimer=null;},
  jxSyncPanelRendering(preview){
   this.jxCancelPanelPreview();const v=this.viewer;if(!this.data.jiangxinMode||!v)return;
   if(!this.data.jxPanel){const owned=this._jxPausedViewer===v;this._jxPausedViewer=null;if(owned&&this._alive&&this._visible&&this.data.ready&&!this.data.error)v.resume();return;}
   this._jxPausedViewer=v;if(!v.paused)v.pause();
   // Dialogue owns the foreground. Render at most one still of the focused
   // object after the panel is painted; never keep the full courtyard running
   // behind text. DevTools moves its native canvas offscreen for these panels.
   const panel=this.data.jxPanel;
   if(!preview||this.data.nativeDesktopLayout||!this._alive||!this._visible||!this.data.ready||!['npc','clue','gate','record','observation','nearby','ending'].includes(panel))return;
   this._jxPanelFrameTimer=setTimeout(()=>{
    this._jxPanelFrameTimer=null;if(!this._alive||!this._visible||!this.data.ready||this.data.error||this.viewer!==v||v.disposed||this.data.jxPanel!==panel||!v.paused)return;
    try{this.controller.settleCamera();v.render();}catch(e){this.fail(e);}
   },80);
  },
  jxSetPanel(panel,patch){this.clearInput();this.setData({jxPanel:panel,jxFeedback:'',...(patch||{})});this.jxSyncPanelRendering(true);},
  jxFeedback(r){this.setData({jxFeedback:r.message+(r.feedback?'\n'+r.feedback.map(f=>f.message).join('\n'):'')});this.refreshJiangxin(false);this.save();},
  jxOpenTarget(e){this.jxHandleTarget(eventId(e));},
  jxCrossThreshold(e){
   if(this.data.jxPanel||this.controller.mode!=='ground'||!entryPassed(this.jiangxinGame))return;
   const v=this.viewer;if(!v.game.crossThreshold(eventId(e)))return this.notice('请在敞开的门洞前站稳再跨。');
   if(v.navigation?.status!=='threshold')v.cancelNavigation();
   this.refreshJiangxin(false);v.requestRender();
  },
  jxRequireEntry(){if(entryPassed(this.jiangxinGame))return true;this.notice('先在大院正门外核对身份与差事，获准入院后再展开调查。');this.jxHandleTarget(ENTRY_GATE.id);return false;},
  jxInspectNear(){if(this.data.jxNear)this.jxHandleTarget(this.data.jxNear.id);else this.notice('走近金色圆环后，点调查或按 E。');},
  jxNearbyPanel(){this.jxSetPanel('nearby',{jxTarget:{label:'附近可调查的对象'},jxText:'同一处可能有多项物证，选择你想观察的对象。'});this.refreshJiangxin(false);},
  jxHandleTarget(id){const g=this.jiangxinGame;if(!g)return;if(!entryPassed(g))id=ENTRY_GATE.id;const t=this.jxTargets().find(t=>t.id===id);if(!t)return;this._jxPreferred=id;const access=g.canInteract(id,this.jxContext());if(!access.ok){if(access.stoppedByGuard){this.notice(access.message);return;}this.jxTrackId(id);return;}this.clearInput();this._jxViaGate=null;this._jxDestination=null;
   if(t.kind==='npc'){const r=g.talk(id,'',this.jxContext());if(!r.ok)return this.notice(r.message);this.jxSetPanel('npc',{jxTarget:t,jxText:r.message,jxTopics:g.topics(id)});this.controller.focusAt(shot(t.position));}
   else if(t.kind==='gate'){const gate=id===ENTRY_GATE.id?ENTRY_GATE:find(DATA.gates,id);this.jxSetPanel('gate',{jxTarget:t,jxGate:{...gate,opened:g.gateOpen(id)},jxIdentity:'',jxPretext:'',jxText:g.gateOpen(id)&&id==='GATE_INNER'?'正门已核验你的工牌与修缮差事，本院凭入院登记直接放行，无需再次盘问。':gate.prompt||'这间档房需要专用钥匙。'});}
   else if(t.kind==='record'){const r=find(DATA.recordVerifications,id.replace(/^RECORD_/,''));this.jxSetPanel('record',{jxTarget:t,jxActiveRecord:r,jxActions:r.actions.map(a=>({id:a,label:actionLabels[a]||a,done:(g.records[r.id]||[]).includes(a)})),jxText:r.source});}
   else if(id==='COMPARE_SCREEN'){this.jxSetPanel('observation',{jxTarget:t,jxText:'从这个院内站位回看西厢。与影壁外的遮挡位置对照，判断护院能否看清门口的人。'});this.controller.focusAt(shot(t.position));}
   else this.jxOpenClue(id);
   this.refreshJiangxin(false);
  },
  jxOpenClue(id){if(!this.jxRequireEntry())return;const g=this.jiangxinGame,c=find(DATA.clues,id),r=g.inspect(id,'',this.jxContext());if(!r.ok)return this.notice(r.message);const t=this.jxTargets().find(t=>t.id===id);this.jxSetPanel('clue',{jxTarget:t,jxText:g.clueState(id)==='DEEP_UNLOCKED'?c.deep.text:c.surface.text,jxKnowledge:c.knowledge||'',jxDeep:g.clueState(id)==='DEEP_UNLOCKED',jxMissing:g.missing(c.conditions),jxActions:g.clueActions(id),jxRecords:id==='CLUE_ALIBI_RECORDS'?DATA.recordVerifications.map(r=>({id:'RECORD_'+r.id,label:actionLabels[r.actions[0]],done:g.check({flagsAll:r.effects.grantFlags})})):[]});this.controller.focusAt(shot(c.position,id==='CLUE_DOUGONG_RECORD'));this.refreshJiangxin(false);this.save();},
  jxClueAction(e){const action=eventId(e),t=this.data.jxTarget;if(!t)return;const g=this.jiangxinGame,a=g.clueActions(t.id).find(a=>a.id===action);if(a&&a.walk){const i=['WALK_ROUTE_START','WALK_COURT_TURN','WALK_ROUTE_END'].indexOf(action),l=g.location(DATA.observationRoutes[0].nodes[i]);this.jxClose();this.jxWalkTo(l.position,'请实际走到'+l.name+'，到达即记下这段通路。');return;}
   if(t.id==='CLUE_SCREEN_SIGHT'&&action==='COMPARE_COURT_STANDPOINT'){this.jxClose();this.jxTrackId('COMPARE_SCREEN');return;}
   const r=g.inspect(t.id,action,this.jxContext());const c=find(DATA.clues,t.id);this.setData({jxText:g.clueState(t.id)==='DEEP_UNLOCKED'?c.deep.text:c.surface.text,jxActions:g.clueActions(t.id),jxDeep:g.clueState(t.id)==='DEEP_UNLOCKED',jxMissing:g.missing(c.conditions)});if(action==='RAISE_VIEW'){this.controller.focusAt(shot(c.position,true));this.jxSyncPanelRendering(true);}this.jxFeedback(r);
  },
  jxObserveCompare(){const r=this.jiangxinGame.inspect('CLUE_SCREEN_SIGHT','COMPARE_COURT_STANDPOINT',this.jxContext());this.jxFeedback(r);},
  jxRecordAction(e){const r=this.data.jxActiveRecord;if(!r)return;const answer=this.jiangxinGame.verify(r.id,eventId(e),this.jxContext());this.setData({jxActions:r.actions.map(a=>({id:a,label:actionLabels[a],done:(this.jiangxinGame.records[r.id]||[]).includes(a)}))});this.jxFeedback(answer);},
  jxTalk(e){const t=this.data.jxTarget;if(!t)return;const r=this.jiangxinGame.talk(t.id,eventId(e),this.jxContext());if(r.ok)this.setData({jxText:r.message,jxTopics:this.jiangxinGame.topics(t.id)});this.jxFeedback(r);},
  jxIdentity(e){this.setData({jxIdentity:eventId(e),jxFeedback:''});},jxPretext(e){this.setData({jxPretext:eventId(e),jxFeedback:''});},
  jxGateSubmit(){const gate=this.data.jxGate;if(!gate)return;const g=this.jiangxinGame,r=gate.type==='KEY_ROOM'?g.unlock(gate.id,this.jxContext()):g.challenge(gate.id,this.data.jxIdentity,this.data.jxPretext,this.jxContext());this.setData({jxGate:{...gate,opened:g.gateOpen(gate.id)}});this.jxFeedback(r);},
  jxCallGuard(){const gate=this.data.jxGate;if(!gate||!gate.guardId)return;if(!entryPassed(this.jiangxinGame))return this.jxHandleTarget(ENTRY_GATE.id);this._jxViaGate=gate.id;const n=this.jiangxinGame.npc(gate.guardId),r=this.jiangxinGame.talk(n.id,'',this.jxContext({viaGateId:gate.id}));if(!r.ok)return this.jxFeedback(r);this.jxSetPanel('npc',{jxTarget:{id:n.id,label:n.name+' · '+n.role,kind:'npc'},jxText:r.message,jxTopics:this.jiangxinGame.topics(n.id)});},
  jxTrack(){const id=nextTarget(this.jiangxinGame);if(id==='@map')return this.jxExplorationState().complete?this.jxMap():this.jxExploreProgress();if(id==='@final')return this.jxFinalPanel();this.jxTrackId(id);},
  jxTrackTap(e){this.jxTrackId(eventId(e));},
  jxWalkTo(p,message){if(this.controller.mode!=='ground'){this.game.setMode('ground');this.controller.setMode('ground');}if(this.controller.walkTo(p))this.notice(message||'正在沿可走通路前往。');else{this.controller.focusAt({...shot(p),distance:17});this.notice('通路仍被墙或门挡住。先到院门办理许可，再从真实门洞进入。');}this.refreshJiangxin(false);},
  jxTrackId(id){if(!entryPassed(this.jiangxinGame))id=ENTRY_GATE.id;const t=this.jxTargets().find(t=>t.id===id);if(!t)return;this.jxClose();this._jxDestination=id;const r=this.jiangxinGame.canInteract(id,this.jxContext());if(r.ok){this.jxHandleTarget(id);return;}this.jxWalkTo(t.position,'沿通路前往：'+t.label+'。到达后点下方调查。');},
  jxSetMode(mode){if(this.viewer?.game?.thresholdCrossing||this.data.jxPanel||!this.controller||!['ground','roof','overview'].includes(mode))return;if(mode!=='ground'&&!entryPassed(this.jiangxinGame)){this.notice('正门尚未登记。请先在门外向护院报身份和差事。');return;}if(mode==='overview'&&!this.jxExplorationState().complete){this.notice('亲自走遍房间与院落后，才能展开全院视角。');return;}this.clearInput();this.game.setMode(mode);this.controller.setMode(mode);this.refreshJiangxin(false);if(mode!=='ground')this.notice('此视角用于观察；调查与对话请回到院中地面。');},
  jxModeTap(e){this.jxSetMode(eventId(e));},jxRecenter(){this.controller.recenter();this.refreshJiangxin(false);},
  jxTimeToggle(){if(!this.jiangxinGame.started||this.data.jxPanel)return;this.clearInput();const phase=this.jiangxinGame.phase==='DAY'?'NIGHT':'DAY';this._jxViaGate=null;const r=this.jiangxinGame.setPhase(phase);this.jxEnsureScene();this.refreshJiangxin(false);this.save();this.notice(r.message);},
  jxBook(){this.jxSetPanel('book',{jxBookTab:'clues'});this.refreshJiangxin(false);},jxBookTab(e){this.setData({jxBookTab:eventId(e)});},
  jxMapViewport(rect,options){return this._jxMinimap&&this.viewer?mapViewport(this._jxMinimap.bounds,rect,this.viewer.game.player,options):null;},
  jxOpenMinimap(){if(!this.jxRequireEntry())return;const s=this.jxExplorationState();if(!s.complete&&!s.revealedCells.length){this.notice('尚未绘出踏勘草图。请先亲自走进院落，地图会随脚步逐步补全。');return;}this._jxMapPan={x:0,y:0};this._jxMapMoved=false;this.jxSetPanel('minimap',{jxMiniZoom:1,jxMiniTransform:'translate(0px,0px) scale(1)'});this.refreshJiangxin(false);},
  jxExploreProgress(){if(!this.jxRequireEntry())return;this._jxMapPan={x:0,y:0};this._jxMapMoved=false;this.jxSetPanel('minimap',{jxMiniZoom:1,jxMiniTransform:'translate(0px,0px) scale(1)'});this.refreshJiangxin(false);},
  jxPlanAnswerInput(e){this.setData({jxPlanAnswer:String(e&&e.detail&&e.detail.value||'').slice(0,20),jxPlanFeedback:''});},
  jxSubmitPlanAnswer(){if(!this.jxRequireEntry())return;const r=this.jiangxinExploration?this.jiangxinExploration.validateAnswer(this.data.jxPlanAnswer):{ok:false,message:'请先亲自完成踏勘。'};this.setData({jxPlanFeedback:r.message});this.refreshJiangxin(false);if(r.ok){this.save();this.notice('在中堂核心六院的字形观察已记录。完整院图可随时翻阅，现在可继续核对案图与结案依据。');}return r;},
  jxRequireWholePlan(){if(!this.jxRequireEntry())return false;if(this.jxExplorationState().complete)return true;this.notice('案图须与亲自绘成的整院图对照。请先走遍尚未到访的房间和院落。');return false;},
  jxMinimapZoom(e){const action=eventId(e),zoom=action==='reset'?1:Math.max(1,Math.min(3,this.data.jxMiniZoom+(action==='in'?.5:-.5)));if(action==='reset')this._jxMapPan={x:0,y:0};this.setData({jxMiniZoom:zoom,jxMiniTransform:'translate('+((this._jxMapPan||{}).x||0)+'px,'+((this._jxMapPan||{}).y||0)+'px) scale('+zoom+')'});},
  jxMinimapStart(e){const ts=e.touches||[];if(!ts.length)return;const xy=t=>({x:t.clientX===undefined?t.x:t.clientX,y:t.clientY===undefined?t.y:t.clientY}),a=xy(ts[0]);this._jxMapMoved=false;this._jxMapGesture={start:a,pan:{...(this._jxMapPan||{x:0,y:0})},zoom:this.data.jxMiniZoom,pinch:ts.length>1?Math.hypot(a.x-xy(ts[1]).x,a.y-xy(ts[1]).y):0};},
  jxMinimapMove(e){const g=this._jxMapGesture,ts=e.touches||[];if(!g||!ts.length)return;const xy=t=>({x:t.clientX===undefined?t.x:t.clientX,y:t.clientY===undefined?t.y:t.clientY}),a=xy(ts[0]);let zoom=this.data.jxMiniZoom,pan=this._jxMapPan||{x:0,y:0};if(ts.length>1){const b=xy(ts[1]),d=Math.hypot(a.x-b.x,a.y-b.y);if(g.pinch)zoom=Math.max(1,Math.min(3,g.zoom*d/g.pinch));this._jxMapMoved=true;}else{const dx=a.x-g.start.x,dy=a.y-g.start.y;if(Math.hypot(dx,dy)>5)this._jxMapMoved=true;pan={x:Math.max(-240,Math.min(240,g.pan.x+dx)),y:Math.max(-200,Math.min(200,g.pan.y+dy))};}this._jxMapPan=pan;this.setData({jxMiniZoom:zoom,jxMiniTransform:'translate('+pan.x+'px,'+pan.y+'px) scale('+zoom+')'});},
  jxMinimapEnd(){this._jxMapGesture=null;},
  jxMinimapTarget(e){if(this._jxMapMoved){this._jxMapMoved=false;return;}this.jxTrackId(eventId(e));},
  jxMap(){if(!this.jxRequireWholePlan())return;this.jxSetPanel('map',{jxMapPair:[],jxMapValue:''});this.jxRefreshMap(this.data.jxCorrection&&this.data.jxCorrection.id);},
  jxRefreshMap(id){const g=this.jiangxinGame,correction=find(DATA.map.corrections,id)||DATA.map.corrections.find(c=>!g.mapPatches[c.id])||DATA.map.corrections[0];this.setData({jxCorrections:DATA.map.corrections.map(c=>({id:c.id,name:c.name,done:!!g.mapPatches[c.id]})),jxCorrection:{id:correction.id,name:correction.name,type:correction.type,manualControl:correction.manualControl,options:correction.options,done:!!g.mapPatches[correction.id],missing:g.missing(correction.conditions)},jxMapNodes:DATA.map.nodes.map(n=>({id:n.id,name:n.id==='MAP_WORKSHOP'&&!g.mapPatches.MAP_FIX_USE?'停用卧房？':n.name,style:'left:'+nodeLayout[n.id][0]+'%;top:'+nodeLayout[n.id][1]+'%;',selected:this.data.jxMapPair.includes(n.id)})),jxMapLines:mapLines(g.mapPatches)});this.refreshJiangxin(false);},
  jxCorrectionTap(e){this.setData({jxMapPair:[],jxMapValue:'',jxFeedback:''});this.jxRefreshMap(eventId(e));},
  jxMapNode(e){const id=eventId(e),pair=this.data.jxMapPair;this.setData({jxMapPair:pair.includes(id)?pair.filter(v=>v!==id):pair.concat(id).slice(-2),jxFeedback:''});const mapId=id==='MAP_DOOR'?'MAP_FIX_DOOR':id==='MAP_WORKSHOP'?'MAP_FIX_USE':null;this.jxRefreshMap(this.data.jxCorrection.type==='WALKABLE_EDGE'?this.data.jxCorrection.id:mapId||this.data.jxCorrection.id);},
  jxMapOption(e){this.setData({jxMapValue:eventId(e),jxFeedback:''});},
  jxPatch(){if(!this.jxRequireWholePlan())return;const c=this.data.jxCorrection;if(!c)return;if(c.type==='WALKABLE_EDGE'&&!(this.data.jxMapPair.includes('MAP_COURT')&&this.data.jxMapPair.includes('MAP_DOOR'))){this.setData({jxFeedback:'请先在图上依次点选要连接的两个真实位置，再提交改注。'});return;}if(c.type!=='WALKABLE_EDGE'&&!this.data.jxMapPair.includes(c.type==='DOOR_ORIENTATION'?'MAP_DOOR':'MAP_WORKSHOP')){this.setData({jxFeedback:'请先在图上点选需要改动的门洞或房名。'});return;}const r=this.jiangxinGame.patch(c.id,this.data.jxMapValue);this.jxFeedback(r);this.jxRefreshMap(c.id);},
  jxTestimonyFromNpc(){const n=this.data.jxTarget,t=n&&DATA.testimonies.find(t=>t.npcId===n.id);if(!t)return this.notice('此人物没有本幕需要逐句反驳的证词。');this.jxOpenTestimony(t.id);},
  jxTestimonyTap(e){this.jxOpenTestimony(eventId(e));},
  jxOpenTestimony(id){if(!this.jxRequireEntry())return;const g=this.jiangxinGame,t=find(DATA.testimonies,id);if(!t)return;this.jxSetPanel('testimony',{jxTestimony:{id:t.id,title:t.title,npcId:t.npcId,npcName:g.npc(t.npcId).name,heard:g.flags.has(t.hearing.grantFlag),lines:t.lines.map(l=>({id:l.id,text:l.text})),done:g.conclusions.has(t.refutation.grantsConclusionId)},jxLine:'',jxSelectedEvidence:[]});this.refreshJiangxin(false);},
  jxTestimonyTrack(){if(this.data.jxTestimony)this.jxTrackId(this.data.jxTestimony.npcId);},
  jxLineTap(e){this.setData({jxLine:eventId(e),jxFeedback:''});},
  jxEvidenceTap(e){const id=eventId(e),a=this.data.jxSelectedEvidence;this.setData({jxSelectedEvidence:a.includes(id)?a.filter(v=>v!==id):a.length<2?a.concat(id):a.slice(1).concat(id),jxFeedback:''});this.refreshJiangxin(false);},
  jxRefute(){const t=this.data.jxTestimony,r=this.jiangxinGame.refute(t.id,this.data.jxLine,this.data.jxSelectedEvidence,this.jxContext());if(r.ok)this.setData({jxTestimony:{...t,done:true}});this.jxFeedback(r);},
  jxFinalPanel(){if(!this.jxRequireEntry())return;this._jxViaGate=null;this.jxSetPanel('final');this.refreshJiangxin(false);},
  jxFinalChoice(e){const field=e.currentTarget.dataset.field,value=eventId(e);if(!['killer','routeId','purpose','recordMeaning'].includes(field))return;this.setData({jxFinal:{...this.data.jxFinal,[field]:value},jxFeedback:''});},
  jxFinalEvidence(e){const id=eventId(e),a=this.data.jxFinal.evidenceIds;this.setData({jxFinal:{...this.data.jxFinal,evidenceIds:a.includes(id)?a.filter(v=>v!==id):a.length<2?a.concat(id):a.slice(1).concat(id)}});this.refreshJiangxin(false);},
  jxSubmitFinal(){if(!this.jxRequireEntry())return;const s=this.jxExplorationState();if(!s.complete||!s.answerSolved){this.setData({jxFeedback:!s.complete?'先亲自走遍房间与院落，拼成完整院图，再提交结案。':'整院图已经绘成，请先写下你观察到的在中堂核心六院布局字形。'});this.refreshJiangxin(false);return;}const r=this.jiangxinGame.submitFinal(this.data.jxFinal);if(r.ok){this.save();this.jxPrepareEnding(true);}else this.jxFeedback(r);},
  jxPrepareEnding(animate){const e=DATA.finale.success,lines=[{speaker:'结案记录',text:e.text},...e.lines,{speaker:'归档',text:'原构件上的一刀一凿、历次修补的来由、曾经在此劳作的人，都有了可以被后来者读懂的记录。'}];this.jxStopEnding();this.jxSetPanel('ending',{jxEndingTitle:e.title,jxEndingLines:lines,jxEndingIndex:0,jxEndingLine:lines[0].text,jxEndingSpeaker:lines[0].speaker,jxEndingDone:!animate});if(this.controller){this.game.setMode('overview');this.controller.setMode('overview');this.viewer.setStoryLighting({phase:'dawn',target:{id:'jiangxin-dawn',x:17.92,y:.05,z:5.7}});this.jxSyncPanelRendering(true);}if(animate)this.jxScheduleEnding();},
  jxScheduleEnding(){this.jxStopEnding();if(!this._alive||!this._visible||this.data.jxEndingDone)return;this._jxEndingTimer=setTimeout(()=>this.jxNextEnding(),6500);},
  jxStopEnding(){clearTimeout(this._jxEndingTimer);this._jxEndingTimer=null;},
  jxNextEnding(){this.jxStopEnding();const i=this.data.jxEndingIndex+1,lines=this.data.jxEndingLines;if(i>=lines.length){this.setData({jxEndingDone:true});return;}this.setData({jxEndingIndex:i,jxEndingLine:lines[i].text,jxEndingSpeaker:lines[i].speaker});this.jxScheduleEnding();},
  jxSkipEnding(){this.jxStopEnding();this.setData({jxEndingDone:true});},
  jxSignature(e){this.setData({jxSignature:String(e.detail.value||'').slice(0,20)});},
  jxSign(){const name=this.data.jxSignature.trim()||'后来人';this.setData({jxSignature:name,jxSigned:true});try{wx.setStorageSync(DATA.storageKey+'-signature',name);}catch(e){}this.notice('归档完成：'+name+'。技术正页、姓名副页与修补地图一并留存。');},
  jxRestart(){
   this.jxStopEnding();this.clearInput();this.jxCancelPanelPreview();
   try{
    if(wx.removeStorageSync){wx.removeStorageSync(DATA.storageKey);wx.removeStorageSync(DATA.storageKey+'-signature');}
    else{wx.setStorageSync(DATA.storageKey,null);wx.setStorageSync(DATA.storageKey+'-signature',null);}
   }catch(e){}
   this._jxSaved=null;this._jxRestored=false;this._jxEndingLit=false;this._jxPlanPrompted=false;this._jxViaGate=null;this._jxDestination=null;this._jxPreferred=null;this._jxNeedsEntryPrompt=false;this._jxResumeEnding=false;this._jxCache={};
   this.jiangxinGame=new JiangxinCase(null);
   this.jiangxinExploration=this.viewer?createExploration(this.viewer.model,null):null;
   if(this.controller&&this.controller.focus)this.controller.clearFocus();
   if(this.viewer){
    if(this.viewer.setStoryLighting)this.viewer.setStoryLighting(null);
    if(this.viewer.setInvestigationLantern)this.viewer.setInvestigationLantern(false);
    if(this.viewer.setHeldInvestigationTool)this.viewer.setHeldInvestigationTool(null);
    if(this.viewer.game&&this.viewer.game.player){this.viewer.game.player.yaw=0;this.viewer.game.player.pitch=0;}
   }
   this.setData({jxSignature:'后来人',jxSigned:false,jxStarted:false,jxMode:'ground',jxNear:null,jxNearby:[],jxExploration:emptyExploration(),jxMapVisible:false,jxWholeMapAvailable:false,jxPlanAnswer:'',jxPlanFeedback:'',jxFeedback:'',jxEndingTitle:'',jxEndingLines:[],jxEndingIndex:0,jxEndingLine:'',jxEndingSpeaker:'',jxEndingDone:false,jxFinal:initialFinal(),jxSelectedEvidence:[],jxMapPair:[],jxMapValue:'',jxIdentity:'',jxPretext:'',jxShowAll:false});
   if(this.viewer&&this.controller&&this.game)this.jxEnsureScene();
   this.jxSetPanel('intro',{jxTarget:null});
   if(this.viewer&&this.controller&&this.game)this.refreshJiangxin(true);
   this.notice('已重置本案进度，可重新核对身份入院。');
  }
 });return base;
}
module.exports={attachJiangxinPage,nextTarget,mapLines,rayBox};
