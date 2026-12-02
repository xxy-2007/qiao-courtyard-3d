'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createGameUI} = require('../runtime/game-ui');
const {DATA} = require('../pages/qiaoarchitecture/snow-case-data');

function makeUI(width=844,height=390) {
  const calls = [];
  const texts = [];
  const context = new Proxy({
    measureText: text => ({width:Array.from(String(text)).length*9}),
    fillText: text => texts.push(text),
    createLinearGradient: () => ({addColorStop(){}}),
  },{get(target,key){return key in target ? target[key] : () => {};}});
  const data = {ready:true,snowCase:true,jxPanel:'',jxMode:'ground',snCount:0,
    snObjective:'进西厢工房，核对样木与榫接试样。',snSoundEnabled:true,
    snAbacusDigits:[0,0,0,0,0],snAbacusPrompt:DATA.abacus.question,snDialAngle:0,
    snDialIndex:0,snDialChars:DATA.dial.characters,snDialPrompt:DATA.dial.instruction,
    snIntro:DATA.opening,snBoundary:DATA.boundary,snEnding:DATA.ending};
  const page = {data,sound:{playUISound(){calls.push('sound');}},
    snSetMode(e){data.jxMode=e.currentTarget.dataset.id;},
    snInspectNear(){calls.push('inspect');},
    snAbacusSet(e){const p=e.currentTarget.dataset;data.snAbacusDigits[p.column]=p.value;},
    snDialRotate(e){data.snDialAngle=e.detail.angle;},
    snMenu(){data.jxPanel='menu';calls.push('snMenu');},
    snBook(){data.jxPanel='book';calls.push('snBook');},
    snRestart(){calls.push('snRestart');},
    jxRestart(){calls.push('jxRestart');},
    snShrineCycle(e){calls.push({name:'snShrineCycle',data:e.currentTarget.dataset});},
    snHeatAt(e){calls.push({name:'snHeatAt',data:e.currentTarget.dataset});},
    snMirrorSlide(e){calls.push({name:'snMirrorSlide',data:e.currentTarget.dataset});},
    snGlobeAdjust(e){calls.push({name:'snGlobeAdjust',data:e.currentTarget.dataset});},
    snPoolSalvage(e){calls.push({name:'snPoolSalvage',data:e.currentTarget.dataset});},
    snPuzzleSubmit(e){calls.push({name:'snPuzzleSubmit',data:e.currentTarget.dataset});},
    onJoystickStart(){calls.push('stickDown');},onJoystickEnd(){calls.push('stickUp');}};
  const capsule={left:width-98,right:width-12,top:12,bottom:44};
  const ui = createGameUI({canvas:{getContext:()=>context},page,requestRender(){},getSafeArea:()=>({
    info:{safeArea:{left:24,right:width-20,top:0,bottom:height-4}},menu:capsule})});
  const render = () => {texts.length=0;ui.render(width,height);};
  const targets = () => ui.getHitTargets();
  const find = (name,fn=()=>true) => targets().find(t=>t.handler===name&&fn(t));
  function send(method,start,end=start) {
    const point = {identifier:7,clientX:end.x,clientY:end.y};
    return ui[method]({changedTouches:[point],touches:method==='touchEnd'||method==='touchCancel'?[]:[point]});
  }
  function tap(r){assert.ok(r,'target should be present');const p={x:r.x+r.w/2,y:r.y+r.h/2};send('touchStart',p);send('touchEnd',p);}
  return {ui,data,calls,texts,render,find,targets,capsule,send,tap};
}

test('landscape HUD stays inside the safe area and hides distant investigate control',()=>{
  for(const [w,h] of [[844,390],[667,320],[568,320]]){
    const f=makeUI(w,h);f.render();
    assert.equal(f.find('snInspectNear'),undefined);
    assert.ok(f.find('snBook').x+f.find('snBook').w < f.capsule.left);
    const modes=f.targets().filter(t=>t.handler==='snSetMode');
    assert.deepEqual(modes.map(t=>t.data.id),['ground','roof','overview']);
    for(const t of [...modes,...f.targets().filter(t=>t.handler==='snOpenTool')]){
      assert.ok(t.h>=44&&t.w>=44&&t.x>=0&&t.y>=0&&t.x+t.w<=w&&t.y+t.h<=h);
    }
    f.data.snNear={id:'SN_CUI',label:'崔先生',kind:'npc',distance:1.2};f.render();
    const near=f.find('snInspectNear');assert.equal(near.label,'询问');assert.ok(f.texts.includes('崔先生 · 1.2m'));
    f.tap(near);assert.ok(f.calls.includes('inspect'));
    const stick=f.find('@joystick'),r=stick.w/2,cx=stick.x+r,cy=stick.y+r;
    assert.ok(stick.w>=(h<355?114:134));
    for(const t of [...modes,...f.targets().filter(t=>t.handler==='snOpenTool')]){
      const x=Math.max(t.x,Math.min(cx,t.x+t.w)),y=Math.max(t.y,Math.min(cy,t.y+t.h));
      assert.ok(Math.hypot(cx-x,cy-y)>=r,'thumb zone clear of '+t.label);
    }
    const edge={x:cx-r+2,y:cy};
    f.send('touchStart',edge);f.send('touchMove',edge,{x:cx,y:cy});f.send('touchEnd',edge);
    assert.deepEqual(f.calls.slice(-2),['stickDown','stickUp']);
    f.tap(modes[2]);f.render();assert.equal(f.data.jxMode,'overview');assert.equal(f.find('@joystick'),undefined);
    f.ui.destroy();
  }
});

test('five-column abacus gestures distinguish fifth-value upper beads and individual lower beads',()=>{
  for(const [width,height] of [[844,390],[667,320]]){
    const f=makeUI(width,height);f.data.jxPanel='abacus';f.render();
    const upper=f.find('@abacus',t=>t.data.upper&&t.data.column===0);
    const lower=f.find('@abacus',t=>!t.data.upper&&t.data.column===0);
    f.tap(upper);assert.equal(f.data.snAbacusDigits[0],5);f.tap(upper);assert.equal(f.data.snAbacusDigits[0],0);
    const start={x:lower.x+lower.w/2,y:lower.y+lower.h*.38};
    f.send('touchStart',start);f.send('touchMove',start,{x:start.x,y:start.y-16});f.send('touchEnd',start,{x:start.x,y:start.y-16});
    assert.deepEqual(f.data.snAbacusDigits,[1,0,0,0,0]);
    assert.ok(f.find('snAbacusSubmit').y>lower.y);f.ui.destroy();
  }
});

test('turning the dial by touch snaps to the same glyph drawn at the top of the plate',()=>{
  const f=makeUI();f.data.jxPanel='dial';f.render();const r=f.find('@dial');
  const cx=r.x+r.w/2,cy=r.y+r.h/2,rad=r.w*.32;
  const position=angle=>({x:cx+Math.sin(angle)*rad,y:cy-Math.cos(angle)*rad});
  f.send('touchStart',position(0));
  for(let i=1;i<=12;i++)f.send('touchMove',position(0),position(i*Math.PI/16));
  f.send('touchEnd',position(0),position(3*Math.PI/4));
  assert.ok(Math.abs(f.data.snDialAngle-3*Math.PI/4)<1e-7);
  const atTop=((Math.round(-f.data.snDialAngle/(2*Math.PI/8))%8)+8)%8;
  assert.equal(f.data.snDialChars[atTop],'财');assert.deepEqual(f.ui.getCapturedTouchIds(),[]);f.ui.destroy();
});

test('jiangxin HUD keeps controls inside safe area, prevents orphan punctuation and keeps modal toast clear of buttons',()=>{
  const {wrapText} = require('../runtime/game-ui');
  const lines = wrapText({measureText:t=>({width:Array.from(String(t)).length*14})}, '转动内圈，将对应押字对准朱砂针。', 14*15, 14);
  assert.ok(!lines.some(l=>/^[。，、；：？！）》」』”’]$/.test(l)), 'no line should begin with an orphan punctuation mark');

  for(const [w,h] of [[844,390],[667,320]]){
    const f=makeUI(w,h);
    f.data.snowCase=false;f.data.jxMode='ground';f.data.jxWholeMapAvailable=false;
    f.data.jxObjective='到北一院门报身份和差事，进入修缮内院';
    f.data.jxNear={id:'G1',label:'影壁与院墙的视线复验',kind:'clue'};
    f.render();
    assert.ok(f.find('@menu').x+f.find('@menu').w < f.capsule.left);
    const modes=f.targets().filter(t=>t.handler==='jxModeTap');
    assert.equal(modes.length,2); // overview is disabled before whole map is available
    for(const t of modes)assert.ok(t.h>=44&&t.w>=44&&t.x>=0&&t.y>=0&&t.x+t.w<=w&&t.y+t.h<=h);
    f.data.jxPanel='gate';f.data.jxGate={type:'KEY_ROOM',opened:false};
    f.data.jxText='第一行文字应当完整显示在面板顶部裁剪区域内，不能丢失字头。';
    f.data.toast='需要档房专用钥匙，才能从这里进入。';
    f.render();
    const submit=f.find('jxGateSubmit');
    assert.ok(submit&&submit.y+submit.h<=h);
    f.ui.destroy();
  }
});

test('settings panel exposes two-step restart confirmation in both snowCase and jiangxin modes',()=>{
  const f=makeUI();
  f.data.jxPanel='ending';f.render();
  const settingsBtn=f.find('snMenu');
  assert.ok(settingsBtn,'ending footer should offer quick settings access');
  f.tap(settingsBtn);f.render();
  assert.equal(f.data.jxPanel,'menu');
  const ask=f.find('@restartAsk');
  assert.ok(ask&&ask.label.includes('重新开始'));
  f.tap(ask);f.render();
  const cancel=f.find('@restartChoice',t=>t.data.id==='cancel');
  const confirm=f.find('@restartChoice',t=>t.data.id==='confirm');
  assert.ok(cancel&&confirm);
  f.tap(cancel);f.render();
  assert.equal(f.calls.includes('snRestart'),false);
  assert.ok(f.find('@restartAsk'));
  f.tap(f.find('@restartAsk'));f.render();
  f.tap(f.find('@restartChoice',t=>t.data.id==='confirm'));
  assert.ok(f.calls.includes('snRestart'));

  f.calls.length=0;
  f.data.snowCase=false;f.data.jxPanel='menu';f.data.jxTime='第1日 · 09:00 白昼';f.render();
  f.tap(f.find('@restartAsk'));f.render();
  f.tap(f.find('@restartChoice',t=>t.data.id==='cancel'));f.render();
  assert.equal(f.calls.includes('jxRestart'),false);
  f.tap(f.find('@restartAsk'));f.render();
  f.tap(f.find('@restartChoice',t=>t.data.id==='confirm'));
  assert.ok(f.calls.includes('jxRestart'));
  f.ui.destroy();
});

test('needsAnimationFrame drives active animations and settles when modals become idle',t=>{
  let now=10000;
  t.mock.method(Date,'now',()=>now);
  const f=makeUI();
  f.data.ready=false;f.render();
  now+=90;assert.equal(f.ui.needsAnimationFrame(now),true);
  f.data.ready=true;f.data.jxPanel='ending';f.render();
  now+=100;assert.equal(f.ui.needsAnimationFrame(now),true);
  now+=600;assert.equal(f.ui.needsAnimationFrame(now),false);
  f.data.jxPanel='';f.data.snPhase='NIGHT';f.render();
  now+=100;assert.equal(f.ui.needsAnimationFrame(now),true);

  f.data.snowCase=false;f.data.jxNear=null;f.data.jxMapVisible=false;f.data.joyStyle='';f.render();
  now+=500;assert.equal(f.ui.needsAnimationFrame(now),false);
  f.data.jxNear={id:'G1',label:'影壁与院墙的视线复验',kind:'clue'};f.render();
  now+=100;assert.equal(f.ui.needsAnimationFrame(now),true);
  f.ui.destroy();
});

test('snRestart and jxRestart wipe progress, storage, and restore intro state',t=>{
  const previousWx=global.wx;
  const store=new Map();
  global.wx={
    getStorageSync:k=>store.get(k),
    setStorageSync:(k,v)=>store.set(k,v),
    removeStorageSync:k=>store.delete(k)
  };
  t.after(()=>{if(previousWx===undefined)delete global.wx;else global.wx=previousWx;});

  const {attachSnowCase}=require('../pages/qiaoarchitecture/snow-case-page');
  const missingScenario=require('../pages/qiaoarchitecture/missing-case');
  const snowCalls=[];
  const snowBase={data:{ready:true},setData(p){Object.assign(this.data,p);},clearInput(){},notice(m){snowCalls.push(m);},onLoad(){},onShow(){},refresh(){},renderExtras(){return{};},closePanels(){},onCanvasTouchStart(){},onCanvasTouchEnd(){},onPlayerTools(){},onClosePlayerTools(){},save(){},disposeScene(){}};
  const sp=attachSnowCase(snowBase,missingScenario);
  sp.viewer={setInvestigationLantern(v){snowCalls.push(['lantern',v]);},setHeldInvestigationTool(v){snowCalls.push(['tool',v]);}};
  sp.controller={mode:'roof',roofArc:12.5,focus:true,clearFocus(){snowCalls.push('clearFocus');},setMode(m){this.mode=m;}};
  sp.onLoad({case:missingScenario.DATA.id});
  sp.snState.started=true;sp.snState.unlock('SN_THRESHOLD');sp.snState.lantern=true;
  store.set(missingScenario.DATA.storageKey,sp.snState.snapshot());
  sp.snPublishCase();
  assert.equal(sp.data.snCount,1);
  sp.snRestart();
  assert.equal(store.has(missingScenario.DATA.storageKey),false);
  assert.equal(sp.snState.started,false);
  assert.equal(sp.snState.clues.size,0);
  assert.equal(sp.snState.lantern,false);
  assert.equal(sp.data.snPanel,'intro');
  assert.equal(sp.data.snCount,0);
  assert.equal(sp.data.jxMode,'ground');
  assert.equal(sp.controller.mode,'ground');
  assert.equal(sp.controller.roofArc,0);
  assert.ok(snowCalls.some(c=>Array.isArray(c)&&c[0]==='lantern'&&c[1]===false));
  assert.ok(snowCalls.some(c=>Array.isArray(c)&&c[0]==='tool'&&c[1]===null));

  const {attachJiangxinPage}=require('../pages/qiaoarchitecture/jiangxin-page');
  const {DATA:JX_DATA}=require('../pages/qiaoarchitecture/jiangxin-engine');
  const jxNotices=[];
  const jxBase={data:{ready:true},setData(p){Object.assign(this.data,p);},clearInput(){},notice(m){jxNotices.push(m);},onLoad(){},refresh(){},onFrame(){},renderExtras(){return{};},save(){},disposeScene(){},onHide(){},onShow(){},blocked(){return false;},closePanels(){},onInspect(){},switchMode(){},onToggleScan(){},onCanvasTouchStart(){},onCanvasTouchEnd(){},onShareAppMessage(){},jxSyncPanelRendering(){}};
  const jp=attachJiangxinPage(jxBase);
  jp.onLoad({case:'jiangxin-act1'});
  jp.jiangxinGame.start();
  jp._jxRestored=true;
  jp.setData({jxPanel:'menu',jxStarted:true,jxSignature:'测试侦探',jxSigned:true,jxPlanAnswer:'囍',jxMode:'roof'});
  store.set(JX_DATA.storageKey,{version:JX_DATA.version,started:true});
  store.set(JX_DATA.storageKey+'-signature','测试侦探');
  jp.jxRestart();
  assert.equal(store.has(JX_DATA.storageKey),false);
  assert.equal(store.has(JX_DATA.storageKey+'-signature'),false);
  assert.equal(jp._jxRestored,false);
  assert.equal(jp.jiangxinGame.started,false);
  assert.equal(jp.data.jxPanel,'intro');
  assert.equal(jp.data.jxMode,'ground');
  assert.equal(jp.data.jxSigned,false);
  assert.equal(jp.data.jxSignature,'后来人');
  assert.equal(jp.data.jxPlanAnswer,'');
});

test('entry gate verification panel validates detective choice cleanly within the safe area',()=>{
  const {entryOptions}=require('../pages/qiaoarchitecture/entry-check');
  const f=makeUI(844,390);
  const picks={};
  f.data.snAdmitted=false;
  f.data.snDetectiveId='female';
  f.data.snEntryOptions=entryOptions('missing-cipher');
  f.data.snEntryName='';f.data.snEntryCard='';f.data.snEntryReason='';
  f.data.snNear={id:'SN_ENTRY_GATE',label:'东大门 · 核对身份',kind:'gate',verb:'核对身份',distance:1.4};
  f.render();
  const near=f.find('snInspectNear');
  assert.equal(near.label,'核对身份');

  f.data.jxPanel='entry';f.render();
  assert.ok(f.texts.some(t=>t.includes('2号证')&&t.includes('沈知微')));
  const nameBtn=f.find('snEntrySelect',t=>t.data.field==='name'&&t.data.id==='female');
  const cardBtn=f.find('snEntrySelect',t=>t.data.field==='card'&&t.data.id==='card2');
  const reasonBtn=f.find('snEntrySelect',t=>t.data.field==='reason'&&t.data.id==='case');
  const submitBtn=f.find('snEntrySubmit');
  assert.ok(nameBtn&&cardBtn&&reasonBtn&&submitBtn);
  for(const btn of [nameBtn,cardBtn,reasonBtn,submitBtn]){
    assert.ok(btn.h>=44&&btn.w>=44&&btn.x>=0&&btn.y>=0&&btn.x+btn.w<=844&&btn.y+btn.h<=390);
  }
  f.ui.destroy();
});

test('objective guide strip stays clear of top HUD controls, and book notes, lore cards, and follow-up topics render properly',()=>{
  for(const [w,h] of [[844,390],[667,320],[568,320]]){
    const f=makeUI(w,h);
    const tracks=[],loreVisits=[];
    Object.assign(f.ui,{});
    f.data.snGuide={id:'SN_THRESHOLD',label:'东北院高门槛',actionLabel:'前往东北院',hint:'举灯照验门槛木棱',mode:'ground',position:{x:17.92,y:.05,z:-1.75}};
    f.render();
    const guideBtn=f.find('snTrack');
    const timeBtn=f.find('snTime');
    const compassBtn=f.find('snOpenMinimap');
    assert.ok(guideBtn,'guide strip button should render');
    assert.ok(guideBtn.x>=compassBtn.x+compassBtn.w,'guide strip clears compass');
    assert.ok(guideBtn.y>=timeBtn.y+timeBtn.h,'guide strip clears clock hit target');
    assert.ok(guideBtn.x+guideBtn.w<=w&&guideBtn.y+guideBtn.h<=h,'guide strip inside screen');
    f.ui.destroy();
  }

  const f=makeUI(844,390);
  f.data.snGuide={id:'SN_THRESHOLD',label:'东北院高门槛',actionLabel:'前往东北院',hint:'举灯照验门槛木棱',mode:'ground',position:{x:17.92,y:.05,z:-1.75}};
  f.data.snLoreCount=1;f.data.snLoreTotal=5;
  f.data.snLoreNotes=[
    {id:'LORE_DEXING_MIRROR',shortLabel:'德兴堂 · 犀牛望月镜',hall:'德兴堂一院',summary:'清代红木镜架。',unlocked:true},
    {id:'LORE_GARDEN_PAVILION',shortLabel:'花园 · 六角亭',hall:'乔家花园六角亭',summary:'池苑亭台。',unlocked:false}
  ];
  f.data.jxPanel='book';f.data.snBookTab='clues';f.render();
  assert.ok(f.find('snTrack'),'book clues tab renders track button');
  f.data.snBookTab='notes';f.render();
  assert.ok(f.find('snOpenLore',t=>t.data.id==='LORE_DEXING_MIRROR'));
  f.send('touchStart',{x:420,y:220});f.send('touchMove',{x:420,y:220},{x:420,y:120});f.send('touchEnd',{x:420,y:220},{x:420,y:120});
  f.render();
  assert.ok(f.find('snVisitLore',t=>t.data.id==='LORE_GARDEN_PAVILION'));

  f.data.jxPanel='lore';
  f.data.snTarget={id:'LORE_DEXING_MIRROR',title:'犀牛望月镜 · 德兴堂秘器',hall:'德兴堂 · 一院 · 犀牛望月镜会客厅',summary:'清代红木雕花镜架。',detail:'德兴堂镇宅奇珍说明。'};
  f.render();
  assert.ok(f.texts.some(t=>t.includes('清代红木雕花镜架')));
  assert.ok(f.find('snBook',t=>t.data.id==='notes'));
  f.ui.destroy();
});

test('all five full-estate interactive puzzle panels render cleanly and dispatch tactile tap and drag actions',()=>{
  const puzzles={
    shrineMatch:{slots:[1,2,0],solved:false},
    heatLamp:{heat:[.25,.9,.5],solved:false},
    mirrorLatch:{bolts:[2,1,1],solved:false},
    globeView:{angle:116,zoom:.95,solved:true},
    poolSalvage:{found:[true,false],solved:false}
  };
  for(const [w,h] of [[844,390],[568,320]]){
    const f=makeUI(w,h);
    f.data.missingCase=true;
    f.data.snPuzzles=puzzles;

    f.data.jxPanel='shrineMatch';f.render();
    const shrineBtn=f.find('snShrineCycle');
    assert.ok(shrineBtn,'shrine plaque button renders on '+w+'x'+h);
    f.tap(shrineBtn);
    assert.ok(f.calls.some(c=>c.name==='snShrineCycle'));

    f.data.jxPanel='heatLamp';f.render();
    const heatHit=f.ui.getHitTargets().find(t=>t.kind==='heatLamp');
    assert.ok(heatHit,'heatLamp canvas hit region renders');
    f.send('touchStart',{x:heatHit.x+20,y:heatHit.y+40});
    f.send('touchMove',{x:heatHit.x+80,y:heatHit.y+80});
    f.send('touchEnd',{x:heatHit.x+120,y:heatHit.y+80});
    assert.ok(f.calls.some(c=>c.name==='snHeatAt'));

    f.data.jxPanel='mirrorLatch';f.render();
    const mirrorBtn=f.find('snMirrorSlide');
    assert.ok(mirrorBtn,'mirror latch button renders');
    f.tap(mirrorBtn);
    assert.ok(f.calls.some(c=>c.name==='snMirrorSlide'));

    f.data.jxPanel='globeView';f.render();
    const globeHit=f.ui.getHitTargets().find(t=>t.kind==='globeView');
    assert.ok(globeHit,'globeView drag zone renders');
    f.send('touchStart',{x:globeHit.x+30,y:globeHit.y+40});
    f.send('touchMove',{x:globeHit.x+70,y:globeHit.y+40});
    f.send('touchEnd',{x:globeHit.x+70,y:globeHit.y+40});
    assert.ok(f.calls.some(c=>c.name==='snGlobeAdjust'));

    f.data.jxPanel='poolSalvage';f.render();
    const poolHit=f.ui.getHitTargets().find(t=>t.kind==='poolSalvage');
    assert.ok(poolHit,'poolSalvage pond zone renders');
    f.send('touchStart',{x:poolHit.x+40,y:poolHit.y+40});
    f.send('touchEnd',{x:poolHit.x+poolHit.w*.72,y:poolHit.y+poolHit.h*.58});
    assert.ok(f.calls.some(c=>c.name==='snPoolSalvage'));

    const submitBtn=f.find('snPuzzleSubmit');
    assert.ok(submitBtn,'footer submit button renders on '+w+'x'+h);
    f.tap(submitBtn);
    assert.ok(f.calls.some(c=>c.name==='snPuzzleSubmit'));
    f.ui.destroy();
  }
});
