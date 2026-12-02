'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createGameWorld}=require('../utils/qiao-game-world');
const {QiaoAdventure}=require('../utils/qiao-adventure');
const {atlasLabels}=require('../pages/qiaoarchitecture/snow-atlas-labels');
const {createAtlas}=require('../runtime/snow-atlas');
const {attachSnowCase}=require('../pages/qiaoarchitecture/snow-case-page');

test('atlas entrances align with passable gate centers and actual story room doors',()=>{
 const world=createGameWorld({renderDetail:'clear'}),game=new QiaoAdventure(world),labels=atlasLabels(world);
 assert.equal(labels.filter(a=>a.kind==='court').length,6);
 const gates=labels.filter(a=>a.kind==='gate');assert.equal(gates.length,6);
 for(const gate of gates) {
  assert.ok(game.canStand(gate.x,gate.z,game.floorAt(gate.x,gate.z)),gate.id);
  assert.ok(!game.canStand(gate.x+1.4,gate.z,game.floorAt(gate.x+1.4,gate.z)),gate.id+' jamb');
 }
 for(const label of labels.filter(a=>a.kind==='door')){
  const door=world.rooms.find(r=>r.id===label.id).door;assert.deepEqual([label.x,label.z],[door.x,door.z]);
 }
 assert.equal(labels.filter(a=>a.kind==='door').length,2);
 assert.equal(labels.find(a=>a.id==='gate').x,world.landmarks.gate.target[0]);
});

test('snow atlas opens with an empty survey without awarding exploration or interrupting a scripted scene',()=>{
 const page={data:{jxMapVisible:false},snState:{started:true},investigation:{busy:false}};
 attachSnowCase(page);
 const panels=[];page.snPanelOpen=p=>panels.push(p);
 page.snOpenMinimap();assert.deepEqual(panels,['minimap']);
 page.investigation.busy=true;page.snOpenMinimap();assert.deepEqual(panels,['minimap']);
});

test('atlas fits map edges at entry, anchors a pinch, continues a one-finger drag and resets',()=>{
 const bounds={minX:-30,maxX:34,minZ:-37.5,maxZ:30.5},safe={left:12,right:12,top:10,bottom:10,menu:{}};
 let view,rect;
 const ctx=new Proxy({measureText:t=>({width:t.length*12})},{get:(obj,key)=>key in obj?obj[key]:()=>{}});
 const atlas=createAtlas({ctx,page:{_jxMinimap:{bounds,atlasLabels:[]}},h:{drawAtlasBase(g,v){view=v;},box(){},hit(r,name){if(name==='@atlasGesture')rect=r;}}});
 const paint=()=>atlas.render(568,320,safe,{});paint();const original={...view};
 assert.ok(view.scale*(bounds.maxX-bounds.minX)<rect.w&&view.scale*(bounds.maxZ-bounds.minZ)<rect.h);
 const x=view.centerX+22,y=view.centerY-15;
 const fingers=span=>[{id:1,x:x-span,y},{id:2,x:x+span,y}];
 atlas.gesture(fingers(15));atlas.gesture(fingers(30));paint();
 assert.equal(view.scale,2*original.scale);
 assert.ok(Math.abs((x-view.centerX)/view.scale-(x-original.centerX)/original.scale)<1e-8);
 const before=view.centerY;atlas.gesture([{id:2,x:x+30,y}]);atlas.gesture([{id:2,x:x+30,y:y+12}]);paint();
 assert.equal(view.centerY,before+12);
 atlas.gesture([]);atlas.zoomButton('reset');paint();assert.deepEqual(view,original);
});

test('atlas tap returns landmark metadata, draws jxMiniTarget beacon, and snAtlasTrack walks to selected landmark',()=>{
 const bounds={minX:-30,maxX:34,minZ:-37.5,maxZ:30.5},safe={left:12,right:12,top:10,bottom:10,menu:{}};
 const sampleLabels=[{id:'east-gate',kind:'entry',detailName:'乔宅东大门',x:28.6,z:11.2},{id:'zz-home-3-main',kind:'door',detailName:'东北正房门',x:17.92,z:-2.72}];
 const texts=[],circles=[];
 const ctx=new Proxy({
  measureText:t=>({width:String(t).length*10}),
  fillText:(t,x,y)=>texts.push({t:String(t),x,y}),
  arc:(x,y,r)=>circles.push({x,y,r})
 },{get:(obj,key)=>key in obj?obj[key]:()=>{}});
 const atlas=createAtlas({ctx,page:{_jxMinimap:{bounds,atlasLabels:sampleLabels}},h:{drawAtlasBase(){},box(){},hit(){}}});
 atlas.render(844,390,safe,{snAdmitted:true,jxMiniTarget:{label:'东北院正房',position:{x:17.92,z:-2.72}}});
 const gateText=texts.find(i=>i.t==='乔宅东大门');
 assert.ok(gateText,'gate label should render');
 const hit=atlas.tap({x:gateText.x,y:gateText.y});
 assert.equal(hit&&hit.id,'east-gate');
 assert.ok(circles.length>0,'target beacon should draw rings/dots');

 const walks=[],notices=[],closed=[];
 const page={
  data:{snowCase:true,snPanel:'minimap'},
  snState:{started:true,admitted:false},
  investigation:{busy:false},
  controller:{mode:'ground',walkTo(p){walks.push(p);return true;}},
  viewer:{model:{rooms:[],entrances:[]}},
  setData(p){Object.assign(this.data,p);},clearInput(){},
  notice(m){notices.push(m);}
 };
 attachSnowCase(page);
 page.snClose=()=>{closed.push(true);page.data.snPanel='';};
 page.snAtlasTrack({id:'zz-home-3-main',name:'东北正房门',x:17.92,z:-2.72});
 assert.equal(walks.length,0,'locked gate blocks interior atlas jump before verification');
 assert.match(notices.at(-1),/大门关着/);

 page.snState.admitted=true;
 page.snAtlasTrack({id:'east-gate',name:'乔宅东大门',x:28.6,z:11.2});
 assert.equal(walks.length,1);
 assert.equal(walks[0].x,29.7);
});
