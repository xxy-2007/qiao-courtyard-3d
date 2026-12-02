'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CaseState, DATA, BY_ID } = require('../pages/qiaoarchitecture/architect-case');
const { resolveCase, TITLES } = require('../utils/case-catalog');
const { entryOptions } = require('../pages/qiaoarchitecture/entry-check');
const { buildCaseGuide } = require('../pages/qiaoarchitecture/case-guide');
const { createGameWorld } = require('../utils/qiao-game-world');
const { QiaoAdventure } = require('../utils/qiao-adventure');
const { planGroundRoute, nearestRoofPoint, pointAtArc, routeLength, ArchitectureController } = require('../pages/qiaoarchitecture/architecture-controller');
const { buildMissingActor } = require('../pages/qiaoarchitecture/missing-cast');
const { createGameUI } = require('../runtime/game-ui');
const { PUZZLE_IDS } = require('../runtime/architect-puzzles');

test('architect-murder registers as default case and all 4 sculpted cast members pass 3D geometry invariants', () => {
  const page = require('../pages/qiaoarchitecture/qiaoarchitecture');
  assert.equal(resolveCase(), 'architect-murder');
  assert.equal(TITLES['architect-murder'], DATA.title);
  assert.equal(page.forCase('architect-murder').data.snCaseTitle, DATA.title);
  assert.ok(entryOptions('architect-murder').reasons.some(r => r.label.includes('匠师命案')));

  const ids = DATA.actors.map(a => a.id);
  assert.deepEqual(ids.sort(), ['ARCH_GUARD', 'ARCH_QIAO', 'ARCH_SHEN', 'ARCH_ZHAO']);
  for (const id of ids) {
    const verts = buildMissingActor(id);
    assert.ok(verts.length / 30 > 150 && verts.length / 30 < 10000);
    assert.equal(verts.length % 30, 0);
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < verts.length; i += 10) {
      lo = Math.min(lo, verts[i]);
      hi = Math.max(hi, verts[i]);
    }
    assert.equal(lo, 0, id + ' anchored on floor');
    assert.ok(Math.abs(hi - DATA.detectiveStandingHeight) < .08, id + ' standing adult height');
  }
});

test('architect-murder covers nearly the entire courtyard: every ground, indoor, arch bridge crest and roof clue is reachable in baked world', () => {
  const world = createGameWorld({ renderDetail: 'clear' });
  world.walkerRadius=DATA.walkerRadius;
  const adv = new QiaoAdventure(world);
  adv.walking = true;

  const groundIds = ['ARCH_WALL', 'ARCH_STEPS', 'ARCH_BEAM', 'ARCH_SLOPE', 'ARCH_PILLAR', 'ARCH_AXIS', 'ARCH_MORTISE', 'ARCH_CHIMNEY', 'ARCH_SPHERE', 'ARCH_GARDEN'];
  const coveredRooms = new Set();
  for (const id of groundIds) {
    const t = BY_ID.get(id);
    const fl = adv.floorAt(t.approach.x, t.approach.z);
    assert.ok(adv.canStand(t.approach.x, t.approach.z, fl), id + ' approach standable');
    const route = planGroundRoute(world, world.spawn, t.approach);
    assert.ok(route.active, id + ' path active from east gate');
    if (t.roomId) {
      Object.assign(adv.player,t.approach);adv.updateLocation();assert.equal(adv.room?.id,t.roomId);
      coveredRooms.add(t.roomId);
    }
    if(id==='ARCH_GARDEN')assert.equal(fl,.78);
  }
  assert.deepEqual([...coveredRooms].sort(), ['ancestral', 'by-2-main', 'dx-1-main', 'ns-2-main', 'zz-home-2-main']);

  assert.equal(routeLength(DATA.roofRoute),140);
  const {NPCManager}=require('../pages/qiaoarchitecture/snow-npcs');
  const npcs=new NPCManager(world,DATA);
  for(const phase of ['DAY','NIGHT']){
    npcs.setPhase(phase);
    for(const npc of npcs.actors){
      const route=npc.route;
      assert.equal(route.filter(p=>p.wait>0).length,DATA.actors.find(a=>a.id===npc.id)[phase].length);
      for(let i=0;i<route.length;i++){
        const a=route[i],b=route[(i+1)%route.length],count=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.15);
        for(let j=0;j<count;j++){const x=a.x+(b.x-a.x)*j/count,z=a.z+(b.z-a.z)*j/count;assert.ok(adv.canStand(x,z,adv.floorAt(x,z)),npc.id+' '+phase);}
      }
    }
  }
  for(let i=0;i<140;i+=.15){const p=pointAtArc(i,DATA.roofRoute);assert.ok(adv.canStand(p.x,p.z,p.y));}
  assert.ok(Math.max(...DATA.roofRoute.points.map(p=>p[1]))-Math.min(...DATA.roofRoute.points.map(p=>p[1]))>.5);
  const ctrl=new ArchitectureController({estateCutaway:true,cameras:{overview:{distance:1}}});
  ctrl.viewer={model:world};ctrl.mode='overview';ctrl.xray=true;const cut=ctrl.getCutaway();
  assert.equal(world.rooms.length,83);
  assert.ok(world.rooms.every(({bounds:b})=>b.minX>=cut.min[0]&&b.maxX<=cut.max[0]&&b.minZ>=cut.min[2]&&b.maxZ<=cut.max[2]));
  const roofClue = BY_ID.get('ARCH_ROOF');
  const nearestRoof = nearestRoofPoint(roofClue.approach, DATA.roofRoute);
  assert.ok(nearestRoof.distance < .05, 'roof clue sits directly on rear eaves patrol route');
});

test('all 10 architectural mechanics, weather/xray states, timeline, guide progression and 4-round confrontation complete cleanly', () => {
  const g = new CaseState();
  g.started = true;
  assert.equal(g.verifyEntry({ name: 'male', card: 'card1', reason: 'case' }, 'male').ok, true);

  // Wrong puzzle state rejected before completion
  assert.equal(g.submitPuzzle('mortisePuzzle', true).ok, false);
  // Wrong mortise pull order keeps step at 0
  assert.match(g.interactArchPuzzle('mortisePuzzle', 'pull', 2).message, /先退/);
  assert.equal(g.puzzles.mortisePuzzle.step, 0);

  // Solve all 10 interactive architectural mechanisms cleanly
  const invalid = [
    ['wallSight','move',48],['stepDrain','rain'],['trussForce','part',3],['slopeGutter','sweep',0],
    ['pillarTap','echo'],['doubleXiMap','place',1],['mortisePuzzle','pull',2],['chimneyDraft','fan'],
    ['sphereMirror','mark',0],['archBridge','stone',2]
  ];
  for(const [key,action,v] of invalid){const before=g.snapshot();assert.ok(g.interactArchPuzzle(key,action,v).message);assert.deepEqual(g.snapshot(),before);}
  g.interactArchPuzzle('wallSight', 'move', 0);
  g.interactArchPuzzle('wallSight', 'move', 48);
  assert.ok(g.submitPuzzle('wallSight', true).gained);

  g.interactArchPuzzle('stepDrain', 'slope', 1);
  g.interactArchPuzzle('stepDrain', 'rain', 1);
  assert.equal(g.weather, 'rain');
  assert.ok(g.submitPuzzle('stepDrain', true).gained);

  for (let i = 0; i < 4; i++) g.interactArchPuzzle('trussForce', 'part', i);
  g.interactArchPuzzle('trussForce', 'measure', .82);
  assert.ok(g.submitPuzzle('trussForce', true).gained);

  g.interactArchPuzzle('slopeGutter', 'rain', 1);
  g.interactArchPuzzle('slopeGutter', 'sweep', 0);
  g.interactArchPuzzle('slopeGutter', 'sweep', 1);
  assert.ok(g.submitPuzzle('slopeGutter', true).gained);

  for (let i = 0; i < 3; i++) g.interactArchPuzzle('pillarTap', 'tap', i);
  g.interactArchPuzzle('pillarTap', 'echo', 1);
  assert.ok(g.submitPuzzle('pillarTap', true).gained);

  for(const wing of [0,1]){g.interactArchPuzzle('doubleXiMap','select',wing);g.interactArchPuzzle('doubleXiMap','place',wing);}
  g.interactArchPuzzle('doubleXiMap', 'patrol', 105);
  assert.ok(g.submitPuzzle('doubleXiMap', true).gained);

  for (let s = 0; s < 3; s++) g.interactArchPuzzle('mortisePuzzle', 'pull', s);
  assert.ok(g.submitPuzzle('mortisePuzzle', true).gained);

  g.interactArchPuzzle('chimneyDraft', 'south', 1);
  g.interactArchPuzzle('chimneyDraft', 'north', 1);
  for (let k = 0; k < 3; k++) g.interactArchPuzzle('chimneyDraft', 'fan', 1);
  assert.ok(g.submitPuzzle('chimneyDraft', true).gained);

  for(let i=0;i<3;i++){g.interactArchPuzzle('sphereMirror','rotate',[-90,0,90][i]);g.interactArchPuzzle('sphereMirror','mark',i);}
  g.interactArchPuzzle('sphereMirror', 'rotate', 120);
  g.interactArchPuzzle('sphereMirror', 'catch', 1);
  assert.ok(g.submitPuzzle('sphereMirror', true).gained);

  for (const i of [0,4,1,3,2]) g.interactArchPuzzle('archBridge','stone',i);
  g.interactArchPuzzle('archBridge', 'sluice', 1);
  assert.ok(g.submitPuzzle('archBridge', true).gained);

  assert.equal(g.reviewPlan(), false);
  assert.equal(g.inspect('ARCH_ROOF').panel, undefined); // requires lantern on roof
  g.lantern = true;
  assert.equal(g.inspect('ARCH_ROOF').gained, true);

  assert.equal(g.toggleXray(), true);
  assert.equal(g.reviewPlan('overview'),false);
  assert.equal(g.advanceReplay('ground'),false);
  for(const node of DATA.route)assert.ok(g.advanceReplay('overview'),node.label);
  assert.equal(g.reviewPlan('overview'), true);
  assert.equal(g.clues.size, DATA.clueOrder.length);
  assert.equal(DATA.timeline.filter(t => t.requires.every(id => g.clues.has(id))).length, DATA.timeline.length);

  // Snapshot / restore preserves weather, xray, all 10 puzzles and clues
  const gRestored = new CaseState(g.snapshot());
  assert.equal(gRestored.weather, 'rain');
  assert.equal(gRestored.xray, true);
  assert.equal(gRestored.clues.size, 12);

  // Guide step finishes at SN_FINAL when all clues solved
  assert.equal(buildCaseGuide({ state: gRestored, architect: true, byId: BY_ID, objects: DATA.objects, mode: 'ground', detectiveId: 'male', lamps: {} }).id, 'SN_FINAL');

  // Four-round architectural rebuttal showdown
  assert.equal(gRestored.present('ARCH_MORTISE').ok, false);
  gRestored.accuse('ARCH_QIAO');assert.equal(gRestored.accused,'');
  gRestored.accuse('ARCH_ZHAO');
  for(const round of DATA.rounds){
    for(const id of round.accept){assert.ok(gRestored.present(id).ok);assert.deepEqual(new CaseState(gRestored.snapshot()).snapshot(),gRestored.snapshot());}
  }
  assert.equal(gRestored.complete, true);
  assert.equal(gRestored.phase, 'DAWN');
});

test('all 10 architectural Canvas2D mini-game panels render cleanly and dispatch actions across mobile viewports', () => {
  const g = new CaseState();
  g.started = true; g.admitted = true;
  for (const [w, h] of [[844, 390], [568, 320]]) {
    const calls = [];
    const ctx = new Proxy({
      measureText: text => ({ width: Array.from(String(text)).length * 9 }),
      createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (t, k) => k in t ? t[k] : () => {} });
    const data = {
      ready: true, snowCase: true, architectCase: true, missingCase: false,
      jxPanel: '', jxMode: 'overview', snWeather: 'rain', snXray: true,
      snPuzzles: JSON.parse(JSON.stringify(g.puzzles)),
      snCount: 0, snTotal: DATA.clueOrder.length, snClues: [], snPeople: [], snTimeline: [],
      snIntro: DATA.opening, snBoundary: DATA.boundary, snEnding: DATA.ending,
      snGuide: { id: 'ARCH_STEPS', label: '北一台阶', actionLabel: '去北一', hint: '测排水' }
    };
    const page = {
      data,
      snClose(){calls.push({n:'snClose'});},snRainPreview(e){calls.push({n:'snRainPreview',d:e.currentTarget.dataset});},
      snArchAct(e) { calls.push({ n: 'snArchAct', d: e.currentTarget.dataset }); },
      snPuzzleSubmit(e) { calls.push({ n: 'snPuzzleSubmit', d: e.currentTarget.dataset }); },
      snOpenTool(e) { calls.push({ n: 'snOpenTool', d: e.currentTarget.dataset }); }
    };
    const ui = createGameUI({
      canvas: { getContext: () => ctx },
      page,
      requestRender() {},
      getSafeArea: () => ({ info: { safeArea: { left: 24, right: w - 20, top: 0, bottom: h - 4 } }, menu: { left: w - 98, right: w - 12, top: 12, bottom: 44 } })
    });
    const tap = btn => {
      assert.ok(btn, 'target present');
      const p = { identifier: 1, clientX: btn.x + btn.w / 2, clientY: btn.y + btn.h / 2 };
      ui.touchStart({ changedTouches: [p], touches: [p] });
      ui.touchEnd({ changedTouches: [p], touches: [] });
    };

    ui.render(w, h);
    const weatherBtn = ui.getHitTargets().find(t => t.handler === 'snOpenTool' && t.data.id === 'weather');
    const xrayBtn = ui.getHitTargets().find(t => t.handler === 'snOpenTool' && t.data.id === 'xray');
    assert.ok(weatherBtn && xrayBtn, 'weather & xray tools present in overview on ' + w + 'x' + h);
    tap(weatherBtn);
    tap(xrayBtn);
    assert.ok(calls.some(c => c.n === 'snOpenTool' && c.d.id === 'weather'));
    assert.ok(calls.some(c => c.n === 'snOpenTool' && c.d.id === 'xray'));

    for (const pId of PUZZLE_IDS) {
      calls.length = 0;
      data.jxPanel = pId;
      ui.render(w, h);
      assert.equal(ui.getDebugState().maxScroll,0,pId+' requires scrolling');
      const controls=ui.getHitTargets();
      assert.ok(controls.some(t=>t.handler==='snPuzzleSubmit'));
      for(const t of controls){
        assert.ok(t.h>=43.99 && t.w>=43.99 && t.y>=0 && t.y+t.h<=h && t.x>=24 && t.x+t.w<=w-20,pId+' '+JSON.stringify(t));
        const offset=calls.length;
        tap(t);
        const fired=calls.slice(offset);
        assert.ok(fired.some(c=>c.n===(t.kind==='archSlider'?'snArchAct':t.handler)),pId+' '+t.handler);
      }
    }
    ui.destroy();
  }
});

test('partial investigations and environment state survive a restart',()=>{
 const g=new CaseState();g.started=true;g.admitted=true;
 const actions=[['wallSight','move',0],['stepDrain','slope',1],['trussForce','part',0],
  ['slopeGutter','rain',1],['pillarTap','tap',2],['doubleXiMap','select',1],['mortisePuzzle','pull',0],
  ['chimneyDraft','north',1],['sphereMirror','rotate',-90],['archBridge','stone',4]];
 for(const [key,action,val] of actions){
  g.interactArchPuzzle(key,action,val);const restored=new CaseState(g.snapshot());
  assert.deepEqual(restored.puzzles[key],g.puzzles[key]);assert.equal(restored.submitPuzzle(key,true).ok,false);
 }
 g.doors.MAIN_DOOR=false;g.lamps['room-lamp:dx-2-main']=true;
 assert.deepEqual(new CaseState(g.snapshot()).snapshot(),g.snapshot());
});

test('witness prompt unlocks the carpenter admission only with both finds',()=>{
 const {messagesFor}=require('../cloudfunctions/jiangxinNpcTalk/dialogue');
 const ask=clues=>messagesFor({caseId:DATA.id,npcId:'ARCH_SHEN',question:'鞋是谁领的？',phase:'NIGHT',clues})[0].content;
 assert.doesNotMatch(ask(['ARCH_MORTISE']),/鞋是赵修文签领的/);
 assert.match(ask(['ARCH_SLOPE','ARCH_MORTISE']),/鞋是赵修文签领的/);
});
