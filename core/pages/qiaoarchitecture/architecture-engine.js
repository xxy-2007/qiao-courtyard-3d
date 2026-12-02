'use strict';

// Deliberately independent of wx, the story state machine and its clue IDs.
// Geometry, rendering and persistence stay in the page/viewer adapters.
const config = require('./qiaoArchitectureConfig');
const { VERSION, STORAGE_KEY, CONFIG, RIDDLES, REGIONS, CAMERA_MODES } = config;
const clone = value => JSON.parse(JSON.stringify(value));
const byId = (items,id) => items.find(item => item.id === id);
const point = value => value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z);
const validIds = (value,items) => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string' && byId(items,id)))] : [];
const inside = (p,b) => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ;
function publicRiddle(item,unlocked) {
  const { answer,success,...safe } = item;
  if (!unlocked) {
    delete safe.spaceFunction; delete safe.craft; delete safe.shortExplanation;
  }
  return clone(safe);
}
function entry(item) {
  return clone({ id:item.id, title:item.structureName, structureName:item.structureName,
    shortExplanation:item.shortExplanation, spaceFunction:item.spaceFunction, craft:item.craft,
    note:item.note, sourceConfidence:item.sourceConfidence, proxy:item.proxy,
    modelLabel:item.modelLabel, sourceRoomId:item.sourceRoomId,
    groundAnchor:item.groundAnchor, focusTarget:item.focusTarget, focus:item.focus,
    tags:item.tags, experiment:item.experiment });
}

class ArchitectureGame {
  constructor(world,saved) { this.world = world || null; this.reset(saved); }
  reset(saved) {
    const source = saved && saved.version === VERSION && saved.game === 'qiao-architecture' ? saved : {};
    this.mode = CAMERA_MODES.includes(source.mode) ? source.mode : 'ground';
    this.scan = source.scan === true;
    this.weather = source.weather === 'rain' ? 'rain' : 'sun';
    this.xray = source.xray === true;
    this.projection = source.projection === 'orthographic' ? 'orthographic' : 'perspective';
    this.unlockedIds = validIds(source.unlockedIds,RIDDLES);
    this.visitedRegions = validIds(source.visitedRegions,REGIONS);
    this.currentRiddleId = byId(RIDDLES,source.currentRiddleId) ? source.currentRiddleId : (RIDDLES.find(r=>!this.unlockedIds.includes(r.id)) || RIDDLES[0]).id;
    this.mistakes = Number.isInteger(source.mistakes) && source.mistakes >= 0 ? Math.min(source.mistakes,9999) : 0;
    // Inspections require a fresh near-field observation after resume; restoring
    // or opening the atlas must not create an active puzzle interaction token.
    this.inspected = new Set();
    this.activeInspectionId = '';
    this.lastPlayer = null;
    this.reviewId = '';
    return this.result(true,'匠人寻迹记录已准备。');
  }
  result(ok,message,extra) { return { ok,message,...(extra||{}) }; }
  setMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return this.result(false,'未知视角。');
    this.mode = mode; this.activeInspectionId = '';
    return this.result(true,'已切换至'+CONFIG.modeLabels[mode]+'。',{ mode, state:this.getState() });
  }
  toggleScan(value) {
    this.scan = typeof value === 'boolean' ? value : !this.scan;
    return this.result(true,this.scan?'匠人鹰眼已开启，金色圆环提示待探索构件。':'匠人鹰眼已关闭。',{ scan:this.scan });
  }
  setWeather(weather) {
    if (!['sun','rain'].includes(weather)) return this.result(false,'未知天气。');
    this.weather = weather;
    return this.result(true,weather==='rain'?'晋中骤雨：沿蓝色流线辨认单坡收水方向。':'晴天：雨水流线已收起。',{ weather });
  }
  toggleXray(value) {
    this.xray = typeof value === 'boolean' ? value : !this.xray;
    return this.result(true,this.xray?'屋顶剖面观察已开启。':'恢复完整屋顶。',{ xray:this.xray });
  }
  setProjection(projection) {
    if (!['perspective','orthographic'].includes(projection)) return this.result(false,'未知投影方式。');
    this.projection=projection;
    return this.result(true,projection==='orthographic'?'正交堪舆：平行线保持平行。':'透视堪舆：远近具有尺度变化。',{ projection });
  }
  selectRiddle(id) {
    const item=byId(RIDDLES,id);
    if (!item) return this.result(false,'没有这条建筑暗语。');
    this.currentRiddleId=id;
    this.activeInspectionId='';
    return this.result(true,this.unlockedIds.includes(id)?'已解锁，可在营造图鉴中复习。':'暗语已收入卷轴，走到构件近处再验证。',
      { riddle:publicRiddle(item,this.unlockedIds.includes(id)), unlocked:this.unlockedIds.includes(id) });
  }
  getCurrentRiddle() {
    const item=byId(RIDDLES,this.currentRiddleId);
    return item?{...publicRiddle(item,this.unlockedIds.includes(item.id)),unlocked:this.unlockedIds.includes(item.id)}:null;
  }
  visitAt(player) {
    if (!point(player)) return this.result(false,'缺少有效的角色坐标。',{ added:[] });
    this.lastPlayer={x:player.x,y:player.y,z:player.z};
    // Bird's-eye inspection is not an actual courtyard visit. Only walking at
    // the existing ground plane can fill the map's exploration requirement.
    if (this.mode!=='ground' || Math.abs(player.y-.05)>1.3) return this.result(true,'当前为观察层。',{ added:[],progress:this.getProgress() });
    const before=this.getProgress(),added=[];
    REGIONS.forEach(region=>{
      if (inside(player,region.bounds) && !this.visitedRegions.includes(region.id)) {this.visitedRegions.push(region.id);added.push(region.id);}
    });
    const progress=this.getProgress();
    return this.result(true,added.length?'已进入'+added.map(id=>byId(REGIONS,id).name).join('、')+'。':'继续观察院落。',
      { added,progress,newlyLitRegionIds:progress.litRegionIds.filter(id=>!before.litRegionIds.includes(id)),justCompleted:progress.complete&&!before.complete });
  }
  canInspect(id,context) {
    const item=byId(RIDDLES,id),ctx=context||{},p=ctx.player||ctx.position;
    if (!item) return this.result(false,'没有这个构件。');
    if (!point(p)) return this.result(false,'请先走近构件。',{ reason:'missing-player',groundAnchor:clone(item.groundAnchor) });
    if (!item.modes.includes(this.mode)) return this.result(false,'请切回地面，走到构件近处验证。',{ reason:'wrong-mode',requiredMode:item.modes[0] });
    const distance=Math.hypot(p.x-item.groundAnchor.x,p.z-item.groundAnchor.z);
    if (distance>item.radius || this.mode==='ground' && Math.abs(p.y-item.groundAnchor.y)>1.3 || Math.abs(p.y-item.groundAnchor.y)>8)
      return this.result(false,'距离还远，先走近金色圆环。',{reason:'too-far',distance,groundAnchor:clone(item.groundAnchor)});
    if (item.id==='A06' && this.world && this.world.rooms) {
      const room=byId(this.world.rooms,item.sourceRoomId);
      if (!room || !inside(p,room.bounds)) return this.result(false,'请从门口进入万人球厅后再观察。',{reason:'outside-room'});
    }
    if (ctx.mode && ctx.mode!==this.mode) return this.result(false,'视角已经改变，请重新观察。',{reason:'stale-mode'});
    return this.result(true,'已到达观察范围。',{distance});
  }
  inspect(id,context) {
    const item=byId(RIDDLES,id),check=this.canInspect(id,context);
    if (!check.ok) return check;
    this.currentRiddleId=id;this.activeInspectionId=id;this.inspected.add(id);
    const p=(context||{}).player||(context||{}).position;
    this.visitAt(p);
    return this.result(true,this.unlockedIds.includes(id)?'这项构件已记录，可以再次近观。':'先观察构件，再用一个结构判断解开暗语。',
      { riddle:publicRiddle(item,this.unlockedIds.includes(id)), focus:clone(item.focus),
        experiment:clone(item.experiment), unlocked:this.unlockedIds.includes(id),
        atlasEntry:this.unlockedIds.includes(id)?entry(item):null });
  }
  submitRiddle(id,choice,context) {
    const item=byId(RIDDLES,id);
    if (!item) return this.result(false,'没有这条建筑暗语。');
    const check=this.canInspect(id,context);if(!check.ok)return check;
    if (!this.inspected.has(id)||this.activeInspectionId!==id)
      return this.result(false,'先点构件近观，再作出结构判断。',{reason:'not-inspected'});
    if (this.unlockedIds.includes(id)) return this.result(true,'已收入营造图鉴。',{alreadyUnlocked:true,atlasEntry:entry(item),progress:this.getProgress()});
    const selected=typeof choice==='string'?choice:choice&&typeof choice==='object'?choice.id:'';
    if (!item.options.some(option=>option.id===selected)) return this.result(false,'请选择其中一个结构判断。',{reason:'invalid-choice'});
    if(selected!==item.answer){this.mistakes=Math.min(this.mistakes+1,9999);return this.result(false,'再对照构件的高低、位置或连接关系观察一次。',{reason:'wrong-answer',hint:item.experiment.instruction});}
    const before=this.getProgress();
    this.unlockedIds.push(id);
    const next=RIDDLES.find(r=>!this.unlockedIds.includes(r.id));if(next)this.currentRiddleId=next.id;
    const progress=this.getProgress();
    return this.result(true,item.success,{id,atlasEntry:entry(item),progress,
      newlyLitRegionIds:progress.litRegionIds.filter(regionId=>!before.litRegionIds.includes(regionId)),
      justCompleted:progress.complete&&!before.complete,nextRiddle:next?publicRiddle(next,false):null});
  }
  reviewEntry(id) {
    const item=byId(RIDDLES,id);
    if(!item||!this.unlockedIds.includes(id))return this.result(false,'先完成这条暗语，才能从图鉴返回观察机位。');
    this.reviewId=id;
    return this.result(true,'营造图鉴 · '+item.structureName,{atlasEntry:entry(item),focus:clone(item.focus)});
  }
  getProgress() {
    const litRegionIds=REGIONS.filter(region=>this.visitedRegions.includes(region.id)&&region.requiredRiddles.every(id=>this.unlockedIds.includes(id))).map(region=>region.id);
    return { solved:this.unlockedIds.length,total:RIDDLES.length,visited:this.visitedRegions.length,regionTotal:REGIONS.length,
      lit:litRegionIds.length,litRegionIds,complete:this.unlockedIds.length===RIDDLES.length&&litRegionIds.length===REGIONS.length };
  }
  getState() {
    const progress=this.getProgress();
    return {version:VERSION,game:'qiao-architecture',mode:this.mode,modeLabel:CONFIG.modeLabels[this.mode],scan:this.scan,
      weather:this.weather,xray:this.xray,projection:this.projection,currentRiddleId:this.currentRiddleId,
      currentRiddle:this.getCurrentRiddle(),unlockedIds:this.unlockedIds.slice(),visitedRegions:this.visitedRegions.slice(),
      activeInspectionId:this.activeInspectionId,mistakes:this.mistakes,progress,complete:progress.complete,
      riddles:RIDDLES.map(r=>({...publicRiddle(r,this.unlockedIds.includes(r.id)),unlocked:this.unlockedIds.includes(r.id),current:r.id===this.currentRiddleId})),
      regions:REGIONS.map(region=>({...clone(region),visited:this.visitedRegions.includes(region.id),lit:progress.litRegionIds.includes(region.id)})),
      atlas:RIDDLES.filter(r=>this.unlockedIds.includes(r.id)).map(entry)};
  }
  snapshot() {
    return {version:VERSION,game:'qiao-architecture',mode:this.mode,scan:this.scan,weather:this.weather,xray:this.xray,
      projection:this.projection,currentRiddleId:this.currentRiddleId,unlockedIds:this.unlockedIds.slice(),
      visitedRegions:this.visitedRegions.slice(),mistakes:this.mistakes};
  }
}

module.exports={ArchitectureGame,VERSION,STORAGE_KEY,CONFIG,REGIONS,RIDDLES,
  createArchitectureState:saved=>new ArchitectureGame(null,saved),
  serializeArchitectureState:state=>state instanceof ArchitectureGame?state.snapshot():null};
