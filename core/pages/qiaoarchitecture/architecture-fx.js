'use strict';

// Explicit teaching overlays, never replacements for surveyed architectural
// assets. All CPU geometry is built once. Animation is driven by uniforms.
const TAU=Math.PI*2,STRIDE=12;
const VERTEX=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec3 aParams;
uniform mat4 uViewProjection;
uniform mediump float uTime;
varying mediump vec3 vColor;
varying mediump vec3 vParams;
void main(){
 vec3 safeNormal=aNormal/max(length(aNormal),.0001);
 float diffuse=.62+.38*max(dot(safeNormal,normalize(vec3(.35,.8,.25))),0.0);
 vColor=aColor*diffuse;vParams=aParams;vec3 position=aPosition;
 if(aParams.x>4.5){
  // Rain params: lower height, deterministic phase. Normal data carries the
  // upper height and falling speed, so each sparse quad animates on the GPU.
  float span=max(aNormal.x-aParams.y,.1);
  float head=fract(aParams.z-uTime*aNormal.y/span)*span;
  position.y=min(aParams.y+head+aPosition.y,aNormal.x);
  vColor=aColor;
 }
 gl_Position=uViewProjection*vec4(position,1.0);
}`;
const FRAGMENT=`
precision mediump float;
uniform mediump float uTime;
uniform float uWeather;
uniform float uScan;
uniform float uCurrent;
uniform float uCompletion;
uniform vec3 uUnlockedA;
uniform vec3 uUnlockedB;
varying mediump vec3 vColor;
varying mediump vec3 vParams;
void main(){
 float kind=vParams.x;float alpha=1.0;vec3 color=vColor;
 if(kind>1.5&&kind<2.5){
  if(uWeather<.5)discard;
  // Along-distance grows from high eave to low eave to the courtyard drain.
  // The bright packet travels in the same direction as the arrow geometry.
  float phase=fract(vParams.y*.72-uTime*.625);
  float packet=smoothstep(.48,.72,phase)*(1.0-smoothstep(.82,1.0,phase));
  color=mix(color*.68,vec3(.65,.95,1.0),packet);alpha=.46+.47*packet;
 }
 if(kind>2.5&&kind<3.5){
  float id=vParams.z;float unlocked=0.0;
  if(id<1.5)unlocked=uUnlockedA.x;else if(id<2.5)unlocked=uUnlockedA.y;else if(id<3.5)unlocked=uUnlockedA.z;
  else if(id<4.5)unlocked=uUnlockedB.x;else if(id<5.5)unlocked=uUnlockedB.y;else unlocked=uUnlockedB.z;
  float current=1.0-step(.25,abs(id-uCurrent));
  if(uScan<.5&&current<.5&&unlocked<.5)discard;
  float pulse=.70+.30*sin(uTime*1.9634954+id*.71);
  color=mix(vec3(.98,.69,.25),vec3(.63,.80,.53),unlocked);
  alpha=(.34+.38*current+.12*uScan)*pulse;alpha*=mix(1.0,.58,unlocked);
 }
 if(kind>3.5&&kind<4.5){if(uCompletion<.5)discard;color=vec3(1.0,.73,.28);alpha=.56+.22*sin(uTime*1.2566371);}
 if(kind>4.5){if(uWeather<.5)discard;color=vColor;alpha=.19;}
 gl_FragColor=vec4(color,alpha);
}`;
const finite=(n,d)=>Number.isFinite(n)?n:d;
const point=p=>Array.isArray(p)?p.slice(0,3):[p.x,p.y,p.z];
function normal(a,b,c){const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(q=>q/l);}
function builder(){
 const vertices=[],surfaceVertices=[];
 const put=(p,n,color,params)=>{vertices.push(...p,...n,...color,...params);surfaceVertices.push(...p,...n,...color);};
 const tri=(a,b,c,color,params)=>{const n=normal(a,b,c);[a,b,c].forEach(p=>put(p,n,color,params||[0,0,0]));};
 const quad=(a,b,c,d,color,params)=>{tri(a,b,c,color,params);tri(a,c,d,color,params);};
 const box=(x,y,z,w,h,d,color,params)=>{
  const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
  quad([a,y,e],[b,y,e],[b,t,e],[a,t,e],color,params);quad([b,y,c],[a,y,c],[a,t,c],[b,t,c],color,params);
  quad([b,y,e],[b,y,c],[b,t,c],[b,t,e],color,params);quad([a,y,c],[a,y,e],[a,t,e],[a,t,c],color,params);
  quad([a,t,e],[b,t,e],[b,t,c],[a,t,c],color,params);quad([a,y,c],[b,y,c],[b,y,e],[a,y,e],color,params);
 };
 const rod=(a,b,width,color,params)=>{
  const dir=b.map((q,i)=>q-a[i]),l=Math.hypot(...dir);if(l<1e-6)return;
  const u=Math.abs(dir[1]/l)>.95?[1,0,0]:[dir[2]/Math.hypot(dir[0],dir[2]),0,-dir[0]/Math.hypot(dir[0],dir[2])];
  const v=[dir[1]*u[2]-dir[2]*u[1],dir[2]*u[0]-dir[0]*u[2],dir[0]*u[1]-dir[1]*u[0]].map(q=>q/l);
  const corners=p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([s,t])=>p.map((q,i)=>q+(u[i]*s+v[i]*t)*width/2));
  const aa=corners(a),bb=corners(b);for(let i=0;i<4;i++)quad(aa[i],aa[(i+1)%4],bb[(i+1)%4],bb[i],color,params);
 };
 const sphere=(p,r,color,params,segments=10,rings=5,scale=[1,1,1])=>{
  const at=(j,i)=>{const t=j/rings*Math.PI,a=i/segments*TAU;return[p[0]+Math.sin(t)*Math.cos(a)*r*scale[0],p[1]+Math.cos(t)*r*scale[1],p[2]+Math.sin(t)*Math.sin(a)*r*scale[2]];};
  for(let j=0;j<rings;j++)for(let i=0;i<segments;i++)quad(at(j,i),at(j+1,i),at(j+1,i+1),at(j,i+1),color,params);
 };
 const cylinder=(p,r,h,color,params,segments=12)=>{
  for(let i=0;i<segments;i++){const a=i/segments*TAU,b=(i+1)/segments*TAU,A=[p[0]+Math.cos(a)*r,p[1],p[2]+Math.sin(a)*r],B=[p[0]+Math.cos(b)*r,p[1],p[2]+Math.sin(b)*r],C=[B[0],p[1]+h,B[2]],D=[A[0],p[1]+h,A[2]];
   quad(A,B,C,D,color,params);tri([p[0],p[1]+h,p[2]],D,C,color,params);
  }
 };
 return{vertices,surfaceVertices,tri,quad,box,rod,sphere,cylinder};
}
const STONE=[.48,.49,.46],EDGE=[.66,.64,.56],BRICK=[.38,.40,.41],WOOD=[.34,.22,.13],GOLD=[.86,.64,.28];
function reliefAnimal(b,x,y,z,scale,monkey){
 const color=[.62,.59,.51];
 b.sphere([x,y,z],scale*.36,color,null,8,4,[1.5,.65,.24]);
 b.rod([x+scale*.35,y,z],[x+scale*.48,y+scale*.33,z],scale*.11,color);
 b.sphere([x+scale*.51,y+scale*.38,z],scale*.15,color,null,8,4,[1.15,.85,.40]);
 for(const side of[-1,1])for(const shift of[-.23,.23])b.rod([x+scale*shift,y-scale*.12,z+side*.015],[x+scale*(shift-.05),y-scale*.50,z+side*.015],scale*.065,color);
 b.rod([x-scale*.45,y+scale*.08,z],[x-scale*.64,y+scale*.34,z],scale*.05,color);
 if(monkey){b.sphere([x,y+scale*.42,z],scale*.14,color,null,8,4,[.70,1,.50]);b.sphere([x+.02,y+scale*.64,z],scale*.105,color,null,8,4);b.rod([x,y+scale*.40,z],[x+scale*.25,y+scale*.21,z],scale*.05,color);}
 else{
  for(const side of[-1,1]){b.rod([x+scale*.48,y+scale*.47,z],[x+scale*.45+side*scale*.11,y+scale*.74,z],scale*.035,color);b.rod([x+scale*.45+side*scale*.11,y+scale*.74,z],[x+scale*.38+side*scale*.18,y+scale*.72,z],scale*.025,color);}
 }
}
function curvedRoof(b,x,y,z,width,depth,rise,color){
 // Match the adjoining courtyard's charcoal tiles and narrow curved cover
 // tiles. Roof runs follow the fall line, rather than broad pale crossbars.
 const rows=Math.max(6,Math.ceil(width/.36)),tile=[.25,.29,.29],cap=[.34,.38,.38],tag=[-5,0,0];
 const height=q=>y+rise*(1-Math.abs(q/(width/2)))+.12*Math.pow(Math.abs(q/(width/2)),5);
 for(let i=0;i<rows;i++){
  const x0=-width/2+width*i/rows,x1=-width/2+width*(i+1)/rows;
  const h0=height(x0),h1=height(x1);
  b.quad([x+x0,h0,z-depth/2],[x+x0,h0,z+depth/2],[x+x1,h1,z+depth/2],[x+x1,h1,z-depth/2],tile,tag);
  for(let zz=-depth/2+.10;zz<depth/2-.04;zz+=.29){
   const a=x+x0,c=x+x1,low=z+zz-.035,high=z+zz+.035,mid=z+zz;
   b.quad([a,h0+.008,low],[a,h0+.038,mid],[c,h1+.038,mid],[c,h1+.008,low],cap,tag);
   b.quad([a,h0+.038,mid],[a,h0+.008,high],[c,h1+.008,high],[c,h1+.038,mid],tile,tag);
  }
  const seam=Math.min(.022,(x1-x0)*.12),xx=x0+seam;
  b.quad([x+x0,h0+.009,z-depth/2],[x+x0,h0+.009,z+depth/2],[x+xx,height(xx)+.009,z+depth/2],[x+xx,height(xx)+.009,z-depth/2],[.19,.23,.24],tag);
 }
 b.rod([x,y+rise+.08,z-depth/2-.10],[x,y+rise+.08,z+depth/2+.10],.13,cap,tag);
}
function buildProxy(riddle){
 const b=builder(),p=point(riddle.proxyPosition||riddle.focusTarget),[x,y,z]=p,surfaces=[];
 if(riddle.proxyKind==='screen-medallion'){
  // Existing wall is the structural object; these shallow plaques carry only
  // symbolic motif relief. They do not claim to reproduce the hundred glyphs.
  const face=x+.22;
  for(const s of[-1,1])b.box(face,y+s*.88,z,.085,.07,2.9,EDGE);
  for(const s of[-1,1])b.box(face,y-.88,z+s*1.42,.085,1.82,.07,EDGE);
  for(let row=-1;row<=1;row++)for(let col=-2;col<=2;col++){
   const yy=y+row*.50,zz=z+col*.51;b.box(face+.025,yy-.18,zz,.075,.36,.38,BRICK);
   for(let j=0;j<8;j++){const a=j/8*TAU,c=(j+1)/8*TAU;b.tri([face+.075,yy,zz],[face+.075,yy+Math.cos(a)*.13,zz+Math.sin(a)*.13],[face+.075,yy+Math.cos(c)*.13,zz+Math.sin(c)*.13],EDGE);}
  }
 }else if(riddle.proxyKind==='three-steps-shrine'){
  for(let i=0;i<3;i++){
   const low=z+1.4-(i+1)*.60,high=z+1.4-i*.60,height=.21*(i+1);
   b.box(x,y,(low+high)/2,2.0,height,.60,STONE);b.box(x,y+height+.004,(low+high)/2,2.05,.035,.62,EDGE);
   surfaces.push({minX:x-1,maxX:x+1,minZ:low,maxZ:high,axis:'z',y0:y+height+.035,y1:y+height+.035,kind:'architecture-teaching-step'});
  }
  const minZ=z-.7,maxZ=z+1.4,rx=x+1.35;
  b.quad([rx-.28,y+.67,minZ],[rx-.28,y,maxZ],[rx+.28,y,maxZ],[rx+.28,y+.67,minZ],STONE);
  b.tri([rx-.28,y,minZ],[rx-.28,y,maxZ],[rx-.28,y+.67,minZ],BRICK);
  b.tri([rx+.28,y,maxZ],[rx+.28,y,minZ],[rx+.28,y+.67,minZ],BRICK);
  surfaces.push({minX:rx-.28,maxX:rx+.28,minZ,maxZ,axis:'z',y0:y+.67,y1:y,kind:'architecture-teaching-ramp'});
  const sz=z-.68,sy=y+.67;b.box(x,sy,sz,2.3,.15,.55,EDGE);b.box(x,sy+.15,sz,2.04,1.32,.28,BRICK);
  curvedRoof(b,x,sy+1.52,sz,2.5,.85,.39,BRICK);
  for(let row=0;row<3;row++)for(let col=0;col<3;col++)reliefAnimal(b,x+(col-1)*.61,sy+.40+row*.36,sz+.17,.35,false);
 }else if(riddle.proxyKind==='main-wing-section'){
  b.box(x,y,z,5.9,.18,3.2,STONE);
  for(const cx of[-2.45,-1.25,0,1.25,2.45])for(const zz of[-1.15,1.15])b.cylinder([x+cx,y+.18,z+zz],.095,1.6,WOOD,null,8);
  b.box(x,y+1.76,z,5.8,.13,2.8,WOOD);curvedRoof(b,x,y+1.92,z,6.6,3.7,1.11,BRICK);
  // Five rail panels leave the load-bearing exposed posts readable.
  for(let i=0;i<5;i++){const xx=x-2.25+i*1.12;b.box(xx,y+.28,z+1.30,1.01,.62,.075,BRICK);for(let j=0;j<3;j++)b.box(xx+(j-1)*.25,y+.43,z+1.35,.12,.27,.05,EDGE);}
  b.box(x,y+.90,z+1.30,5.9,.08,.12,EDGE);
  for(const s of[-1,1]){const wx=x+s*4.5;b.box(wx,y-.62,z,2.4,.17,3.2,STONE);b.box(wx,y-.45,z,2.16,.48,2.70,BRICK);curvedRoof(b,wx,y+.03,z,2.7,3.5,.48,BRICK);}
 }else if(riddle.proxyKind==='stone-base-relief'){
  b.box(x,y,z,.95,.14,.95,STONE);b.cylinder([x,y+.14,z],.39,.29,EDGE);b.cylinder([x,y+.43,z],.16,1.65,WOOD,null,12);
  b.box(x+1.14,y,z,.88,.16,.72,STONE);b.box(x+1.14,y+.16,z,.78,.85,.29,BRICK);
  reliefAnimal(b,x+1.14,y+.61,z+.19,.52,true);b.box(x+1.14,y+1.04,z,.91,.08,.39,EDGE);
 }
 return{id:'teaching-'+riddle.id,name:riddle.modelLabel||riddle.structureName||riddle.id,source:'educational-proxy',riddleId:riddle.id,vertices:new Float32Array(b.vertices),worldVertices:new Float32Array(b.surfaceVertices),surfaces};
}
const DEFAULT_ROOF_ROUTE={id:'teaching-roof-patrol',width:1.12,points:[[26,4.6,26],[26,4.6,-7],[-26,4.6,-7],[-26,4.6,26],[26,4.6,26]]};
function buildRoofRoute(route,colliders){
 const b=builder(),points=(route.points||[]).map(point),width=finite(route.width,1.12),surfaces=[];
 // A shared mitre at each bend joins both the paving and the brick coping.
 // The final sample of a closed patrol is the first sample again.
 const last=points.length-1,closed=last>1&&Math.hypot(points[0][0]-points[last][0],points[0][2]-points[last][2])<.001;
 function sideOf(a,c){const x=c[0]-a[0],z=c[2]-a[2],l=Math.hypot(x,z)||1;return [-z/l,x/l];}
 const joints=points.map((p,i)=>{
  const prev=i>0?i-1:closed?last-1:0,next=i<last?i+1:closed?1:last;
  const incoming=sideOf(points[prev],p),outgoing=sideOf(p,points[next]);
  if(i===0&&!closed)return outgoing;
  if(i===last&&!closed)return incoming;
  const divisor=1+incoming[0]*outgoing[0]+incoming[1]*outgoing[1];
  return divisor>.1?[(incoming[0]+outgoing[0])/divisor,(incoming[1]+outgoing[1])/divisor]:outgoing;
 });
 const edge=(i,d,h)=>[points[i][0]+joints[i][0]*d,points[i][1]+h,points[i][2]+joints[i][1]*d];
 // Rest the projecting portions on nearby fixed masonry. Bearings start on a
 // real wall face or wall head; streets and door openings below stay clear.
 const walls=(colliders||[]).filter(w=>w.kind==='wall'&&w.maxY>2.45);
 function bearing(x,y,z){
  const underside=y-.28;let seat=null,best=2.05**2;
  for(const w of walls){
   if(w.minY>underside-.3)continue;
   const px=Math.max(w.minX,Math.min(x,w.maxX)),pz=Math.max(w.minZ,Math.min(z,w.maxZ));
   const d=(px-x)**2+(pz-z)**2;
   if(d<best){best=d;seat={x:px,z:pz,top:w.maxY};}
  }
  if(!seat)return;
  const base=Math.min(underside-.62,seat.top-.07);
  if(best<.04)b.box(x,base,z,.22,underside-base+.015,.22,BRICK,[1,0,0]);
  else{
   b.box(seat.x,base,seat.z,.20,underside-base,.20,BRICK,[1,0,0]);
   b.rod([seat.x,underside-.085,seat.z],[x,underside-.085,z],.18,WOOD,[1,0,0]);
   b.rod([seat.x,base+.03,seat.z],[x,underside-.14,z],.13,WOOD,[1,0,0]);
  }
 }
 for(let i=1;i<points.length;i++){
  const a=points[i-1],c=points[i],dx=c[0]-a[0],dz=c[2]-a[2],l=Math.hypot(dx,dz);if(l<.01)continue;
  const half=width/2;
  function strip(d1,h1,d2,h2,col){
   b.quad(edge(i-1,d1,h1),edge(i-1,d2,h2),edge(i,d2,h2),edge(i,d1,h1),col,[1,0,0]);
  }
  strip(-half,0,half,0,STONE);
  strip(half,-.28,-half,-.28,BRICK);
  for(const s of[-1,1]){
   const outer=s*half,inner=s*(half-.12);
   const face=(d1,h1,d2,h2,col)=>s<0?strip(d1,h1,d2,h2,col):strip(d2,h2,d1,h1,col);
   face(outer,-.28,outer,.19,BRICK);
   face(inner,.19,inner,0,BRICK);
   face(outer,.19,outer+s*.018,.235,STONE);
   strip(Math.min(outer+s*.018,inner-s*.012),.235,Math.max(outer+s*.018,inner-s*.012),.235,[.38,.40,.39]);
   face(inner-s*.012,.235,inner,.19,STONE);
  }
  const bays=Math.ceil(l/3);
  for(let j=0;j<bays;j++){const t=j/bays;bearing(a[0]+t*dx,a[1]+t*(c[1]-a[1]),a[2]+t*dz);}
  const axis=Math.abs(dx)>Math.abs(dz)?'x':'z';surfaces.push({minX:Math.min(a[0],c[0])-(axis==='z'?width/2:0),maxX:Math.max(a[0],c[0])+(axis==='z'?width/2:0),minZ:Math.min(a[2],c[2])-(axis==='x'?width/2:0),maxZ:Math.max(a[2],c[2])+(axis==='x'?width/2:0),axis,y0:(axis==='x'?a[0]<c[0]:a[2]<c[2])?a[1]:c[1],y1:(axis==='x'?a[0]<c[0]:a[2]<c[2])?c[1]:a[1],kind:'architecture-roof-teaching-route'});
 }
 return{id:route.id||'teaching-roof-patrol',name:'灰砖巡更道',source:'educational-proxy',vertices:new Float32Array(b.vertices),worldVertices:new Float32Array(b.surfaceVertices),surfaces};
}
function buildEffects(config){
 const b=builder();let rainStreaks=0;
 (config.rainPaths||[]).forEach(path=>{
  let distance=0;const color=path.color||[.3,.83,1],points=(path.points||[]).map(point);
  for(let i=1;i<points.length;i++){
   const a=points[i-1].slice(),c=points[i].slice();a[1]+=.045;c[1]+=.045;const d=c.map((n,k)=>n-a[k]),l=Math.hypot(...d);if(l<.001)continue;
   const horizontal=Math.hypot(d[0],d[2]),side=horizontal>.001?[-d[2]/horizontal,0,d[0]/horizontal]:[1,0,0];
   const at=(p,s)=>p.map((n,k)=>n+side[k]*s),colorAt=color;
   const put=(p,n,color,pms)=>b.vertices.push(...p,...n,...color,...pms);
   const width=path.width||.045,arrowSize=path.arrowSize||.17;
   const quad=[at(a,-width),at(a,width),at(c,width),at(c,-width)],n=normal(quad[0],quad[1],quad[2]);
   [0,1,2,0,2,3].forEach(j=>put(quad[j],n,colorAt,[2,distance+(j>1?l:0),0]));
   const arrows=Math.max(1,Math.floor(l/.9));for(let j=0;j<arrows;j++){
    const t=(j+.65)/arrows,p=a.map((v,k)=>v+d[k]*t),tip=p.map((v,k)=>v+d[k]/l*arrowSize*.94),back=p.map((v,k)=>v-d[k]/l*arrowSize*.70);
    b.tri(at(back,-arrowSize),at(back,arrowSize),tip,[.62,.95,1],[2,distance+l*t,0]);
   }distance+=l;
  }
 });
 (config.riddles||[]).forEach((riddle,index)=>{
  const p=point(riddle.groundAnchor||riddle.focusTarget),radius=.80,segments=32,params=[3,0,index+1];p[1]+=.065;
  for(let i=0;i<segments;i++){const a=i/segments*TAU,c=(i+1)/segments*TAU,at=(t,r)=>[p[0]+Math.cos(t)*r,p[1],p[2]+Math.sin(t)*r];b.quad(at(a,radius-.045),at(a,radius+.045),at(c,radius+.045),at(c,radius-.045),GOLD,params);}
  const focus=point(riddle.focusTarget),size=.42;
  // Small diamond around the actual focal anchor; depth testing keeps it
  // attached to architectural space instead of shining through every wall.
  const diamond=[[focus[0]-size,focus[1],focus[2]],[focus[0],focus[1]+size,focus[2]],[focus[0]+size,focus[1],focus[2]],[focus[0],focus[1]-size,focus[2]]];
  for(let i=0;i<4;i++)b.rod(diamond[i],diamond[(i+1)%4],.035,GOLD,params);
 });
 (config.regions||[]).forEach(region=>{const r=region.bounds;if(!r)return;const p=[[r.minX,.095,r.minZ],[r.maxX,.095,r.minZ],[r.maxX,.095,r.maxZ],[r.minX,.095,r.maxZ]];for(let i=0;i<4;i++)b.rod(p[i],p[(i+1)%4],.065,GOLD,[4,0,0]);});
 (config.rainEmitters||[]).forEach((emitter,index)=>{
  const r=emitter.bounds;if(!r||![r.minX,r.maxX,r.minZ,r.maxZ].every(Number.isFinite)||r.maxX<=r.minX||r.maxZ<=r.minZ)return;
  const y0=finite(emitter.y0,.2),y1=finite(emitter.y1,8);if(y1<=y0)return;
  const count=Math.min(140-rainStreaks,Math.max(0,Math.floor(finite(emitter.count,16)))),speed=Math.max(.1,finite(emitter.speed,6.7)),length=Math.max(.05,finite(emitter.length,.34)),width=Math.max(.005,Math.min(.05,finite(emitter.width,.023))),color=emitter.color||[.55,.70,.82];
  for(let i=0;i<count;i++){
   // Reproducible low-discrepancy placement avoids a random rain rebuild when
   // weather changes. One quad per streak = two triangles, capped at 140.
   const seed=(i*.61803398875+index*.2718281828+.113)%1,
    x=r.minX+(r.maxX-r.minX)*((i*.754877666+index*.313+.17)%1),
    z=r.minZ+(r.maxZ-r.minZ)*((i*.569840291+index*.193+.23)%1),angle=(i*.73+index*.47)*TAU,
    dx=Math.cos(angle)*width/2,dz=Math.sin(angle)*width/2,
    corners=[[x-dx,0,z-dz],[x+dx,0,z+dz],[x+dx,length,z+dz],[x-dx,length,z-dz]];
   [0,1,2,0,2,3].forEach(j=>b.vertices.push(...corners[j],y1,speed,0,...color,5,y0,seed));
   rainStreaks++;
  }
 });
 return{vertices:new Float32Array(b.vertices),rainStreaks,rainTriangles:rainStreaks*2};
}
function buildArchitectureFXData(config){
 config=config||{};const proxies=(config.riddles||[]).filter(r=>r.proxy).map(buildProxy),route=buildRoofRoute(config.roofRoute||DEFAULT_ROOF_ROUTE,config.roofBearingWalls);
 const opaqueLength=proxies.reduce((sum,m)=>sum+m.vertices.length,0),opaque=new Float32Array(opaqueLength);let cursor=0;for(const mesh of proxies){opaque.set(mesh.vertices,cursor);cursor+=mesh.vertices.length;}
 const effectData=buildEffects(config),effects=effectData.vertices,surfaces=proxies.flatMap(p=>p.surfaces);
 return{opaque,roof:route.vertices,effects,proxyMeshes:proxies.concat([route]),surfaces,roofSurfaces:route.surfaces,roofRoute:config.roofRoute||DEFAULT_ROOF_ROUTE,
  stats:{source:'educational-proxy',opaqueTriangles:opaque.length/STRIDE/3,roofTriangles:route.vertices.length/STRIDE/3,effectTriangles:effects.length/STRIDE/3,rainStreaks:effectData.rainStreaks,rainTriangles:effectData.rainTriangles,triangles:(opaque.length+route.vertices.length+effects.length)/STRIDE/3}};
}
function createArchitectureFX(gl,config){
 config=config||{};const data=buildArchitectureFXData(config),state={scan:false,weather:'sunny',unlocked:[],currentId:'',mode:'ground',completion:false};
 let program=null,vertex=null,fragment=null,destroyed=false,supported=false,buffers=[],attributes=[],uniforms={},surfaceHandles=[];
 const release=()=>{for(const b of buffers)if(b.buffer)gl.deleteBuffer(b.buffer);buffers=[];if(program){gl.deleteProgram(program);program=null;}if(vertex){gl.deleteShader(vertex);vertex=null;}if(fragment){gl.deleteShader(fragment);fragment=null;}};
 try{
  const compile=(kind,source)=>{const shader=gl.createShader(kind);if(kind===gl.VERTEX_SHADER)vertex=shader;else fragment=shader;if(!shader)throw new Error('Architecture shader allocation failed');gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('Architecture shader failed');return shader;};
  compile(gl.VERTEX_SHADER,VERTEX);compile(gl.FRAGMENT_SHADER,FRAGMENT);program=gl.createProgram();if(!program)throw new Error('Architecture program unavailable');gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Architecture link failed');
  attributes=['aPosition','aNormal','aColor','aParams'].map(name=>gl.getAttribLocation(program,name));if(attributes.some(n=>n<0))throw new Error('Architecture attributes unavailable');
  ['uViewProjection','uTime','uWeather','uScan','uCurrent','uCompletion','uUnlockedA','uUnlockedB'].forEach(name=>{uniforms[name]=gl.getUniformLocation(program,name);if(uniforms[name]===null)throw new Error('Architecture uniform unavailable');});
  for(const [kind,vertices]of[['opaque',data.opaque],['roof',data.roof],['effects',data.effects]])if(vertices.length){const buffer=gl.createBuffer();if(!buffer)throw new Error('Architecture buffer unavailable');buffers.push({kind,buffer,count:vertices.length/STRIDE});gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);}
  gl.deleteShader(vertex);vertex=null;gl.deleteShader(fragment);fragment=null;supported=true;
 }catch(error){release();}
 const ids=(config.riddles||[]).map(r=>r.id),enabled=new Float32Array(6);
 let effectsVisible=false;
 function activeBatch(batch){
  if(batch.kind==='effects')return effectsVisible;
  return batch.kind!=='roof'||state.mode==='roof';
 }
 return{
  supported,stats:data.stats,surfaces:data.surfaces,roofSurfaces:data.roofSurfaces,roofRoute:data.roofRoute,
  getMeshData(){return data;},getProxyMeshes(){return data.proxyMeshes;},
  setSurfaceRenderer(viewer){
   if(destroyed||surfaceHandles.length||!viewer||!viewer.registerSupplementalSurface)return false;
   for(const [kind,mesh]of[['opaque',data.opaque],['roof',data.roof]]){
    if(!mesh.length)continue;
    const handle=viewer.registerSupplementalSurface(mesh,{enabled:kind!=='roof'||state.mode==='roof'});
    if(handle){
     surfaceHandles.push({kind,handle});
     // Once the shared opaque pipeline owns this mesh, release its old FX
     // vertex buffer. Keep only the CPU authoring vertices for debug picking.
     const old=buffers.find(batch=>batch.kind===kind);
     if(old){gl.deleteBuffer(old.buffer);buffers=buffers.filter(batch=>batch!==old);}
    }
   }
   return surfaceHandles.length>0;
  },
  setState(next){
   if(destroyed||!next)return;for(const key of['scan','weather','currentId','mode','completion'])if(next[key]!==undefined)state[key]=next[key];
   if(next.unlocked!==undefined)state.unlocked=next.unlocked instanceof Set?Array.from(next.unlocked):Array.isArray(next.unlocked)?next.unlocked.slice():Object.keys(next.unlocked||{}).filter(k=>next.unlocked[k]);
   enabled.fill(0);for(let i=0;i<Math.min(6,ids.length);i++)enabled[i]=state.unlocked.includes(ids[i])?1:0;
   effectsVisible=state.scan||state.completion||ids.includes(state.currentId)||enabled.some(Boolean)||
    state.weather==='rain'||state.weather==='rainy'||state.weather===true;
   for(const entry of surfaceHandles)entry.handle.setEnabled(entry.kind!=='roof'||state.mode==='roof');
  },
  render(frame,time){
   if(!buffers.some(activeBatch))return{triangles:0,drawCalls:0};
   const matrix=frame&&frame.viewProjection||frame;if(destroyed||!supported||!matrix||matrix.length!==16||!Array.from(matrix).every(Number.isFinite))return{triangles:0,drawCalls:0};
   const previous={depth:gl.isEnabled?gl.isEnabled(gl.DEPTH_TEST):true,blend:gl.isEnabled?gl.isEnabled(gl.BLEND):false,cull:gl.isEnabled?gl.isEnabled(gl.CULL_FACE):false,write:gl.DEPTH_WRITEMASK!==undefined?gl.getParameter(gl.DEPTH_WRITEMASK):true};
   if(gl.BLEND_SRC_RGB!==undefined)previous.blendFactors=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(key=>gl.getParameter(key));
   gl.useProgram(program);gl.uniformMatrix4fv(uniforms.uViewProjection,false,matrix);gl.uniform1f(uniforms.uTime,((finite(time,0)%80)+80)%80);gl.uniform1f(uniforms.uWeather,state.weather==='rain'||state.weather==='rainy'||state.weather===true?1:0);gl.uniform1f(uniforms.uScan,state.scan?1:0);gl.uniform1f(uniforms.uCurrent,ids.indexOf(state.currentId)+1);gl.uniform1f(uniforms.uCompletion,state.completion?1:0);gl.uniform3fv(uniforms.uUnlockedA,enabled.subarray(0,3));gl.uniform3fv(uniforms.uUnlockedB,enabled.subarray(3,6));
   gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);let triangles=0,drawCalls=0;
   try{
    for(const batch of buffers){if(!activeBatch(batch))continue;if(batch.kind==='effects'){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}else{gl.disable(gl.BLEND);gl.depthMask(true);}
     gl.bindBuffer(gl.ARRAY_BUFFER,batch.buffer);for(let i=0;i<attributes.length;i++){gl.enableVertexAttribArray(attributes[i]);gl.vertexAttribPointer(attributes[i],3,gl.FLOAT,false,STRIDE*4,i*12);}
     gl.drawArrays(gl.TRIANGLES,0,batch.count);triangles+=batch.count/3;drawCalls++;
    }
   }finally{
    gl.depthMask(previous.write);for(const [flag,on]of[[gl.DEPTH_TEST,previous.depth],[gl.BLEND,previous.blend],[gl.CULL_FACE,previous.cull]])on?gl.enable(flag):gl.disable(flag);
    if(previous.blendFactors){if(gl.blendFuncSeparate)gl.blendFuncSeparate(...previous.blendFactors);else gl.blendFunc(previous.blendFactors[0],previous.blendFactors[1]);}
    for(const attr of attributes)gl.disableVertexAttribArray(attr);
   }
   return{triangles,drawCalls};
  },
  destroy(){if(destroyed)return;destroyed=true;supported=false;surfaceHandles.forEach(entry=>entry.handle.destroy());surfaceHandles=[];release();}
 };
}
module.exports={createArchitectureFX,buildArchitectureFXData,DEFAULT_ROOF_ROUTE};
