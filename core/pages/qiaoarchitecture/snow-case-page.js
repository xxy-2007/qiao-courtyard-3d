'use strict';

const classicData=require('./snow-case-data').DATA;
const {Investigation}=require('./snow-investigation');
const classicScript=require('./snow-script').SCRIPT_DATA;
const classicEngine=require('./snow-case-engine');
const { createSnowCaseScene } = require('./snow-case-scene');
const { buildMinimapGeometry } = require('./jiangxin-minimap');
const { atlasLabels } = require('./snow-atlas-labels');
const { createExploration } = require('./jiangxin-exploration');
const { roofFootY, projectPoint, pointAtArc, routeLength } = require('./architecture-controller');
const { ENTRY_GATE_SPEC, entryOptions } = require('./entry-check');
const { abacusGuidance, buildCaseGuide } = require('./case-guide');
const { LORE_SITES, LORE_BY_ID } = require('./courtyard-lore');

const dataset = event => event && event.currentTarget && event.currentTarget.dataset || {};
const asId = event => typeof event === 'string' ? event : dataset(event).id;
const eventFor = id => ({ currentTarget:{ dataset:{id} } });
const groundPosition = page => {
  if(page.controller?.mode==='roof')return page.controller.groundPosition;
  const game=page.viewer?.game;
  return game?.groundSavePosition?.()||game?.player;
};
const quantize = n => Math.round(n * 10) / 10;
function nearTarget(page, t) {
  if (!page.viewer || !page.controller || !t || t.mode !== page.controller.mode) return null;
  const p = page.viewer.game.player, a = t.approach;
  if (Math.abs(a.y - p.y) > 1.1) return null;
  if (t.roomId && t.prop !== 'threshold' && t.prop !== 'chain' && (!page.viewer.game.room || page.viewer.game.room.id !== t.roomId)) return null;
  const distance = Math.hypot(a.x - p.x, a.z - p.z);
  return distance <= t.radius ? {id:t.id, label:t.label, kind:t.kind, distance:quantize(distance)} : null;
}
function overviewPins(page,labels) {
  if (page.controller.mode !== 'overview') return [];
  const v = page.viewer, frame = v.cameraFrame();
  return labels.map(t => {
    const q = projectPoint(frame, t.position, v.cssWidth, v.cssHeight);
    return q && q.visible ? {id:t.id, label:t.label, x:Math.round(q.x), y:Math.round(q.y)} : null;
  }).filter(Boolean);
}
function play(page, name) {
  if (page.sound && typeof page.sound[name] === 'function') page.sound[name]();
}
function pausePage(page) {
  if (!page.viewer || !page._visible || !page.data.ready) return;
  page.viewer.firstPersonHands?.controller.setPanel(!!page.data.snPanel);
  if (page.data.snPanel) {
    if(page.data.snPanel==='ending'&&page.investigation&&page.investigation.clock.elapsed<1.2){page.viewer.resume();return;}
    if (!page.viewer.paused) page.viewer.pause();
  } else if (page.viewer.paused && !page.data.error && !page.data.showPlayerTools) {
    page.viewer.resume();
  }
}
function attachSnowCase(base,scenario) {
  const defaults={DATA:classicData,SCRIPT_DATA:classicScript,...classicEngine,CaseState:classicEngine.SnowCase};
  const {DATA,SCRIPT_DATA,CaseState,ALL_TARGETS,BY_ID,dialIndex}=scenario||defaults;
  const missing=DATA.id==='missing-cipher',architect=DATA.id==='architect-murder';
  const old = {...base};
  base.data = {...base.data, snowCase:false, snPanel:'', missingCase:missing, architectCase:architect, snCaseTitle:DATA.title, snCount:0, snIntro:DATA.opening, snWeather:'sun', snXray:false,
    snBoundary:DATA.boundary, snEnding:DATA.ending, snAdmitted:false, snDetectiveId:'male', snEntryName:'', snEntryCard:'', snEntryReason:'', snEntryOptions:entryOptions(DATA.id),
    snBookTab:'clues', snAbacusPrompt:DATA.abacus.question, snDialPrompt:DATA.dial.instruction, snDialChars:DATA.dial.characters,
    snAbacusDigits:[0,0,0,0,0], snDialAngle:0, snDialIndex:0, snLantern:false, snSoundEnabled:true,
    snOverviewPins:[], snNear:null, snNearby:[], snTarget:null, snFeedback:'', snUnread:false, snComplete:false, snClues:[], snPeople:[], snTimeline:[]};

  Object.assign(base, {
    onLoad(options) {
      old.onLoad.call(this, options);
      if (!options || options.case !== DATA.id) return;
      this.detectiveStandingHeight=SCRIPT_DATA.detectiveStandingHeight;
      this.caseRoofRoute=SCRIPT_DATA.roofRoute;
      this.walkerRadius=SCRIPT_DATA.walkerRadius;
      let saved;
      try { saved = wx.getStorageSync(DATA.storageKey); } catch (_) {}
      if (!saved || saved.version !== DATA.version || saved.caseId !== DATA.id) saved = null;
      this._snowSaved = saved;
      this._saved = null; // The general architecture viewer can have its own saved camera and position.
      this.snState = new CaseState(saved);
      this._snowExploreRevision = -1;
      this._snowHudKeys = {};
      this._abacusTries = 0;
      this._snowDestination = null;
      const panel = this.snState.complete ? 'ending' : this.snState.started ? '' : 'intro';
      this.setData({snowCase:true, snPanel:panel, jxPanel:panel, showGuide:false, caseMode:false, jiangxinMode:false});
      if (this.sound) this.sound.setEnabled(this.snState.sound);
      this.snPublishCase();
    },
    snTargets() { return this.investigation?this.investigation.targets():ALL_TARGETS; },
    snEnsureScene() {
      if (!this.viewer || !this.controller || !this.game || this._snowViewer === this.viewer) return;
      const viewer = this.viewer, game = viewer.game;
      this._snowViewer = viewer;
      this._snowMapPins = null;
      this._snowExploreRevision = -1;
      this._snowHudKeys = {};
      this._abacusTries = 0;
      this.investigation=new Investigation(this,SCRIPT_DATA,ALL_TARGETS,missing);
      this.snowScene = createSnowCaseScene(viewer, {targets:ALL_TARGETS,sim:this.investigation});
      this._jxMinimap = buildMinimapGeometry(viewer.model);
      this._jxMinimap.atlasLabels = atlasLabels(viewer.model);
      const estate=require('../../utils/qiao-estate');
      const oldLayout=this._snowSaved&&this._snowSaved.layoutVersion!==estate.version;
      this.snowExploration=createExploration(viewer.model,this._snowSaved&&this._snowSaved.exploration,oldLayout?estate.migratePoint:null);
      const restoration = oldLayout?estate.migratePoint(this._snowSaved.player):this._snowSaved&&this._snowSaved.player;
      const p = restoration && [restoration.x,restoration.z].every(Number.isFinite) &&
        game.canStandOnMap(restoration.x, restoration.z, game.floorAt(restoration.x, restoration.z)) ? restoration : DATA.spawn;
      this.game.setMode('ground');
      this.controller.setMode('ground');
      Object.assign(game.player, {x:p.x, z:p.z, y:game.floorAt(p.x,p.z), yaw:Number.isFinite(p.yaw) ? p.yaw : game.player.yaw, pitch:Number.isFinite(p.pitch)?p.pitch:0});
      game.settlePlayer();
      game.updateLocation();
      this.controller.groundPosition = {...game.player};
      this.controller.current = null;

      if (this._snowSaved && ['roof','overview'].includes(this._snowSaved.mode)) {
        const mode = this._snowSaved.mode;
        this.game.setMode(mode);
        this.controller.setMode(mode);
        if (mode === 'roof' && Number.isFinite(this._snowSaved.roofArc)) {
          const route = this.controller.config.roofRoute, length = routeLength(route);
          this.controller.roofArc = ((this._snowSaved.roofArc % length) + length) % length;
          const restored = pointAtArc(this.controller.roofArc,route);
          Object.assign(game.player,{x:restored.x, y:roofFootY(restored,route), z:restored.z});
          this.controller.clearRoofLanding();
          game.updateLocation();
        }
      }
      viewer.setInvestigationLantern(this.snState.lantern);
      if(this.snState.ash==='held')viewer.setHeldInvestigationTool('ash');
      this.snowScene.update(this.snState, {lantern:this.snState.lantern,mode:this.controller.mode});
      this.snSyncFx();
    },
    snSyncFx() {
      if (!this.viewer || !this.controller) return;
      const mode = this.controller.mode, g = this.snState;
      const w = architect && g ? (g.weather || 'sun') : 'sun';
      const x = !!(architect && g && mode === 'overview' && g.xray);
      if (this.controller.setXray) this.controller.setXray(x);
      this.viewer.surfaceWetness = w === 'rain' ? .82 : 0.2;
      if (this.fx) this.fx.setState({ scan: !!(architect && (w === 'rain' || mode === 'overview')), weather: w, mode, currentId: architect && w === 'rain' ? 'A04' : '', unlocked: [], completion: !!(g && g.complete) });
    },
    refresh(force) {
      if (!this.data.snowCase) return old.refresh.call(this,force);
      this.snEnsureScene();
      if (this.viewer && this.snowScene) this.snRefreshField(true);
    },
    onFrame(dt) {
      if (!this.data.snowCase) return old.onFrame.call(this);
      if (!this.data.ready || !this._visible || !this.snowScene || !this._alive) return;
      if (this.data.snPanel) {
        if(this.data.snPanel==='ending'&&this.investigation&&this.investigation.clock.elapsed<1.2){this.viewer.caseLighting=this.investigation.clock.tick(dt||0);this.viewer.requestRender();return;}
        pausePage(this);return;
      }
      if (this._autoCrossGuide) {
        const nav = this.viewer && this.viewer.navigation, g = this.viewer && this.viewer.game;
        if (!nav || !nav.active) { if (!g || !g.thresholdCrossing) this._autoCrossGuide = false; }
        else if (nav.status === 'threshold' && g && !g.thresholdCrossing) {
          if (!g.crossThreshold(nav.thresholdId)) { this._autoCrossGuide = false; this.viewer.cancelNavigation(); }
        }
      }
      if(this.investigation)this.investigation.tick(Math.min(.1,dt||0));
      if(architect && this.controller.mode==='overview' && this.snState.xray && !this.snState.clues.has('ARCH_PLAN') && this.snState.clues.size===11){
        this._replayElapsed=(this._replayElapsed||0)+Math.min(.1,dt||0);
        if(this._replayElapsed>=1.25 && this.snState.advanceReplay('overview')){
          this._replayElapsed=0; this._snowSavePending=true;
          this.notice(SCRIPT_DATA.route[this.snState.replayStep-1].label+' · '+this.snState.replayStep+'/'+SCRIPT_DATA.route.length);
        }
      }
      const now = Date.now();
      if (now - this._lastUI < 110) return;
      this._lastUI = now;
      this.snRefreshField(false);
      if (now - this._lastSaved > 5000) {
        const saved=this._snowSaved, p=groundPosition(this), last=saved && saved.player;
        if (this._snowSavePending || !last || !p || p.x!==last.x || p.y!==last.y || p.z!==last.z || p.yaw!==last.yaw ||
            this.controller.mode!==saved.mode || this.controller.roofArc!==saved.roofArc ||
            !saved.exploration || saved.exploration.distance!==this.snowExploration.distance ||
            this._snowSavedRevision!==this.snowExploration.revision) this.save();
        else this._lastSaved=now;
      }
    },
    renderExtras(frame,time) {
      const stats = old.renderExtras.call(this,frame,time);
      if (this.data.snowCase && this.snowScene) {
        const count = this.snowScene.render(frame,time);
        stats.drawCalls += count.drawCalls;
        stats.triangles += count.triangles;
      }
      return stats;
    },
    snCurrentGuide() {
      return buildCaseGuide({
        state: this.snState,
        missing,
        architect,
        byId: BY_ID,
        objects: SCRIPT_DATA.objects,
        mode: this.controller ? this.controller.mode : 'ground',
        detectiveId: this._detectiveId,
        lamps: this.investigation && this.investigation.lamps
      });
    },
    snBuildNpcTarget(id) {
      const rec = this.snState.record(id);
      if (!rec) return null;
      const base = (SCRIPT_DATA.dialogue[id] || []).map(([topic, reply]) => ({ topic, reply, bonus: false }));
      const extra = ((SCRIPT_DATA.progressDialogue && SCRIPT_DATA.progressDialogue[id]) || [])
        .filter(item => item.requires.every(clueId => this.snState.clues.has(clueId)))
        .map(item => ({ topic: '追问 · ' + item.topic, reply: item.reply, bonus: true }));
      const entries = base.concat(extra);
      return { ...rec, topics: entries.map(e => e.topic), _topicEntries: entries };
    },
    snPublishCase() {
      const g = this.snState;
      this.setData({snCount:g.clues.size,snTotal:(missing||architect)?DATA.clueOrder.length:7,snOverheard:!!g.overheard,
        snAdmitted:!!g.admitted, snDetectiveId:this._detectiveId||'male', snGuide:this.snCurrentGuide(),
        snWeather:g.weather||'sun', snXray:!!g.xray,
        snLoreCount:g.lore?g.lore.size:0, snLoreTotal:LORE_SITES.length,
        snLoreNotes:LORE_SITES.map(site => ({ ...site, unlocked: !!(g.lore && g.lore.has(site.id)) })),
        snPartial:(missing||architect)?[...g.partial]:[],snDialDecoded:missing&&this._snowPuzzleOriginal==='SN_BILL'?DATA.dial.steps.slice(0,g.dialStep).map(s=>s[1]).join(''):'',
        snDialPrompt:!missing||this._snowPuzzleOriginal==='SN_BILL'?(missing&&!g.clues.has('MC_DEXING')?'需先去德兴堂犀牛望月镜拿季序口诀（或依 春→秋→冬→夏 尝试对码）。':DATA.dial.instruction):'转动内圈对准红针，具体顺序要去正房桌上查看。',
        snAbacusPrompt:!missing||this._snowPuzzleOriginal==='SN_ABACUS'?DATA.abacus.question:'上面一颗算5，下面每颗算1，可以先拨着试试，回正房对照账本提交。',
        snPuzzles:g.puzzles?JSON.parse(JSON.stringify(g.puzzles)):null,
        snComplete:g.complete, snUnread:g.unread.size > 0, snLantern:g.lantern,
        snSoundEnabled:g.sound, snAbacusDigits:g.digits.slice(), snDialAngle:g.angle, snDialIndex:dialIndex(g.angle),
        snPhase:g.phase,snAsh:g.ash||'',snAccused:g.accused,snRound:g.presented.length,snDebate:SCRIPT_DATA.rounds[g.presented.length]||null, snPeople:DATA.people.map(n => g.record(n.id)),
        snClues:[...g.clues].map(id=>({...g.record(id),shortLabel:(BY_ID.get(id)||{}).shortLabel||g.record(id).label})), snTimeline:architect&&!g.clues.has('ARCH_PLAN')?[]:DATA.timeline.filter(a => a.requires.every(id => g.clues.has(id)))});
    },
    snRefreshField(force) {
      if (!this.snowScene) return;
      const viewer = this.viewer, p = viewer.game.player, mode = this.controller.mode;
      const g=this.snState,targets=this.snTargets();
      const nearby=targets.map(t=>{
        if(!g.admitted&&t.id==='zaizhong-entry')return null;
        const n=nearTarget(this,t);if(!n)return null;
        if(t.kind==='npc'&&this.investigation&&!this.investigation.npcs.clearSight(p,t.position))return null;
        if(t.id==='WINDOW'&&p.x<13.2)return null;
        return {...n,verb:t.verb||(t.kind==='npc'?'询问':'查看'),_done:(t.kind==='clue'&&g.clues.has(t.id))||(t.kind==='lore'&&g.lore&&g.lore.has(t.id))?1:0};
      }).filter(Boolean).sort((a,b)=>(a._done-b._done)||(a.distance-b.distance)).map(({_done,...rest})=>rest);
      const sill=mode==='ground'&&viewer.game.nearbyThreshold?.();
      if(sill&&(g.admitted||sill.id!=='zaizhong-entry')){
        nearby.unshift({id:'cross:'+sill.id,kind:'gate',label:'门槛',verb:'跨过门槛',distance:quantize(Math.abs((p.x-sill.x)*sill.nx+(p.z-sill.z)*sill.nz))});
      }
      if(viewer.game.thresholdCrossing)nearby.length=0;
      const near=(!g.admitted&&nearby.find(t=>t.id===ENTRY_GATE_SPEC.id))||nearby[0]||null,actors=this.investigation?this.investigation.npcs.actors:[];
      const guide=this.snCurrentGuide();
      const fields={jxMode:mode,mode,jxMiniPlace:viewer.game.room&&viewer.game.room.name||this.investigation.locationName(p),snNear:near,jxNear:near,snNearby:nearby,snOverviewPins:overviewPins(this,DATA.overviewLabels),snGuide:guide,jxMiniTarget:guide&&guide.position?{label:guide.label,position:guide.position}:null,
        jxMiniPeople:actors.filter(a=>a.visible).map(a=>({label:a.label,guard:a.id==='SN_GUARD'||a.id==='ARCH_GUARD',yaw:Math.round(a.yaw*8)/8,position:{x:Math.round(a.x*3)/3,z:Math.round(a.z*3)/3}}))};
      if(missing)fields.snObservation=g.clues.has('SN_WITNESS')?0:Math.min(1,Math.floor(this.investigation.npcs.observe*8)/24);
      if((missing||architect)&&mode==='overview'){
        const frame=viewer.cameraFrame();
        fields.snRoute=SCRIPT_DATA.route.map((node,i)=>{
          if(architect&&(!g.xray||i>=g.replayStep))return null;
          if(!node.requires.every(id=>g.clues.has(id)))return null;
          const p=projectPoint(frame,node.at,viewer.cssWidth,viewer.cssHeight);
          const turns=(node.via||[]).map(at=>projectPoint(frame,at,viewer.cssWidth,viewer.cssHeight)).filter(Boolean).map(q=>({x:Math.round(q.x),y:Math.round(q.y)}));
          return p&&{label:node.label,x:Math.round(p.x),y:Math.round(p.y),visible:p.visible,turns};
        });
        if(g.reviewPlan(mode)){this.snPublishCase();play(this,'playClueFound');this.save();}
      }
      if(mode==='ground'){
        const frame=viewer.cameraFrame(),sz=viewer.cssWidth,ht=viewer.cssHeight;
        const foot=projectPoint(frame,p,sz,ht),knee=projectPoint(frame,{x:p.x,y:p.y+.65,z:p.z},sz,ht);
        if(foot&&knee){const span=Math.max(12,Math.abs(foot.y-knee.y)*.34);
          fields.snLegBounds={left:Math.floor((Math.min(foot.x,knee.x)-span)/8)*8,right:Math.ceil((Math.max(foot.x,knee.x)+span)/8)*8,top:Math.floor(Math.min(foot.y,knee.y)/8)*8,bottom:Math.ceil(Math.max(foot.y,knee.y)/8)*8};
        }else fields.snLegBounds=null;
      }
      if (g.started) this.snowExploration.visit(p,{mode,admitted:true});
      const delta = {};
      if (force || this.snowExploration.revision !== this._snowExploreRevision) {
        const state = this.snowExploration.state();
        this._snowExploreRevision = state.revision;
        delta.jxExploration = state;
        delta.jxMapVisible = state.revealedCells.length > 0;
      }
      for (const [key,value] of Object.entries(fields)) {
        const serialized = JSON.stringify(value);
        if (force || serialized !== this._snowHudKeys[key]) { delta[key]=value; this._snowHudKeys[key]=serialized; }
      }
      if (Object.keys(delta).length) this.setData(delta);
    },
    snPanelOpen(panel,patch) {
      this.clearInput();
      this.setData({snPanel:panel, jxPanel:panel, snLeaf:0, snNpcSection:'record', snTopicIndex:-1, snFeedback:'', snTarget:null, ...patch});
      pausePage(this);
    },
    snClose() {
      if (!this.snState.started) return;
      this._snowPuzzleOriginal = null;
      if(architect&&this._snowSavePending)this.save();
      if(this.controller?.focus)this.controller.clearFocus();
      this.snPanelOpen('');
      this.snRefreshField(true);
    },
    jxClose() { if (this.data.snowCase) return this.snClose(); return old.jxClose.call(this); },
    snBegin() {
      if (!this.data.ready || !this.snowScene) return;
      this.snState.started = true;
      this.snClose(); this.snPublishCase(); this.save();
      if (!this.snState.admitted) this.notice('大门关着。请绕过眼前照壁，去东大门核对身份后再进院。');
    },
    snSetMode(event) {
      const mode = asId(event);
      if (!this.snState.started || this.investigation&&this.investigation.busy || this.data.snPanel || !['ground','roof','overview'].includes(mode) || !this.controller) return;
      if (!this.snState.admitted && mode !== 'ground') return this.notice('大门关着，请先绕过照壁到东大门核对身份。');
      if(this.viewer.game.thresholdCrossing)return;
      if (mode !== this.controller.mode) {
        this.clearInput();
        this.game.setMode(mode); this.controller.setMode(mode);
        this.snowScene.update(this.snState,{lantern:this.snState.lantern,mode});
        this.snSyncFx();
      }
      this.snRefreshField(true); this.save();
    },
    snTrack() {
      if (!this.snState || !this.snState.started || !this.controller || (this.investigation && this.investigation.busy)) return;
      const guide = this.snCurrentGuide();
      if (!guide) return;
      if (this.data.snPanel) this.snClose();
      if (guide.id === 'SN_FINAL') return this.snFinal();
      if (guide.id === 'SN_ROOF_WAIT' && this.snState.phase !== 'NIGHT') return this.notice(guide.hint);
      if (!this.snState.admitted && guide.mode !== 'ground') return this.notice('大门关着，请先去东大门核对身份。');
      if (guide.mode && guide.mode !== this.controller.mode) this.snSetMode(guide.mode);
      if (guide.mode === 'overview') return this.notice(guide.hint);
      if (guide.position && this.controller.walkTo(guide.position)) {
        this._autoCrossGuide = architect;
        this.notice((guide.actionLabel || '前往') + ' · ' + guide.label);
      } else if (guide.mode === 'ground' && this.snState.doors && this.snState.doors.MAIN_DOOR === false) {
        const doorTarget = this.snTargets().find(t => t.id === 'MAIN_DOOR');
        if (doorTarget && nearTarget(this, doorTarget)) {
          this.notice('正房门关着，点右下角「开门」再进去。');
        } else {
          this.controller.walkTo({ x: 17.92, y: .05, z: -1.75 });
          this.notice('正在去东北院正房门口，请先开门进去。');
        }
      } else {
        this.notice(guide.hint || '请沿主路走过去。');
      }
    },
    snAtlasTrack(event) {
      const pin = event && event.currentTarget && event.currentTarget.dataset ? event.currentTarget.dataset : event;
      if (!pin || !this.snState || !this.snState.started || !this.controller || (this.investigation && this.investigation.busy)) return;
      if (!this.snState.admitted && !['east-gate','screen-forecourt'].includes(pin.id)) {
        this.snClose();
        return this.notice('大门关着，请先在东大门核对身份再进院。');
      }
      this.snClose();
      if (this.controller.mode !== 'ground') this.snSetMode('ground');
      const model = this.viewer && this.viewer.model;
      const room = model && (model.rooms || []).find(r => r.id === pin.id);
      const entrance = model && (model.entrances || []).find(e => e.id === (pin.id === 'gate' ? 'zaizhong-entry' : pin.id));
      const candidates = [];
      if (pin.id === 'east-gate') candidates.push({ ...ENTRY_GATE_SPEC.approach });
      if (room && room.visitPoint) candidates.push(room.visitPoint);
      if (entrance) {
        candidates.push({ x: entrance.x + (entrance.face === 'east' ? -1.4 : 0), y: .05, z: entrance.z + (entrance.face === 'east' ? 0 : -1.4) });
        candidates.push({ x: entrance.x + (entrance.face === 'east' ? 1.4 : 0), y: .05, z: entrance.z + (entrance.face === 'east' ? 0 : 1.4) });
      }
      if (Number.isFinite(Number(pin.x)) && Number.isFinite(Number(pin.z))) {
        candidates.push({ x: Number(pin.x), y: .05, z: Number(pin.z) });
      }
      if (model) {
        const plotRoom = (model.rooms || []).find(r => r.plotId === pin.id && r.visitPoint);
        if (plotRoom) candidates.push(plotRoom.visitPoint);
      }
      const walked = candidates.some(dest => this.controller.walkTo(dest));
      if (walked) { this._autoCrossGuide = architect; this.notice('正前往「' + (pin.name || '所选地标') + '」'); }
      else this.notice('该处暂无法自动直达，可先沿长街走近再点选。');
    },
    switchMode(mode) { if (this.data.snowCase) return this.snSetMode(mode); return old.switchMode.call(this,mode); },
    snToggleLantern() {
      if (!this.snState.started || !this.viewer) return;
      this.snState.lantern = !this.snState.lantern;
      this.viewer.setInvestigationLantern(this.snState.lantern);
      this.snowScene.update(this.snState,{lantern:this.snState.lantern,mode:this.controller.mode});
      this.snPublishCase(); this.save();
    },
    snToggleSound() {
      this.snState.sound = !this.snState.sound;
      if (this.sound) this.sound.setEnabled(this.snState.sound);
      this.setData({snSoundEnabled:this.snState.sound}); this.save();
    },
    snInspectNear() {
      const near = this.data.snNear;
      if (near) this.snInteract(eventFor(near.id));
    },
    snInteract(event) {
      const id=asId(event),g=this.snState;
      if(typeof id==='string'&&id.startsWith('cross:')){
        if(!g.started||this.controller.mode!=='ground'||this.investigation?.busy||
           (this.data.snPanel&&this.data.snPanel!=='nearby')||(!g.admitted&&id==='cross:zaizhong-entry'))return;
        if(this.data.snPanel==='nearby')this.snClose();
        const viewer=this.viewer;
        if(!viewer.game.crossThreshold(id.slice(6)))return this.notice('请站在打开的门前再跨过去。');
        if(viewer.navigation?.status!=='threshold')viewer.cancelNavigation();
        this.snRefreshField(true);viewer.requestRender();return;
      }
      const t=this.snTargets().find(t=>t.id===id);
      if(architect&&!g.admitted&&id!==ENTRY_GATE_SPEC.id&&id!=='zaizhong-entry')return this.notice('请先到东门核验证件。');
      if(!g.started||this.viewer?.game?.thresholdCrossing||this.investigation?.busy||!nearTarget(this,t))return;
      if(id===ENTRY_GATE_SPEC.id||(id==='zaizhong-entry'&&!g.admitted)){
        if(g.admitted)return this.snRefreshField(true);
        this._snowDestination=null;
        return this.snPanelOpen('entry',{snTarget:{label:ENTRY_GATE_SPEC.label},snEntryName:'',snEntryCard:'',snEntryReason:'',snEntryOptions:entryOptions(DATA.id),snFeedback:''});
      }
      const player=this.viewer.game.player;
      if(t.kind==='npc'&&!this.investigation.npcs.clearSight(player,t.position)||id==='WINDOW'&&player.x<13.2)return;
      if(t.kind==='environment'){
        if(this.data.snPanel==='nearby')this.snClose();
        return this.investigation.interact(id);
      }
      if(t.kind==='lore'){
        const gained = g.visitLore(id);
        this._snowDestination = null;
        this.snPublishCase();
        this.snPanelOpen('lore',{snTarget:{...t,unlocked:true}});
        if(gained)play(this,'playClueFound');
        return this.save();
      }
      const result = g.inspect(id);
      if (!result) return;
      if (!result.panel) { if(id==='SN_SCREEN')this.save();if(this.data.snPanel==='nearby')this.snClose();return this.notice(result.message); }
      if(id==='SN_THRESHOLD'&&g.lantern)this.viewer.firstPersonHands?.controller.play('threshold');
      this._snowDestination = null;
      this._snowPuzzleOriginal = t.puzzle && !g.clues.has(id) ? id : null;
      if (result.panel === 'abacus') this._abacusTries = 0;
      this.snPublishCase();
      const targetPayload = result.panel === 'npc' ? this.snBuildNpcTarget(result.id) : g.record(result.id);
      this.snPanelOpen(result.panel, {snTarget:targetPayload,snFeedback:result.message || ''});
      if (result.gained) play(this,'playClueFound');
      this.save();
    },
    snEntrySelect(event) {
      if (this.data.snPanel !== 'entry') return;
      const d = dataset(event), keys = { name: 'snEntryName', card: 'snEntryCard', reason: 'snEntryReason' };
      if (keys[d.field]) this.setData({ [keys[d.field]]: d.id, snFeedback: '' });
    },
    snEntrySubmit() {
      if (this.data.snPanel !== 'entry' || !this.snState) return;
      const res = this.snState.verifyEntry({
        name: this.data.snEntryName,
        card: this.data.snEntryCard,
        reason: this.data.snEntryReason
      }, this._detectiveId || 'male');
      if (!res.ok) return this.setData({ snFeedback: res.message });
      if (this.investigation && this.investigation.items) this.investigation.items.syncEntryGate();
      if (this.sound) this.sound.doorCreak();
      this.snPublishCase();
      this.snClose();
      this.save();
      this.notice(res.message);
    },
    snQuestionNpc(event) {
      const id = asId(event);
      if (this.data.snPanel !== 'npc' || !this.data.snTarget || this.data.snTarget.id !== id || (!this.snState.question||!this.snState.question(id))) return;
      this.snPublishCase();
      this.setData({snTarget:this.snBuildNpcTarget(id)}); this.save();
    },
    snReview(event) {
      const id = asId(event);
      if (this.snState.clues.has(id)) this.snPanelOpen('clue',{snTarget:this.snState.record(id)});
    },
    snOpenLore(event) {
      const id = asId(event);
      const site = (this.investigation && this.investigation.loreTargets || []).find(s => s.id === id) || LORE_BY_ID.get(id);
      if (site && this.snState.lore && this.snState.lore.has(id)) {
        this.snPanelOpen('lore', { snTarget: { ...site, unlocked: true } });
      }
    },
    snVisitLore(event) {
      const id = asId(event);
      const site = (this.investigation && this.investigation.loreTargets || []).find(s => s.id === id) || LORE_BY_ID.get(id);
      if (!site || !this.controller) return;
      if (!this.snState.admitted) return this.notice('大门关着，请先去东大门核对身份。');
      this.snClose();
      if (this.controller.mode !== 'ground') this.snSetMode('ground');
      const dest = site.approach || site.fallback;
      if (dest && this.controller.walkTo(dest)) { this._autoCrossGuide = architect; this.notice('正在前往「' + site.shortLabel + '」'); }
      else this.notice('请前往：' + site.hall);
    },
    snBook(event) {
      if (!this.snState.started||this.investigation&&this.investigation.busy) return;
      this.snState.unread.clear();
      this.snPublishCase();
      const requested = asId(event) || dataset(event).tab;
      const tab = ['clues','people','timeline','notes'].includes(requested) ? requested : 'clues';
      this.snPanelOpen('book',{snBookTab:tab}); this.save();
    },
    snBookTab(event) {
      const tab = asId(event);
      if (['people','clues','timeline','notes'].includes(tab)) this.setData({snBookTab:tab,snLeaf:0});
    },
    snLeafPage(event){const id=Number(dataset(event).id);if(architect&&Number.isInteger(id)&&id>=0)this.setData({snLeaf:id});},
    snNpcSection(event){if(architect&&this.data.snPanel==='npc')this.setData({snNpcSection:asId(event),snLeaf:0});},
    snMenu() { this.snPanelOpen('menu'); },
    snRestart() {
      this.clearInput();
      if (this.investigation) { this.investigation.destroy(); this.investigation = null; }
      if (this.snowScene) { this.snowScene.destroy(); this.snowScene = null; }
      this._snowViewer = null;
      this._snowSaved = null;
      this._snowPuzzleOriginal = null;
      this._snowMapPins = null;
      this.snowExploration = null;
      this._snowExploreRevision = -1;
      this._snowHudKeys = {};
      this._abacusTries = 0;
      this._snowDestination = null;
      this._autoCrossGuide = false;
      this._hintIndex = 0;
      this._replayElapsed = 0;
      this._snowSavePending = false;
      this.snState = new CaseState(null);
      if (this.sound) this.sound.setEnabled(this.snState.sound);
      try {
        if (wx.removeStorageSync) wx.removeStorageSync(DATA.storageKey);
        else wx.setStorageSync(DATA.storageKey, null);
      } catch (_) {}
      if (this.controller) {
        if (this.controller.focus) this.controller.clearFocus();
        if (this.controller.setMode) this.controller.setMode('ground');
        this.controller.roofArc = 0;
      }
      if (this.viewer) {
        if (this.viewer.setInvestigationLantern) this.viewer.setInvestigationLantern(false);
        if (this.viewer.setHeldInvestigationTool) this.viewer.setHeldInvestigationTool(null);
        if (this.viewer.game && this.viewer.game.player) {
          this.viewer.game.player.yaw = Number.isFinite(DATA.spawn && DATA.spawn.yaw) ? DATA.spawn.yaw : 0;
          this.viewer.game.player.pitch = 0;
        }
        this.snEnsureScene();
      }
      this.snPublishCase();
      this.snSyncFx();
      this._abacusTries = 0;
      this.snPanelOpen('intro', { jxMode: 'ground', snSubtitle: '', snNear: null, snNearby: [], snPinned: null, snRoute: null, snHintText: '', snObservation: 0, snAdmitted: false, snEntryName: '', snEntryCard: '', snEntryReason: '' });
      if (this.viewer && this.snowScene) this.snRefreshField(true);
      this.notice('已清空进度，可以重新开始调查。');
    },
    snChangeDetective() {
      this.save();
      wx.redirectTo({url:'/pages/launch/index?choose=1&case='+DATA.id,fail:()=>this.notice('选人页面暂时打不开，请重试。')});
    },
    snOpenMinimap() {
      if (!this.snState.started||this.investigation&&this.investigation.busy) return;
      this.snPanelOpen('minimap');
    },
    snNearbyPanel() { this.snPanelOpen('nearby'); },
    snOpenTool(event) {
      const tool = asId(event);
      if (!this.snState.started||this.investigation&&this.investigation.busy) return;
      if (tool === 'lantern') return this.snToggleLantern();
      if (tool === 'weather') return this.snToggleWeather();
      if (tool === 'xray') return this.snToggleXray();
      if (architect && this.snState.puzzles && this.snState.puzzles[tool]) {
        const target = SCRIPT_DATA.clues.find(c => c.puzzle === tool);
        if (target && nearTarget(this, target)) {
          this._snowPuzzleOriginal = target.id;
          this.snPublishCase();
          return this.snPanelOpen(tool, { snTarget: this.snState.record(target.id) });
        }
        return this.notice('请走近「' + (target ? target.label : tool) + '」现场再操作该机关。');
      }
      if(tool==='ash'){
        if(this.snState.ash==='held')this.viewer.setHeldInvestigationTool('ash');
        const site=this.snTargets().find(t=>t.id==='ASH_SITE');
        if(nearTarget(this,site))return this.snInteract(eventFor(site.id));
        return this.notice(this.snState.ash==='held'?'带着香灰包，去后屋顶铺一下就能印脚印。':this.snState.ash==='empty'?'纸包是空的，院门香炉里有香灰。':'香灰已经铺在后屋顶了。');
      }
      if (['shrineMatch','heatLamp','mirrorLatch','globeView','poolSalvage'].includes(tool)) {
        const clueMap = { shrineMatch:'MC_SHRINE', heatLamp:'MC_BAOYUAN', mirrorLatch:'MC_DEXING', globeView:'MC_NINGSHOU', poolSalvage:'MC_GARDEN' };
        const target = BY_ID.get(clueMap[tool]);
        if (target && nearTarget(this, target)) {
          this._snowPuzzleOriginal = target.id;
          if (missing) this.snPublishCase();
          return this.snPanelOpen(tool, { snTarget: this.snState.record(target.id) });
        }
        return this.notice('请先走近现场「' + (target ? target.label : tool) + '」再操作该机关。');
      }
      if (!['abacus','dial'].includes(tool)) return;
      this.viewer.setHeldInvestigationTool(tool);
      const target = BY_ID.get(tool === 'abacus' ? 'SN_ABACUS' : 'SN_BILL');
      this._snowPuzzleOriginal = nearTarget(this,target) ? target.id : null;
      if (tool === 'abacus') this._abacusTries = 0;
      if(missing)this.snPublishCase();
      this.snPanelOpen(tool,{snFeedback:this._snowPuzzleOriginal ? '' : '随身工具试用。回到正房对照原件才能提交结果。'});
    },
    snAbacusSet(event) {
      if (this.data.snPanel !== 'abacus') return;
      const d = dataset(event);
      if (this.snState.setDigit(d.column,d.value)) {
        this._snowSavePending = true;
        this.setData({snAbacusDigits:this.snState.digits.slice(),snFeedback:''}); play(this,'playAbacusClick');
      }
    },
    snDialRotate(event) {
      if (this.data.snPanel !== 'dial' || !event.detail || !Number.isFinite(event.detail.angle)) return;
      const previous = this.snState.angle;
      const changed = this.snState.rotate(event.detail.angle);
      if (this.snState.angle !== previous) this._snowSavePending = true;
      this.setData({snDialAngle:this.snState.angle,snDialIndex:dialIndex(this.snState.angle),snFeedback:''});
      if (changed) play(this,'playDialTick');
    },
    snSubmitTool(tool) {
      if (this.data.snPanel !== tool) return;
      const target = BY_ID.get(this._snowPuzzleOriginal);
      const r = this.snState.submitPuzzle(tool, target && target.puzzle === tool && nearTarget(this,target));
      if(missing&&tool==='dial'){this.snPublishCase();if(r.progress){play(this,'playDialTick');this.save();}}
      if (!r.id) {
        let msg = r.message || '';
        if (tool === 'abacus' && target && nearTarget(this, target)) {
          this._abacusTries = (this._abacusTries || 0) + 1;
          msg = abacusGuidance(this.snState.digits, DATA.abacus.answerDigits, this._abacusTries, missing);
        }
        return this.setData({snFeedback:msg});
      }
      this._abacusTries = 0;
      this._snowPuzzleOriginal = null;
      this.snPublishCase();
      if(r.id==='SN_ABACUS'&&r.gained&&this.investigation){
        this.snPanelOpen('');this.controller.focusAt({target:[16.35,.67,-4.65],azimuth:0,elevation:.35,distance:2.4});
        this.investigation.discovery=0;
      }else this.snPanelOpen('clue',{snTarget:this.snState.record(r.id)});
      if (r.gained) play(this,'playClueFound');
      this.save();
    },
    snAbacusSubmit() { this.snSubmitTool('abacus'); },
    snDialSubmit() { this.snSubmitTool('dial'); },
    snShrineCycle(event) {
      if (this.data.snPanel !== 'shrineMatch' || !this.snState.cycleShrineSlot) return;
      const d = dataset(event);
      if (this.snState.cycleShrineSlot(Number(d.slot))) {
        this._snowSavePending = true;
        this.setData({ snPuzzles: this.snState.snapshot().puzzles, snFeedback: '' });
        play(this, 'playAbacusClick');
      }
    },
    snHeatAt(event) {
      if (this.data.snPanel !== 'heatLamp' || !this.snState.heatLampAt) return;
      const d = dataset(event);
      if (this.snState.heatLampAt(Number(d.u), Number(d.v))) {
        this._snowSavePending = true;
        this.setData({ snPuzzles: this.snState.snapshot().puzzles, snFeedback: '' });
      }
    },
    snMirrorSlide(event) {
      if (this.data.snPanel !== 'mirrorLatch' || !this.snState.slideMirrorBolt) return;
      const d = dataset(event);
      const val = d.value !== undefined && d.value !== '' ? Number(d.value) : undefined;
      if (this.snState.slideMirrorBolt(Number(d.slot), val)) {
        this._snowSavePending = true;
        this.setData({ snPuzzles: this.snState.snapshot().puzzles, snFeedback: '' });
        play(this, 'playDialTick');
      }
    },
    snGlobeAdjust(event) {
      if (this.data.snPanel !== 'globeView' || !this.snState.setGlobeView) return;
      const d = dataset(event);
      const angle = Number.isFinite(Number(d.angle)) ? Number(d.angle) : undefined;
      const zoom = Number.isFinite(Number(d.zoom)) ? Number(d.zoom) : undefined;
      if (this.snState.setGlobeView(angle, zoom)) {
        this._snowSavePending = true;
        this.setData({ snPuzzles: this.snState.snapshot().puzzles, snFeedback: '' });
      }
    },
    snPoolSalvage(event) {
      if (this.data.snPanel !== 'poolSalvage' || !this.snState.salvagePoolAt) return;
      const d = dataset(event);
      const res = this.snState.salvagePoolAt(Number(d.u), Number(d.v));
      this._snowSavePending = true;
      const feedback = res.hit
        ? (res.solved ? '两件沉底物证已全部打捞上岸！点下方确认收证。' : '捞起一件证物！再探寻另一处反光荷影。')
        : '这一带只有水草石块，顺着水面亮光换一处下钩。';
      this.setData({ snPuzzles: this.snState.snapshot().puzzles, snFeedback: feedback });
      if (res.hit) play(this, 'playClueFound');
    },
    snPuzzleSubmit(event) { this.snSubmitTool(asId(event) || this.data.snPanel); },
    snArchAct(event) {
      if (!architect || !this.snState.interactArchPuzzle) return;
      const d = dataset(event);
      if (this.data.snPanel !== d.tool) return;
      const station=BY_ID.get(this._snowPuzzleOriginal);
      if(!station || station.puzzle!==d.tool || !nearTarget(this,station))return;
      const parsed = d.val == null || d.val === '' ? undefined : Number(d.val);
      const res = this.snState.interactArchPuzzle(d.tool, d.action, parsed);
      if (!res) return;
      this._snowSavePending = true;
      if(d.action==='rain')this.snSyncFx();
      this.setData({ snPuzzles: JSON.parse(JSON.stringify(this.snState.puzzles)), snWeather: this.snState.weather, snFeedback: res.message || '' });
      if(d.action==='tap'&&this.sound?.playMaterialTap)this.sound.playMaterialTap(parsed);
      else if(d.action==='echo'&&res.solved)play(this,'playCourtEcho');
      else if(!['move','measure','rotate','patrol'].includes(d.action))play(this,'playDialTick');
    },
    snRainPreview(event) {
      if(!architect || this.data.snPanel!==asId(event) || this.snState.weather!=='rain')return;
      const t=BY_ID.get(this._snowPuzzleOriginal);
      if(!t||!nearTarget(this,t))return;
      this.snClose(); this.controller.focusAt(t.id==='ARCH_STEPS'
        ? {target:[17.92,.24,-2.5],azimuth:.6,elevation:.65,distance:4.8}
        : {target:[-22.8,1.6,7.03],azimuth:.9,elevation:.42,distance:7});
      this.viewer.requestRender(); this.save(); this.notice('观察雨水流向后，再点勘验回到现场手记。');
    },
    snToggleWeather() {
      if (!architect || !this.snState.started || !this.snState.setWeather) return;
      this.snState.setWeather(this.snState.weather === 'rain' ? 'sun' : 'rain');
      this.snSyncFx();
      this.snPublishCase(); this.save();
      this.notice(this.snState.weather === 'rain' ? '已开启 3D 晋中骤雨，可在北一、北三观察雨水排水方向。' : '已放晴收雨。');
    },
    snToggleXray() {
      if (!architect || !this.snState.started || !this.snState.toggleXray) return;
      if (this.controller.mode !== 'overview') return this.notice('请先切换到「全院」俯瞰模式再掀顶透视。');
      const on = this.snState.toggleXray();
      this.snSyncFx();
      this.snPublishCase(); this.save();
      this.notice(on ? '全院 X光掀顶透视已开！可俯瞰八十余间房内格局与作案轨迹。' : '已恢复屋顶青瓦全貌。');
    },
    snTime(){
      if(!this.snState.started||this.investigation.busy)return;
      this.investigation.setPhase(this.snState.phase==='DAY'?'NIGHT':'DAY');this.snPublishCase();this.snRefreshField(true);this.save();
    },
    snHint(){if(this.investigation.busy)return;this._hintIndex=(this._hintIndex||0)%SCRIPT_DATA.inspiration.length;this.snPanelOpen('hint',{snHintText:SCRIPT_DATA.inspiration[this._hintIndex++]});},
    snTopic(event){const t=this.data.snTarget;if(!t||this.data.snPanel!=='npc')return;const idx=Number(asId(event)),entry=t._topicEntries&&t._topicEntries[idx],choices=SCRIPT_DATA.dialogue[t.id];const reply=entry?entry.reply:(choices&&choices[idx]&&choices[idx][1]);if(reply)this.setData({snFeedback:reply,snTopicIndex:idx});},
    snFinal(){if(!this.snState.started)return;if(architect&&!this.snState.clues.has('ARCH_PLAN'))return this.notice('请先收集十一处现场证据，再掀顶复盘。');this.snPanelOpen(this.snState.complete?'ending':'final',{snEvidencePage:0});},
    snEvidencePage(event){if(!architect||this.data.snPanel!=='final')return;this.setData({snEvidencePage:Math.max(0,Math.min(Math.ceil(this.snState.clues.size/3)-1,(this.data.snEvidencePage||0)+Number(asId(event))))});},
    snAccuse(event){if(this.data.snPanel!=='final'||missing)return;const message=this.snState.accuse(asId(event));this.snPublishCase();this.setData({snFeedback:message});this.save();},
    snPresent(event){
      if(this.data.snPanel!=='final')return;
      const result=this.snState.present(asId(event));if(!result.ok)return this.setData({snFeedback:result.message});
      if(result.partial){this.snPublishCase();this.setData({snFeedback:result.message});this.save();return;}
      if(this.sound)this.sound.gavel();
      if(this.snState.complete&&architect){
        this.investigation.setPhase('DAWN');this.snState.xray=false;this.snSyncFx();
        this.snPanelOpen('');this.controller.focusAt({target:[0,2.2,-3.4],azimuth:.35,elevation:.52,distance:15});
        this.investigation.dawn=result.message;this.setData({snSubtitle:'天朗气清 · 晨光照透双囍六院与屋顶廊道。'});
      }else if(this.snState.complete&&missing){
        this.investigation.startRescue(result.message);
      }else if(this.snState.complete){this.investigation.setPhase('DAWN');this.snPanelOpen('');this.controller.focusAt({target:[17.92,1.65,1.8],azimuth:.25,elevation:.55,distance:16});this.investigation.dawn=result.message;this.setData({snSubtitle:'清晨 · 雪停了，阳光照进院子。'});}
      else this.setData({snFeedback:result.message});
      this.snPublishCase();this.save();
    },
    blocked() {
      if (this.data.snowCase) return !this.viewer || !this.data.ready || !!(this.investigation&&this.investigation.busy) || !this.snState.started || !!this.data.snPanel || !!this.data.error || this.data.showPlayerTools;
      return old.blocked.call(this);
    },
    onInspect() { return this.data.snowCase ? this.snInspectNear() : old.onInspect.call(this); },
    closePanels(refresh) { return this.data.snowCase ? this.snClose() : old.closePanels.call(this,refresh); },
    onCanvasTouchStart(e) { if (this.data.snowCase && this.blocked()) return; return old.onCanvasTouchStart.call(this,e); },
    onCanvasTouchEnd(e) {
      if (!this.data.snowCase) return old.onCanvasTouchEnd.call(this,e);
      if (this.blocked()) { this._gesture = null; return; }
      const gesture = this._gesture;
      if (gesture && !gesture.moved && !this.canvasTouches(e).length) {
        const x = gesture.last.x - (this.rect.left || 0), y = gesture.last.y - (this.rect.top || 0);
        const frame = this.viewer.cameraFrame();
        let best = null;
        for (const target of this.snTargets()) {
          if (!nearTarget(this,target)) continue;
          const at = {...target.position, y:target.position.y+(target.kind === 'npc' ? .9 : target.puzzle ? .8 : .2)};
          const screen = projectPoint(frame,at,this.viewer.cssWidth,this.viewer.cssHeight);
          if (!screen || !screen.visible) continue;
          const pixels = Math.hypot(screen.x-x,screen.y-y);
          if (pixels <= 25 && (!best || pixels < best.pixels)) best = {target,pixels};
        }
        if (best) { this._gesture = null; return this.snInteract(eventFor(best.target.id)); }
      }
      return old.onCanvasTouchEnd.call(this,e);
    },
    onPlayerTools() { return this.data.snowCase ? this.snPanelOpen('player') : old.onPlayerTools.call(this); },
    onClosePlayerTools() { return this.data.snowCase ? this.snClose() : old.onClosePlayerTools.call(this); },
    onShow() { old.onShow.call(this); if (this.data.snowCase) pausePage(this); },
    save() {
      if (!this.data.snowCase) return old.save.call(this);
      if (!this.snState) return;
      const previous = this._snowSaved || {}, p = groundPosition(this);
      const snapshot = {...this.snState.snapshot(), layoutVersion:this.viewer&&this.viewer.model?this.viewer.model.layoutVersion:previous.layoutVersion, mode:this.controller ? this.controller.mode : previous.mode,
        roofArc:this.controller ? this.controller.roofArc : previous.roofArc,
        player:p ? {x:p.x,y:p.y,z:p.z,yaw:p.yaw} : previous.player,
        exploration:this.snowExploration ? this.snowExploration.snapshot() : previous.exploration};
      this._lastSaved = Date.now();
      try {
        wx.setStorageSync(DATA.storageKey,snapshot);
        this._snowSaved = snapshot;
        this._snowSavedRevision = this.snowExploration && this.snowExploration.revision;
        this._snowSavePending = false;
      } catch (_) {
        this._snowSavePending = true;
        if (this._alive) this.notice('本机暂时未能保存案卷。');
      }
    },
    disposeScene() {
      if (this.data.snowCase) {
        if(this.investigation){this.investigation.destroy();this.investigation=null;}
        if (this.snowScene) this.snowScene.destroy();
        this.snowScene=null; this._snowViewer=null; this._jxMinimap=null; this.snowExploration=null;
      }
      old.disposeScene.call(this);
    }
  });
  return base;
}
module.exports = { attachSnowCase, nearTarget };
