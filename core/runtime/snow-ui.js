'use strict';
const THEME=require('./blackgold-theme');
const {createAtlas}=require('./snow-atlas');
const {joystickLayout}=require('./joystick-layout');
const {PANEL_TITLES,SUBMIT_LABELS,isArchPuzzle,renderArchPuzzle}=require('./architect-puzzles');
const C=THEME.colors,TAU=Math.PI*2;
const array=v=>Array.isArray(v)?v:[],clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),str=v=>String(v===undefined||v===null?'':v);
function createSnowUI(options){
 const {ctx,page,h}=options;let width=0,height=0,lastAnimation=0,abacus=null,dial=null,endingOpenedAt=0,wasEnding=false;
 const atlas=createAtlas({ctx,page,h});let atlasOpen=false;
 function font(size){ctx.font=size+'px '+THEME.font;ctx.textBaseline='middle';}
 const widths=new Map(),fitted=new Map();
 function remember(cache,key,value){if(cache.size>=256)cache.delete(cache.keys().next().value);cache.set(key,value);return value;}
 function measure(text,size){const key=size+'|'+text;return widths.has(key)?widths.get(key):remember(widths,key,ctx.measureText(text).width);}
 function fit(value,max,size){const text=str(value);if(measure(text,size)<=max)return text;const key=size+'|'+max+'|'+text;if(fitted.has(key))return fitted.get(key);const chars=Array.from(text);let lo=0,hi=chars.length;while(lo<hi){const n=Math.ceil((lo+hi)/2);if(measure(chars.slice(0,n).join('')+'…',size)<=max)lo=n;else hi=n-1;}return remember(fitted,key,chars.slice(0,lo).join('')+'…');}
 function line(value,x,y,max,size,color,align){size=size||13;font(size);ctx.fillStyle=color||C.text;ctx.textAlign=align||'left';ctx.fillText(fit(value,max,size),x,y);ctx.textAlign='left';}
 function cut(x,y,w,h,fill,stroke,bevel){const b=Math.min(bevel||5,w*.12,h*.2);ctx.beginPath();ctx.moveTo(x+b,y);ctx.lineTo(x+w-b,y);ctx.lineTo(x+w,y+b);ctx.lineTo(x+w,y+h-b);ctx.lineTo(x+w-b,y+h);ctx.lineTo(x+b,y+h);ctx.lineTo(x,y+h-b);ctx.lineTo(x,y+b);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
 function circle(x,y,r,fill,stroke){ctx.beginPath();ctx.arc(x,y,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
 function seal(label,x,y,size){cut(x,y,size,size,grad(x,y,x+size,y+size,[[0,'#ba3b28'],[1,'#7d1f14']],C.red),'rgba(245,217,155,.55)',2);ctx.strokeStyle='rgba(245,232,200,.42)';ctx.lineWidth=.9;ctx.strokeRect(x+2.5,y+2.5,size-5,size-5);line(label,x+size/2,y+size/2+.5,size-5,size*.48,'#fae9cc','center');}
 function fret(x,y,w,h,s,color){const arm=Math.min(s||8,Math.floor(Math.min(w,h)*.32));if(arm<4)return;ctx.save();ctx.strokeStyle=color||C.gold;ctx.lineWidth=1;ctx.beginPath();[[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(([cx,cy,dx,dy])=>{ctx.moveTo(cx+dx*arm,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+dy*arm);});ctx.stroke();ctx.restore();}
 function icon(type,x,y,size,color){ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.strokeStyle=color||C.gold;ctx.lineWidth=1.3;ctx.lineCap='round';ctx.beginPath();
  if(type==='book'){ctx.moveTo(-8,-9);ctx.lineTo(7,-9);ctx.lineTo(8,9);ctx.lineTo(-8,9);ctx.closePath();ctx.moveTo(-4,-9);ctx.lineTo(-4,9);for(const yy of [-5,0,5]){ctx.moveTo(-10,yy);ctx.lineTo(-6,yy);}ctx.moveTo(0,-4);ctx.lineTo(5,-4);ctx.moveTo(0,0);ctx.lineTo(5,0);}
  else if(type==='lantern'){ctx.moveTo(-5,-9);ctx.lineTo(5,-9);ctx.moveTo(-5,9);ctx.lineTo(5,9);ctx.moveTo(0,-12);ctx.lineTo(0,-9);ctx.moveTo(0,9);ctx.lineTo(0,12);ctx.moveTo(-5,-8);ctx.quadraticCurveTo(-11,0,-5,8);ctx.lineTo(5,8);ctx.quadraticCurveTo(11,0,5,-8);ctx.closePath();ctx.moveTo(-2,-7);ctx.lineTo(-2,7);ctx.moveTo(2,-7);ctx.lineTo(2,7);}
  else if(type==='door'){ctx.rect(-7,-9,14,18);ctx.moveTo(-4,-8);ctx.lineTo(3,-5);ctx.lineTo(3,8);ctx.lineTo(-4,6);ctx.closePath();}
  else if(type==='talk'){ctx.moveTo(-8,-7);ctx.lineTo(8,-7);ctx.lineTo(8,3);ctx.lineTo(-1,3);ctx.lineTo(-6,8);ctx.lineTo(-5,3);ctx.lineTo(-8,3);ctx.closePath();}
  else if(type==='eye'){ctx.moveTo(-10,0);ctx.quadraticCurveTo(0,-12,10,0);ctx.quadraticCurveTo(0,12,-10,0);ctx.moveTo(3,0);ctx.arc(0,0,3,0,TAU);}
  else if(type==='ear'){ctx.arc(0,-2,6,Math.PI,Math.PI*2.3);ctx.lineTo(1,7);ctx.quadraticCurveTo(-4,11,-5,6);}
  else if(type==='ash'){ctx.moveTo(-7,7);ctx.quadraticCurveTo(-10,0,-3,-5);ctx.lineTo(-5,-9);ctx.lineTo(5,-9);ctx.lineTo(3,-5);ctx.quadraticCurveTo(11,2,7,7);ctx.closePath();ctx.moveTo(-4,-4);ctx.lineTo(4,-4);}
  else if(type==='abacus'){ctx.rect(-10,-8,20,16);ctx.moveTo(-10,-3);ctx.lineTo(10,-3);for(const xx of [-6,0,6]){ctx.moveTo(xx,-8);ctx.lineTo(xx,8);ctx.moveTo(xx-2,-5);ctx.lineTo(xx+2,-5);ctx.moveTo(xx-2,1);ctx.lineTo(xx+2,1);ctx.moveTo(xx-2,5);ctx.lineTo(xx+2,5);}}
  else if(type==='dial'){ctx.arc(0,0,9,0,TAU);ctx.moveTo(5,0);ctx.arc(0,0,5,0,TAU);ctx.moveTo(0,-12);ctx.lineTo(0,-7);ctx.moveTo(-2,0);ctx.lineTo(2,0);}
  else if(type==='ground'){ctx.moveTo(-10,7);ctx.lineTo(10,7);ctx.moveTo(-7,7);ctx.lineTo(-7,-4);ctx.lineTo(7,-4);ctx.lineTo(7,7);ctx.moveTo(-10,-4);ctx.lineTo(0,-10);ctx.lineTo(10,-4);}
  else if(type==='roof'){ctx.moveTo(-11,4);ctx.lineTo(0,-8);ctx.lineTo(11,4);ctx.moveTo(-9,7);ctx.lineTo(0,-4);ctx.lineTo(9,7);}
  else if(type==='overview'){for(const xx of [-7,3])for(const yy of [-8,2])ctx.rect(xx,yy,5,6);ctx.moveTo(-10,0);ctx.lineTo(10,0);}
  else if(type==='weather'){ctx.moveTo(-8,-1);ctx.quadraticCurveTo(-8,-8,0,-8);ctx.quadraticCurveTo(8,-8,8,-1);ctx.lineTo(-8,-1);for(const xx of [-5,0,5]){ctx.moveTo(xx,3);ctx.lineTo(xx-2,9);}}
  else if(type==='xray'){ctx.rect(-8,-7,16,14);ctx.moveTo(-8,-1);ctx.lineTo(8,-1);ctx.moveTo(0,-7);ctx.lineTo(0,7);}
  ctx.stroke();ctx.restore();
 }
 function grad(x1,y1,x2,y2,stops,fallback){if(ctx.createLinearGradient){const g=ctx.createLinearGradient(x1,y1,x2,y2);if(g&&typeof g.addColorStop==='function'){stops.forEach(([o,c])=>g.addColorStop(o,c));return g;}}return fallback;}
 function bronzeButton(label,x,y,w,height,handler,data,selected,iconName){
  const fill=selected?grad(x,y,x+w,y+height,[[0,'#7c5b2b'],[1,'#3d2a13']],C.selected):grad(x,y,x,y+height,[[0,'#292018'],[1,'#16110c']],C.glass);
  cut(x,y,w,height,fill,selected?C.bright:C.gold,5);
  cut(x+2.5,y+2.5,w-5,height-5,null,selected?'rgba(245,217,155,.32)':'rgba(207,169,104,.22)',3);
  ctx.fillStyle=selected?C.bright:'rgba(207,169,104,.65)';ctx.fillRect(x+5,y+height/2-1,1.5,2);ctx.fillRect(x+w-6.5,y+height/2-1,1.5,2);
  const size=13; font(size);
  const showIcon=iconName&&label!=='全院俯瞰'&&measure(label,size)+28<=w;
  if(showIcon)icon(iconName,x+14,y+height/2,15,selected?C.bright:C.gold);
  line(label,showIcon?x+26:x+w/2,y+height/2,showIcon?w-29:w-6,size,selected?C.bright:C.text,showIcon?'left':'center');
  h.hit({x,y,w,h:height},handler,data||{},{label});
 }
 function safe(){const value=options.getSafeArea?options.getSafeArea():{},a=value.info&&value.info.safeArea||{},menu=value.menu||{};return{left:Math.max(12,a.left||0),right:Math.max(12,width-(a.right||width)),top:Math.max(10,a.top||0),bottom:Math.max(10,height-(a.bottom||height)),menu};}
 function compass(rect,d){
  const x=rect.x+rect.w/2,y=rect.y+rect.h/2,r=rect.w/2,now=Date.now();
  circle(x,y,r+2,'rgba(18,13,9,.88)','rgba(135,110,73,.55)');
  circle(x,y,r,'rgba(16,13,10,.78)');
  h.drawMap(rect,d,'mini');
  circle(x,y,r,null,C.gold);circle(x,y,r-2.5,null,'rgba(156,126,78,.65)');circle(x,y,r-6,null,'rgba(207,169,104,.28)');
  const sweep=(now*.0008)%TAU;ctx.strokeStyle='rgba(245,217,155,.82)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,r,sweep,sweep+.55);ctx.stroke();ctx.lineWidth=1;
  ctx.strokeStyle='rgba(207,169,104,.78)';ctx.lineWidth=.85;ctx.beginPath();
  for(let i=0;i<48;i++){const a=i*TAU/48,len=i%12===0?7:i%4===0?5:2.8;ctx.moveTo(x+Math.sin(a)*(r-1),y-Math.cos(a)*(r-1));ctx.lineTo(x+Math.sin(a)*(r-len),y-Math.cos(a)*(r-len));}
  ctx.stroke();
  for(let i=0;i<8;i++){const a=i*TAU/8;circle(x+Math.sin(a)*(r-1.2),y-Math.cos(a)*(r-1.2),i%2===0?1.3:.9,i%2===0?C.bright:C.gold);}
  seal('北',x-9,rect.y-2,18);
  circle(rect.x+rect.w-9,rect.y+rect.h-9,9,grad(rect.x+rect.w-18,rect.y+rect.h-18,rect.x+rect.w,rect.y+rect.h,[[0,'#3b2b1a'],[1,'#18120c']],'#1c150f'),C.gold);
  circle(rect.x+rect.w-9,rect.y+rect.h-9,6.5,null,'rgba(245,217,155,.26)');
  line('↗',rect.x+rect.w-9,rect.y+rect.h-9,12,10,C.bright,'center');
  ctx.save();ctx.translate(x,y);ctx.rotate(page.viewer&&page.viewer.game&&page.viewer.game.player&&page.viewer.game.player.yaw||0);
  ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(-3.6,4.5);ctx.lineTo(0,2);ctx.closePath();ctx.fillStyle=C.bright;ctx.fill();
  ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(3.6,4.5);ctx.lineTo(0,2);ctx.closePath();ctx.fillStyle='#a87a38';ctx.fill();
  circle(0,0,1.6,C.red,C.bright);
  ctx.restore();
  h.hit({...rect},'snOpenMinimap',{}, {shape:'circle',label:'打开全院地图'});
 }
 function hud(d){
  const s=safe(),top=s.top+2,short=height<355,now=Date.now(),pulse=.5+.5*Math.sin(now*.005);
  if(d.missingCase&&d.snSubtitle){
   const sw=Math.min(width-s.left-s.right-20,540),lines=h.wrap(d.snSubtitle,sw-28,14);
   const sh=18*Math.min(lines.length,2)+18,y=height-s.bottom-sh-4;
   h.box((width-sw)/2,y,sw,sh,'rgba(14,17,21,.92)',6,C.gold);
   lines.slice(0,2).forEach((v,i)=>line(v,width/2,y+17+i*18,sw-20,14,C.text,'center'));
   return;
  }
  const mapSize=Math.max(60,Math.min(short?78:102,height-s.bottom-top-(short?226:246)));
  const map={x:s.left,y:top+2,w:mapSize,h:mapSize};compass(map,d);
  const right=s.menu.left?Math.min(width-s.right,s.menu.left-7):width-s.right,bookW=68,bookX=right-bookW,hintX=bookX-40;
  bronzeButton('案卷',bookX,top,bookW,36,'snBook',{},false,'book');
  circle(hintX+16,top+18,14.5,grad(hintX+2,top+4,hintX+30,top+32,[[0,'#292018'],[1,'#16110c']],'rgba(22,18,14,.94)'),C.gold);
  circle(hintX+16,top+18,11,null,'rgba(207,169,104,.28)');line('?',hintX+16,top+18,20,15,C.bright,'center');
  h.hit({x:hintX,y:top,w:34,h:40},'snHint',{}, {label:'提示'});
  if(d.snUnread){const rip=(now%1400)/1400;circle(right-3,top+3,4.5+5*rip,null,`rgba(245,217,155,${(.7*(1-rip)).toFixed(2)})`);circle(right-3,top+3,4.5,C.red,C.bright);}
  const clockW=Math.min(228,hintX-map.x-map.w-10),cx=clamp((width-clockW)/2,map.x+map.w+4,hintX-clockW-4);
  const phase=d.snPhase||'DAY',night=phase==='NIGHT',dawn=phase==='DAWN';
  if(clockW>65){
   h.box(cx,top+2,clockW,32,grad(cx,top+2,cx,top+34,[[0,'#271e16'],[1,'#15100c']],C.glass),16,C.gold);
   h.box(cx+2.5,top+4.5,clockW-5,27,null,13,'rgba(207,169,104,.24)');
   if(night&&clockW>=190){
    for(let i=0;i<3;i++){const sx=cx+clockW*.54+i*7,sy=top+10+(i%2)*11,sa=.25+.65*Math.abs(Math.sin(now*.0025+i*1.9));circle(sx,sy,1.1,`rgba(245,217,155,${sa.toFixed(2)})`);}
   }else if(!night&&clockW>=190){
    circle(cx+clockW*.55,top+18,2.2,`rgba(245,217,155,${(.32+.32*pulse).toFixed(2)})`);
   }
   const compactClock=clockW<202;
   const caption=compactClock?(dawn?'清晨':night?'☾ 夜晚':'☼ 白天'):(dawn?'清晨 · 天亮了':night?'☾ 夜晚':'☼ 白天');
   const action=compactClock?(dawn?'白天':night?'白天':'夜晚'):(dawn?'回白天':night?'切白天':'切夜晚');
   line(caption,cx+12,top+18,clockW*.56,12,C.text);
   const pillW=Math.min(clockW*.42,measure(action+' ▸',11.5)+14);
   h.box(cx+clockW-pillW-4.5,top+6,pillW,24,grad(cx+clockW-pillW-4.5,top+6,cx+clockW-4.5,top+30,[[0,'#6e522a'],[1,'#3e2c15']],'rgba(92,67,36,.88)'),12,'rgba(245,217,155,.55)');
   line(action+' ▸',cx+clockW-4.5-pillW/2,top+18,pillW-6,11.5,C.bright,'center');
   h.hit({x:cx,y:top,w:clockW,h:39},'snTime',{}, {label:action});
  }
  const guide=d.snGuide;
  if(guide&&guide.label&&!d.snSubtitle){
   const gLeft=map.x+map.w+10,gRight=right-(d.playerAssetStatus==='failed'?76:2),avail=gRight-gLeft;
   if(avail>=150){
    const tag=guide.position?'前往 ▸':'查看 ▸',tagW=measure(tag,11)+12;
    const prefix=guide.actionLabel?guide.actionLabel+' · ':'';
    const textLabel=prefix+guide.label;
    const gw=Math.min(avail,Math.max(150,measure(textLabel,11.5)+tagW+32));
    const gx=clamp((width-gw)/2,gLeft,gRight-gw),gy=top+42;
    cut(gx,gy,gw,24,grad(gx,gy,gx,gy+24,[[0,'#241b13'],[1,'#14100b']],'rgba(22,18,14,.95)'),C.gold,5);
    cut(gx+2,gy+2,gw-4,20,null,'rgba(207,169,104,.20)',3);
    ctx.fillStyle=C.red;ctx.fillRect(gx+8,gy+6,3,12);
    line(textLabel,gx+16,gy+12,gw-tagW-28,11.5,C.bright);
    cut(gx+gw-tagW-4,gy+3,tagW,18,grad(gx+gw-tagW-4,gy+3,gx+gw-4,gy+21,[[0,'#6a4e26'],[1,'#3b2a13']],'rgba(207,169,104,.22)'),'rgba(245,217,155,.52)',4);
    line(tag,gx+gw-tagW/2-4,gy+12,tagW-6,11,C.bright,'center');
    h.hit({x:gx,y:gy-2,w:gw,h:28},'snTrack',{}, {label:guide.position?'前往 '+guide.label:guide.label});
   }
  }
  const mode=d.jxMode||'ground',railY=map.y+map.h+6;
  if(mode==='overview'){
   const route=array(d.snRoute);
   if(d.missingCase||d.architectCase)drawRoute(route);
   const labels=d.architectCase&&d.snXray&&route.some(Boolean)
     ?route.filter(n=>n&&n.visible)
     :d.missingCase?array(d.snOverviewPins).concat(route.filter(n=>n&&n.visible)):d.snOverviewPins;
   drawOverviewPins(labels,s,map.x+map.w,map.y+map.h,!!(guide&&guide.label));
  }
  cut(s.left-2,railY,60,132,grad(s.left-2,railY,s.left+58,railY+132,[[0,'rgba(28,21,15,.88)'],[1,'rgba(16,12,9,.90)']],'rgba(18,14,10,.88)'),'rgba(207,169,104,.38)',7);
  ctx.fillStyle='rgba(207,169,104,.55)';ctx.fillRect(s.left+2,railY+3,2,2);ctx.fillRect(s.left+52,railY+3,2,2);ctx.fillRect(s.left+2,railY+127,2,2);ctx.fillRect(s.left+52,railY+127,2,2);
  for(const [i,item] of [['院中','ground'],['屋顶','roof'],['全院','overview']].entries()){
   const [label,id]=item,y=railY+i*44,active=mode===id;
   cut(s.left+1,y+4,54,36,active?grad(s.left,y,s.left+54,y+40,[[0,'#7c5b2b'],[1,'#3e2c14']],'rgba(99,76,40,.92)'):grad(s.left,y,s.left,y+40,[[0,'rgba(34,26,19,.86)'],[1,'rgba(20,16,12,.86)']],'rgba(24,19,15,.84)'),active?C.bright:'rgba(135,110,73,.48)',6);
   if(active){cut(s.left+3,y+6,50,32,null,'rgba(245,217,155,.32)',4);ctx.fillStyle=C.red;ctx.fillRect(s.left+4,y+12,2.5,20);ctx.fillStyle=C.bright;ctx.fillRect(s.left+4,y+12,2.5,5);}
   icon(id,s.left+14,y+22,12,active?C.bright:C.gold);line(label,s.left+36,y+22,26,11,active?C.bright:C.text,'center');
   h.hit({x:s.left,y,w:56,h:44},'snSetMode',{id},{label});
  }
  const bottomMargin=Math.max(s.bottom,15),by=height-bottomMargin-23;
  let toolCenter=width/2;
  const leg=d.snLegBounds;if(mode==='ground'&&leg&&leg.bottom>by-19&&leg.top<by+19&&leg.right>toolCenter-95&&leg.left<toolCenter+95){
   const lo=leg.left-100,hi=leg.right+100;
   toolCenter=clamp(Math.abs(toolCenter-lo)<Math.abs(hi-toolCenter)?lo:hi,s.left+169,width-s.right-161);
  }
  const tools=d.architectCase?[['风灯','lantern'],[d.snWeather==='rain'?'放晴':'骤雨','weather'],...(mode==='overview'?[[d.snXray?'复原':'掀顶','xray']]:[])]:d.missingCase?[['风灯','lantern'],['算盘','abacus'],['密码盘','dial']]:[['风灯','lantern'],['香灰','ash'],['算盘','abacus'],['密码盘','dial']];
  const step=46,trayW=tools.length*step+14;
  cut(toolCenter-trayW/2,by-22,trayW,44,grad(toolCenter,by-22,toolCenter,by+22,[[0,'rgba(32,24,17,.92)'],[1,'rgba(17,13,9,.94)']],'rgba(20,16,12,.92)'),C.gold,10);
  cut(toolCenter-trayW/2+3,by-19,trayW-6,38,null,'rgba(207,169,104,.22)',8);
  tools.forEach(([label,id],i)=>{
   const x=toolCenter+(i-(tools.length-1)/2)*step,active=id==='lantern'&&d.snLantern||id==='ash'&&d.snAsh==='held'||id==='weather'&&d.snWeather==='rain'||id==='xray'&&d.snXray;
   if(active){circle(x,by,19+2.2*pulse,null,`rgba(255,204,112,${(.30+.24*pulse).toFixed(2)})`);}
   circle(x,by,18,active?grad(x-18,by-18,x+18,by+18,[[0,'#835f2c'],[1,'#473116']],'rgba(94,72,40,.92)'):grad(x,by-18,x,by+18,[[0,'#2b221a'],[1,'#18130e']],'rgba(28,22,17,.88)'),active?C.bright:'rgba(207,169,104,.48)');
   circle(x,by,15.5,null,active?'rgba(245,217,155,.32)':'rgba(207,169,104,.16)');
   icon(id,x,by-5,13,active?C.bright:C.gold);
   if(id==='lantern'&&d.snLantern){circle(x,by-5+Math.sin(now*.012)*.7,2,'#ffd57e');}
   line(label,x,by+9.5,35,9.5,active?C.bright:C.text,'center');
   h.hit({x:x-22,y:by-22,w:44,h:44},'snOpenTool',{id},{shape:'circle',label});
  });
  if(d.playerAssetStatus==='failed')bronzeButton('人物重试',right-68,top+43,68,36,'onPlayerTools');
  if(d.snSubtitle){const sw=Math.min(width*.66,460);cut((width-sw)/2,by-82,sw,44,grad((width-sw)/2,by-82,(width-sw)/2,by-38,[[0,'#231b14'],[1,'#14100b']],'rgba(20,16,12,.94)'),C.gold,6);fret((width-sw)/2+4,by-78,sw-8,36,6,'rgba(207,169,104,.45)');const lines=h.wrap(d.snSubtitle,sw-20,13);lines.slice(0,2).forEach((v,i)=>line(v,width/2,by-68+i*17,sw-16,13,C.text,'center'));}
  if(mode!=='overview'){
   const stick=joystickLayout(height,s.left,s.bottom,railY+132),{x,y,r,knob}=stick;
   circle(x,y,r,'rgba(20,16,12,.22)','rgba(207,169,104,.52)');circle(x,y,r-5,null,'rgba(207,169,104,.22)');ctx.strokeStyle='rgba(207,169,104,.52)';ctx.beginPath();for(let i=0;i<16;i++){const a=i*TAU/16;ctx.moveTo(x+Math.cos(a)*(r-2),y+Math.sin(a)*(r-2));ctx.lineTo(x+Math.cos(a)*(r-(i%4===0?7:4)),y+Math.sin(a)*(r-(i%4===0?7:4)));}ctx.stroke();for(let i=0;i<4;i++){const a=i*TAU/4;circle(x+Math.cos(a)*(r-2),y+Math.sin(a)*(r-2),1.4,'rgba(245,217,155,.72)');}const m=str(d.joyStyle).match(/translate\(([-\d.]+)px,\s*([-\d.]+)px/),dx=m?Number(m[1]):0,dy=m?Number(m[2]):0;if(Math.hypot(dx,dy)>2){ctx.strokeStyle='rgba(245,217,155,.82)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r-3,Math.atan2(dy,dx)-.42,Math.atan2(dy,dx)+.42);ctx.stroke();circle(x+dx,y+dy,knob+3,null,`rgba(245,217,155,${(.22+.2*pulse).toFixed(2)})`);}circle(x+dx,y+dy,knob,grad(x+dx-knob,y+dy-knob,x+dx+knob,y+dy+knob,[[0,'rgba(72,54,34,.82)'],[1,'rgba(36,27,18,.84)']]),'rgba(245,217,155,.72)');circle(x+dx,y+dy,11,null,'rgba(207,169,104,.35)');h.hit(stick.hit,'@joystick',{}, {kind:'joystick',shape:'circle',travel:stick.travel,label:'移动摇杆'});
  }
  const n=d.jxNear||d.snNear;if(n&&!d.snSubtitle){const r=THEME.hud.interactionRadius,x=width-s.right-r-8,y=height-s.bottom-r-5,a=now*.00085,bob=Math.sin(now*.004)*1.3;
   circle(x,y,r+2+2.5*pulse,null,`rgba(245,217,155,${(.18+.22*pulse).toFixed(2)})`);
   circle(x,y,r,grad(x,y-r,x,y+r,[[0,'#3f2e1b'],[1,'#18120c']],C.glass),C.bright);circle(x,y,r-4,null,'rgba(207,169,104,.36)');ctx.lineWidth=1.2;ctx.strokeStyle='rgba(245,217,155,.80)';ctx.beginPath();ctx.arc(x,y,r+5,a,a+Math.PI*1.4);ctx.stroke();ctx.strokeStyle='rgba(207,169,104,.48)';ctx.beginPath();ctx.arc(x,y,r-5,-a,-a+Math.PI*1.2);ctx.stroke();
   for(let i=0;i<4;i++){const pa=i*TAU/4;circle(x+Math.cos(pa)*(r-1.5),y+Math.sin(pa)*(r-1.5),1.3,C.bright);}
   const glyph=(n.kind==='gate'||(n.id&&(n.id.includes('DOOR')||n.id.includes('GATE'))))?'door':n.id==='WINDOW'?'ear':n.id&&n.id.startsWith('LAMP')?'lantern':n.id==='ASH_SITE'||n.id==='CENSER'?'ash':n.kind==='npc'?'talk':'eye';
   icon(glyph,x,y-10+bob,14,C.bright);line(n.verb||(n.kind==='npc'?'询问':'查看'),x,y+7,58,n.verb&&n.verb.length>2?12:17,C.bright,'center');h.hit({x:x-r-6,y:y-r-6,w:(r+6)*2,h:(r+6)*2},'snInspectNear',{}, {shape:'circle',label:n.verb||(n.kind==='npc'?'询问':'查看')});
   const distance=Number.isFinite(n.distance)?' · '+n.distance.toFixed(1)+'m':'';
   if(d.snObservation>0){
    ctx.beginPath();ctx.arc(x,y,r+6,-Math.PI/2,-Math.PI/2+TAU*d.snObservation);ctx.lineWidth=2.5;ctx.strokeStyle=C.bright;ctx.stroke();
   }
   const nearLabel=d.snObservation>0?'观察中…':n.label+distance,maxW=Math.min(232,width*.32);
   font(11);const pillW=Math.min(maxW,measure(nearLabel,11)+22);
   cut(width-s.right-pillW,y-r-30,pillW,22,grad(width-s.right-pillW,y-r-30,width-s.right-pillW,y-r-8,[[0,'#261e16'],[1,'#15100c']],'rgba(20,16,12,.92)'),`rgba(245,217,155,${(.52+.3*pulse).toFixed(2)})`,4);
   ctx.fillStyle=C.red;ctx.fillRect(width-s.right-pillW+6,y-r-24,2.5,10);
   line(nearLabel,width-s.right-8,y-r-19,maxW-16,11,C.bright,'right');
   if(array(d.snNearby||d.jxNearby).length>1)bronzeButton('附近 '+array(d.snNearby||d.jxNearby).length+' 处',width-s.right-87,y-r-78,87,44,'snNearbyPanel',{},false);
  }
 }
 function drawRoute(route){
  ctx.save();ctx.strokeStyle='rgba(240,207,138,.86)';ctx.lineWidth=1.5;
  if(ctx.setLineDash)ctx.setLineDash([5,5]);
  for(let i=1;i<route.length;i++){
   const a=route[i-1],b=route[i];if(!a||!b||!a.visible||!b.visible)continue;
   ctx.beginPath();ctx.moveTo(a.x,a.y);
   for(const turn of b.turns||[])ctx.lineTo(turn.x,turn.y);
   ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  if(ctx.setLineDash)ctx.setLineDash([]);
  for(const p of route)if(p&&p.visible)circle(p.x,p.y,3,C.bright,C.glass);
  ctx.restore();
 }
 function drawOverviewPins(pins,s,mapRight,mapBottom,hasGuide){
  // Two ordered columns keep the whole courtyard visible even when roof anchors
  // project within a few pixels of one another at the default overview scale.
  const visible=array(pins).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.visible!==false);
  visible.sort((a,b)=>a.x-b.x||a.y-b.y);
  const split=Math.ceil(visible.length/2),groups=[visible.slice(0,split),visible.slice(split)];
  const fontSize=11,rowHeight=22;
  groups.forEach((group,side)=>{
   if(!group.length)return;
   group.sort((a,b)=>a.y-b.y||a.x-b.x);
   const pad=7,low=side===0?mapBottom+9:(hasGuide?s.top+74:s.top+58),high=height-s.bottom-rowHeight-4;
   const spacing=Math.max(rowHeight+3,Math.min(37,(high-low)/Math.max(1,group.length-1)));
   const averageY=group.reduce((sum,pin)=>sum+pin.y,0)/group.length;
   const firstY=clamp(averageY-spacing*(group.length-1)/2,low,Math.max(low,high-spacing*(group.length-1)));
   const maxWidth=Math.min(165,Math.max(102,(width-Math.min(250,Math.max(210,width*.31)))/2-(side?s.right:s.left)-15));
   group.forEach((pin,index)=>{
    font(fontSize);
    const label=str(pin.label).replace(' · 空间示意','');
    const bw=Math.min(maxWidth,Math.ceil(measure(label,fontSize))+2*pad),y=firstY+index*spacing;
    const x=side===0?((page.data.missingCase||page.data.architectCase)?Math.max(mapRight+8,s.left+56):s.left+4):width-s.right-4-bw,edge=side===0?x+bw:x,elbow=edge+(side===0?9:-9);
    ctx.beginPath();ctx.moveTo(pin.x,pin.y);ctx.lineTo(elbow,y+rowHeight/2);ctx.lineTo(edge,y+rowHeight/2);
    ctx.strokeStyle='rgba(200,166,104,.53)';ctx.lineWidth=.8;ctx.stroke();circle(pin.x,pin.y,2,C.gold);
    cut(x,y,bw,rowHeight,grad(x,y,x,y+rowHeight,[[0,'rgba(32,24,17,.92)'],[1,'rgba(18,14,10,.94)']],'rgba(22,18,14,.92)'),C.gold,3);
    line(label,x+bw/2,y+rowHeight/2,bw-2*pad,fontSize,C.text,'center');
   });
  });
 }
 function title(d,p){return PANEL_TITLES[p]||{intro:d.snCaseTitle||'乔家大院雪夜案',entry:'东大门 · 核对身份',hint:'线索提示',lore:(d.snTarget&&d.snTarget.title)||'地点介绍',book:'案件记录',abacus:'算盘核账',dial:'汇票密码盘',shrineMatch:'乔家祠堂 · 值夜牌核对',heatLamp:'保元堂 · 九龙灯烘信',mirrorLatch:'德兴堂 · 犀牛镜暗榫',globeView:'宁守堂 · 万人球捉影',poolSalvage:'乔家花园 · 水池打捞',final:'当面质证',ending:d.architectCase?'揭破奇案 · 囍院昭雪':d.missingCase?'破案 · 救出大掌柜':'结案 · 查明真相',menu:'设置',minimap:'全院地图',nearby:'附近可查看'}[p]||(d.snTarget&&d.snTarget.label)||'现场查看';}
 function feedback(f,d){if(d.snFeedback)f.text(d.snFeedback,C.bright,13);}
 function dualCard(f,target){const evidence=target.evidence||target.text||'',knowledge=target.knowledge||'';if(f.width<440){f.heading('关键证据');f.text(evidence);f.heading(target.knowledgeTitle||'背景知识');f.text(knowledge,C.muted);return;}const gap=18,cw=(f.width-gap)/2,lh=21,leftLines=h.wrap(evidence,cw-28,14),rightLines=h.wrap(knowledge,cw-28,14),ph=Math.max(leftLines.length,rightLines.length)*lh+66;f.custom((x,y)=>{cut(x,y,cw,ph,grad(x,y,x,y+ph,[[0,'rgba(242,232,208,.085)'],[1,'rgba(242,232,208,.045)']],'rgba(242,232,208,.06)'),C.gold,5);cut(x+3,y+3,cw-6,ph-6,null,'rgba(207,169,104,.24)',3);fret(x+4,y+4,cw-8,ph-8,7,'rgba(207,169,104,.52)');cut(x+cw+gap,y,cw,ph,grad(x+cw+gap,y,x+cw+gap,y+ph,[[0,'rgba(242,232,208,.055)'],[1,'rgba(242,232,208,.025)']],'rgba(242,232,208,.035)'),C.line,5);cut(x+cw+gap+3,y+3,cw-6,ph-6,null,'rgba(207,169,104,.16)',3);fret(x+cw+gap+4,y+4,cw-8,ph-8,7,'rgba(207,169,104,.32)');const gx=x+cw+gap/2;ctx.strokeStyle='rgba(207,169,104,.24)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(gx,y+6);ctx.lineTo(gx,y+ph-6);ctx.stroke();[.16,.39,.61,.84].forEach(t=>{const sy=y+Math.round(ph*t);ctx.strokeStyle='rgba(242,232,208,.55)';ctx.beginPath();ctx.moveTo(gx-5,sy-1.5);ctx.lineTo(gx+5,sy-1.5);ctx.moveTo(gx-5,sy+1.5);ctx.lineTo(gx+5,sy+1.5);ctx.stroke();circle(gx-5,sy,1.2,C.gold);circle(gx+5,sy,1.2,C.gold);});ctx.fillStyle='rgba(207,169,104,.28)';ctx.fillRect(x+8,y+39,cw-16,1);ctx.fillRect(x+cw+gap+8,y+39,cw-16,1);seal('证',x+12,y+9,22);line('关键证据',x+43,y+20,cw-54,14,C.bright);seal('识',x+cw+gap+12,y+9,22);line(target.knowledgeTitle||'背景知识',x+cw+gap+43,y+20,cw-54,14,C.gold);leftLines.forEach((v,i)=>line(v,x+14,y+55+i*lh,cw-28,14,C.text));rightLines.forEach((v,i)=>line(v,x+cw+gap+14,y+55+i*lh,cw-28,14,C.muted));},ph+12);}
 function drawAbacus(x,y,w,d,space=195){
  const frameW=Math.min(w,430),ox=x+(w-frameW)/2,scale=Math.min(1,Math.max(.55,(space-12)/196)),top=y+18*scale,beam=top+60*scale,bottom=top+151*scale,cw=(frameW-20)/5;
  abacus={x:ox+10,y:top,w:frameW-20,columnWidth:cw,beam,bottom,scale};
  cut(ox,top,frameW,160*scale,grad(ox,top,ox,top+160*scale,[[0,'#4f2c17'],[.5,'#351c0e'],[1,'#231208']],'#351c0e'),C.gold,6);
  cut(ox+3.5,top+3.5,frameW-7,160*scale-7,null,'rgba(245,217,155,.22)',4);
  fret(ox+2,top+2,frameW-4,160*scale-4,11,C.bright);
  [[ox+4,top+4],[ox+frameW-6,top+4],[ox+4,top+160*scale-6],[ox+frameW-6,top+160*scale-6]].forEach(([rx,ry])=>{ctx.fillStyle=C.bright;ctx.fillRect(rx,ry,2,2);});
  ctx.fillStyle=grad(ox+6,beam-3,ox+6,beam+3,[[0,'#e6c37b'],[.5,'#b88946'],[1,'#785424']],'#a88047');ctx.fillRect(ox+6,beam-3,frameW-12,6);
  ctx.fillStyle='rgba(255,244,210,.35)';ctx.fillRect(ox+6,beam-3,frameW-12,1);
  ctx.fillStyle='rgba(18,10,5,.55)';ctx.fillRect(ox+6,beam+2.5,frameW-12,1);
  const digits=array(d.snAbacusDigits);
  for(let col=0;col<5;col++){
   const cx=ox+10+cw*(col+.5),value=Number(digits[col])||0,lower=value%5,upper=value>=5,place=['万','千','百','十','个'][col];
   cut(cx-10,top-15*scale,20,13*scale,'#221912','rgba(207,169,104,.55)',2);
   line(place,cx,top-8.5*scale,cw,11.5,C.bright,'center');
   ctx.strokeStyle='#a88656';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(cx,top+7*scale);ctx.lineTo(cx,bottom);ctx.stroke();
   ctx.strokeStyle='rgba(255,235,195,.25)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(cx-.8,top+7*scale);ctx.lineTo(cx-.8,bottom);ctx.stroke();ctx.lineWidth=1;
   circle(cx,beam,2.2,C.bright,'#4a3014');
   const bead=(yy,active)=>{const rx=Math.min(19.5,cw*.295),ry=6.2*scale;ctx.beginPath();ctx.ellipse(cx,yy,rx,ry,0,0,TAU);ctx.fillStyle=active?grad(cx,yy-ry,cx,yy+ry,[[0,'#f5d796'],[.55,'#d29f4d'],[1,'#8f6224']],'#cca567'):grad(cx,yy-ry,cx,yy+ry,[[0,'#9e734e'],[.55,'#6b472d'],[1,'#3e2514']],'#765438');ctx.fill();ctx.strokeStyle=active?C.bright:'#b68a54';ctx.stroke();ctx.strokeStyle=active?'rgba(255,248,225,.42)':'rgba(255,228,190,.18)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(cx-rx*.72,yy);ctx.lineTo(cx+rx*.72,yy);ctx.stroke();ctx.lineWidth=1;};
   bead(upper?beam-12*scale:top+20*scale,upper);
   for(let i=0;i<4;i++)bead(i<lower?beam+(13+i*18)*scale:bottom-(3-i)*18*scale,i<lower);
   cut(cx-13,top+166*scale,26,20,value>0?grad(cx-13,top+166*scale,cx-13,top+186*scale,[[0,'#5c4322'],[1,'#2f200f']],'#3d2b15'):'#1b1510',value>0?C.bright:C.line,3);
   line(value,cx,top+176*scale,cw,14,value>0?C.bright:C.text,'center');
   h.hit({x:ox+10+col*cw,y:top,w:cw,h:beam-top},'@abacus',{column:col,upper:true},{kind:'abacus',label:place+'位上珠'});
   h.hit({x:ox+10+col*cw,y:beam,w:cw,h:bottom-beam+7*scale},'@abacus',{column:col,upper:false},{kind:'abacus',label:place+'位下珠'});
  }
 }
 function drawDial(x,y,w,d,space=220){const r=Math.min(78,Math.max(39,(space-66)/2)),cx=x+w/2,cy=y+r+30,chars=array(d.snDialChars).length?d.snDialChars:THEME.puzzle.dialCharacters,angle=Number(d.snDialAngle)||0;dial={x:cx,y:cy,r,segments:chars.length};circle(cx,cy,r+14,grad(cx,cy-r-14,cx,cy+r+14,[[0,'#543d22'],[1,'#291d0f']],'rgba(62,48,27,.86)'),C.bright);circle(cx,cy,r+10.5,null,'rgba(245,217,155,.32)');circle(cx,cy,r+7,null,C.gold);ctx.strokeStyle=C.gold;ctx.beginPath();for(let i=0;i<48;i++){const a=i*TAU/48;ctx.moveTo(cx+Math.sin(a)*(r+10),cy-Math.cos(a)*(r+10));ctx.lineTo(cx+Math.sin(a)*(r+(i%6===0?4:7)),cy-Math.cos(a)*(r+(i%6===0?4:7)));}ctx.stroke();for(let i=0;i<8;i++){const a=i*TAU/8;circle(cx+Math.sin(a)*(r+12),cy-Math.cos(a)*(r+12),1.5,C.bright);}circle(cx,cy,r-5,grad(cx,cy-r,cx,cy+r,[[0,'#261e16'],[1,'#140f0b']],C.glass),C.gold);ctx.strokeStyle='rgba(207,169,104,.16)';ctx.beginPath();for(let i=0;i<chars.length;i++){const a=i*TAU/chars.length+angle;ctx.moveTo(cx+Math.sin(a)*(r*.43),cy-Math.cos(a)*(r*.43));ctx.lineTo(cx+Math.sin(a)*(r-6),cy-Math.cos(a)*(r-6));}ctx.stroke();circle(cx,cy,r*.44,'rgba(207,169,104,.10)',C.gold);circle(cx,cy,r*.37,null,'rgba(207,169,104,.28)');chars.forEach((char,i)=>{const a=i*TAU/chars.length+angle,xx=cx+Math.sin(a)*r*.71,yy=cy-Math.cos(a)*r*.71;if(i===d.snDialIndex)circle(xx,yy,15.5,grad(xx-15,yy-15,xx+15,yy+15,[[0,'#9c3324'],[1,'#611c12']],'rgba(184,59,42,.38)'),C.bright);else circle(xx,yy,14,'rgba(30,23,17,.65)','rgba(207,169,104,.22)');line(char,xx,yy,26,22,i===d.snDialIndex?C.bright:C.gold,'center');});line(d.missingCase?(d.snDialDecoded||'待解'):'密码',cx,cy,r*.80,d.missingCase?12:15,C.text,'center');cut(cx-56,cy-r-32,112,23,grad(cx-56,cy-r-32,cx-56,cy-r-9,[[0,'#453220'],[1,'#241910']],'#352a1f'),C.bright,4);cut(cx-53,cy-r-30,106,19,null,'rgba(245,217,155,.26)',3);line(d.missingCase?'第 '+Math.min(4,(d.snDialDecoded||'').length+1)+' 字':'十万两',cx,cy-r-20.5,100,12,C.bright,'center');ctx.beginPath();ctx.moveTo(cx-5,cy-r-9);ctx.lineTo(cx+5,cy-r-9);ctx.lineTo(cx,cy-r-1);ctx.closePath();ctx.fillStyle=C.red;ctx.fill();ctx.strokeStyle=C.bright;ctx.lineWidth=.9;ctx.stroke();ctx.lineWidth=1;h.hit({x:cx-r-12,y:cy-r-12,w:(r+12)*2,h:(r+12)*2},'@dial',{}, {shape:'circle',kind:'dial',label:'转动密码盘'});}
 let heatZone=null,globeZone=null,poolZone=null,lampCursor={u:.22,v:.5},hookCursor={u:.5,v:.5},lastHeatEmit=0;
 function drawShrineMatch(f,d){
  const st=(d.snPuzzles&&d.snPuzzles.shrineMatch)||{slots:[0,0,0],solved:false};
  const plaques=['尚未对牌（点击切换）','正房门口争执老茶账','乔景泰签押进南厅','祠堂拟呈东厢撤职令'],times=['19:35','19:40','20:05'];
  f.text('核对昨晚供案时间牌：点击木牌按正确时辰归位',C.text,13);
  times.forEach((tm,i)=>{const v=st.slots[i]||0;f.button(tm+' · '+(plaques[v]||plaques[0]),'snShrineCycle',{slot:String(i)},{selected:v===i+1,size:14});});
  if(st.solved)f.text('✓ 三牌归位：19:40 乔景泰已入南厅对账，撤职封账令正是钱贵作案动机！',C.gold,13);
 }
 function drawHeatLamp(f,d){
  const st=(d.snPuzzles&&d.snPuzzles.heatLamp)||{heat:[0,0,0],solved:false};
  const rows=['五万两老茶欠条已盘清无差','三日前钱贵打听德兴堂镜座','兼探西厢暗锁防其夜遁'];
  f.text('在信纸上来回拖动暖火灯焰（或点击各段），烤出明矾隐字：',C.text,13);
  f.custom((x,y,w)=>{
   heatZone={x,y,w,h:158};
   cut(x,y,w,158,grad(x,y,x,y+158,[[0,'#dfd1b0'],[1,'#c6b086']],'#d3c39e'),C.gold,6);
   fret(x+4,y+4,w-8,150,7,'rgba(110,74,38,.35)');
   rows.forEach((txt,i)=>{
    const hVal=Number(st.heat[i])||0,ry=y+14+i*46;
    cut(x+12,ry,w-24,38,hVal>=.85?'rgba(165,112,50,.22)':'rgba(120,88,48,'+(0.05+hVal*.14).toFixed(2)+')',hVal>=.85?'#7a3a18':'rgba(120,88,48,.22)',4);
    if(hVal>=.85)line(txt,x+w/2,ry+19,w-40,14,'#3c1f0e','center');
    else line('受热 '+Math.round(hVal*100)+'% · 拖动火苗烤亮此段',x+w/2,ry+19,w-40,12,'rgba(90,62,36,.65)','center');
   });
   const lx=x+Math.max(18,Math.min(w-18,lampCursor.u*w)),ly=y+Math.max(18,Math.min(140,lampCursor.v*158));
   circle(lx,ly,26,'rgba(255,168,54,.24)',null);circle(lx,ly,10,'rgba(255,212,110,.78)','#ffb23f');circle(lx,ly,4,'#fff5d6');
   h.hit({x,y,w,h:158},'@heatLamp',{},{kind:'heatLamp',label:'拖动手灯烤字'});
  },162);
 }
 function drawMirrorLatch(f,d){
  const st=(d.snPuzzles&&d.snPuzzles.mirrorLatch)||{bolts:[0,0,0],solved:false};
  const labels=['左榫（靠右迎月）','中榫（居中归正）','右榫（靠左叩东）'],posNames=['左','中','右'];
  f.text('犀牛望月底座铭文：「左角迎月、鼻梁归正、犀尾叩东」',C.gold,13);
  f.custom((x,y,w)=>{
   cut(x,y,w,150,grad(x,y,x,y+150,[[0,'#2c2017'],[1,'#18110b']],C.card),C.gold,6);
   for(let i=0;i<3;i++){
    const ry=y+10+i*44,lw=126,gap=6,bw=Math.floor((w-lw-24-gap*2)/3);
    line(labels[i],x+12,ry+20,lw-6,12.5,C.text);
    posNames.forEach((pn,val)=>h.button(pn,x+lw+val*(bw+gap),ry+2,bw,36,'snMirrorSlide',{slot:String(i),value:String(val)},{selected:st.bolts[i]===val,size:13,radius:4}));
   }
  },154);
  if(st.solved)f.text('✓ 暗格弹开：木牌刻「春 → 秋 → 冬 → 夏」（正房银票对码口诀）',C.bright,14);
 }
 function drawGlobeView(f,d){
  const st=(d.snPuzzles&&d.snPuzzles.globeView)||{angle:0,zoom:.35,solved:false};
  const ang=Math.round(Number(st.angle)||0),diff=Math.abs((((ang-118)+540)%360)-180),zoom=Number(st.zoom)||.35;
  const activeZoom=zoom>=.85?'high':zoom>=.6?'mid':'low';
  f.text('左右滑动水银球改变视角，并选清晰度锁定北门 19:45 黑影：',C.text,13);
  f.custom((x,y,w)=>{
   const cx=x+w/2,r=48,cy=y+54;globeZone={x:cx-r-14,y:cy-r-6,w:(r+14)*2,h:(r+6)*2};
   circle(cx,cy,r+5,grad(cx,cy-r,cx,cy+r,[[0,'#5c4a32'],[1,'#241c13']],'#3d2d1d'),C.bright);
   circle(cx,cy,r,grad(cx-r*.3,cy-r*.3,cx+r,cy+r,[[0,'#d4dfe6'],[.55,'#7f8c96'],[1,'#2d353c']],'#8f9ba6'),C.gold);
   ctx.save();ctx.beginPath();ctx.arc(cx,cy,r-2,0,TAU);ctx.clip();
   const shift=((ang-118+540)%360-180)*1.35;
   ctx.fillStyle='rgba(36,42,48,.38)';ctx.fillRect(cx-r+shift*.15,cy+6,r*2,36);
   const figX=cx-shift;
   circle(figX,cy-7,8,'rgba(18,22,28,.85)');ctx.fillStyle='rgba(18,22,28,.85)';ctx.fillRect(figX-9,cy,18,28);
   ctx.strokeStyle='#d69d46';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(figX-15,cy-10);ctx.lineTo(figX+15,cy-16);ctx.stroke();ctx.lineWidth=1;
   if(zoom<.65){ctx.fillStyle='rgba(205,215,222,.56)';ctx.fillRect(cx-r,cy-r,r*2,r*2);}
   ctx.strokeStyle=diff<=16&&zoom>=.65?'#f5d99b':'rgba(184,59,42,.55)';ctx.strokeRect(cx-21,cy-21,42,42);
   ctx.restore();
   line('方位：'+ang+'°'+(diff<=16?(zoom>=.65?' · 已锁定 19:45 北门人影！':' · 已对准，请点高倍清晰'):' · 向'+(ang<118?'右':'左')+'滑转寻北门'),cx,y+114,w,12,diff<=16&&zoom>=.65?C.gold:C.muted,'center');
   h.hit({x:cx-r-14,y:cy-r-6,w:(r+14)*2,h:(r+6)*2},'@globeView',{},{kind:'globeView',shape:'circle',label:'转动万人球'});
  },124);
  f.custom((x,y,w)=>{
   const items=[{id:'low',label:'远景(模糊)'},{id:'mid',label:'中景对焦'},{id:'high',label:'贴近放大'}],gap=8,bw=Math.floor((w-gap*2)/3);
   items.forEach((it,i)=>h.button(it.label,x+i*(bw+gap),y,bw,44,'@globeZoom',{id:it.id},{selected:activeZoom===it.id,size:13,radius:4}));
  },46);
 }
 function drawPoolSalvage(f,d){
  const st=(d.snPuzzles&&d.snPuzzles.poolSalvage)||{found:[false,false],solved:false};
  const spots=[[.28,.44,'蓝釉药瓶'],[.72,.58,'西厢铜扣']];
  f.text('在池面上拖动或点击微光处下竹钩，捞出两件沉底物证：',C.text,13);
  f.custom((x,y,w)=>{
   poolZone={x,y,w,h:136};
   cut(x,y,w,136,grad(x,y,x,y+136,[[0,'#17313d'],[1,'#0d1e26']],'#142a34'),C.gold,6);
   for(const [lx,ly,lr] of [[.18,.26,18],[.46,.72,22],[.82,.30,16]])circle(x+lx*w,y+ly*136,lr,'rgba(44,92,64,.55)','rgba(110,160,115,.35)');
   spots.forEach(([sx,sy],i)=>{if(st.found[i])return;const px=x+sx*w,py=y+sy*136;circle(px,py,14,'rgba(245,217,155,.16)','rgba(245,217,155,.55)');circle(px,py,5,C.bright);});
   const hx=x+Math.max(10,Math.min(w-10,hookCursor.u*w)),hy=y+Math.max(10,Math.min(126,hookCursor.v*136));
   ctx.strokeStyle='#caa167';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+w-14,y+10);ctx.lineTo(hx,hy);ctx.stroke();ctx.lineWidth=1;
   circle(hx,hy,6,null,C.bright);
   h.hit({x,y,w,h:136},'@poolSalvage',{},{kind:'poolSalvage',label:'下竹钩打捞'});
  },142);
  f.text((st.found[0]?'✓ 已捞起：安神迷药瓷瓶':'◇ 待捞：荷叶附近蓝釉瓷光')+'　·　'+(st.found[1]?'✓ 已捞起：刻「西」字黄铜扣':'◇ 待捞：阶石附近铜扣反光'),st.solved?C.gold:C.muted,12.5);
 }
 function drawArchHearing(f,d) {
  if(!d.snAccused){
   f.text('证据已归档。你要传谁到堂？',C.bright);
   f.row(array(d.snPeople).map(p=>({id:p.id,label:p.name})),'snAccuse');
   return;
  }
  const round=d.snDebate;
  if(!round)return;
  const clues=array(d.snClues),pageIndex=clamp(d.snEvidencePage||0,0,Math.max(0,Math.ceil(clues.length/3)-1));
  f.custom((x,y,w)=>{h.wrap('第'+((d.snRound||0)+1)+'问　'+round.line,w,14).forEach((v,i)=>line(v,x,y+10+i*20,w,14,C.text));},58);
  f.custom((x,y,w)=>{
   const gap=6,bw=(w-2*gap)/3;
   clues.slice(pageIndex*3,pageIndex*3+3).forEach((c,i)=>{
    const used=array(d.snPartial).includes(c.id);
    h.button((used?'✓ ':'')+(c.shortLabel||c.label),x+i*(bw+gap),y,bw,44,'snPresent',{id:c.id},{selected:used,size:12});
   });
  },48);
  f.custom((x,y,w)=>{
   const bw=(w-12)/3;
   h.button('上一页',x,y,bw,44,'snEvidencePage',{id:-1},{disabled:pageIndex===0,size:12});
   line('证物 '+(pageIndex+1)+' / '+Math.ceil(clues.length/3),x+w/2,y+22,bw,12,C.gold,'center');
   h.button('下一页',x+2*(bw+6),y,bw,44,'snEvidencePage',{id:1},{disabled:(pageIndex+1)*3>=clues.length,size:12});
  },46);
 }
 function archRow(f,items) {
  f.custom((x,y,w)=>{
   const gap=6,bw=(w-(items.length-1)*gap)/items.length;
   items.forEach(([label,handler,data,settings],i)=>h.button(label,x+i*(bw+gap),y,bw,44,handler,data,{size:12,...settings}));
  },48);
 }
 function archReader(f,d,entries,footerSpace=0) {
  const width=f.width,capacity=Math.max(1,Math.floor((f.availableHeight-footerSpace-84)/17));
  const pages=[];
  for(const e of entries){
   const lines=h.wrap(e.text||'暂无记录。',width-14,13);
   for(let i=0;i<Math.max(1,lines.length);i+=capacity)pages.push({...e,lines:lines.slice(i,i+capacity)});
  }
  if(!pages.length)return;
  const index=clamp(d.snLeaf||0,0,pages.length-1),leaf=pages[index];
  f.custom((x,y,w)=>{
   line(leaf.title,x+5,y+8,w-10,13,C.gold);
   leaf.lines.forEach((ln,i)=>line(ln,x+5,y+29+17*i,w-10,13,C.text));
  },24+capacity*17);
  archRow(f,[
   ['上一页','snLeafPage',{id:index-1},{disabled:index===0}],
   [leaf.action||((index+1)+' / '+pages.length),leaf.handler||'snLeafPage',leaf.data||{id:index},{disabled:!leaf.handler}],
   ['下一页','snLeafPage',{id:index+1},{disabled:index===pages.length-1}]
  ]);
 }
 function content(f,d,p){const t=d.snTarget||{};
  if(d.architectCase&&p==='intro'){
   f.text(d.snIntro,C.text,14);
   f.text('拖动环视，点地面行走。绕过照壁，向东门护院出示调查证。',C.gold,12);
   f.text('本案人物、暗格与通道均为剧情虚构，实验尺寸以游戏模型为准。',C.muted,11);
   return;
  }
  if(d.architectCase&&p==='clue'){
   archReader(f,d,[{title:t.label,text:t.evidence},{title:t.knowledgeTitle,text:t.knowledge}]);return;
  }
  if(d.architectCase&&p==='entry'){
   const opts=d.snEntryOptions||{};
   for(const [field,list,key] of [['name',opts.names,'snEntryName'],['card',opts.cards,'snEntryCard'],['reason',opts.reasons,'snEntryReason']]){
    archRow(f,array(list).map(o=>[o.label,'snEntrySelect',{field,id:o.id},{selected:d[key]===o.id}]));
   }
   return;
  }
  if(d.architectCase&&p==='book'){
   const active=d.snBookTab||'clues';
   archRow(f,[['证物','clues'],['证词','people'],['时间线','timeline'],['风物','notes']].map(([n,id])=>[n,'snBookTab',{id},{selected:active===id}]));
   const clues=array(d.snClues),notes=array(d.snLoreNotes);
   const entries=active==='clues'?clues.map(c=>({title:c.shortLabel,text:c.evidence})):
    active==='people'?array(d.snPeople).map(n=>({title:n.name+' · '+n.role,text:n.heard?n.testimony:'尚未走访这位证人。'})):
    active==='timeline'?array(d.snTimeline).map(e=>({title:e.time,text:e.event})):
    clues.map(c=>({title:c.knowledgeTitle,text:c.knowledge})).concat(notes.map(n=>({title:n.shortLabel,text:n.unlocked?n.summary:n.hall,action:n.unlocked?'读介绍':'去走访',handler:n.unlocked?'snOpenLore':'snVisitLore',data:{id:n.id}})));
   archReader(f,d,entries.length?entries:[{title:'案卷待补',text:active==='timeline'?'勘验十一处现场后，在全院掀顶视角复盘，即可展读时间线。':'走近建筑，亲手验证现场后，发现会收录在这里。'}],48);
   return;
  }
  if(d.architectCase&&p==='npc'){
   const chat=h.npcReading(),topics=array(t.topics);
   archRow(f,[['供述','snNpcSection',{id:'record'}],['问话','snNpcSection',{id:'topics'}],[chat.busy?'等待回答':'自由提问','@npcAsk',{},{disabled:chat.busy}]]);
   const entries=d.snNpcSection==='topics'?topics.map((topic,i)=>({title:topic,text:d.snFeedback&&d.snTopicIndex===i?d.snFeedback:'选择下方「询问」听取回答。',action:'询问',handler:'snTopic',data:{id:String(i)}})):[{title:t.label,text:chat.reply||t.testimony}];
   archReader(f,d,entries,48);return;
  }
  if(d.architectCase&&p==='ending'){
   const notes=array(d.snClues).map(c=>({title:c.knowledgeTitle,text:c.knowledge}));
   archReader(f,d,[{title:'囍院昭雪　·　十二项建筑勘验已归档',text:d.snEnding},...notes]);return;
  }
  if(isArchPuzzle(p)){renderArchPuzzle(p,f,d,{ctx,C,cut,grad,circle,line,h,fret});return;}
  if(p==='shrineMatch'){drawShrineMatch(f,d);feedback(f,d);return;}
  if(p==='heatLamp'){drawHeatLamp(f,d);feedback(f,d);return;}
  if(p==='mirrorLatch'){drawMirrorLatch(f,d);feedback(f,d);return;}
  if(p==='globeView'){drawGlobeView(f,d);feedback(f,d);return;}
  if(p==='poolSalvage'){drawPoolSalvage(f,d);feedback(f,d);return;}
  if(p==='intro'){f.text(d.snIntro);f.heading('操作说明');f.text('左下摇杆或点地面走动，单指滑动转视角，双指缩放画面。绕过照壁，到大门口核对身份后进院。',C.muted,13);f.text(d.snBoundary,C.muted,12);return;}
  if(p==='entry'){const opts=d.snEntryOptions||{},did=d.snDetectiveId==='female'?'female':'male',badge=did==='female'?'2号证 · 沈知微':'1号证 · 林砚',rows=[['姓名','name',opts.names,d.snEntryName],['证件','card',opts.cards,d.snEntryCard],['原因','reason',opts.reasons,d.snEntryReason]],bh=rows.length*52+46;f.custom((x,y,w)=>{cut(x,y,w,36,d.snFeedback?grad(x,y,x,y+36,[[0,'rgba(128,42,30,.52)'],[1,'rgba(78,24,18,.48)']],'rgba(184,59,42,.26)'):grad(x,y,x,y+36,[[0,'rgba(242,232,208,.09)'],[1,'rgba(207,169,104,.06)']],'rgba(207,169,104,.09)'),d.snFeedback?C.warning:C.gold,5);seal('证',x+8,y+6,24);line(d.snFeedback||'门房：请选出正确的姓名、证件和进院原因。',x+38,y+18,w-196,12.5,d.snFeedback?C.warning:C.text);cut(x+w-150,y+6,142,24,grad(x+w-150,y+6,x+w-150,y+30,[[0,'#2c2116'],[1,'#18120c']],'rgba(22,18,14,.94)'),C.gold,4);line(badge,x+w-79,y+18,132,11.5,C.bright,'center');const lw=52,gap=7;rows.forEach(([tag,field,list,cur],idx)=>{const ry=y+44+idx*52,items=array(list),colW=(w-lw-gap*Math.max(0,items.length-1))/Math.max(1,items.length);cut(x,ry,lw-6,44,grad(x,ry,x,ry+44,[[0,'#3b2a1b'],[1,'#20160d']],'rgba(40,28,18,.94)'),C.gold,4);cut(x+2,ry+2,lw-10,40,null,'rgba(245,217,155,.22)',3);line(tag,x+(lw-6)/2,ry+22,lw-12,12.5,C.bright,'center');items.forEach((it,j)=>h.button(it.label,x+lw+j*(colW+gap),ry,colW,44,'snEntrySelect',{id:it.id,field},{selected:cur===it.id,size:13,radius:4}));});},bh);return;}
  if(p==='clue'){dualCard(f,t);if(t.puzzle&&!t.unlocked){const pLabels={abacus:'打开算盘核算',dial:'打开密码盘破解',shrineMatch:'核对祠堂值夜木牌',heatLamp:'九龙灯烤字显影',mirrorLatch:'拨开犀牛镜暗榫',globeView:'转动万人球照看',poolSalvage:'用竹钩打捞物证'};f.button(pLabels[t.puzzle]||'开启建筑结构勘验','snOpenTool',{id:t.puzzle},{primary:true});}if(t.unlocked&&t.puzzle==='dial'&&!d.missingCase&&!d.architectCase)f.custom((x,y,w)=>{line('十万两汇票 原密码',x,y+18,w-120,13,C.muted);const cx=x+134;line('生',cx,y+18,28,20,C.text,'center');ctx.beginPath();ctx.ellipse(cx,y+18,16,13,-.28,0,TAU);ctx.strokeStyle=C.red;ctx.lineWidth=2;ctx.stroke();line('新密码 财',cx+25,y+18,120,14,C.gold);},45);if(t.unlocked)f.text('已记入案卷，可随时查看。',C.gold,13);feedback(f,d);return;}
  if(p==='hint'){f.text(d.snHintText,C.text,17);return;}
  if(p==='lore'){f.heading(t.hall||'景点介绍');f.text(t.summary||'',C.gold,15);f.text(t.detail||'',C.text,14);f.text('✓ 已记入地点百科',C.gold,13);f.button('查看全部地点介绍','snBook',{id:'notes'},{primary:true});return;}
  if(p==='npc'){h.drawNpcChat(f);for(const [i,label] of array(t.topics).entries())f.button(label,'snTopic',{id:String(i)},String(label).startsWith('追问 · ')?{selected:true,size:14}:undefined);f.heading((t.name||t.label)+' · '+(t.role||''));f.text(t.testimony||t.evidence||'');if(t.refuted){f.heading('对质后的回答');f.text(t.contradiction,C.gold);}else if(t.contradictionReady)f.button('出示证据，指出矛盾','snQuestionNpc',{id:t.id},{primary:true});else if(!d.missingCase&&!d.architectCase)f.text('先查清现场证据，再来提问。',C.muted,13);feedback(f,d);return;}
  if(p==='abacus'||p==='dial'){
   const isAbacus=p==='abacus',prompt=isAbacus?d.snAbacusPrompt:d.snDialPrompt;
   const note=d.missingCase&&!isAbacus?'已解出：'+(d.snDialDecoded||'____')+' · 按顺序对准红针':isAbacus?'上珠算5，下珠算1，拨到横梁就计数。':'转动圆盘，把字对准上方红针。';
   if(f.width>=(d.missingCase?318:430)){
    const side=Math.max(d.missingCase?112:150,Math.min(260,Math.floor(f.width*.35))),available=Math.max(128,f.availableHeight-6);
    f.custom((x,y,w)=>{
     const lines=h.wrap(prompt||'',side-10,14),rowHeight=21;
     lines.forEach((s,i)=>line(s,x,y+12+i*rowHeight,side-10,14,C.text));
     const noteY=y+lines.length*rowHeight+20;
     h.wrap(note,side-10,12).forEach((s,i)=>line(s,x,noteY+i*18,side-10,12,C.muted));
     (isAbacus?drawAbacus:drawDial)(x+side+12,y+3,w-side-12,d,available);
    },available);
   }else{
    f.text(prompt,C.text,13);
    f.custom((x,y,w)=>(isAbacus?drawAbacus:drawDial)(x,y,w,d),isAbacus?198:215);
    f.text(note,C.muted,12);
   }
   return;
  }
  if(p==='book'){
   const tabs=[{id:'clues',label:'证据 '+(d.snCount||0)},{id:'people',label:'证词'},{id:'timeline',label:'时间线'},{id:'notes',label:'地点 '+(d.snLoreCount||0)+'/'+(d.snLoreTotal||5)}];
   f.custom((x,y,w)=>{const gap=6,bw=(w-gap*(tabs.length-1))/tabs.length,active=d.snBookTab||'clues';tabs.forEach((tb,i)=>h.button(tb.label,x+i*(bw+gap),y,bw,44,'snBookTab',{id:tb.id},{selected:tb.id===active,size:13,radius:5}));},52);
   if((d.snBookTab||'clues')==='clues'){
    if(d.snGuide&&d.snGuide.label){f.heading('当前目标');f.text(d.snGuide.label+(d.snGuide.hint?' — '+d.snGuide.hint:''),C.gold,14);if(d.snGuide.position)f.button('前往 · '+d.snGuide.label,'snTrack',{},{primary:true});}
    if(!array(d.snClues).length)f.text('暂无线索，调查到的证据会记在这里。',C.muted);for(const c of array(d.snClues)){f.heading((c.unlocked?'✓ ':'◇ ')+c.label);f.text(c.unlocked?c.evidence:'还没到现场查看。',c.unlocked?C.text:C.muted,14);f.button('查看详情','snReview',{id:c.id});}}
   if(d.snBookTab==='people')for(const n of array(d.snPeople)){f.heading(n.name+' · '+n.role);f.text(n.heard?n.testimony:'还没问过话。',C.muted,14);if(n.refuted)f.text(n.contradiction,C.gold,14);}
   if(d.snBookTab==='people'&&d.missingCase&&d.snOverheard){f.heading('西厢窗外偷听 · 崔先生');f.text('三张修缮单用的是同一个编号。崔先生承认只看见灯影，没看清提灯人是谁。');}
   if(d.snBookTab==='notes'){
    if(array(d.snLoreNotes).length){
     f.heading('四堂与花园百科 · '+(d.snLoreCount||0)+'/'+(d.snLoreTotal||5));
     for(const s of array(d.snLoreNotes)){
      f.heading((s.unlocked?'✓ ':'◇ ')+s.shortLabel);
      f.text(s.unlocked?s.summary:'地点：'+s.hall+'（走近查看即可解锁）',s.unlocked?C.text:C.muted,14);
      f.button(s.unlocked?'查看介绍':'前去查看 · '+s.shortLabel,s.unlocked?'snOpenLore':'snVisitLore',{id:s.id});
     }
    }
    f.heading('建筑与票号小知识');
    if(!array(d.snClues).length)f.text('查到现场证据后，相关小知识会记在这里。',C.muted);
    for(const c of array(d.snClues)){f.heading(c.knowledgeTitle);f.text(c.knowledge);}
   }
   if(d.snBookTab==='timeline'){for(const e of array(d.snTimeline)){f.heading(e.time);f.text(e.event||e.text);}f.heading('案卷说明');f.text(d.snBoundary,C.muted,12);}
   return;}
  if(p==='final'){
   if(d.architectCase){drawArchHearing(f,d);return;}
   if(!d.snAccused){f.heading('你要质问谁？');for(const n of array(d.snPeople))f.button(n.name+' · '+n.role,'snAccuse',{id:n.id});}
   else if(d.snDebate){f.heading('第'+['一','二','三','四'][d.snRound||0]+'问 · '+(d.architectCase?'赵修文的诡辩':'钱贵的辩解'));
    const qLines=h.wrap('“'+d.snDebate.line+'”',f.width-34,15.5),qh=qLines.length*23+18;
    f.custom((x,y,w)=>{cut(x,y,w,qh,grad(x,y,x,y+qh,[[0,'rgba(242,232,208,.08)'],[1,'rgba(242,232,208,.035)']],'rgba(242,232,208,.055)'),C.gold,5);fret(x+4,y+4,w-8,qh-8,7,'rgba(207,169,104,.46)');ctx.fillStyle=C.red;ctx.fillRect(x+7,y+10,3,qh-20);qLines.forEach((v,i)=>line(v,x+18,y+18+i*23,w-30,15.5,C.text));},qh+12);
    f.heading('选择证据反驳');if(!array(d.snClues).length)f.text('暂无线索，请先返回院里调查。');
    for(const c of array(d.snClues)){const used=array(d.snPartial).includes(c.id);f.button((used?'已出示 · ':'')+(c.shortLabel||c.label),'snPresent',{id:c.id},{disabled:used});}
   }
   feedback(f,d);return;
  }
  if(p==='ending'){const stampAge=Math.max(0,Date.now()-endingOpenedAt),stampEase=stampAge>=360?1:1-Math.pow(1-stampAge/360,3),stampScale=1+.42*(1-stampEase);f.custom((x,y,w)=>{const cx=x+w/2;ctx.save();ctx.translate(cx,y+42);if(stampAge<420){const ringR=38+24*(stampAge/420);circle(0,0,ringR,null,`rgba(245,217,155,${(.55*(1-stampAge/420)).toFixed(2)})`);}ctx.scale(stampScale,stampScale);ctx.rotate(-.06);cut(-50,-37,100,74,grad(-50,-37,50,37,[[0,'#ba3b28'],[1,'#7d1f14']],C.red),C.bright,4);ctx.strokeStyle='rgba(245,232,200,.58)';ctx.lineWidth=1.1;ctx.strokeRect(-45,-32,90,64);ctx.strokeStyle='rgba(245,232,200,.30)';ctx.lineWidth=.8;ctx.strokeRect(-42,-29,84,58);line(d.architectCase?'揭破奇案':d.missingCase?'平安救出':'真相大白',0,-10,82,19,'#fae9cc','center');line(d.architectCase?'囍院昭雪':d.missingCase?'顺利破案':'雪夜结案',0,16,82,14,'#f5d99b','center');ctx.restore();},92);if(d.snFeedback)f.text(d.snFeedback,C.gold);f.text(d.snEnding);f.heading('乔家大院知识收集');for(const c of array(d.snClues))f.text('✓ '+c.knowledgeTitle,C.text,13);f.custom((x,y,w)=>{const pct=Math.min(1,(d.snCount||0)/(d.snTotal||7));cut(x,y,w,44,grad(x,y,x,y+44,[[0,'#292017'],[1,'#17120d']],'rgba(207,169,104,.08)'),C.gold,5);if(pct>0)cut(x+3,y+3,Math.max(10,(w-6)*pct),38,grad(x+3,y+3,x+3,y+41,[[0,'rgba(207,169,104,.32)'],[1,'rgba(140,104,48,.22)']],'rgba(207,169,104,.22)'),null,3);fret(x+3,y+3,w-6,38,6,'rgba(245,217,155,.45)');line('线索收集 '+(d.snCount||0)+' / '+(d.snTotal||7)+'　·　已完成 '+Math.round(pct*100)+'%',x+w/2,y+22,w-20,15,C.bright,'center');},60);return;}
  if(p==='nearby'){for(const n of array(d.snNearby||d.jxNearby))f.button(n.label,'snInteract',{id:n.id});return;}
  if(p==='menu'){f.heading('操作与声音');f.row([{id:'audio',label:d.snSoundEnabled===false?'音效 · 关':'音效 · 开'},{id:'quality',label:'画质 · '+(d.renderQualityLabel||'均衡')},{id:'time',label:'白天 / 夜晚'}],'@snowMenu');f.text('开风灯能看清暗处痕迹，低画质更省电。',C.muted,13);f.button('切换侦探','snChangeDetective');if(h.isRestartConfirm&&h.isRestartConfirm())f.text('确定清空所有线索和进度，重新开始吗？',C.warning,13);return;}
  if(p==='player'){f.text(d.playerAssetLabel);f.text(d.playerAssetDetail,C.muted,13);f.button('重新加载人物','onRetryPlayer');f.button('复制人物诊断','onCopyPlayerDiagnostic');return;}
 }
 function render(w,hgt,d,p){width=w;height=hgt;abacus=null;dial=null;heatZone=null;globeZone=null;poolZone=null;lastAnimation=Date.now();
  if(p==='ending'){if(!wasEnding){wasEnding=true;endingOpenedAt=lastAnimation;}}else{wasEnding=false;}
  if(p==='minimap'){if(!atlasOpen)atlas.reset();atlasOpen=true;atlas.render(width,height,safe(),d);return;}
  atlasOpen=false;if(!p){hud(d);return;}
  const footer=p==='intro'?r=>h.button('开始调查',r.x,r.y,r.w,r.h,'snBegin',{}, {primary:true}):p==='entry'?r=>h.button('核对进门',r.x,r.y,r.w,r.h,'snEntrySubmit',{},{primary:true}):p==='book'?r=>{const settings=58;h.button('设置',r.x,r.y,settings,r.h,'snMenu',{}, {size:13});h.button('当面质证',r.x+settings+8,r.y,r.w-settings-8,r.h,'snFinal',{}, {primary:true});}:p==='abacus'||p==='dial'?r=>h.button(p==='abacus'?'提交结果':(d.missingCase?'确认这一字':'提交密码'),r.x,r.y,r.w,r.h,p==='abacus'?'snAbacusSubmit':'snDialSubmit',{}, {primary:true}):['shrineMatch','heatLamp','mirrorLatch','globeView','poolSalvage'].includes(p)?r=>h.button({shrineMatch:'确认时间牌',heatLamp:'收起显影密信',mirrorLatch:'打开镜座暗格',globeView:'定格留影',poolSalvage:'收起打捞物证'}[p],r.x,r.y,r.w,r.h,'snPuzzleSubmit',{id:p},{primary:true}):isArchPuzzle(p)?r=>{
   const rain=(p==='stepDrain'||p==='slopeGutter')&&d.snWeather==='rain';
   const preview=rain?Math.min(120,r.w*.34):0;
   if(rain)h.button('看现场水流',r.x,r.y,preview,r.h,'snRainPreview',{id:p},{size:13});
   h.button(SUBMIT_LABELS[p],r.x+(rain?preview+6:0),r.y,r.w-(rain?preview+6:0),r.h,'snPuzzleSubmit',{id:p},{primary:true});
  }:p==='ending'?r=>{const settings=64;h.button('设置',r.x,r.y,settings,r.h,'snMenu',{}, {size:13});h.button('查看案卷',r.x+settings+8,r.y,r.w-settings-8,r.h,'snBook',{}, {primary:true});}:p==='menu'?r=>{const half=Math.floor((r.w-10)/2);if(h.isRestartConfirm&&h.isRestartConfirm()){h.button('确定重开',r.x,r.y,half,r.h,'@restartChoice',{id:'confirm'},{danger:true,size:13});h.button('取消',r.x+half+10,r.y,r.w-half-10,r.h,'@restartChoice',{id:'cancel'},{size:14});}else{h.button('重新开始',r.x,r.y,half,r.h,'@restartAsk',{},{danger:true,size:13});h.button('退出游戏',r.x+half+10,r.y,r.w-half-10,r.h,'@exit',{},{size:14});}}:null;
  h.fullPanel(title(d,p),p==='entry'&&d.architectCase?(d.snFeedback||(d.snDetectiveId==='female'?'沈知微 · 2 号证 · 选姓名、证件和来意':'林砚 · 1 号证 · 选姓名、证件和来意')):p==='intro'?(d.architectCase?'暴雨初歇 · 囍院重楼':'年前结账前夜'):p==='ending'?'案件已完结':(['abacus','dial','final','shrineMatch','heatLamp','mirrorLatch','globeView','poolSalvage'].includes(p)||isArchPuzzle(p))&&d.snFeedback?d.snFeedback:'乔家大院探案',d,f=>content(f,d,p),footer);
 }
 function capturesGesture(kind){return ['archSlider','heatLamp','globeView','poolSalvage'].includes(kind);}
 function zoneUv(zone,p){return {u:Math.max(0,Math.min(1,(p.x-zone.x)/Math.max(1,zone.w))),v:Math.max(0,Math.min(1,(p.y-zone.y)/Math.max(1,zone.h)))};}
 function archSlide(g,p){
  const {data,x,y,w,h:height}=g.target;
  const u=clamp(data.vertical?1-(p.y-y)/height:(p.x-x)/w,0,1);
  const val=Math.round((data.min+u*(data.max-data.min))*(data.vertical?100:1))/(data.vertical?100:1);
  if(g.archValue===val)return;
  g.archValue=val;
  h.call('snArchAct',{tool:data.tool,action:data.action,val});
 }
 function begin(g,p){
  if(g.kind==='archSlider'&&!g.target.data.vertical)archSlide(g,p);
  if(g.kind==='dial'&&dial){g.dialLast=Math.atan2(p.y-dial.y,p.x-dial.x);g.dialAngle=Number(page.data.snDialAngle)||0;g.dialSegments=dial.segments;}
  if(g.kind==='abacus'&&abacus){const data=g.target.data,c=data.column,value=Number(array(page.data.snAbacusDigits)[c])||0;g.abacusValue=value;g.abacusUpper=!!data.upper;if(!data.upper){const lower=value%5,ys=Array.from({length:4},(_,i)=>i<lower?abacus.beam+(13+i*18)*abacus.scale:abacus.bottom-(3-i)*18*abacus.scale);g.abacusBead=ys.reduce((best,yy,i)=>Math.abs(p.y-yy)<Math.abs(p.y-ys[best])?i:best,0);}}
  if(g.kind==='heatLamp'&&heatZone){lampCursor=zoneUv(heatZone,p);h.call('snHeatAt',{u:lampCursor.u,v:lampCursor.v});}
  if(g.kind==='globeView'&&globeZone){const gv=page.data.snPuzzles&&page.data.snPuzzles.globeView;g.globeAngle=gv?Number(gv.angle)||0:0;}
  if(g.kind==='poolSalvage'&&poolZone){hookCursor=zoneUv(poolZone,p);}
 }
 function move(g,p){
  if(g.kind==='archSlider'){if(!g.target.data.vertical)archSlide(g,p);return;}
  if(g.kind==='dial'&&dial){const a=Math.atan2(p.y-dial.y,p.x-dial.x),delta=Math.atan2(Math.sin(a-g.dialLast),Math.cos(a-g.dialLast));g.dialLast=a;g.dialAngle+=delta;h.call('snDialRotate',{},{detail:{angle:g.dialAngle}});return;}
  if(g.kind==='heatLamp'&&heatZone){lampCursor=zoneUv(heatZone,p);const now=Date.now();if(now-lastHeatEmit>=45){lastHeatEmit=now;h.call('snHeatAt',{u:lampCursor.u,v:lampCursor.v});}return;}
  if(g.kind==='globeView'&&globeZone){g.globeAngle+=(p.x-g.last.x)*1.15;h.call('snGlobeAdjust',{angle:g.globeAngle});return;}
  if(g.kind==='poolSalvage'&&poolZone){hookCursor=zoneUv(poolZone,p);}
 }
 function end(g,p){
  if(g.kind==='archSlider'){archSlide(g,p);return;}
  if(g.kind==='dial'){const step=TAU/(g.dialSegments||8),angle=Math.round((g.dialAngle||0)/step)*step;h.call('snDialRotate',{},{detail:{angle}});return;}
  if(g.kind==='heatLamp'&&heatZone){lampCursor=zoneUv(heatZone,p);h.call('snHeatAt',{u:lampCursor.u,v:lampCursor.v});return;}
  if(g.kind==='globeView'&&globeZone){h.call('snGlobeAdjust',{angle:g.globeAngle});return;}
  if(g.kind==='poolSalvage'&&poolZone){hookCursor=zoneUv(poolZone,p);h.call('snPoolSalvage',{u:hookCursor.u,v:hookCursor.v});return;}
  if(g.kind!=='abacus')return;const value=g.abacusValue||0,lower=value%5,upper=value>=5,dy=p.y-g.start.y;let next;if(g.abacusUpper){const active=Math.abs(dy)>7?dy>0:!upper;next=lower+(active?5:0);}else{const i=g.abacusBead||0,active=Math.abs(dy)>7?dy<0:i>=lower;next=(upper?5:0)+(active?i+1:i);}if(next!==value)h.call('snAbacusSet',{column:g.target.data.column,value:next});
 }
 function invoke(target){if(target.handler==='@atlasZoom'){atlas.zoomButton(target.data.id);return true;}if(target.handler==='@snowMenu'){const names={audio:'snToggleSound',quality:'onCycleRenderQuality',time:'snTime'};h.call(names[target.data.id]);return true;}if(target.handler==='@globeZoom'){const zooms={low:.35,mid:.70,high:.95};h.call('snGlobeAdjust',{zoom:zooms[target.data.id]||.70});return true;}return false;}
 function needsAnimationFrame(now){const d=page.data;if(!d.snowCase)return false;if(d.jxPanel==='ending')return now-endingOpenedAt<450&&now-lastAnimation>=45;return !d.jxPanel&&!!(d.jxNear||d.snNear||d.snUnread||d.snLantern||d.snAsh==='held'||d.snPhase==='NIGHT'||d.joyStyle)&&now-lastAnimation>=Math.min(85,THEME.hud.animationIntervalMs);}
 return{render,begin,move,end,invoke,capturesGesture,atlasTouch:atlas.gesture,atlasTap:atlas.tap,needsAnimationFrame};
}
module.exports={createSnowUI};
