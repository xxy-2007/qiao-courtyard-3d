'use strict';

const PALETTE = {
  paper:'#120e0a', floor:'#132c34', building:'#204954', wall:'#81ced0',
  water:'#276875', bridge:'#b7c8b8', gold:'#f5cf85', jade:'#a4dec4', ink:'#f2e8d0'
};
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const TAU = Math.PI*2;

function paintGardenBeds(ctx,beds) {
  function polygon(points,color) {
    if(!points||points.length<3)return;
    ctx.beginPath();ctx.moveTo(points[0].x,points[0].z);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].z);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  for(const bed of beds||[]){
    polygon(bed.outline,'#41634d');
    polygon(bed.water,PALETTE.water);
    for(const path of bed.paths||[]){
      const edges=path.edges,n=edges.length;
      ctx.beginPath();
      for(let i=0;i<(path.loop?n:n-1);i++){
        const a=edges[i],b=edges[(i+1)%n];
        ctx.moveTo(a[0].x,a[0].z);ctx.lineTo(b[0].x,b[0].z);
        ctx.lineTo(b[1].x,b[1].z);ctx.lineTo(a[1].x,a[1].z);ctx.closePath();
      }
      ctx.fillStyle='#a99a7b';ctx.fill();
    }
  }
}

// Runs once for the offscreen plan shared by the compass and the atlas.
function paintAtlasPlan(ctx,geometry,view) {
  const plan = geometry.plan;
  ctx.save();
  ctx.translate(view.centerX-view.worldX*view.scale,view.centerY-view.worldZ*view.scale);
  ctx.scale(view.scale,view.scale);
  function fillRects(rects,color,outline) {
    ctx.beginPath();
    for (const r of rects) ctx.rect(r.minX,r.minZ,r.maxX-r.minX,r.maxZ-r.minZ);
    ctx.fillStyle=color;ctx.fill();
    if (outline) {ctx.strokeStyle=outline;ctx.lineWidth=.09;ctx.stroke();}
  }
  if(geometry.bounds)fillRects([geometry.bounds],'#1c2927','#87907d');
  fillRects(plan.streets||[],'#28393b');
  const tint={zaizhong:'#213840',dexing:'#3c3133',baoyuan:'#3a3a2c',ningshou:'#363044',garden:'#253f35'};
  for(const plot of plan.plots||[]){
    const outline=plot.outline;if(!outline||!outline.length)continue;
    ctx.beginPath();ctx.moveTo(outline[0].x,outline[0].z);
    for(const p of outline.slice(1))ctx.lineTo(p.x,p.z);
    ctx.closePath();ctx.fillStyle=tint[plot.id]||PALETTE.floor;ctx.fill();
    ctx.lineWidth=plot.id==='zaizhong'?.58:.32;ctx.strokeStyle=plot.id==='zaizhong'?'#ad5948':'#617987';ctx.stroke();
  }
  paintGardenBeds(ctx,plan.lawns);
  fillRects(plan.rooms,PALETTE.building);
  fillRects(plan.galleries||[],'#385158','#8a9990');
  fillRects(plan.courtRoofs||[],'#405559','#84948d');
  fillRects(plan.water,PALETTE.water);
  fillRects((plan.features||[]).filter(r=>r.kind==='garden-rock'),'#405255');
  fillRects((plan.features||[]).filter(r=>r.kind!=='garden-rock'),'#547565');
  fillRects(plan.bridges,PALETTE.bridge);
  fillRects(plan.walls,PALETTE.wall,'#69a6ad');
  ctx.strokeStyle='#698c86';ctx.lineWidth=.13;
  ctx.beginPath();
  for (const door of plan.doors) {ctx.moveTo(door.x1,door.z1);ctx.lineTo(door.x2,door.z2);}
  ctx.stroke();
  const zai=(plan.plots||[]).find(p=>p.id==='zaizhong');
  if(zai){ctx.beginPath();zai.outline.forEach((p,i)=>i?ctx.lineTo(p.x,p.z):ctx.moveTo(p.x,p.z));ctx.closePath();
    ctx.lineWidth=.45;ctx.strokeStyle='#b76252';ctx.stroke();}
  ctx.restore();
}

function createAtlas({ctx,page,h}) {
  let zoom=1,pan={x:0,y:0},rect=null,bounds=null,contacts=new Map(),tappables=[];
  function reset(){zoom=1;pan={x:0,y:0};contacts.clear();tappables=[];}
  function baseScale(){return Math.min((rect.w-22)/(bounds.maxX-bounds.minX),(rect.h-14)/(bounds.maxZ-bounds.minZ));}
  function limitPan(){
    const base=baseScale();
    const mx=base*(bounds.maxX-bounds.minX)*(zoom-1)/2,my=base*(bounds.maxZ-bounds.minZ)*(zoom-1)/2;
    pan={x:clamp(pan.x,-mx,mx),y:clamp(pan.y,-my,my)};
  }
  function changeZoom(value,from,to=from) {
    if(!rect||!bounds)return;
    const next=clamp(value,1,3.5),k=next/zoom,cx=rect.x+rect.w/2,cy=rect.y+rect.h/2;
    pan={x:to.x-cx-(from.x-cx-pan.x)*k,y:to.y-cy-(from.y-cy-pan.y)*k};
    zoom=next;limitPan();
  }
  function zoomButton(id) {
    if(id==='reset'){reset();return;}
    if(rect) changeZoom(zoom+(id==='in'?.5:-.5),{x:rect.x+rect.w/2,y:rect.y+rect.h/2});
  }
  function gesture(points) {
    const next=new Map(points.map(p=>[p.id,p]));
    const common=[...next.keys()].filter(id=>contacts.has(id)).slice(0,2);
    if(bounds&&common.length && contacts.size===next.size){
      const previous=common.map(id=>contacts.get(id)),current=common.map(id=>next.get(id));
      const mid=pair=>pair.length===1?pair[0]:{x:(pair[0].x+pair[1].x)/2,y:(pair[0].y+pair[1].y)/2};
      let k=1;
      if(common.length===2){const span=p=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(span(previous)>1)k=span(current)/span(previous);}
      changeZoom(zoom*k,mid(previous),mid(current));
    }
    contacts=next;
  }
  function render(width,height,safe,data) {
    tappables=[];
    const compact=width<660,l=safe.left+6,r=width-safe.right-6,t=safe.top+2,b=height-safe.bottom;
    const topRight=safe.menu.left?Math.min(r,safe.menu.left-6):r;
    rect={x:l+(compact?72:104),y:t+2,w:r-l-(compact?130:192),h:b-t-4};
    const geometry=page._jxMinimap;
    bounds=geometry&&geometry.bounds;
    ctx.save();ctx.fillStyle=PALETTE.paper;ctx.fillRect(0,0,width,height);
    function type(label,x,y,size,color,align='left',bold=false) {
      ctx.font=(bold?'bold ':'')+size+'px "Songti SC","Noto Serif SC","STSong",serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(label,x,y);
    }
    function segment(x1,y1,x2,y2,color,weight=1) {
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke();
    }
    function dot(x,y,radius,color) {
      ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.fillStyle=color;ctx.fill();
    }
    function needle(x,y,yaw,size) {
      ctx.save();ctx.translate(x,y);ctx.rotate(yaw||0);ctx.beginPath();ctx.moveTo(0,-size);
      ctx.lineTo(size*.66,size*.72);ctx.lineTo(0,size*.38);ctx.lineTo(-size*.66,size*.72);ctx.closePath();
      ctx.strokeStyle=PALETTE.paper;ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle=PALETTE.gold;ctx.fill();ctx.restore();
    }
    function gate(x,y,vertical=false) {
      ctx.save();ctx.translate(x,y);if(vertical)ctx.rotate(Math.PI/2);
      segment(-3.5,0,3.5,0,PALETTE.paper,4);segment(-3.5,0,3.5,0,PALETTE.gold,1.8);
      segment(-3.5,-1.5,-3.5,1.5,PALETTE.gold,1.2);segment(3.5,-1.5,3.5,1.5,PALETTE.gold,1.2);ctx.restore();
    }
    if(bounds) {
      limitPan();
      const view={worldX:(bounds.minX+bounds.maxX)/2,worldZ:(bounds.minZ+bounds.maxZ)/2,
        centerX:rect.x+rect.w/2+pan.x,centerY:rect.y+rect.h/2+pan.y,scale:baseScale()*zoom};
      const project=p=>({x:view.centerX+(p.x-view.worldX)*view.scale,y:view.centerY+(p.z-view.worldZ)*view.scale});
      ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip();
      h.drawAtlasBase(geometry,view);
      const labels=geometry.atlasLabels||[],player=page.viewer&&page.viewer.game.player;
      const used=[];
      if(player){const p=project(player);used.push({x:p.x-8,y:p.y-9,w:16,h:18});}
      for(const label of labels){
        if(['gate','entry','door','portal'].includes(label.kind)){
          const p=project(label);
          if(label.kind!=='door'||zoom>=1.5)gate(p.x,p.y,label.vertical||label.kind==='entry'||label.id==='zz-home-3-west-2');
        }
      }
      for(const n of data.jxMiniPeople||[]) {
        if(!n.position)continue;
        const p=project(n.position);
        if(n.guard){const a=Math.PI/2-n.yaw;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.arc(p.x,p.y,11,a-.57,a+.57);ctx.closePath();ctx.fillStyle='rgba(245,207,133,.3)';ctx.fill();}
        dot(p.x,p.y,3.3,PALETTE.paper);dot(p.x,p.y,2.3,n.guard?PALETTE.gold:PALETTE.jade);
      }
      const order={hall:0,court:1,portal:2,entry:2,door:3,gate:4,lane:5};
      for(const label of [...labels].sort((a,b)=>order[a.kind]-order[b.kind])){
        const kind=label.kind;
        if((kind==='gate'||kind==='door'||kind==='portal'&&label.id!=='gate')&&zoom<1.5)continue;
        const p=project(label);
        if(p.x<rect.x||p.x>rect.x+rect.w||p.y<rect.y||p.y>rect.y+rect.h)continue;
        const isGate=kind==='gate'||kind==='entry'||kind==='door'||kind==='portal';
        const size=isGate||kind==='lane'?(compact?11:12):(compact?12:14);
        const labelText=kind==='court'&&compact&&zoom<1.5?label.detailName.split('·').pop():label.detailName;
        ctx.font=(isGate||kind==='lane'?'':'bold ')+size+'px sans-serif';
        const tw=Math.ceil(ctx.measureText(labelText).width),half=tw/2+2;
        const side=label.id.startsWith('south')?1:-1;
        const shrineLabel=label.id==='ancestral'&&zoom<1.5;
        const westPlot=(geometry.plan&&geometry.plan.plots||[]).find(b=>b.id==='dexing');
        const outside=shrineLabel&&westPlot?project({x:westPlot.bounds.minX,z:label.z}).x-p.x-half-5:0;
        const offsets=shrineLabel?[[outside,0],[outside,-11],[0,-22]]:kind==='entry'?[[half+18,-10],[half+18,10],[0,-18],[-half-12,-12]]:
          isGate?[[half+6,0],[-half-6,0],[0,side*12],[half+6,side*13],[-half-6,side*13]]:
          [[0,0],[0,-12],[0,12],[-14,0],[14,0],[0,-24],[0,24]];
        for(const [dx,dy] of offsets){
          const x=p.x+dx,y=p.y+dy,box={x:x-half,y:y-size*.61,w:2*half,h:size*1.22};
          if(box.x<rect.x||box.x+box.w>rect.x+rect.w||box.y<rect.y||box.y+box.h>rect.y+rect.h)continue;
          if(used.some(u=>box.x<u.x+u.w+1&&box.x+box.w>u.x-1&&box.y<u.y+u.h+1&&box.y+box.h>u.y-1))continue;
          used.push(box);
          if(shrineLabel&&Math.abs(dx)+Math.abs(dy)>18){
            segment(p.x,p.y,x+half,y,'#9b986f',.7);
            dot(p.x,p.y,1.4,PALETTE.gold);
          }
          if(isGate&&Math.abs(dy)>7)segment(p.x,p.y,x-clamp(dx,-half,half),y,PALETTE.gold,.8);
          ctx.fillStyle=isGate?'rgba(24,33,30,.94)':'rgba(11,29,35,.87)';
          ctx.fillRect(box.x-1,box.y,box.w+2,box.h);
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle=isGate?PALETTE.gold:kind==='lane'?'#add9d6':PALETTE.ink;ctx.fillText(labelText,x,y);
          if(['hall','court','entry','portal','gate','door'].includes(kind)&&Number.isFinite(label.x)&&Number.isFinite(label.z)){
            const padX=Math.max(4,(30-box.w)/2),padY=Math.max(4,(24-box.h)/2);
            tappables.push({id:label.id,name:label.detailName,kind,x:label.x,z:label.z,hit:{x:Math.max(rect.x,box.x-padX),y:Math.max(rect.y,box.y-padY),w:Math.min(rect.w,box.w+padX*2),h:Math.min(rect.h,box.h+padY*2)}});
          }
          break;
        }
      }
      if(data.jxMiniTarget&&data.jxMiniTarget.position){
        const tp=project(data.jxMiniTarget.position),pulse=.5+.5*Math.sin(Date.now()*.006);
        if(tp.x>=rect.x-14&&tp.x<=rect.x+rect.w+14&&tp.y>=rect.y-14&&tp.y<=rect.y+rect.h+14){
          ctx.beginPath();ctx.arc(tp.x,tp.y,7+4*pulse,0,TAU);ctx.strokeStyle=`rgba(245,217,155,${(.45+.35*pulse).toFixed(2)})`;ctx.lineWidth=1.8;ctx.stroke();
          dot(tp.x,tp.y,3.6,PALETTE.gold);
        }
      }
      if(player){const p=project(player);needle(p.x,p.y,player.yaw,7);}
      ctx.restore();
      ctx.save();ctx.strokeStyle='rgba(207,169,104,.38)';ctx.lineWidth=1;ctx.strokeRect(rect.x+.5,rect.y+.5,rect.w-1,rect.h-1);
      ctx.strokeStyle='rgba(245,207,133,.72)';ctx.lineWidth=1.2;ctx.beginPath();
      [[rect.x+3,rect.y+3,1,1],[rect.x+rect.w-3,rect.y+3,-1,1],[rect.x+3,rect.y+rect.h-3,1,-1],[rect.x+rect.w-3,rect.y+rect.h-3,-1,-1]].forEach(([cx,cy,dx,dy])=>{ctx.moveTo(cx+dx*11,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+dy*11);});
      ctx.stroke();ctx.restore();
    }
    h.hit(rect,'@atlasGesture',{}, {kind:'atlas',label:'拖动或双指缩放地图'});
    const sideW=compact?68:96;
    h.box(l-4,t,sideW,b-t-4,'rgba(22,17,13,.94)',6,'#cfa968');
    h.box(l-1,t+3,sideW-6,b-t-10,null,4,'rgba(207,169,104,.22)');
    type('乔家大院',l+3,t+15,11,'#cfa968');
    type('全院图',l+3,t+38,compact?18:22,'#f5ebd4','left',true);
    segment(l+3,t+57,l+(compact?54:78),t+57,'rgba(245,207,133,.48)');
    ctx.fillStyle='#a83222';ctx.fillRect(l+4,t+73,22,22);
    ctx.strokeStyle='rgba(245,217,155,.65)';ctx.lineWidth=1;ctx.strokeRect(l+4,t+73,22,22);
    ctx.strokeStyle='rgba(250,235,205,.40)';ctx.strokeRect(l+6.5,t+75.5,17,17);
    type('北',l+15,t+84.5,13,'#fae9cc','center',true);
    if(b-t>=245)type('点击地标前往',l+3,t+110,compact?9.5:10.5,'#c9b896');
    const ly=b-64;
    if(data.jxMiniTarget&&b-t>=275){dot(l+10,ly-23,3.2,PALETTE.gold);type('当前目标',l+22,ly-23,11,PALETTE.gold);}
    needle(l+10,ly,0,5.6);type('我的位置',l+22,ly,11,PALETTE.ink);
    gate(l+10,ly+23);type('门口',l+22,ly+23,11,PALETTE.ink);
    dot(l+10,ly+46,2.7,PALETTE.jade);type('人物',l+22,ly+46,11,PALETTE.ink);
    function control(label,x,y,w,id){
      h.box(x,y+4,w,36,id==='close'?'#3b2a19':'#231b14',5,id==='close'?'#efd089':'#cfa968');
      h.box(x+2.5,y+6.5,w-5,31,null,3,'rgba(245,217,155,.22)');
      type(label,x+w/2,y+22,id==='in'||id==='out'?20:13,id==='close'?'#f5d99b':'#f2e8d0','center');
      h.hit({x,y,w,h:44},id==='close'?'snClose':'@atlasZoom',{id},{label});
    }
    control('关闭',topRight-52,t,52,'close');
    const controlX=r-44;
    control('＋',controlX,b-142,44,'in');control('−',controlX,b-96,44,'out');control('重置',controlX,b-48,44,'reset');
    ctx.restore();
  }
  function tap(p){
    if(!p||!tappables.length)return null;
    for(let i=tappables.length-1;i>=0;i--){
      const item=tappables[i],box=item.hit;
      if(p.x>=box.x&&p.x<=box.x+box.w&&p.y>=box.y&&p.y<=box.y+box.h)return {id:item.id,name:item.name,kind:item.kind,x:item.x,z:item.z};
    }
    return null;
  }
  return {render,reset,gesture,zoomButton,tap};
}
module.exports={createAtlas,paintAtlasPlan,paintGardenBeds};
