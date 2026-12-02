'use strict';
const {joystickLayout}=require('./joystick-layout');
const performanceConfig=require('../utils/qiao-performance-config');
const {createNpcConversation}=require('./npc-conversation');
const {createSnowUI}=require('./snow-ui');
const {paintAtlasPlan,paintGardenBeds}=require('./snow-atlas');
const {NAMES}=require('../utils/detective-profile');
const snowTheme=require('./blackgold-theme');

// Native mini games have no WXML. This small, retained interaction layer paints
// the existing case page data into a 2D canvas, then the host composites it over
// WebGL. All story changes still go through the original page/engine methods.
const originalColors={panel:'#0c1c22',panelTop:'#142a32',glass:'rgba(14,33,40,.95)',card:'#1a363c',line:'#4d6d6b',text:'#f2eee2',muted:'#b5c7c2',gold:'#ebd291',bright:'#f7e4b2',red:'#b84534',selected:'#3f564c',warning:'#f1bd99'};
const array=v=>Array.isArray(v)?v:[];
const str=v=>Array.isArray(v)?v.join('、'):String(v===undefined||v===null?'':v);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=t=>({x:Number(t.clientX===undefined?t.x:t.clientX)||0,y:Number(t.clientY===undefined?t.y:t.clientY)||0,id:t.identifier===undefined?0:t.identifier});
const inside=(p,r)=>!!r&&(!r.clip||p.y>=r.clip.top&&p.y<=r.clip.bottom)&&(r.shape==='circle'?Math.hypot(p.x-r.x-r.w/2,p.y-r.y-r.h/2)<=Math.min(r.w,r.h)/2:p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.w&&p.y<=r.y+r.h);
function cssNumber(style,key){const m=String(style||'').match(new RegExp('(?:^|;)\\s*'+key+':\\s*(-?[\\d.]+)'));return m?Number(m[1]):0;}
function stylePoint(style,rect){return{x:rect.x+cssNumber(style,'left')*.01*rect.w,y:rect.y+cssNumber(style,'top')*.01*rect.h};}
const textLayouts=new WeakMap();
function wrapText(ctx,text,width,size,family='sans-serif'){
 ctx.font=size+'px '+family;
 let cache=textLayouts.get(ctx);
 if(!cache){cache=new Map();textLayouts.set(ctx,cache);}
 const value=str(text),key=JSON.stringify([family,size,width,value]);
 if(cache.has(key)){
  const lines=cache.get(key);cache.delete(key);cache.set(key,lines);return lines;
 }
 const lines=[];
 for(const paragraph of value.split('\n')){
  let line='';
  for(const character of Array.from(paragraph)){
   if(line&&ctx.measureText(line+character).width>width){
    const chars=Array.from(line);
    if(/[。，、；：？！）》」』”’]/.test(character)&&chars.length>1){const last=chars.pop();lines.push(chars.join(''));line=last+character;}
    else{lines.push(line);line=character;}
   }
   else line+=character;
  }
  lines.push(line);
 }
 cache.set(key,lines);
 while(cache.size>performanceConfig.ui.textLayoutCacheEntries)cache.delete(cache.keys().next().value);
 return lines;
}
function createGameUI(options){
 const canvas=options.canvas,page=options.page,ctx=canvas.getContext('2d');
 const detectiveName=()=>NAMES[page._detectiveId]||NAMES.male;
 const storyLine=value=>typeof value==='string'?value.replace(/林砚/g,detectiveName()):value;
 let C=originalColors;
 const fontFamily=()=>page.data.snowCase?snowTheme.font:'sans-serif';
 const wrap=(value,width,size)=>wrapText(ctx,value,width,size,fontFamily());
 let safeLayout=null,speakerRect=null,headerToastZone=null;
 function getSafeLayout(){return safeLayout||(safeLayout=(options.getSafeArea&&options.getSafeArea())||{});}
 const conversation=createNpcConversation(options.wx||{},page,immediate=>redraw(immediate));
 let w=0,h=0,hits=[],scrollRegion=null,scroll=0,maxScroll=0,lastPanel='',lastSection='',destroyed=false,dirty=true,gestures=new Map(),signatureInput=null,restartConfirm=false,panelOpenedAt=0,lastToastText='',toastAt=0;
 const snow=createSnowUI({ctx,page,getSafeArea:getSafeLayout,h:{npcReading:conversation.reading,drawNpcChat:conversation.draw,drawMap,drawAtlasBase,hit,box,button,wrap,fullPanel,call,isRestartConfirm:()=>restartConfirm}});
 let mapCache=null,mapCacheGeometry=null,lastMapPlayer=null,lastMapTime=0,mapBuilds=0,lastHudAnim=0;
 const fallbackRatio=clamp(Number(options.pixelRatio)||1,1,2),redraw=immediate=>{dirty=true;if(!destroyed&&options.requestRender)options.requestRender(immediate===true);};
 function call(name,dataset,event){if(destroyed)return;try{const f=page[name];if(typeof f==='function')f.call(page,event||{currentTarget:{dataset:dataset||{}},detail:{}});}catch(e){console.error('[小游戏界面]',name,e);if(page.notice)page.notice('这项操作暂时未完成，请返回院中再试。');}redraw(!/^onJoystick(?:Start|Move)$/.test(name)&&name!=='jxMinimapMove');}
 function gradFill(x1,y1,x2,y2,stops,fallback){if(ctx.createLinearGradient){const g=ctx.createLinearGradient(x1,y1,x2,y2);if(g&&typeof g.addColorStop==='function'){stops.forEach(([o,c])=>g.addColorStop(o,c));return g;}}return fallback;}
 function roundPath(x,y,bw,bh,radius){const r=Math.min(radius||0,bw/2,bh/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+bw-r,y);ctx.quadraticCurveTo(x+bw,y,x+bw,y+r);ctx.lineTo(x+bw,y+bh-r);ctx.quadraticCurveTo(x+bw,y+bh,x+bw-r,y+bh);ctx.lineTo(x+r,y+bh);ctx.quadraticCurveTo(x,y+bh,x,y+bh-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();return r;}
 function box(x,y,bw,bh,color,radius,stroke,highlight){const r=roundPath(x,y,bw,bh,radius);if(color){ctx.fillStyle=color;ctx.fill();}if(highlight&&bw>8&&bh>4){ctx.save();ctx.strokeStyle=highlight;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+Math.max(r,2),y+1);ctx.lineTo(x+bw-Math.max(r,2),y+1);ctx.stroke();ctx.restore();}if(stroke){roundPath(x,y,bw,bh,radius);ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
 function drawCornerFret(x,y,bw,bh,s,color,rivet){const arm=Math.min(s||10,Math.floor(Math.min(bw,bh)*0.32)),inLen=Math.max(3,Math.round(arm*0.48));if(arm<4)return;ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1.15;ctx.lineCap='square';[[x,y,1,1],[x+bw,y,-1,1],[x,y+bh,1,-1],[x+bw,y+bh,-1,-1]].forEach(([cx,cy,dx,dy])=>{ctx.beginPath();ctx.moveTo(cx+dx*arm,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+dy*arm);if(arm>=8){ctx.moveTo(cx+dx*arm,cy+dy*3.5);ctx.lineTo(cx+dx*3.5,cy+dy*3.5);ctx.lineTo(cx+dx*3.5,cy+dy*(3.5+inLen));ctx.moveTo(cx+dx*(3.5+inLen),cy+dy*(3.5+inLen));ctx.lineTo(cx+dx*3.5,cy+dy*(3.5+inLen));}ctx.stroke();if(rivet){ctx.fillStyle=color;ctx.fillRect(cx+dx*2-(dx<0?1.5:0),cy+dy*2-(dy<0?1.5:0),1.5,1.5);}});ctx.restore();}
 function drawHeaderFinials(x1,y,x2,color){if(x2-x1<24)return;ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x1+6,y);ctx.lineTo(x2-6,y);ctx.stroke();[[x1+3,y],[x2-3,y]].forEach(([dx,dy])=>{ctx.beginPath();ctx.moveTo(dx,dy-3);ctx.lineTo(dx+3,dy);ctx.lineTo(dx,dy+3);ctx.lineTo(dx-3,dy);ctx.closePath();ctx.fill();});const mx=(x1+x2)/2;ctx.beginPath();ctx.moveTo(mx,y-2.5);ctx.lineTo(mx+3.5,y);ctx.lineTo(mx,y+2.5);ctx.lineTo(mx-3.5,y);ctx.closePath();ctx.fill();ctx.restore();}
 function text(value,x,y,width,size,color,maxLines){const lines=wrap(value,Math.max(1,width),size||15),shown=maxLines?lines.slice(0,maxLines):lines;ctx.fillStyle=color||C.text;ctx.textBaseline='top';ctx.textAlign='left';shown.forEach((line,i)=>{const ly=y+i*(size||15)*1.45;if(scrollRegion&&(ly>=scrollRegion.y+scrollRegion.h||ly+(size||15)*1.45<=scrollRegion.y))return;let t=line;if(maxLines&&i===maxLines-1&&lines.length>maxLines)t=t.slice(0,-1)+'…';ctx.fillText(t,x,y+i*(size||15)*1.45);});return shown.length*(size||15)*1.45;}
 function hit(rect,handler,data,extra){if(scrollRegion){const top=Math.max(rect.y,scrollRegion.y),bottom=Math.min(rect.y+rect.h,scrollRegion.y+scrollRegion.h);if(bottom<=top)return;rect=extra&&extra.shape==='circle'?{...rect,clip:{top,bottom}}:{...rect,y:top,h:bottom-top};}hits.push({...rect,handler,data:data||{},...(extra||{})});}
 function button(label,x,y,bw,bh,handler,data,settings){if(scrollRegion&&(y>=scrollRegion.y+scrollRegion.h||y+bh<=scrollRegion.y))return;settings=settings||{};const isSnow=!!page.data.snowCase,rad=settings.radius!==undefined?settings.radius:isSnow?4:9;let fill=C.glass,stroke=C.line,hi='rgba(255,248,225,.08)',txtColor=C.text;
  if(settings.disabled){fill=isSnow?(C.disabledBg||'rgba(26,21,17,.92)'):'rgba(14,28,33,.62)';stroke=isSnow?(C.disabledLine||'rgba(135,110,73,.42)'):'rgba(77,109,107,.38)';hi=null;txtColor=C.muted;}
  else if(settings.danger){fill=gradFill(x,y,x,y+bh,[[0,'#882e23'],[1,'#4d1710']],'#5e2019');stroke='#df7962';hi='rgba(255,222,200,.22)';txtColor='#fae8cc';}
  else if(settings.selected){fill=gradFill(x,y,x,y+bh,isSnow?[[0,'#694e28'],[1,'#382813']]:[[0,'#45665a'],[1,'#2c453c']],C.selected);stroke=C.bright||C.gold;hi='rgba(255,240,195,.22)';txtColor=C.bright||C.gold;}
  else if(settings.primary){fill=gradFill(x,y,x,y+bh,isSnow?[[0,'#7e5d2d'],[1,'#463115']]:[[0,'#3b6959'],[1,'#25463b']],isSnow?C.selected:'#344f45');stroke=isSnow?'#efd089':'#d6bf7f';hi='rgba(255,244,208,.26)';txtColor=C.bright||C.gold;}
  else{fill=gradFill(x,y,x,y+bh,isSnow?[[0,'#282019'],[1,'#18130e']]:[[0,'#17323b'],[1,'#0e2128']],C.glass);}
  box(x,y,bw,bh,fill,rad,stroke,hi);
  if(isSnow&&!settings.disabled&&bh>=28){if(settings.primary||settings.selected||settings.danger){box(x+2.5,y+2.5,bw-5,bh-5,null,Math.max(2,rad-2),settings.danger?'rgba(235,165,140,.22)':'rgba(245,217,155,.26)');if(bw>=160)drawCornerFret(x+3,y+3,bw-6,bh-6,6,settings.danger?'rgba(240,180,155,.55)':'rgba(245,217,155,.58)',false);}else if(bw>=84){box(x+2.5,y+2.5,bw-5,bh-5,null,Math.max(2,rad-2),'rgba(207,169,104,.16)');}}
  if(settings.selected&&!settings.disabled&&bw>=72){const pinX1=x+7,pinX2=x+bw-9.5,pinY=y+Math.round(bh/2)-1.5;ctx.fillStyle=C.gold;ctx.fillRect(pinX1,pinY,3,3);ctx.fillRect(pinX2,pinY,3,3);}
  const lines=wrap(label,bw-20,settings.size||15),lh=(settings.size||15)*1.38;ctx.fillStyle=txtColor;ctx.font=(settings.size||15)+'px '+fontFamily();ctx.textBaseline='top';ctx.textAlign='center';lines.slice(0,Math.floor((bh-12)/lh)||1).forEach((line,i)=>ctx.fillText(line,x+bw/2,y+(bh-Math.min(lines.length,Math.floor((bh-12)/lh)||1)*lh)/2+i*lh));ctx.textAlign='left';if(!settings.disabled)hit({x,y,w:bw,h:bh},handler,data,{label:str(label)});}
 function sectionKey(d){return [d.jxPanel,d.snBookTab,d.snTarget&&d.snTarget.id,d.jxBookTab,d.jxTarget&&d.jxTarget.id,d.jxCorrection&&d.jxCorrection.id,d.jxTestimony&&d.jxTestimony.id].join('|');}
 function preparePanel(d){const p=d.error?'error':!d.ready?'loading':d.showPlayerTools?'player':d.jxPanel||'';if(p!==lastPanel){scroll=0;lastPanel=p;gestures.clear();restartConfirm=false;if(p&&p!=='loading')panelOpenedAt=Date.now();}const s=sectionKey(d);if(s!==lastSection){scroll=0;lastSection=s;}return p;}
 function fullPanel(title,subtitle,d,content,footer){
  const now=Date.now(),age=Math.max(0,now-panelOpenedAt),ease=age>=240?1:1-Math.pow(1-age/240,3);
  ctx.fillStyle=d.snowCase?'rgba(5,7,10,.78)':'rgba(4,12,16,.84)';ctx.fillRect(0,0,w,h);
  const safe=getSafeLayout(),area=safe.info&&safe.info.safeArea||{},menu=safe.menu||{},insetLeft=Math.max(16,area.left||0),insetRight=Math.max(16,w-(area.right||w),menu.left?w-menu.left+8:0);
  const available=w-insetLeft-insetRight,hasSpeaker=lastPanel==='npc'&&available>=320&&conversation.speaker();
  const rail=hasSpeaker?Math.min(230,Math.round(available*.32)):0;
  const pw=Math.min(available-rail,850),px=insetLeft+rail+(available-rail-pw)/2,py=Math.max(10,area.top||0),ph=h-py-Math.max(10,h-(area.bottom||h)),footerHeight=footer?(d.architectCase&&d.snPuzzles?.[lastPanel]?52:60):0;
  const panelR=d.snowCase?6:14;
  ctx.save();
  if(hasSpeaker){
   const x=px-rail,portraitW=rail-8;
   box(x-1,py-1,portraitW+2,ph+2,'rgba(0,0,0,.32)',panelR+1);
   box(x,py,portraitW,ph,gradFill(x,py,x,py+ph,[[0,C.panelTop||C.panel],[1,C.panel]],C.panel),panelR,C.line,'rgba(255,248,225,.08)');
   speakerRect={x:x+2,y:py+4,w:portraitW-4,h:ph-44};
   const label=conversation.gestureLabel();
   ctx.fillStyle='rgba(200,166,104,.22)';ctx.fillRect(x+10,py+ph-37,portraitW-20,1);
   ctx.fillStyle=C.gold;ctx.font='13px '+fontFamily();ctx.textBaseline='middle';ctx.textAlign='center';
   ctx.fillText(label?label+' · 重看':(d.snowCase?d.snTarget:d.jxTarget).label,x+portraitW/2,py+ph-19,portraitW-9);
   ctx.textAlign='left';
   if(label)hit({x,y:py,w:portraitW,h:ph},'@npcReplay',{}, {label:'重看动作'});
  }
  box(px-2,py-2,pw+4,ph+4,'rgba(0,0,0,.44)',panelR+2);
  box(px,py,pw,ph,gradFill(px,py,px,py+ph,[[0,C.panelTop||C.panel],[1,C.panel]],C.panel),panelR,d.snowCase?C.gold:C.line,'rgba(255,248,225,.12)');
  if(d.snowCase){box(px+5,py+5,pw-10,ph-10,null,Math.max(3,panelR-2),'rgba(207,169,104,.32)');drawCornerFret(px+6,py+6,pw-12,ph-12,13,'rgba(207,169,104,.72)',true);box(px+13,py+15,10,36,gradFill(px+13,py+15,px+13,py+51,[[0,'#ba3c2a'],[1,'#7d1f14']],C.red),2,'rgba(245,217,155,.55)');ctx.fillStyle='rgba(245,217,155,.78)';ctx.fillRect(px+17,py+20,2,26);text(subtitle,px+31,py+13,pw-150,11.5,C.gold,1);text(title,px+31,py+31,pw-150,20,C.text,1);}
  else{const barH=Math.max(6,Math.round(38*ease));ctx.fillStyle=C.gold;ctx.fillRect(px+12,py+15+Math.round((38-barH)/2),3,barH);text(subtitle,px+23,py+13,pw-142,11.5,C.gold,1);text(title,px+23,py+31,pw-142,20,C.text,1);}
  ctx.font='20px '+fontFamily();const titleW=Math.min(pw-142,ctx.measureText(str(title)).width);
  ctx.font='11.5px '+fontFamily();const subW=Math.min(pw-142,ctx.measureText(str(subtitle)).width);
  const closeLeft=['intro','loading'].includes(lastPanel)?px+pw-18:px+pw-118;
  headerToastZone={left:px+23+Math.max(titleW,subW)+16,right:closeLeft,top:py+12,bottom:py+60};
  if(!['intro','loading'].includes(lastPanel))button('关闭 ×',px+pw-110,py+13,92,44,lastPanel==='player'?'onClosePlayerTools':d.snowCase?'snClose':'jxClose',{},{radius:d.snowCase?4:8});
  if(d.snowCase)drawHeaderFinials(px+14,py+66,px+pw-14,'rgba(207,169,104,.46)');else{ctx.fillStyle='rgba(130,175,170,.22)';ctx.fillRect(px+14,py+66,pw-28,1);}
  if(age<420){const p=age/420,sx=px+14+(pw-110)*p;ctx.fillStyle=gradFill(sx,py+66,sx+90,py+66,[[0,'transparent'],[.5,C.bright||C.gold],[1,'transparent']],C.gold);ctx.fillRect(sx,py+65.5,90,2);}
  const hintReserve=!footer&&!d.snowCase?26:10;
  const rect={x:px+14,y:py+70,w:pw-28,h:ph-70-footerHeight-hintReserve};scrollRegion=rect;
  ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip();
  let y=rect.y+6-scroll;
  const flow={x:rect.x+5,width:rect.w-10,availableHeight:rect.h,
   text(v,color,size){if(!str(v))return;y+=text(v,this.x,y,this.width,size||15,color||C.text)+12;},
   heading(v){y+=8;if(!scrollRegion||(y+24>=scrollRegion.y&&y<=scrollRegion.y+scrollRegion.h)){if(page.data.snowCase){ctx.fillStyle=C.red;ctx.fillRect(this.x,y+4,5,11);ctx.strokeStyle='rgba(245,217,155,.55)';ctx.lineWidth=.8;ctx.strokeRect(this.x,y+4,5,11);ctx.fillStyle='rgba(207,169,104,.24)';const tw=Math.min(this.width-24,ctx.measureText(str(v)).width+20);if(this.width-tw>28)ctx.fillRect(this.x+tw+16,y+10,this.width-tw-16,1);}else{ctx.fillStyle=C.gold;ctx.fillRect(this.x,y+3,3,13);}}y+=text(v,this.x+(page.data.snowCase?11:9),y,this.width-(page.data.snowCase?11:9),14,C.gold)+10;},
   button(label,handler,data,settings){const bh=Math.max(46,wrap(label,this.width-24,15).length*21+20);button(label,this.x,y,this.width,bh,handler,data,settings);y+=bh+9;},
   row(items,handler,selected,settings){const cols=Math.min(items.length,3)||1,gap=8,bw=(this.width-gap*(cols-1))/cols;for(let i=0;i<items.length;i+=cols){const batch=items.slice(i,i+cols),bh=Math.max(46,...batch.map(it=>wrap(it.label||it.name,bw-18,14).length*20+18));batch.forEach((it,j)=>button(it.label||it.name,this.x+j*(bw+gap),y,bw,bh,handler,{id:it.id,...it.dataset},{...(settings||{}),size:14,selected:it.id===selected||!!it.selected,disabled:!!it.disabled,danger:!!it.danger}));y+=bh+9;}},
   map(kind){const mh=kind==='case'?200:Math.max(110,Math.min(h-260,350));drawMap({x:this.x,y,w:this.width,h:mh},d,kind);y+=mh+14;},
   custom(draw,blockHeight){if(y<rect.y+rect.h&&y+blockHeight>rect.y)draw(this.x,y,this.width);y+=blockHeight;},
   gap(n){y+=n||10;}
  };
  content(flow);
  const contentHeight=y+scroll-(rect.y+6)+6;maxScroll=Math.max(0,contentHeight-rect.h);if(scroll>maxScroll){scroll=maxScroll;redraw();}
  ctx.restore();scrollRegion=null;
  if(maxScroll>0){const track=rect.h-4,thumb=Math.max(24,track*rect.h/contentHeight),sy=rect.y+2+scroll/maxScroll*(track-thumb);box(px+pw-9,rect.y+2,3,track,'rgba(255,255,255,.07)',2);box(px+pw-9,sy,3,thumb,C.gold,2);if(!d.snowCase&&!footer&&scroll<maxScroll-4){ctx.fillStyle='rgba(130,175,170,.16)';ctx.fillRect(px+24,py+ph-23,pw-48,1);ctx.fillStyle=C.muted;ctx.font='10px '+fontFamily();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('↕ 上下滑动查看更多',px+pw/2,py+ph-12);ctx.textAlign='left';}}
  if(footer){ctx.fillStyle=d.snowCase?'rgba(200,166,104,.22)':'rgba(130,175,170,.20)';ctx.fillRect(px+16,py+ph-footerHeight-2,pw-32,1);footer({x:px+18,y:py+ph-footerHeight+5,w:pw-36,h:46});}
  ctx.restore();
 }
 function planPoint(view,p){return{x:view.centerX+(p.x-view.worldX)*view.scale,y:view.centerY+(p.z-view.worldZ)*view.scale};}
 function paintPlan(target,geometry,view){
  if(geometry.atlasLabels)return paintAtlasPlan(target,geometry,view);
  const plan=geometry.plan;
  if(plan.lawns&&plan.lawns.length){
   target.save();target.translate(view.centerX-view.worldX*view.scale,view.centerY-view.worldZ*view.scale);
   target.scale(view.scale,view.scale);paintGardenBeds(target,plan.lawns);target.restore();
  }
  const boxes=(list,fill,stroke)=>{target.beginPath();for(const b of list){const p=planPoint(view,{x:b.minX,z:b.minZ});target.rect(p.x,p.y,(b.maxX-b.minX)*view.scale,(b.maxZ-b.minZ)*view.scale);}if(fill){target.fillStyle=fill;target.fill();}if(stroke){target.strokeStyle=stroke;target.lineWidth=.6;target.stroke();}};
  boxes(plan.rooms,'rgba(157,170,169,.38)');
  boxes(plan.courtRoofs||[],'rgba(144,165,163,.45)');
  boxes(plan.water,'rgba(70,154,159,.65)');
  boxes(plan.bridges,'rgba(207,197,166,.74)');
  target.beginPath();for(const b of plan.features){const p=planPoint(view,{x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2});target.moveTo(p.x+(b.maxX-b.minX)*view.scale*.42,p.y);target.ellipse(p.x,p.y,(b.maxX-b.minX)*view.scale*.42,(b.maxZ-b.minZ)*view.scale*.42,0,0,Math.PI*2);}target.fillStyle='rgba(114,151,116,.64)';target.fill();
  boxes(plan.walls,'rgba(218,226,216,.86)','rgba(240,241,224,.64)');
  target.beginPath();for(const door of plan.doors){const a=planPoint(view,{x:door.x1,z:door.z1}),b=planPoint(view,{x:door.x2,z:door.z2});target.moveTo(a.x,a.y);target.lineTo(b.x,b.y);}target.strokeStyle='rgba(217,192,139,.54)';target.lineWidth=.75;target.stroke();
 }
 function cachePlan(geometry){
  if(mapCacheGeometry===geometry)return mapCache;
  if(mapCache){mapCache.width=1;mapCache.height=1;}mapCache=null;mapCacheGeometry=geometry;
  const api=options.wx||{},bounds=geometry.bounds,scale=Math.min(geometry.atlasLabels?12:8,1024/Math.max(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ));
  try{const cached=api.createOffscreenCanvas?api.createOffscreenCanvas({type:'2d',width:1,height:1}):api.createCanvas?api.createCanvas():null;if(!cached)return null;
   cached.width=Math.ceil((bounds.maxX-bounds.minX)*scale);cached.height=Math.ceil((bounds.maxZ-bounds.minZ)*scale);
   const target=cached.getContext('2d');if(!target)return null;
   paintPlan(target,geometry,{scale,centerX:0,centerY:0,worldX:bounds.minX,worldZ:bounds.minZ});mapCache=cached;mapBuilds++;
  }catch(e){mapCache=null;}return mapCache;
 }
 function drawAtlasBase(geometry,view){
  const cached=cachePlan(geometry),b=geometry.bounds,p=planPoint(view,{x:b.minX,z:b.minZ});
  if(cached)ctx.drawImage(cached,p.x,p.y,(b.maxX-b.minX)*view.scale,(b.maxZ-b.minZ)*view.scale);
  else paintPlan(ctx,geometry,view);
 }
 function explorationState(d){return d.jxExploration||(page.jxExplorationState?page.jxExplorationState():{})||{};}
 function mapIsVisible(d){const s=explorationState(d);return !!d.jxMapVisible&&(s.complete||array(s.revealedCells).length>0);}
 // Survey cells are immutable per revision. Merge touching cells on each row
 // into horizontal strips; the clipped area is identical, including holes.
 let mapMask=null;
 function surveyMask(s,geometry){
  const cells=array(s.revealedCells),visitedIds=array(s.visitedRoomIds),revision=s.revision;
  if(mapMask&&mapMask.cells===cells&&mapMask.geometry===geometry&&mapMask.revision===revision&&(revision!=null||mapMask.visitedIds===visitedIds))return mapMask;
  const rows=new Map(),strips=[],visited=new Set(visitedIds);let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const cell of cells){const half=cell.size*.5,left=cell.x-half,right=cell.x+half,top=cell.z-half,bottom=cell.z+half,key=top+':'+bottom;let row=rows.get(key);if(!row){row=[];rows.set(key,row);}row.push({left,right,top,bottom});minX=Math.min(minX,left);maxX=Math.max(maxX,right);minZ=Math.min(minZ,top);maxZ=Math.max(maxZ,bottom);}
  for(const row of rows.values()){row.sort((l,r)=>l.left-r.left);let span=null;for(const part of row){if(span&&part.left<=span.right){span.right=Math.max(span.right,part.right);}else{span=part;strips.push(span);}}}
  return mapMask={cells,geometry,revision,visitedIds,strips,closed:geometry.rooms.filter(r=>r.bounds&&!visited.has(r.id)).map(r=>r.bounds),minX:minX-2,maxX:maxX+2,minZ:minZ-2,maxZ:maxZ+2};
 }
 function knownMapPoint(p,s,geometry){
  if(s.complete)return true;if(!p)return false;
  const mask=surveyMask(s,geometry),known=mask.strips.some(c=>p.x>=c.left-.001&&p.x<=c.right+.001&&p.z>=c.top-.001&&p.z<=c.bottom+.001);if(!known)return false;
  return !mask.closed.some(b=>p.x>b.minX+.12&&p.x<b.maxX-.12&&p.z>b.minZ+.12&&p.z<b.maxZ-.12);
 }
 function clipKnownPlan(view,s,geometry){
  if(s.complete)return;const mask=surveyMask(s,geometry);
  ctx.beginPath();for(const c of mask.strips){const p=planPoint(view,{x:c.left,z:c.top});ctx.rect(p.x,p.y,(c.right-c.left)*view.scale+.05,(c.bottom-c.top)*view.scale+.05);}ctx.clip();
  // Grid cells can straddle a wall. Keep unentered room interiors hidden.
  ctx.beginPath();ctx.rect(-10000,-10000,20000,20000);
  for(const b of mask.closed){const a=planPoint(view,{x:b.minX+.12,z:b.minZ+.12}),z=planPoint(view,{x:b.maxX-.12,z:b.maxZ-.12});ctx.moveTo(a.x,a.y);ctx.lineTo(a.x,z.y);ctx.lineTo(z.x,z.y);ctx.lineTo(z.x,a.y);ctx.closePath();}ctx.clip();
 }
 function partialMapView(rect,s,zoom,pan){
  const {minX,maxX,minZ,maxZ}=surveyMask(s,page._jxMinimap);
  return{worldX:(minX+maxX)/2,worldZ:(minZ+maxZ)/2,centerX:rect.x+rect.w/2+(pan.x||0),centerY:rect.y+rect.h/2+(pan.y||0),scale:Math.min(rect.w/Math.max(12,maxX-minX),rect.h/Math.max(12,maxZ-minZ))*zoom};
 }
 function drawNavigationMap(rect,d,large){
  const geometry=page._jxMinimap,s=explorationState(d);if(!geometry||!geometry.plan||!mapIsVisible(d))return;
  const radius=Math.min(rect.w,rect.h)/2,cx=rect.x+rect.w/2,cy=rect.y+rect.h/2;
  const inner=large?{x:rect.x+12,y:rect.y+27,w:rect.w-24,h:rect.h-39}:{x:rect.x+5,y:rect.y+5,w:rect.w-10,h:rect.h-10};
  if(large)box(rect.x,rect.y,rect.w,rect.h,'rgba(10,27,32,.64)',8,C.line);
  ctx.save();ctx.beginPath();if(large)ctx.rect(inner.x,inner.y,inner.w,inner.h);else ctx.arc(cx,cy,radius-1,0,Math.PI*2);
  ctx.clip();
  const player=page.viewer&&page.viewer.game.player||d.jxMiniPlayerWorld||{x:0,z:0,yaw:0};
  const zoom=Number(d.jxMiniZoom)||1,pan=page._jxMapPan||{x:0,y:0};
  const view=large&&!s.complete?partialMapView(inner,s,zoom,pan):page.jxMapViewport(inner,{follow:!large,radius:18,zoom,pan});
  if(view){const cached=cachePlan(geometry),b=geometry.bounds,start=planPoint(view,{x:b.minX,z:b.minZ});
   ctx.save();clipKnownPlan(view,s,geometry);ctx.fillStyle='rgba(9,23,27,.18)';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);
   const scope=large&&s.complete?{minX:-26,maxX:26,minZ:-6.72,maxZ:26.8}:null;
   const drawCached=()=>{if(cached)ctx.drawImage(cached,start.x,start.y,(b.maxX-b.minX)*view.scale,(b.maxZ-b.minZ)*view.scale);else paintPlan(ctx,geometry,view);};
   if(scope){ctx.save();ctx.globalAlpha=.36;drawCached();ctx.restore();const a=planPoint(view,{x:scope.minX,z:scope.minZ});ctx.save();ctx.beginPath();ctx.rect(a.x,a.y,(scope.maxX-scope.minX)*view.scale,(scope.maxZ-scope.minZ)*view.scale);ctx.clip();drawCached();ctx.restore();ctx.strokeStyle='rgba(232,207,139,.88)';ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,(scope.maxX-scope.minX)*view.scale,(scope.maxZ-scope.minZ)*view.scale);}else drawCached();
   if(d.snowCase&&!large){
    for(const label of geometry.atlasLabels||[]){if(label.kind!=='portal')continue;
     const q=planPoint(view,label);ctx.save();ctx.translate(q.x,q.y);if(label.vertical)ctx.rotate(Math.PI/2);
     ctx.fillStyle='#f5cf85';ctx.fillRect(-2.8,-.7,5.6,1.4);ctx.fillRect(-3,-1.6,1,3.2);ctx.fillRect(2,-1.6,1,3.2);ctx.restore();}
    ctx.restore();
   }
   for(const n of array(d.jxMiniPeople)){if(!n.position||((!d.snowCase||large)&&!knownMapPoint(n.position,s,geometry)))continue;const p=planPoint(view,n.position);if(d.snowCase&&n.guard){const a=Math.PI/2-n.yaw;ctx.fillStyle='rgba(227,192,120,.28)';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.arc(p.x,p.y,Math.min(28,view.scale*9),a-.57,a+.57);ctx.closePath();ctx.fill();}
    ctx.fillStyle=d.snowCase&&!n.guard?'#9ed2b9':'rgba(238,219,163,.92)';ctx.beginPath();ctx.arc(p.x,p.y,large?3:2,0,Math.PI*2);ctx.fill();if(large&&zoom>=1.5)text(n.label,p.x+6,p.y-6,90,10,C.text,1);}
   if(!d.snowCase||large)ctx.restore();
   if(d.jxMiniTarget&&d.jxMiniTarget.position&&(d.snowCase||knownMapPoint(d.jxMiniTarget.position,s,geometry))){const p=planPoint(view,d.jxMiniTarget.position);let dx=p.x-cx,dy=p.y-cy,dist=Math.hypot(dx,dy);const outside=!large&&dist>radius-10;
    if(outside){p.x=cx+dx/dist*(radius-10);p.y=cy+dy/dist*(radius-10);}
    const pulse=.5+.5*Math.sin(Date.now()*.005);
    ctx.save();ctx.translate(p.x,p.y);
    if(!outside){ctx.strokeStyle=`rgba(239,213,141,${(.28+.48*(1-pulse)).toFixed(2)})`;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,(large?5:3.8)+pulse*4.5,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#efd58d';ctx.strokeStyle='rgba(18,34,34,.95)';ctx.lineWidth=1.2;ctx.beginPath();if(outside){ctx.rotate(Math.atan2(dy,dx)+Math.PI/2);ctx.moveTo(0,-4.5-pulse*1.2);ctx.lineTo(3.2,3);ctx.lineTo(-3.2,3);ctx.closePath();}else ctx.arc(0,0,large?4:3,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
   }
   const p=planPoint(view,player),size=large?1.2:1;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(player.yaw||0);ctx.beginPath();ctx.moveTo(0,-5*size);ctx.lineTo(3.5*size,4*size);ctx.lineTo(0,2*size);ctx.lineTo(-3.5*size,4*size);ctx.closePath();ctx.fillStyle=d.snowCase?snowTheme.colors.bright:'#b7fff1';ctx.strokeStyle='rgba(14,39,39,.95)';ctx.lineWidth=1.3;ctx.fill();ctx.stroke();if(d.snowCase){ctx.beginPath();ctx.moveTo(0,-5*size);ctx.lineTo(0,2*size);ctx.lineTo(3.5*size,4*size);ctx.closePath();ctx.fillStyle=snowTheme.colors.gold;ctx.fill();}ctx.restore();
   if(!large){lastMapPlayer={x:player.x,z:player.z,yaw:player.yaw||0};lastMapTime=Date.now();}
  }
  ctx.restore();
  if(large){text(s.complete?'↑ 北 · 本题观察范围：'+(d.jxPlanScope||'在中堂核心六院'):'↑ 北 · 只记下亲自走过的地方',rect.x+10,rect.y+7,rect.w-20,11,s.complete?C.gold:C.muted,1);hit(rect,'@mapGesture',{}, {kind:'map'});}
  else if(!d.snowCase){
   const sweep=(Date.now()*.0012)%(Math.PI*2);
   ctx.beginPath();ctx.arc(cx,cy,radius-1,0,Math.PI*2);ctx.lineWidth=1.5;ctx.strokeStyle='rgba(235,210,145,.56)';ctx.stroke();
   ctx.beginPath();ctx.arc(cx,cy,radius-1,sweep,sweep+.75);ctx.lineWidth=1.8;ctx.strokeStyle='rgba(235,210,145,.88)';ctx.stroke();
   ctx.beginPath();ctx.arc(cx,cy,radius-4,0,Math.PI*2);ctx.lineWidth=.8;ctx.strokeStyle='rgba(174,194,189,.32)';ctx.stroke();
   box(cx-10,rect.y+2,20,14,'rgba(12,28,34,.88)',3,'rgba(235,210,145,.45)');
   ctx.fillStyle=C.gold;ctx.font='9px '+fontFamily();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('北',cx,rect.y+9);
   box(rect.x+rect.w-20,rect.y+rect.h-20,19,19,'rgba(12,28,34,.88)',5,'rgba(235,210,145,.45)');
   ctx.fillStyle=C.text;ctx.font='11px '+fontFamily();ctx.fillText('↗',rect.x+rect.w-10.5,rect.y+rect.h-10.5);
   ctx.textAlign='left';
  }
 }
 function drawMap(rect,d,kind){
  if(kind!=='case'){drawNavigationMap(rect,d,kind==='large');return;}
  box(rect.x,rect.y,rect.w,rect.h,'#13292e',8,C.line);
  if(kind==='case'){
   for(const l of array(d.jxMapLines)){const p=stylePoint(l.style,rect),len=cssNumber(l.style,'width')*.01*rect.w,m=String(l.style).match(/rotate\(([-\d.]+)(rad|deg)/),a=m?Number(m[1])*(m[2]==='deg'?Math.PI/180:1):0;ctx.save();ctx.strokeStyle=l.done?C.gold:'#738883';ctx.lineWidth=2;if(ctx.setLineDash)ctx.setLineDash(l.done?[]:[5,5]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+Math.cos(a)*len,p.y+Math.sin(a)*len*rect.h*2/rect.w);ctx.stroke();ctx.restore();}
   for(const n of array(d.jxMapNodes)){const p=stylePoint(n.style,rect),bw=Math.min(108,rect.w*.22);button(n.name,clamp(p.x-bw/2,rect.x+5,rect.x+rect.w-bw-5),clamp(p.y-23,rect.y+22,rect.y+rect.h-48),bw,46,'jxMapNode',{id:n.id},{selected:n.selected,size:12});}
   text('↑ 北 · 点选位置后改注',rect.x+10,rect.y+7,rect.w-20,11,C.muted,1);return;
  }
 }

 function drawHud(d){
  const safe=getSafeLayout(),area=safe.info&&safe.info.safeArea||{},menu=safe.menu||{};
  const left=Math.max(16,area.left||0),right=Math.max(16,w-(area.right||w)),headerRight=Math.max(right,menu.left?w-menu.left+8:right),top=Math.max(12,area.top||0),bottom=Math.max(12,h-(area.bottom||h));
  const mapSize=clamp(Math.round(h*.25),86,112),mr={x:left,y:top+2,w:mapSize,h:mapSize},visibleMap=mapIsVisible(d);
  if(visibleMap){ctx.beginPath();ctx.arc(mr.x+mr.w/2,mr.y+mr.h/2,mr.w/2,0,Math.PI*2);ctx.fillStyle='rgba(10,25,30,.62)';ctx.fill();drawMap(mr,d,'mini');hit(mr,'jxOpenMinimap',{}, {shape:'circle'});}
  const journalW=84,journalX=w-headerRight-journalW;
  button('   案卷',journalX,top+2,journalW,44,'@menu',{}, {size:14,radius:10});
  ctx.save();ctx.strokeStyle=C.gold;ctx.lineWidth=1.2;ctx.strokeRect(journalX+13,top+17,10,13);ctx.beginPath();ctx.moveTo(journalX+16,top+21);ctx.lineTo(journalX+21,top+21);ctx.moveTo(journalX+16,top+25);ctx.lineTo(journalX+21,top+25);ctx.stroke();ctx.restore();
  const mx=visibleMap?left+mapSize+10:left,mw=Math.min(392,journalX-mx-10);
  if(mw>150){
   box(mx,top+2,mw,58,gradFill(mx,top+2,mx,top+60,[[0,'rgba(18,41,49,.90)'],[1,'rgba(11,26,32,.88)']],C.glass),10,C.line,'rgba(255,248,225,.08)');
   ctx.fillStyle=C.gold;ctx.fillRect(mx+8,top+12,3,38);
   text('当前目标',mx+17,top+9,mw-86,10.5,C.gold,1);
   text(storyLine(d.jxObjective),mx+17,top+25,mw-86,13,C.text,2);
   button('前往',mx+mw-64,top+9,56,44,'jxTrack',{}, {primary:true,size:13,radius:8});
  }
  if(d.playerAssetStatus==='failed')button('人物重试',left,visibleMap?mr.y+mr.h+8:top+72,mapSize,44,'onPlayerTools',{}, {size:12});
  const thirdW=d.jxWholeMapAvailable?58:74,nav=[['院中','ground',58],['屋顶','roof',58],[d.jxWholeMapAvailable?'全院':'待绘全院','overview',thirdW]],gap=6;
  const totalNavW=nav.reduce((s,b)=>s+b[2],0)+gap*(nav.length-1),ny=h-bottom-48;
  let curX=(w-totalNavW)/2;
  box(curX-5,ny-4,totalNavW+10,52,'rgba(10,22,27,.82)',12,'rgba(77,109,107,.55)');
  nav.forEach(([label,id,bw])=>{button(label,curX,ny,bw,44,'jxModeTap',{id},{size:id==='overview'&&!d.jxWholeMapAvailable?11:13,selected:d.jxMode===id,disabled:id==='overview'&&!d.jxWholeMapAvailable,radius:8});curX+=bw+gap;});
  const now=Date.now(),pulse=.5+.5*Math.sin(now*.005);
  const stick=joystickLayout(h,left,bottom);if(d.jxMode!=='overview'){
   ctx.fillStyle='rgba(12,28,34,.22)';ctx.beginPath();ctx.arc(stick.x,stick.y,stick.r,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='rgba(235,210,145,.36)';ctx.lineWidth=1.3;ctx.stroke();
   ctx.strokeStyle='rgba(174,194,189,.18)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(stick.x,stick.y,stick.r-6,0,Math.PI*2);ctx.stroke();
   const m=String(d.joyStyle||'').match(/translate\(([-\d.]+)px,\s*([-\d.]+)px/),dx=m?Number(m[1]):0,dy=m?Number(m[2]):0;
   if(Math.hypot(dx,dy)>2){const a=Math.atan2(dy,dx),rp=.5+.5*Math.sin(now*.008);ctx.strokeStyle=`rgba(235,210,145,${(.5+.35*rp).toFixed(2)})`;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(stick.x,stick.y,stick.r-2,a-.42,a+.42);ctx.stroke();ctx.strokeStyle=`rgba(235,210,145,${(.18+.22*(1-rp)).toFixed(2)})`;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(stick.x,stick.y,stick.r+2+rp*3,a-.32,a+.32);ctx.stroke();}
   ctx.fillStyle='rgba(25,52,58,.68)';ctx.beginPath();ctx.arc(stick.x+dx,stick.y+dy,stick.knob,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='rgba(235,210,145,.65)';ctx.lineWidth=1.4;ctx.stroke();
   hit(stick.hit,'@joystick',{}, {kind:'joystick',shape:'circle',travel:stick.travel});
  }
  const aw=Math.min(226,Math.max(164,w*.25)),ax=w-right-aw;
  if(d.jxSill)button('跨过门槛',ax,ny-(array(d.jxNearby).length>1?132:82),aw,44,'jxCrossThreshold',{id:d.jxSill},{primary:true,size:14,radius:9});
  if(d.jxNear){
   box(ax,ny-30,aw,76,gradFill(ax,ny-30,ax,ny+46,[[0,'rgba(17,39,46,.92)'],[1,'rgba(11,26,32,.92)']],C.glass),11,C.line,'rgba(255,248,225,.08)');
   ctx.strokeStyle=`rgba(235,210,145,${(.25+.5*(1-pulse)).toFixed(2)})`;ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(ax+13,ny-15,4+pulse*3.5,0,Math.PI*2);ctx.stroke();
   ctx.fillStyle=C.gold;ctx.beginPath();ctx.arc(ax+13,ny-15,3,0,Math.PI*2);ctx.fill();
   text(d.jxNear.label,ax+21,ny-22,aw-30,11.5,C.text,1);
   button(d.jxNear.kind==='npc'?'与人物交谈':d.jxNear.kind==='gate'?'查看院门':'调查线索',ax+2,ny,aw-4,44,'jxInspectNear',{}, {primary:true,size:14,radius:9});
   ctx.save();ctx.strokeStyle=`rgba(247,228,178,${(.2+.42*pulse).toFixed(2)})`;ctx.lineWidth=1.4;roundPath(ax+2,ny,aw-4,44,9);ctx.stroke();ctx.restore();
   if(array(d.jxNearby).length>1)button('附近 '+d.jxNearby.length+' 项',ax+aw-94,ny-80,94,44,'jxNearbyPanel',{}, {size:12,radius:8});
  }else{
   button('走近人物或线索',ax,ny,aw,44,'jxInspectNear',{}, {disabled:true,size:12,radius:9});
  }
 }
 function keyboard(mode){
  const api=options.wx||(typeof wx!=='undefined'?wx:null),plan=mode==='plan',value=plan?str(page.data.jxPlanAnswer):str(page.data.jxSignature||'后来人');
  const accept=value=>call(plan?'jxPlanAnswerInput':'jxSignature',{}, {detail:{value:plan?str(value):str(value)||'后来人'}});
  const modal=()=>{if(api&&api.showModal){api.showModal({title:plan?'写下你看到的字':'留下记录人的姓名',content:value,editable:true,placeholderText:plan?'观察完整院图后输入':'输入记录人的姓名',confirmText:'填写',success:r=>{if(r.confirm)accept(r.content||'');}});return;}if(page.notice)page.notice(plan?'请在手机微信中输入你的发现。':'可使用默认署名“后来人”。');};
  if(!api||!api.showKeyboard||!api.onKeyboardConfirm){modal();return;}
  if(signatureInput&&api.offKeyboardConfirm)api.offKeyboardConfirm(signatureInput);
  signatureInput=res=>{accept(res.value);if(api.hideKeyboard)api.hideKeyboard();if(api.offKeyboardConfirm)api.offKeyboardConfirm(signatureInput);signatureInput=null;redraw();};
  api.onKeyboardConfirm(signatureInput);api.showKeyboard({defaultValue:value,maxLength:plan?8:20,multiple:false,confirmHold:false,confirmType:'done',fail:()=>{if(signatureInput&&api.offKeyboardConfirm)api.offKeyboardConfirm(signatureInput);signatureInput=null;modal();}});
 }
 function explorationProgress(f,d){const s=explorationState(d);f.heading('用脚步绘成院图');f.text('房间 '+(s.roomCount||0)+' / '+(s.roomTotal||0)+' · 院落与通道 '+(s.areaCount||0)+' / '+(s.areaTotal||0),C.gold);if(s.complete)f.text('各处已亲自到访，完整院图已经绘成。',C.muted);else{f.text('只有地面实际行走才会留下记录。未到访的房间和院落仍留白。',C.muted);if(s.nextCheckpoint)f.text('尚未到访：'+s.nextCheckpoint.label,C.text);}}
 function panelContent(f,d,p){
  const feedback=()=>{if(d.jxFeedback){f.heading('核验反馈');f.text(d.jxFeedback,C.gold);}};
  if(p==='menu'){if(restartConfirm)f.text('确认清空本案全部已查线索、证词与进度，重新入院？',C.warning,13);f.text(d.jxTime+' · 已核实 '+(d.jxCount||0)+'/14 条线索',C.muted);f.row([{id:'book',label:'线索簿'},{id:'map',label:d.jxWholeMapAvailable?'修补地图 '+(d.jxMapCount||0)+'/3':'院图尚待踏勘',disabled:!d.jxWholeMapAvailable},{id:'final',label:'结案推理'}],'@menuAction');f.button('踏勘进度 · '+(explorationState(d).visitedCount||0)+' / '+(explorationState(d).total||0),'jxExploreProgress');f.heading('院中操作');f.row([{id:'time',label:d.jxPhase==='DAY'?'等到夜晚':'等到天明'},{id:'quality',label:'画质 · '+(d.renderQualityLabel||'均衡')},{id:'center',label:'镜头归位'}],'@menuAction');const visual=page.viewer&&page.viewer.getVisualState?page.viewer.getVisualState():{enabled:false,preset:'night',lowEffects:false};f.heading('画面调试 · 案件时辰不变');f.row([{id:'visualTime',label:visual.preset==='night'?'画面 · 夜景':'画面 · 日景'},{id:'visualEffects',label:visual.enabled?'氛围 · 开启':'氛围 · 关闭'},{id:'visualLow',label:visual.lowEffects?(page.viewer&&page.viewer.visualLowEffects?'低特效 · 开启':'低特效 · 自动'):'低特效 · 关闭'}],'@menuAction');f.text('左侧摇杆行走，单指拖动转头或俯仰，双指张合调节视野。走近目标后点右下角调查。',C.muted);return;}
  if(p==='intro'){f.text(storyLine(d.jxIntro));f.heading('你要回答的三个问题');f.text('谁杀了老匠人？\n他如何穿过“上锁”的院落？\n那份修缮记录，为何值得以命相护？');f.heading('手机操作');f.text('院中与屋顶采用第一人称。左下摇杆或点地行走，单指拖动环视，双指张合调节视野。走近人物、院门或构件后点击“调查”。线索簿会保存已核实的发现。',C.muted);f.text(d.jxBoundary,C.muted,12);return;}
  if(['npc','clue','gate','record','observation','nearby'].includes(p)){
   f.text(d.jxText);
   if(p==='npc'){conversation.draw(f);for(const it of array(d.jxTopics))f.button(it.label+(!it.available?'\n尚需：'+str(it.missing):''),'jxTalk',{id:it.id});f.button('逐句核对证词 / 出示证据','jxTestimonyFromNpc',{}, {primary:true});}
   if(p==='nearby')for(const it of array(d.jxNearby))f.button(it.label,'jxOpenTarget',{id:it.id});
   if(p==='clue'){f.heading(d.jxDeep?'已完成深入核验':'亲手观察，再作判断');if(array(d.jxMissing).length)f.text('还需：'+str(d.jxMissing),C.warning);for(const it of array(d.jxActions))f.button((it.done?'✓ ':it.walk?'行走 · ':'观察 · ')+it.label,'jxClueAction',{id:it.id},{selected:it.done});if(d.jxKnowledge){f.heading('建筑与工艺');f.text(d.jxKnowledge,C.muted);}for(const it of array(d.jxRecords))f.button((it.done?'✓ ':'')+it.label,'jxOpenTarget',{id:it.id});}
   if(p==='gate'){const gate=d.jxGate||{};if(gate.opened)f.text('✓ 已获准通行。回到院中，从门洞进入。',C.gold);else if(gate.type==='SOCIAL_COURTYARD'){f.heading('以什么身份办差？');f.row(array(d.jxIdentities),'jxIdentity',d.jxIdentity);f.heading('向看守说明来意');for(const it of array(d.jxPretexts))f.button(it.label,'jxPretext',{id:it.id},{selected:d.jxPretext===it.id});f.button('报身份，出示差事凭据','jxGateSubmit',{}, {primary:true,disabled:!d.jxIdentity||!d.jxPretext});}else if(gate.type==='KEY_ROOM')f.button('使用档房专用钥匙','jxGateSubmit',{}, {primary:true});if(gate.guardId)f.button('唤看守隔门问话','jxCallGuard');}
   if(p==='record'){f.text('人物的自述与独立原件分开核验。',C.muted);for(const it of array(d.jxActions))f.button((it.done?'✓ ':'')+it.label,'jxRecordAction',{id:it.id},{selected:it.done});}
   if(p==='observation')f.button('记录院内对照站位','jxObserveCompare',{}, {primary:true});feedback();return;
  }
  if(p==='book'){
   f.row([{id:'clues',label:'线索物件'},{id:'people',label:'人物证词'},{id:'timeline',label:'时间线'},{id:'places',label:'地点见证'}],'jxBookTab',d.jxBookTab);
   if(d.jxBookTab==='clues'){f.text(storyLine(d.jxObjective),C.muted);f.heading('随身凭据');f.text(array(d.jxItems).map(i=>i.name).join(' · ')||'尚未领取');for(const it of array(d.jxBookClues)){f.heading(it.name+' · '+it.stateLabel);f.text(it.text);if(it.id==='CLUE_FALSE_MAP'){if(d.jxWholeMapAvailable)f.button('展开并修补地图 ›','jxMap');else f.button('先完成全院踏勘 ›','jxExploreProgress');}else f.button('前往现场继续核验 ›','jxTrackTap',{id:it.id});}f.heading('已建立的推论');for(const it of array(d.jxEvidence).filter(e=>e.kind==='conclusion')){f.heading(it.name);f.text(it.text);}}
   if(d.jxBookTab==='people'){for(const it of array(d.jxPeople)){f.heading(it.name+' · '+it.role);f.text('当前：'+it.place+'\n'+storyLine(it.activity));f.button('前往问话','jxTrackTap',{id:it.id});}f.heading('已听取的证词 · '+(d.jxRefuted||0)+'/4 已反驳');for(const it of array(d.jxTestimonyOptions))f.button(it.name+' · '+it.title+'\n'+(it.done?'已反驳':it.heard?'待对质':'先当面询问案发经过'),'jxTestimonyTap',{id:it.id});}
   if(d.jxBookTab==='timeline'){f.text('这里复盘案发当夜。人物自述、独立见证与物证分开标注。',C.muted);if(!array(d.jxTimeline).length)f.text('先向人物询问案发经过，或去工房核验现场。');for(const it of array(d.jxTimeline)){f.heading(it.time+' · '+storyLine(it.title)+' · '+it.status);f.text(it.text);f.text('依据：'+it.source,C.muted,13);}}
   if(d.jxBookTab==='places'){f.text('见证原件留在议事厅公开案桌，日夜都可核验。',C.muted);for(const it of array(d.jxLocations))f.button(it.label+' · 前往 ›','jxTrackTap',{id:it.id});}return;
  }
  if(p==='map'){
   if(!d.jxWholeMapAvailable){explorationProgress(f,d);f.text('先亲自踏勘各处，获得完整院图后再核对改注。',C.warning);f.button('查看踏勘进度','jxExploreProgress');return;}
   f.text('先点图上要修正的位置，再选择实地核验出的内容。',C.muted);f.map('case');f.row(array(d.jxCorrections).map((it,i)=>({...it,label:(i+1)+' · '+(it.done?'已修补':'待修补')})),'jxCorrectionTap',d.jxCorrection&&d.jxCorrection.id);const c=d.jxCorrection||{};f.heading(c.name);f.text(c.manualControl,C.muted);if(array(c.missing).length)f.text('尚缺依据：'+str(c.missing),C.warning);for(const it of array(c.options))f.button(it.label,'jxMapOption',{id:it.id},{selected:d.jxMapValue===it.id});f.button('提交这处修补','jxPatch',{}, {primary:true,disabled:!d.jxMapValue});feedback();return;
  }
  if(p==='minimap'){
   const s=explorationState(d);
   if(mapIsVisible(d)){f.text(d.jxPlanFeedback&&s.complete?d.jxPlanFeedback:'房间 '+(s.roomCount||0)+' / '+(s.roomTotal||0)+' · 院落与通道 '+(s.areaCount||0)+' / '+(s.areaTotal||0),C.gold);if(!s.complete&&s.nextCheckpoint)f.text('尚未到访：'+s.nextCheckpoint.label,C.muted,13);f.row([{id:'out',label:'缩小 －'},{id:'in',label:'放大 ＋'},{id:'reset',label:s.complete?'整院归位':'脚步归位'}],'jxMinimapZoom');f.map('large');f.text(s.complete?'双指缩放；放大后拖动，观察整座院落。':'双指缩放、拖动查看已走过的区域；未踏勘处留白。',C.muted);}
   else f.text('先在大门外完成身份登记，再亲自步行进入院落。你走过的地方才会逐渐形成地图。',C.muted);
   if(!mapIsVisible(d))explorationProgress(f,d);
   if(s.complete&&s.answerSolved)f.text('✓ 已记录你的观察：'+str(d.jxPlanAnswer),C.gold);
   return;
  }
  if(p==='testimony'){
   const t=d.jxTestimony||{};if(!t.heard)f.text('尚未听取这段证词。先当面询问案发经过。',C.warning);f.heading('选择有矛盾的句段');array(t.lines).forEach((it,i)=>f.button((i+1)+' · '+it.text,'jxLineTap',{id:it.id},{selected:d.jxLine===it.id}));f.button('前往本人所在位置 ›','jxTestimonyTrack');if(t.done)f.text('✓ 已推翻说法。继续核对物证与保管链。',C.gold);f.heading('出示已核实依据 · '+array(d.jxSelectedEvidence).length+'/2');for(const it of array(d.jxEvidence))f.button(it.name,'jxEvidenceTap',{id:it.id},{selected:it.selected});f.button('当面出示，指出矛盾','jxRefute',{}, {primary:true,disabled:!d.jxLine||!array(d.jxSelectedEvidence).length||t.done});feedback();return;
  }
  if(p==='final'){
   const survey=explorationState(d);if(!survey.complete||!survey.answerSolved){explorationProgress(f,d);f.text(survey.complete?'请先观察整院地图，写下它的整体字形，再提交结案。':'结案还需要亲自走完各处，并根据完整院图辨认布局。',C.warning);f.button(survey.complete?'观察整院图并回答':'继续踏勘院落','jxExploreProgress');return;}
   const fin=d.jxFinal||{},questions=array(d.jxFinalQuestions);if(!d.jxFinalReady)f.text('证据链还未闭合：'+str(d.jxFinalMissing)+'。可以先整理答案。',C.warning);
   f.heading('一、谁杀了顾怀木？');for(const it of array(questions[0]&&questions[0].options))f.button(it.label,'jxFinalChoice',{field:'killer',id:it.id},{selected:fin.killer===it.id});f.heading('二、如何到场，为什么提供错误地图？');for(const it of array(d.jxRouteOptions))f.button(it.label,'jxFinalChoice',{field:'routeId',id:it.id},{selected:fin.routeId===it.id});for(const it of array(questions[1]&&questions[1].options))f.button(it.label,'jxFinalChoice',{field:'purpose',id:it.id},{selected:fin.purpose===it.id});f.heading('三、老匠人为何留下修缮记录？');for(const it of array(questions[2]&&questions[2].options))f.button(it.label,'jxFinalChoice',{field:'recordMeaning',id:it.id},{selected:fin.recordMeaning===it.id});f.heading('同时提交两份支撑记录 · '+array(fin.evidenceIds).length+'/2');for(const it of array(d.jxEvidence))f.button(it.name,'jxFinalEvidence',{id:it.id},{selected:it.finalSelected});f.button('提交完整推理','jxSubmitFinal',{}, {primary:true});feedback();return;
  }
  if(p==='ending'){
   if(!d.jxEndingDone){f.heading(storyLine(d.jxEndingSpeaker));f.text(d.jxEndingLine,C.text,18);f.button('继续字幕 ›','jxNextEnding',{}, {primary:true});f.button('查看完整终章','jxSkipEnding');}else{for(const line of array(d.jxEndingLines)){f.heading(storyLine(line.speaker));f.text(line.text);}f.heading('技术正页、工匠姓名与修补地图，一同归档');f.button('记录人：'+(d.jxSignature||'后来人')+' · 点击修改','@signature');f.button(d.jxSigned?'已署名归档':'留下记录人的姓名','jxSign',{}, {primary:true});f.button('翻阅全部记录','jxBook');}return;
  }
  if(p==='player'){f.text(d.playerAssetLabel,C.gold);f.text('当前阶段：'+str(d.playerAssetStageLabel));if(d.playerAssetCode)f.text(d.playerAssetCode,C.warning);if(d.playerAssetDetail)f.text(d.playerAssetDetail,C.muted,13);f.button(d.playerAssetStatus==='loading'?'人物正在准备…':'重新加载人物','onRetryPlayer',{}, {primary:true,disabled:d.playerAssetStatus==='loading'});f.button('复制人物诊断','onCopyPlayerDiagnostic');return;}
 }
 function render(width,height){
  if(destroyed)return;
  if((width&&width!==w)||(height&&height!==h))safeLayout=null;
  w=Math.max(1,Math.round(width||w));h=Math.max(1,Math.round(height||h));
  // Match the active WebGL backing store; touch tests and layout use window units.
  speakerRect=null;headerToastZone=null;conversation.sync();
  const display=options.displayCanvas;
  const rw=display&&display.width||Math.round(w*fallbackRatio);
  const rh=display&&display.height||Math.round(h*fallbackRatio);
  if(canvas.width!==rw)canvas.width=rw;
  if(canvas.height!==rh)canvas.height=rh;
  ctx.setTransform(rw/w,0,0,rh/h,0,0);ctx.clearRect(0,0,w,h);
  hits=[];scrollRegion=null;lastHudAnim=Date.now();const d=page.data||{},p=preparePanel(d);C=d.snowCase?snowTheme.colors:originalColors;
  if(p==='loading'||p==='error'){
   const now=Date.now(),pulse=.5+.5*Math.sin(now*.004);
   ctx.fillStyle=d.snowCase?'#101317':'#0c1d24';ctx.fillRect(0,0,w,h);
   const cw=Math.min(w-48,500),ch=p==='error'?224:174,cx=(w-cw)/2,cy=Math.max(18,(h-ch)/2);
   box(cx-2,cy-2,cw+4,ch+4,'rgba(0,0,0,.35)',12);
   box(cx,cy,cw,ch,gradFill(cx,cy,cx,cy+ch,[[0,C.panelTop||C.panel],[1,C.panel]],C.panel),10,C.gold,'rgba(255,248,225,.10)');
   if(p!=='error'){ctx.strokeStyle=`rgba(235,210,145,${(.18+.22*pulse).toFixed(2)})`;ctx.lineWidth=1.5;roundPath(cx+19,cy+19,36,38,5);ctx.stroke();}
   box(cx+22,cy+22,30,32,C.red,3,'rgba(247,228,178,.45)');
   ctx.fillStyle=C.text;ctx.font='16px '+fontFamily();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('鉴',cx+37,cy+38);ctx.textAlign='left';
   text(d.snowCase?d.snCaseTitle||'乔家大院雪夜案':'匠心遗恨',cx+64,cy+22,cw-86,23,C.gold,1);
   ctx.fillStyle='rgba(200,166,104,.25)';ctx.fillRect(cx+22,cy+66,cw-44,1);
   text(p==='error'?'暂时无法进入':d.loadingStage||'正在加载院落',cx+22,cy+78,cw-44,15,C.text,2);
   text(p==='error'?(d.errorCode+' · '+d.errorDetail):'正在加载建筑、人物和剧情，请稍等。',cx+22,cy+110,cw-44,12.5,C.muted,3);
   if(p!=='error'){
    const barW=cw-44,barX=cx+22,barY=cy+ch-22;
    box(barX,barY,barW,4,'rgba(255,255,255,.08)',2);
    const travel=(now%1500)/1500,segW=Math.round(barW*.38),sx=barX+Math.round((barW-segW)*travel);
    box(sx,barY,segW,4,gradFill(sx,barY,sx+segW,barY,[[0,'rgba(207,169,104,.3)'],[.5,C.bright||C.gold],[1,'rgba(207,169,104,.3)']],C.gold),2);
   }else{
    button('重新载入',cx+22,cy+ch-58,(cw-54)/2,44,'retryLoading',{},{primary:true});
    button('复制诊断',cx+32+(cw-54)/2,cy+ch-58,(cw-54)/2,44,'onCopyStartupDiagnostic');
   }
   dirty=false;return;
  }
  if(d.snowCase)snow.render(w,h,d,p);else if(!p)drawHud(d);else{
   const survey=explorationState(d),titles={menu:'案卷与设置',intro:'匠心遗恨',book:detectiveName()+'的线索簿 · '+(d.jxCount||0)+'/14',map:'被改过的院图 · '+(d.jxMapCount||0)+'/3',minimap:survey.complete?(survey.answerSolved?'亲手绘成的整院图':d.jxPlanQuestion||'这座院落整体像什么字？'):'院落踏勘 · 脚步记录',testimony:(d.jxTestimony&&d.jxTestimony.npcName||'')+' · 证词对质',final:'结案推理 · 三个终极问题',ending:d.jxEndingTitle||'调查终章',player:'人物资源'};
   const footer=p==='intro'?r=>button('以'+detectiveName()+'开始调查',r.x,r.y,r.w,r.h,'jxBegin',{}, {primary:true}):p==='minimap'&&survey.complete&&!survey.answerSolved?r=>{const inputWidth=r.w*.68;button(d.jxPlanAnswer?'你的发现：'+str(d.jxPlanAnswer)+' · 修改':'点击输入你的发现',r.x,r.y,inputWidth-8,r.h,'@planAnswer',{}, {primary:true,size:14});button('提交答案',r.x+inputWidth,r.y,r.w-inputWidth,r.h,'jxSubmitPlanAnswer',{}, {disabled:!str(d.jxPlanAnswer).trim(),size:14});}:p==='menu'?r=>{const half=Math.floor((r.w-10)/2);if(restartConfirm){button('确定重开',r.x,r.y,half,r.h,'@restartChoice',{id:'confirm'},{danger:true,size:13});button('取消',r.x+half+10,r.y,r.w-half-10,r.h,'@restartChoice',{id:'cancel'},{size:14});}else{button('重新开始',r.x,r.y,half,r.h,'@restartAsk',{},{danger:true,size:13});button('退出游戏',r.x+half+10,r.y,r.w-half-10,r.h,'@exit',{},{size:14});}}:null;
   fullPanel(titles[p]||(d.jxTarget&&d.jxTarget.label)||'现场调查',p==='intro'?'乔家大院 · 单人建筑推理 · 第一幕':p==='ending'?'技术、历史与人的记忆':d.jxTime||'事实与猜测分开记录',d,f=>panelContent(f,d,p),footer);
  }
  if(d.toast){if(d.toast!==lastToastText){lastToastText=d.toast;toastAt=Date.now();}}else{lastToastText='';}
  if(d.toast&&!(d.snowCase&&p)&&!(d.missingCase&&d.snSubtitle)){
   const compact=d.missingCase,safe=getSafeLayout(),area=safe.info&&safe.info.safeArea||{};
   const tAge=Math.max(0,Date.now()-toastAt),tEase=tAge>=220?1:1-Math.pow(1-tAge/220,3);
   ctx.font='12.5px '+fontFamily();
   const hz=p&&headerToastZone&&headerToastZone.right-headerToastZone.left>=210?headerToastZone:null;
   const maxToastW=hz?Math.min(460,hz.right-hz.left):Math.min(w-64,compact?w*.62:520);
   const tw=Math.min(maxToastW,Math.max(180,ctx.measureText(d.toast).width+40));
   const lines=wrap(d.toast,tw-34,12.5).slice(0,2),th=lines.length*18+16;
   const tx=hz?hz.left+(hz.right-hz.left-tw)/2:(w-tw)/2;
   const safeTop=Math.max(12,area.top||0);
   const baseTy=hz?hz.top+Math.max(0,(hz.bottom-hz.top-th)/2):p?safeTop+72:d.snowCase?safeTop+(d.snGuide&&!d.snSubtitle?84:50):safeTop+68;
   const ty=baseTy+(d.snowCase&&d.snGuide&&!p&&!d.snSubtitle?Math.round((1-tEase)*6):-Math.round((1-tEase)*8));
   box(tx-1,ty-1,tw+2,th+2,'rgba(0,0,0,.52)',8);
   box(tx,ty,tw,th,d.snowCase?gradFill(tx,ty,tx,ty+th,[[0,'#231b14'],[1,'#14100c']],'#17130f'):'#0b1b20',7,C.gold,'rgba(255,244,208,.18)');
   if(d.snowCase){box(tx+3,ty+3,tw-6,th-6,null,4,'rgba(207,169,104,.24)');ctx.fillStyle=C.red;ctx.fillRect(tx+8,ty+7,3,th-14);ctx.fillStyle=C.gold;ctx.fillRect(tx+tw-10,ty+Math.round(th/2)-1,2,2);}else{ctx.fillStyle=C.gold;ctx.fillRect(tx+9,ty+7,2.5,th-14);}
   text(d.toast,tx+18,ty+8,tw-28,12.5,C.bright||C.gold,2);
  }
  dirty=false;
 }
 function invoke(target){if(!target)return;if(target.handler==='@npcReplay'){conversation.replay();return;}if(target.handler==='@npcAsk'){conversation.ask();return;}if(target.handler==='@restartAsk'){restartConfirm=true;redraw(true);return;}if(target.handler==='@restartCancel'){restartConfirm=false;redraw(true);return;}if(target.handler==='@restartChoice'){restartConfirm=false;if(target.data.id==='confirm')call(page.data.snowCase?'snRestart':'jxRestart');else redraw(true);return;}if(page.data.snowCase){if(page.sound&&target.handler!=='snArchAct'&&target.handler!=='snDialSubmit'&&target.handler!=='snAbacusSubmit'&&target.handler!=='snSubmitFinal')page.sound.playUISound();if(snow.invoke(target)){redraw(true);return;}}if(target.handler==='@menu'){page.jxSetPanel('menu');redraw(true);return;}if(target.handler==='@menuAction'){const handlers={book:'jxBook',map:'jxMap',final:'jxFinalPanel',time:'jxTimeToggle',quality:'onCycleRenderQuality',center:'jxRecenter',visualTime:'onToggleVisualPreset',visualEffects:'onToggleVisualEffects',visualLow:'onToggleVisualLowEffects'};const fn=handlers[target.data.id];if(['time','center'].includes(target.data.id))call('jxClose');if(fn)call(fn);return;}if(target.handler==='@signature')return keyboard('signature');if(target.handler==='@planAnswer')return keyboard('plan');if(target.handler==='@exit')return options.onExit&&options.onExit();if(!target.handler.startsWith('@'))call(target.handler,target.data);}
 function updateAtlasTouches(e) {
  if(!page.data.snowCase||lastPanel!=='minimap')return;
  const points=array(e&&e.touches).map(point).filter(p=>gestures.has(p.id)&&gestures.get(p.id).kind==='atlas');
  snow.atlasTouch(points);
  redraw(true);
 }
 function touchStart(e){if(destroyed)return false;let consumed=false;for(const t of array(e.changedTouches||e.touches)){const p=point(t),target=[...hits].reverse().find(r=>inside(p,r));const modal=!!lastPanel&&lastPanel!=='loading';if(!target&&!modal)continue;const kind=target&&target.kind||'button';gestures.set(p.id,{start:p,last:p,target,kind,moved:false,scrollStart:scroll});if(page.data.snowCase)snow.begin(gestures.get(p.id),p);if(kind==='joystick')call('onJoystickStart',{}, {...e,touches:[t],changedTouches:[t],joystickTravel:target.travel});if(kind==='map')call('jxMinimapStart',{},e);consumed=true;}if(consumed)updateAtlasTouches(e);return consumed;}
 function touchMove(e){if(destroyed)return false;let consumed=false;for(const t of array(e.touches)){const p=point(t),g=gestures.get(p.id);if(!g)continue;consumed=true;const dx=p.x-g.start.x,dy=p.y-g.start.y;if(Math.hypot(dx,dy)>7)g.moved=true;if(g.kind==='abacus'||g.kind==='dial'||(page.data.snowCase&&snow.capturesGesture&&snow.capturesGesture(g.kind)))snow.move(g,p);else if(g.kind==='joystick')call('onJoystickMove',{},e);else if(g.kind==='map')call('jxMinimapMove',{},e);else if(g.kind!=='atlas'&&lastPanel&&g.moved){scroll=clamp(g.scrollStart-dy,0,maxScroll);redraw();}g.last=p;}if(consumed)updateAtlasTouches(e);return consumed;}
 function touchEnd(e){if(destroyed)return false;let consumed=false;for(const t of array(e.changedTouches)){const p=point(t),g=gestures.get(p.id);if(!g)continue;consumed=true;gestures.delete(p.id);if(g.kind==='abacus'||g.kind==='dial'||(page.data.snowCase&&snow.capturesGesture&&snow.capturesGesture(g.kind)))snow.end(g,p);else if(g.kind==='joystick')call('onJoystickEnd',{},e);else if(g.kind==='map')call('jxMinimapEnd',{},e);else if(g.kind==='atlas'){if(!g.moved&&page.data.snowCase&&snow.atlasTap){const pin=snow.atlasTap(p);if(pin)call('snAtlasTrack',pin);}}else if(!g.moved&&inside(p,g.target))invoke(g.target);}if(consumed)updateAtlasTouches(e);return consumed;}
 function touchCancel(e){let consumed=false;const ts=e&&e.changedTouches?array(e.changedTouches):Array.from(gestures.keys()).map(identifier=>({identifier}));for(const t of ts){const id=t.identifier===undefined?0:t.identifier,g=gestures.get(id);if(!g)continue;consumed=true;gestures.delete(id);if(g.kind==='joystick')call('onJoystickEnd',{},e);if(g.kind==='map')call('jxMinimapEnd',{},e);}if(consumed)updateAtlasTouches(e);return consumed;}
 function needsMinimapFrame(now){const p=page.viewer&&page.viewer.game.player;if(lastPanel||!mapIsVisible(page.data)||!p||!lastMapPlayer||now-lastMapTime<66)return false;return Math.hypot(p.x-lastMapPlayer.x,p.z-lastMapPlayer.z)>.025||Math.abs(Math.sin(((p.yaw||0)-lastMapPlayer.yaw)/2))>.004;}
 function needsUiAnimation(now){
  const d=page.data||{};
  if(lastPanel&&lastPanel!=='loading'&&now-panelOpenedAt<440)return now-lastHudAnim>=40;
  if(d.toast&&now-toastAt<280)return now-lastHudAnim>=40;
  if(lastPanel==='loading')return now-lastHudAnim>=75;
  if(d.snowCase)return snow.needsAnimationFrame(now);
  if(!lastPanel&&(d.jxNear||mapIsVisible(d)||d.joyStyle))return now-lastHudAnim>=85;
  return false;
 }
 function destroy(){conversation.destroy();touchCancel();destroyed=true;const api=options.wx||(typeof wx!=='undefined'?wx:null);if(signatureInput&&api&&api.offKeyboardConfirm)api.offKeyboardConfirm(signatureInput);signatureInput=null;if(mapCache){mapCache.width=1;mapCache.height=1;}mapCache=null;mapCacheGeometry=null;mapMask=null;hits=[];gestures.clear();}
 return{render,speakerFrame:()=>conversation.frame(speakerRect,w,h),touchStart,touchMove,touchEnd,touchCancel,suspend:conversation.clear,needsMinimapFrame,needsAnimationFrame:needsUiAnimation,resize(width,height){safeLayout=null;w=width;h=height;redraw();},invalidate:redraw,destroy,getCapturedTouchIds:()=>Array.from(gestures.keys()),getHitTargets:()=>hits.map(t=>({...t})),getDebugState:()=>({width:w,height:h,scroll,maxScroll,panel:lastPanel,dirty,hitCount:hits.length,minimapCached:!!mapCache,minimapBuilds:mapBuilds,minimapPlayer:lastMapPlayer})};
}
module.exports={createGameUI,wrapText,cssNumber,stylePoint};
