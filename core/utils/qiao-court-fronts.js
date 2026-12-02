'use strict';

// Informed by the official 在中堂 courtyard photograph and the June 2025
// Qiao Family Compound photographs (162446 and 162816, Wikimedia Commons).
// Frontages are fitted to the game's existing bays, gates and walking widths.
const {lantern}=require('./qiao-photo-details');
const timber=[.32,.185,.119],grey=[.42,.435,.42],ashlar=[.58,.57,.52];
const roofTile=[.27,.295,.29],roll=[.37,.40,.385],paper=[.46,.424,.318];

function tiledHood(api,width,depth,eave,rise){
 const {quad,box}=api,half=width/2;
 // Two shallow concave slopes. The last few tiles lift slightly at each end.
 for(const side of [-1,1]){
  const strips=Math.ceil(width/.26);
  for(let i=0;i<strips;i++){
   const l=-half+width*i/strips,r=-half+width*(i+1)/strips;
   const point=(x,t,lift=0)=>[x,eave+rise*(1-t)**1.65+.14*(Math.abs(x)/half)**6*t+lift,side*t*depth/2];
   for(const [a,b] of [[0,.55],[.55,1]]){
    const slope=(x0,x1,lift,c)=>side>0?
     quad(point(x0,b,lift),point(x1,b,lift),point(x1,a,lift),point(x0,a,lift),c):
     quad(point(x0,a,lift),point(x1,a,lift),point(x1,b,lift),point(x0,b,lift),c);
    slope(l,r,0,roofTile);slope(l,l+.041,.021,roll);
   }
   const edgeL=point(l,1),edgeR=point(r,1);
   quad(edgeL,edgeR,[r,edgeR[1]-.095,edgeR[2]],[l,edgeL[1]-.095,edgeL[2]],timber);
  }
 }
 box(0,eave-.14,0,width-.16,.13,depth-.18,timber);
 box(0,eave+rise-.012,0,width+.10,.10,.15,grey);
}

function gateFront(api,width,gate){
 const {at,box}=api,centerW=gate+1.20,sideW=(width-centerW)/2;
 // The outer face follows the masonry already delimiting the lane.
 for(const side of [-1,1]){
  at(side*(centerW+sideW)/2,-.17,0,()=>{
   box(0,2.71,0,sideW,.36,.31,grey);
   tiledHood(api,sideW+.04,1.15,3.06,.30);
  });
  box(side*(gate/2+.18),.06,0,.32,2.66,.22,grey,'wall');
  box(side*(gate/2+.21),.06,0,.38,.29,.24,ashlar,'wall');
  box(side*(gate/2+.18),2.47,.04,.47,.18,.57,timber);
 }
 box(0,2.64,0,centerW-.25,.68,.60,grey);
 box(0,2.63,.33,centerW-.24,.10,.14,ashlar);
 box(0,2.88,.322,1.04,.32,.05,timber);
 box(0,2.92,.354,.94,.22,.025,ashlar);
 tiledHood(api,centerW+.23,1.83,3.35,.47);
}

function crossGate(api,span){
 const {box,quad,obstacle}=api,r=1.16,spring=1.95,top=3.43,d=.60;
 const outer=r+.15,wing=span/2-outer;
 for(const side of [-1,1]){
  box(side*(outer+wing/2),.045,0,wing,top-.045,d,grey,'wall');
  box(side*(r+.075),.045,0,.15,spring-.045,d,ashlar);
  obstacle(side*(r+.075),.045,0,.15,top-.045,d,'wall');
  box(side*(r+.10),.05,0,.18,.34,d+.07,ashlar);
 }
 // Extruded arch ring and spandrels. Below the spring line the opening
 // retains its full width, including the collision envelope at eye height.
 for(let i=0;i<16;i++){
  const a=Math.PI*i/16,b=Math.PI*(i+1)/16;
  const v=(angle,radius,z)=>[radius*Math.cos(angle),spring+radius*Math.sin(angle),z];
  for(const side of [-1,1]){
   const z=side*d/2,P=v(a,r,z),Q=v(b,r,z),A=v(a,r+.15,z),B=v(b,r+.15,z);
   const face=(a,b,c,d,color)=>side>0?quad(d,c,b,a,color):quad(a,b,c,d,color);
   face(P,Q,B,A,i%3===1?ashlar:grey);
   face(A,B,[B[0],top,z],[A[0],top,z],grey);
  }
  quad(v(a,r,d/2),v(b,r,d/2),v(b,r,-d/2),v(a,r,-d/2),ashlar);
  const x0=r*Math.cos(a),x1=r*Math.cos(b),y=spring+r*Math.min(Math.sin(a),Math.sin(b));
  obstacle((x0+x1)/2,y,0,x0-x1,top-y,d,'wall');
 }
 box(0,top-.02,0,span+.06,.10,d+.14,ashlar);
 tiledHood(api,span+.14,.99,top+.13,.31);
}

function hallEntrance(api,front,span,extraHeight=0){
 const {at,box}=api;
 at(0,front+.48,0,()=>{

  for(const sign of [-1,1]){
   const x=sign*(span/2-.46);
   box(x,.05,.10,.27,.28,.27,ashlar,'wall');
   box(x,.33,.10,.16,2.05+extraHeight,.16,timber,'wall');
   box(x,2.36+extraHeight,.11,.36,.16,.42,timber);
  }
  for(const sign of [-1,1])lantern(api,sign*(span/2-.60),2.10+extraHeight,.38,.84);
  box(0,2.51+extraHeight,.10,span-.46,.22,.27,timber);
  tiledHood(api,span,1.48,2.88+extraHeight,.44);
 });
}

function upperGallery(api,w,d,bottom,top){
 const {box,at}=api,front=d/2,depth=.84,z=front+depth-.13;
 const bays=w<8?3:5,span=w-.36,pitch=span/bays;
 box(0,bottom,front,w,top-bottom,.19,timber,'upper-wall');
 box(0,bottom,front+depth/2,w+.03,.17,depth+.08,ashlar);
 for(let i=0;i<bays;i++){
  const x=-span/2+pitch*(i+.5);
  box(x,bottom+.48,front+.12,pitch*.84,top-bottom-.78,.05,paper);
  for(let k=1;k<6;k++)box(x+pitch*.84*(k/6-.5),bottom+.46,front+.16,.042,top-bottom-.73,.055,timber);
  for(const y of [.63,1.06,1.15,1.85,1.94,top-bottom-.48])box(x,bottom+y,front+.16,pitch*.85,.04,.055,timber);
  const cell=pitch*.84/6;
  for(let k=0;k<6;k++){
   const cx=x+(k-2.5)*cell,y=bottom+1.50;
   for(const side of [-1,1]){
    box(cx+side*cell*.25,y-.12,front+.17,.027,.24,.042,timber);
    box(cx,y+side*.12,front+.17,cell*.5,.027,.042,timber);
   }
  }
  lantern(api,x,top-.88,z-.02,1.02);
  box(x,bottom+.18,z,pitch-.05,.46,.13,ashlar);
  box(x,bottom+.26,z+.076,pitch-.27,.25,.025,grey);
 }
 for(let i=0;i<=bays;i++){
  const x=-span/2+i*pitch;
  box(x,bottom+.14,z,.14,top-bottom-.20,.14,timber);
  box(x,top-.34,z,.52,.15,.24,timber);
 }
 box(0,bottom+.64,z,w,.10,.19,ashlar);
 box(0,top-.21,z,w,.17,.24,timber);
 // A roof over the balcony meets the high main roof, with its own drip edge.
 at(0,front+.38,0,()=>tiledHood(api,w+.20,1.25,top-.03,.24));
}

// Low inward-facing bays complete the front of a long rear court. The gap
// between them remains the main approach, and one can walk under each eave.
function entryBays(api,width){
 const {box,at}=api,opening=2.65,bay=(width-opening)/2;
 for(const side of [-1,1]){
  at(side*(opening+bay)/2,0,0,()=>{
   box(0,.05,.68,bay,2.70,.20,grey,'wall');
   for(const sign of [-1,1]){
    box(sign*(bay/2-.09),.05,0,.18,2.64,1.51,grey,'wall');
    box(sign*bay*.24,.05,-.59,.25,.20,.25,ashlar,'wall');
    box(sign*bay*.24,.25,-.59,.14,2.24,.14,timber,'wall');
   }
   box(0,2.47,-.59,bay,.20,.21,timber);
   tiledHood(api,bay+.10,1.83,2.76,.50);
  });
 }
}
// Half-round cover tiles share their profile across each roof strip. The drip
// tile hangs between adjacent rolls and closes the eave when seen from below.
function cappedRoofRow(api,width,spacing,point,stops){
 const {quad,tri}=api,count=Math.max(2,Math.round(width/spacing)),pitch=width/count;
 const radius=Math.min(.082,pitch*.34),arc=[[-1,0],[-.707,.707],[0,1],[.707,.707],[1,0]];
 const tip=(x,h)=>point(x,1,h);
 for(let i=0;i<count;i++){
  const x=-width/2+(i+.5)*pitch;
  const rim=(k,t)=>point(x+arc[k][0]*radius,t,arc[k][1]*radius+.01);
  for(let s=1;s<stops.length;s++)for(let j=0;j<4;j++){
   const a=stops[s-1],b=stops[s];
   quad(rim(j,b),rim(j+1,b),rim(j+1,a),rim(j,a),j===1||j===2?roll:roofTile);
  }
  for(let j=0;j<4;j++)tri(tip(x,.009),rim(j+1,1),rim(j,1),grey);
  if(i+1<count){
   const a=x+radius,b=x+pitch-radius,mid=(a+b)/2;
   quad(tip(a,-.040),tip(b,-.040),tip(b,.003),tip(a,.003),grey);
   tri(tip(a,-.040),tip(mid,-.083),tip(b,-.040),roll);
  }
 }
}
function wingEaves(api,w,front,h,projection=.87,roundTiles=false){
 const {box,quad}=api,start=front+.065,end=front+projection,left=-w/2,right=w/2;
 const y=z=>h+.035-.22*(z-start)/(end-start);
 quad([left,y(end),end],[right,y(end),end],[right,y(start),start],[left,y(start),start],roofTile);
 if(roundTiles)api.markMaterial(2,()=>cappedRoofRow(api,w,.24,(x,t,lift)=>{
  const z=start+(end-start)*t;return [x,y(z)+lift,z];
 },[0,1]));
 const rolls=Math.max(3,Math.round(w/.32));
 for(let i=0;i<rolls;i++){
  const x=left+(i+.5)*w/rolls;
  if(!roundTiles)quad([x-.025,y(end)+.02,end],[x+.025,y(end)+.02,end],[x+.025,y(start)+.02,start],[x-.025,y(start)+.02,start],roll);
  // Exposed rafter ends are read from below on the approach to the hall.
  box(x,y(end)-(roundTiles?.14:.105),end-(roundTiles?.23:.19),.077,.095,.38,timber);
 }
 box(0,y(end)-.12,(end+start)/2,w,.06,end-start-.14,timber);
 box(0,y(end)-.10,end-.085,w,.085,.09,roofTile);
 for(const sign of [-1,1]){
  box(sign*w*.36,h-.39,front+projection*.37,.14,.13,projection*.61,timber);
  box(sign*w*.36,h-.26,front+projection*.52,.20,.12,projection*.80,timber);
 }
}
// Round stone plinth and timber shaft share an axis and a single standing obstacle.
function verandaColumn(api,x,z){
 const {quad,obstacle}=api;
 const profile=[[.05,.176],[.105,.20],[.22,.205],[.32,.16],[.35,.145],[2.52,.12]];
 const shaft=[.255,.151,.104];
 function band(row){
  const [y0,r0]=profile[row-1],[y1,r1]=profile[row];
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
   const v=(angle,y,r)=>[x+r*Math.cos(angle),y,z+r*Math.sin(angle)];
   quad(v(b,y0,r0),v(a,y0,r0),v(a,y1,r1),v(b,y1,r1),row===5?shaft:ashlar);
  }
 }
 api.markMaterial(2,()=>{for(let row=1;row<5;row++)band(row);});
 band(5);
 obstacle(x,.05,z,.40,2.47,.40,'gallery-column');
}

// Lean-to roof with an exposed underside, half-round tile rolls and painted brackets.
// Its rear edge sits against the hall; the two short return roofs stand on both rows.
function paintedVeranda(api,width,depth,bays,freestanding=false){
 const {box,quad}=api;
 const half=width/2,rear=-depth/2,front=depth/2,postZ=front-.24;
 const beam=[.21,.27,.223],ochre=[.54,.379,.215];
 const y=t=>2.81+.29*(1-t)**1.6;
 const at=(x,t,lift=0)=>[x,y(t)+lift,rear+depth*t];
 for(const [a,b] of [[0,.55],[.55,1]]){
  quad(at(-half,b),at(half,b),at(half,a),at(-half,a),roofTile);
  quad(at(-half,a,-.08),at(half,a,-.08),at(half,b,-.08),at(-half,b,-.08),timber);
 }
 api.markMaterial(2,()=>cappedRoofRow(api,width,.24,at,[0,.55,1]));
 const tiles=Math.max(4,Math.round(width/.24));
 for(let i=0;i<tiles;i+=2)box(-half+width*(i+.5)/tiles,2.69,front-.17,.075,.09,.24,timber);
 for(const side of [-1,1]){
  const x=side*half;
  for(const [a,b] of [[0,.55],[.55,1]]){
   const edge=[at(x,a),at(x,b),at(x,b,-.08),at(x,a,-.08)];
   quad(...(side>0?edge:edge.reverse()),roofTile);
  }
 }
 box(0,2.73,front-.055,width,.11,.11,timber);
 const pitch=(width-.55)/bays;
 for(const z of freestanding?[postZ,rear+.22]:[postZ]){
  api.markMaterial(7,()=>box(0,2.49,z,width-.14,.23,.21,beam));
  if(z<0)box(0,2.71,z,width-.16,.26,.18,timber);
  box(0,2.52,z+.112,width-.18,.025,.012,ochre);
  for(let i=0;i<=bays;i++){
   const x=-(width-.55)/2+i*pitch;
   verandaColumn(api,x,z);
   for(const side of [-1,1]){
    if((i===0&&side<0)||(i===bays&&side>0))continue;
    // Stepped and angled outline of the sparrow brace under each beam.
    const edge=z+.115;
    const p=(dx,y)=>[x+side*dx,y,edge];
    const brace=[p(.10,2.49),p(.10,2.22),p(.34,2.35),p(.50,2.49)];
    api.markMaterial(7,()=>quad(...(side>0?brace:brace.reverse()),beam));
    const fret=[[.135,2.46],[.135,2.305],[.24,2.36],[.24,2.435],[.33,2.435],[.33,2.41]];
    for(let k=1;k<fret.length;k++){
     const [ax,ay]=fret[k-1],[bx,by]=fret[k],len=Math.hypot(bx-ax,by-ay);
     const dx=(ay-by)*.008/len,dy=(bx-ax)*.008/len;
     const strip=[p(ax+dx,ay+dy),p(ax-dx,ay-dy),p(bx-dx,by-dy),p(bx+dx,by+dy)];
     for(const v of strip)v[2]+=.005;
     quad(...(side>0?strip:strip.reverse()),ochre);
    }
   }
  }
 }
 if(!freestanding){
  for(const side of [-1,1])lantern(api,side*(pitch/2-.33),2.01,postZ,.84);
 }
}
function courtPavement(api,w,d,wingDepth){
 const {quad,markMaterial}=api,wall=w/2-wingDepth-.09;
 // Cut the kerbstones directly into the horizontal surface at walking height.
 const inner=wall-.43,xCuts=[-w/2,-wall,-inner,inner,wall,w/2],widthLimit=2.5;
 for(let i=1;i<xCuts.length;i++){
  const a=xCuts[i-1],b=xCuts[i],kerb=i===2||i===4;
  const cols=Math.ceil((b-a)/widthLimit),rows=Math.ceil(d/(kerb?.93:2.35));
  markMaterial(kerb?2:12,()=>{
   for(let j=0;j<rows;j++){
    const z0=-d/2+d*j/rows,z1=z0+d/rows;
    for(let k=0;k<cols;k++){
     const l=a+(b-a)*k/cols,r=a+(b-a)*(k+1)/cols;
     const p=(x,z)=>[x,.040,z];
     const top=(from,to,col)=>quad(p(l,to),p(r,to),p(r,from),p(l,from),col);
     const edge=kerb?z1-.012:z1;
     top(z0,edge,kerb?[.48,.49,.46]:[.40,.426,.423]);
     if(kerb)top(edge,z1,[.24,.255,.25]);
    }
   }
  });
 }
}

function ironVat(api){
 const {quad,tri,obstacle}=api,segments=20;
 const iron=[.145,.153,.147],rubbed=[.33,.248,.157],interior=[.097,.11,.106];
 // Turn the section back on itself to form an actual lip and inner wall.
 const section=[[.28,.050],[.29,.11],[.34,.13],[.435,.36],[.46,.54],[.45,.595],
  [.475,.608],[.472,.635],[.421,.642],[.414,.612],[.421,.535],[.408,.44]];
 const vertex=(ring,angle)=>[ring[0]*Math.cos(angle),ring[1],ring[0]*Math.sin(angle)];
 for(let i=0;i<segments;i++){
  const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
  for(let j=1;j<section.length;j++){
   const s=section[j-1],t=section[j];
   quad(vertex(s,b),vertex(s,a),vertex(t,a),vertex(t,b),j===8?rubbed:j>8?interior:iron);
  }
  tri([0,.44,0],vertex(section[11],b),vertex(section[11],a),[.109,.149,.146]);
 }
 // Three bands approximate the circular belly without clipping its corners
 // into the player's walking lane.
 for(const [z,depth,width] of [[-.3375,.275,.69],[0,.40,.95],[.3375,.275,.69]]){
  obstacle(0,.05,z,width,.595,depth,'furniture');
 }
}
module.exports={gateFront,crossGate,hallEntrance,upperGallery,entryBays,wingEaves,paintedVeranda,courtPavement,ironVat};
