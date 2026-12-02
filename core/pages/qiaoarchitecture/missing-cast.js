'use strict';

// Metres, feet at y=0, looking down local -Z. The renderer uploads each finished
// figure once. Negative values in the last channel are exclusive to these actors.
const RIGID=-1, LEG=-2, ARM=-3, HEM=-4, LAMPLIGHT=-5;
const TAU=Math.PI*2;
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,n)=>a.map(v=>v*n);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const unit=a=>scale(a,1/(Math.hypot(...a)||1));
const rgb=hex=>[16,8,0].map(shift=>((hex>>shift)&255)/255);
const palette={
 ink:0x262729, shoe:0x302e30, sole:0x706758, brass:0xb29958, brassLight:0xd3b67a,
 paper:0xd6c9a5, hair:0x302c2b, eye:0x312a27, lid:0x976955, lips:0x996451
};
const CAST={
 SN_QIAN: {height:.974, width:.97, lean:0, face:.96, coat:0x783f36, edge:0x432f30, trim:0xaa8260, robe:0x514046, pants:0x3a363a, skin:0xd3a181,hair:0x322b29},
 SN_CUI: {height:.942, width:.91, lean:.068, face:.91, coat:0x57716d, edge:0x324c4c, trim:0x9fae94, robe:0x49605e, pants:0x424746, skin:0xcda17f,hair:0x747069},
 SN_QIAO: {height:.994, width:1.005, lean:.012, face:.99, coat:0x354c61, edge:0x233342, trim:0xc4a468, robe:0x2b3e50, pants:0x33373e, skin:0xd4a483,hair:0x2c2523},
 ARCH_ZHAO: {height:.982, width:.98, lean:.008, face:.97, coat:0x6e472f, edge:0x3f2618, trim:0xb8965c, robe:0x4c362c, pants:0x342f30, skin:0xd2a482,hair:0x2f2926},
 ARCH_SHEN: {height:.958, width:.95, lean:.052, face:.94, coat:0x3d5563, edge:0x253844, trim:0x9a9f86, robe:0x364752, pants:0x3a3f42, skin:0xc99a78,hair:0x5c5750},
 ARCH_QIAO: {height:1.002, width:1.01, lean:.010, face:.99, coat:0x2f4e5c, edge:0x1e3540, trim:0xc9a96e, robe:0x263f4b, pants:0x31363c, skin:0xd6aa89,hair:0x2a2321},
 ARCH_GUARD: {height:1.01, width:1.075, lean:.004, face:1.085, coat:0x4c596b, edge:0x303b4b, trim:0x869298, robe:0x525864,pants:0x454956,skin:0xc28b69,hair:0x342e2a},
 SN_GUARD: {height:1.01, width:1.075, lean:.004, face:1.085, coat:0x4c596b, edge:0x303b4b, trim:0x869298, robe:0x525864,pants:0x454956,skin:0xc28b69,hair:0x342e2a},
 rescued: {height:.978, width:1.055, lean:.08, face:1.035, coat:0x435b72, edge:0x2f4052, trim:0x9ea7a0, robe:0x596b73,pants:0x3b4249,skin:0xd0aa8f,hair:0xb5afa3}
};
const LAMP_CENTER=[-.327,.72,-.199];
function transform(p,style){
 return [p[0]*style.width,p[1]*style.height,p[2]-Math.max(0,p[1]-.96)*style.lean];
}
// Same local anchor as the luminous paper in the guard's grip.
const guardLamp=transform(LAMP_CENTER,CAST.SN_GUARD);
function positionGuardLight(light,actor){
 const angle=actor.yaw+Math.PI,c=Math.cos(angle),s=Math.sin(angle);
 light.x=actor.x+c*guardLamp[0]+s*guardLamp[2];
 light.y=actor.y+actor.bob+guardLamp[1];
 light.z=actor.z-s*guardLamp[0]+c*guardLamp[2];
}
function sculpt(style){
 const vertices=[];
 let makingHead=false;
 function surface(sourceRings,material,joint){
  if(makingHead)joint=-1.5;
  const rings=sourceRings.map(r=>r.map(p=>transform(p,style)));
  const pts=rings.flat(),n=rings[0].length,normals=pts.map(()=>[0,0,0]),t=[],color=rgb(material);
  const center=r=>scale(r.reduce(add,[0,0,0]),1/n);
  const outward=sub(rings[0][0],center(rings[0]));
  const reverse=dot(cross(sub(rings[1][0],rings[0][0]),sub(rings[0][1],rings[0][0])),outward)<0;
  function face(a,b,c){
   if(reverse)[b,c]=[c,b];
   const normal=cross(sub(pts[b],pts[a]),sub(pts[c],pts[a]));
   if(dot(normal,normal)<1e-22)return;
   for(const j of [a,b,c])normals[j]=add(normals[j],normal);
   t.push(a,b,c);
  }
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<n;i++){
   const a=k*n+i,b=k*n+(i+1)%n;
   face(a,a+n,b+n);face(a,b+n,b);
  }
  const smooth=normals.map(unit);
  for(let i=0;i<t.length;i+=3){
   const a=t[i],b=t[i+1],c=t[i+2];
   const plane=cross(sub(pts[b],pts[a]),sub(pts[c],pts[a]));
   for(const j of [a,b,c])vertices.push(...pts[j],...(dot(plane,smooth[j])>0?smooth[j]:unit(plane)),...color,joint);
  }
  // Flat end caps have their own normals so collars, cuffs and soles keep a crisp edge.
  for(const end of [0,rings.length-1]){
   const r=rings[end],origin=center(r),out=sub(origin,center(rings[end===0?1:end-1]));
   for(let i=0;i<n;i++){
    let a=r[i],b=r[(i+1)%n];
    let normal=unit(cross(sub(a,origin),sub(b,origin)));
    if(dot(normal,out)<0){[a,b]=[b,a];normal=scale(normal,-1);}
    for(const p of [origin,a,b])vertices.push(...p,...normal,...color,joint);
   }
  }
 }
 // A section is [height, half width, half depth, centre Z, centre X].
 function loft(rows,color,sides=12,joint=RIGID,pleat=0){
  surface(rows.map(([y,w,d,z=0,x=0],k)=>Array.from({length:sides},(_,i)=>{
   const a=TAU*i/sides,fold=1+pleat*Math.cos(6*a)*(1-k/rows.length);
   return [x+Math.sin(a)*w*fold,y,z-Math.cos(a)*d*fold];
  })),color,joint);
 }
 function oval(x,y,z,w,h,d,color,joint=RIGID,sides=10){
  const small=Math.max(w,h,d)<.035;
  const rings=small?[[-.94,.30],[0,1],[.94,.30]]:[[-.98,.19],[-.72,.70],[0,1],[.72,.70],[.98,.19]];
  loft(rings.map(([b,r])=>[y+h*b,w*r,d*r,z,x]),color,small?Math.min(sides,8):sides,joint);
 }
 // Sweep an elliptical section along a sketched centreline. Stable axes keep flattened
 // sleeves and book parts oriented even when the elbow bends towards the camera.
 function sweep(points,widths,depths,color,joint=RIGID,sides=8,axes=[]){
  const guide=Math.abs(unit(sub(points[points.length-1],points[0]))[2])>.82?[0,1,0]:[0,0,1];
  surface(points.map((p,i)=>{
   const axis=unit(axes[i]||sub(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]));
   const u=unit(cross(axis,guide)),v=cross(axis,u);
   return Array.from({length:sides},(_,j)=>{
    const a=TAU*j/sides;
    return add(p,add(scale(u,widths[i]*Math.cos(a)),scale(v,depths[i]*Math.sin(a))));
   });
  }),color,joint);
 }
 function cord(points,r,color,joint=RIGID,sides=5){
  const sizes=points.map(()=>r);sweep(points,sizes,sizes,color,joint,sides);
 }
 function hoop(x,y,z,w,h,r,color){
  const pts=Array.from({length:17},(_,i)=>[x+Math.cos(i*TAU/16)*w,y+Math.sin(i*TAU/16)*h,z]);
  // The guide for a closed stroke must be its plane normal, including at the seam.
  surface(pts.map((p,i)=>Array.from({length:5},(_,j)=>{
   const a=TAU*i/16,b=TAU*j/5;
   return [p[0]+r*Math.cos(b)*Math.cos(a),p[1]+r*Math.cos(b)*Math.sin(a),z+r*Math.sin(b)];
  })),color,RIGID);
 }
 function slab(x,y,z,w,h,d,color,joint=RIGID){
  surface([y-h/2,y+h/2].map(v=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>[x+i*w/2,v,z+j*d/2])),color,joint);
 }
 return {surface,loft,oval,sweep,cord,hoop,slab,startHead(){makingHead=true;},finish:()=>new Float32Array(vertices)};
}
function bootsAndTrousers(g,s,guard){
 for(const side of [-1,1]){
  const x=side*(guard?.102:.087);
  g.loft([[.095,.055,.064,.015,x],[.27,.073,.071,.02,x],[.46,.084,.091,.016,x],[.60,.091,.097,.008,x],[.80,.106,.11,0,x]],s.pants,10,LEG);
  g.loft([[0,.065,.115,-.038,x],[.022,.073,.124,-.043,x],[.038,.072,.123,-.043,x]],palette.sole,12,LEG);
  g.loft([[.036,.072,.122,-.043,x],[.062,.073,.123,-.044,x],[.091,.065,.097,-.027,x],[.123,.058,.062,0,x]],palette.shoe,12,LEG);
  if(guard){
   g.loft([[.11,.059,.067,0,x],[.35,.081,.078,.014,x],[.405,.084,.084,.016,x]],s.edge,10,LEG);
   for(const y of [.16,.225,.29,.355]){
    const r=.063+(y-.16)*.09;
    g.loft([[y,r+.003,r+.008,.011,x],[y+.018,r+.004,r+.01,.011,x]],s.trim,10,LEG);
   }
  }
 }
}
function robes(g,s,id){
 const guard=id==='SN_GUARD'||id==='ARCH_GUARD',merchant=id==='SN_QIAN'||id==='ARCH_ZHAO',elder=id==='rescued';
 const hem=guard?.65:merchant?.28:elder?.32:.265;
 const bottom=merchant?.839:guard?.716:elder?.396:.295;
 // Stop the under-robe just inside the outer hem: two whole concentric coats would
 // break through one another when their folds swing in opposite directions.
 g.loft([[hem,.196,.138],[(hem+bottom)/2,.198,.14],[bottom+.019,.193,.136]],s.robe,18,HEM,.047);
 g.loft([[bottom,.207,.155],[bottom+.028,.21,.153],[.91,.185,.148],[1.04,.18,.138],[1.23,.207,.151],[1.337,.226,.141],[1.40,.163,.117],[1.422,.092,.088]],s.coat,18,HEM,.037);
 g.loft([[1.395,.101,.102],[1.418,.10,.096],[1.472,.091,.09]],s.edge,14);
 g.loft([[1.454,.094,.092],[1.468,.093,.091]],s.trim,14);
 const lapel=merchant||guard?[[0,1.457,-.092],[0,1.393,-.125],[.004,1.31,-.15],[.004,1.16,-.15],[.004,.99,-.146],[.004,bottom+.015,-.158]]:
  [[.01,1.457,-.093],[.018,1.402,-.121],[.094,1.34,-.131],[.146,1.288,-.11],[.151,1.16,-.105],[.144,.96,-.097],[.16,bottom+.019,-.101]];
 if(!elder)g.cord(lapel,.0055,s.trim,HEM);
 const fasteners=merchant||guard?[[0,1.325,-.152],[0,1.225,-.155],[0,1.117,-.145],[0,1.017,-.144]]:
  [[.089,1.344,-.134],[.147,1.256,-.113],[.146,1.134,-.107]];
 for(const [x,y,z] of elder?[]:fasteners){
  g.cord([[x-.024,y+.004,z],[x+.027,y,z]],.0058,s.edge);
  g.oval(x+.017,y,z-.004,.008,.007,.006,s.trim,RIGID,6);
 }
 if(guard||merchant){
  const h=guard?.947:.878;
  g.loft([[h,.193,.154],[h+(guard?.079:.031),.19,.151]],guard?0x665043:s.edge,16);
  if(guard)g.slab(.018,h+.042,-.154,.058,.041,.012,palette.brass);
 }
 if(merchant||guard){
  const border=guard?0x616d7b:0x89564a;
  for(const side of [-1,1]){
   g.cord([[side*.019,1.337,-.142],[side*.068,1.332,-.139],[side*.12,1.319,-.122],[side*.165,1.293,-.093]],.005,border);
   if(guard){
    for(const y of [1.04,1.095,1.15,1.205])g.cord([[side*.025,y,-.145],[side*.083,y+.021,-.132],[side*.137,y+.048,-.109]],.0038,border);
   }else{
    g.cord([[side*.04,.922,-.155],[side*.098,.922,-.133],[side*.134,.931,-.115]],.007,border);
   }
  }
 }
}
function face(g,s,id){
 const senior=id==='rescued',clerk=id==='SN_CUI'||id==='ARCH_SHEN',guard=id==='SN_GUARD'||id==='ARCH_GUARD',w=s.face;
 const skin=s.skin,hair=s.hair;
 g.loft([[1.402,.062,.067],[1.47,.064,.067,-.006],[1.525,.073,.078,-.006]],skin);
 g.loft([[1.463,.045*w,.060,-.032],[1.484,.072*w,.088,-.021],[1.519,.087*w,.105,-.012],[1.557,.102*w,.112,-.006],[1.61,.11*w,.114,-.005],[1.66,.107*w,.11],[1.703,.092*w,.095,.007],[1.736,.057*w,.062,.009]],skin,16);
 for(const side of [-1,1]){
  const x=side*w;
  g.oval(.108*x,1.567,.0,.018,.033,.019,skin);
  g.oval(.117*x,1.567,-.011,.009,.019,.008,0xab785f,RIGID,6);
  g.oval(.046*x,1.592,-.109,.026,.0095,.0075,0xd4b9a0,RIGID,8);
  g.oval(.043*x,1.593,-.115,.010,.008,.004,palette.eye,RIGID,8);
  g.cord([[.018*x,1.593,-.117],[.043*x,1.600,-.117],[.071*x,1.596,-.10]],.0034,palette.lid);
  const brow=guard?.0075:clerk?.0045:.006;
  g.sweep([[.014*x,guard?1.611:1.616,-.118],[.044*x,1.62+(id==='SN_QIAN'?.006:0),-.114],[.079*x,1.613,-.091]],[.003,brow,.002],[.003,brow,.002],hair);
  if(clerk||senior)g.cord([[.036*x,1.579,-.115],[.057*x,1.574,-.11],[.074*x,1.577,-.098]],.0028,0xab8373);
  g.sweep([[.090*x,1.65,.041],[.105*x,1.616,.016],[.105*x,1.558,.016]], [.018,.014,.009],[.047,.036,.015],hair);
 }
 g.loft([[1.546,.009,.008,-.124],[1.554,.019,.015,-.136],[1.563,.016,.014,-.134],[1.588,.011,.010,-.123],[1.611,.009,.008,-.112]],skin,10);
 for(const side of [-1,1])g.oval(side*.014,1.55,-.128,.012,.007,.011,skin,RIGID,8);
 g.cord([[-.029,1.519,-.113],[0,1.517,-.124],[.029,1.519,-.113]],.0036,palette.lips);
 if(!guard){
  for(const side of [-1,1]){
   g.sweep([[side*.003,1.538,-.121],[side*.019,1.536,-.126],[side*.035,1.529,-.113],[side*(senior?.045:.039),senior?1.499:1.522,-.099]],
    [.004,.0065,.005,.002],[.003,.005,.004,.002],hair);
  }
 }
 if(senior||clerk){
  g.loft([[senior?1.421:1.458,.012,.011,-.084],[1.475,.036,.024,-.085],[1.493,.046,.031,-.081],[1.502,.036,.019,-.098]],hair,12);
 }
 if(clerk){
  for(const side of [-1,1]){
   g.hoop(side*.047,1.589,-.124,.034,.030,.0038,palette.brassLight);
   g.cord([[side*.079,1.594,-.123],[side*.108,1.594,-.05],[side*.108,1.58,.009]],.0028,palette.brass);
  }
  g.cord([[-.014,1.595,-.125],[0,1.602,-.134],[.014,1.595,-.125]],.0035,palette.brass);
 }
 if(senior){
  g.loft([[1.642,.104,.105,.01],[1.678,.112,.109,.009],[1.71,.10,.107,.016],[1.739,.059,.079,.021],[1.744,.03,.043,.023]],hair,14);
  for(const side of [-1,1])g.sweep([[.10*side,1.645,.014],[.082*side,1.684,-.062],[.021*side,1.707,-.070]],[.010,.011,.005],[.019,.013,.008],0xc8c1b4);
 }else if(guard){
  g.loft([[1.627,.119,.120],[1.653,.137,.134],[1.691,.129,.13,.007],[1.731,.092,.10,.018],[1.749,.045,.049,.018]],s.edge,14);
  g.loft([[1.628,.126,.127],[1.650,.133,.133]],0x737f86,14);
  g.sweep([[.103,1.648,.026],[.131,1.607,.036],[.148,1.513,.06]],[.024,.024,.016],[.016,.014,.009],s.edge);
 }else{
  g.loft([[1.637,.112*w,.12],[1.65,.12*w,.125],[1.693,.117*w,.12],[1.728,.086*w,.087,.006],[1.748,.041,.041,.009]],clerk?0x454941:0x393338,16);
  g.loft([[1.633,.118*w,.125],[1.655,.121*w,.127]],clerk?s.edge:0x563e39,16);
  g.oval(0,1.750,.007,.018,.012,.019,clerk?0x686552:0xa66846);
  if(!clerk)g.oval(0,1.650,-.126,.014,.014,.004,0xa8a68b);
 }
}
function arms(g,s,id){
 const guard=id==='SN_GUARD'||id==='ARCH_GUARD',clerk=id==='SN_CUI'||id==='ARCH_SHEN',elder=id==='rescued';
 for(const side of [-1,1]){
  let elbow=[side*.236,1.101,-.002],wrist=[side*.228,.904,-.061],palm=[side*.227,.860,-.067];
  let joint=ARM;
  if(guard&&side<0){elbow=[-.302,1.107,.005];wrist=[-.325,1.114,-.163];palm=[-.327,1.111,-.200];joint=RIGID;}
  if(clerk&&side>0){elbow=[.245,1.077,.0];wrist=[.158,1.042,-.184];palm=[.128,1.064,-.201];joint=RIGID;}
  if(elder&&side>0){elbow=[.245,1.108,-.051];wrist=[.107,1.236,-.194];palm=[.064,1.255,-.196];joint=RIGID;}
  if(id==='SN_QIAN'&&side<0){elbow=[-.247,1.087,.035];wrist=[-.193,.975,.119];palm=[-.173,.951,.134];joint=RIGID;}
  const shoulder=[side*.162,1.380,.008],cap=[side*.184,1.355,.009],outer=[side*.208,1.285,.008],edge=add(wrist,scale(sub(elbow,wrist),.17));
  g.sweep([shoulder,cap,outer,elbow,edge,wrist],[.022,.064,.083,.076,.063,.068],[.036,.075,.091,.08,.067,.071],s.coat,joint,10,[[0,-1,0],[0,-1,0],[side*.14,-1,0]]);
  g.sweep([edge,wrist],[.066,.07],[.069,.073],s.edge,joint,10);
  g.sweep([add(edge,scale(sub(wrist,edge),.63)),add(edge,scale(sub(wrist,edge),.76))],[.07,.07],[.072,.073],s.trim,joint,10);
  g.sweep([wrist,palm,add(palm,scale(unit(sub(palm,wrist)),.039))],[.034,.037,.024],[.033,.029,.017],s.skin,joint);
  g.oval(palm[0]-side*.027,palm[1]-.006,palm[2]-.01,.014,.024,.016,s.skin,joint,8);
 }
}
function accessories(g,id,s){
 if(id==='SN_CUI'||id==='ARCH_SHEN'){
  g.slab(.130,1.139,-.152,.151,.227,.032,0x384450);
  g.slab(.13,1.139,-.173,.145,.218,.012,palette.paper);
  g.slab(.13,1.139,-.184,.155,.23,.009,0x394b60);
  g.slab(.157,1.194,-.190,.037,.089,.002,palette.paper);
  for(const y of [1.055,1.105,1.163,1.216])g.cord([[.058,y,-.19],[.075,y+.004,-.19]],.003,palette.paper);
 }else if(id==='SN_QIAN'){
  g.hoop(.155,.862,-.106,.023,.025,.006,palette.brassLight);
  for(const [x,y] of [[.145,.841],[.168,.835]]){
   g.cord([[x,y,-.110],[x+.008,y-.086,-.124]],.005,palette.brassLight);
   g.cord([[x+.008,y-.080,-.123],[x+.022,y-.080,-.124]],.005,palette.brassLight);
  }
  g.loft([[.731,.023,.019,-.090,-.157],[.753,.040,.030,-.091,-.155],[.802,.034,.027,-.094,-.155],[.819,.021,.019,-.096,-.155]],0x913e34,10);
  g.cord([[-.155,.821,-.093],[-.151,.875,-.10]],.006,palette.brass);
 }else if(id==='SN_QIAO'||id==='ARCH_QIAO'){
  g.hoop(-.155,.872,-.096,.022,.022,.005,palette.brassLight);
  g.slab(-.155,.815,-.101,.026,.042,.010,0x6f9878);
  g.slab(.155,.820,-.098,.018,.125,.010,0x493524);
  g.cord([[.155,.895,-.094],[.160,.830,-.098]],.005,palette.brass);
 }else if(id==='ARCH_ZHAO'){
  g.hoop(.155,.862,-.106,.023,.025,.006,palette.brassLight);
  g.slab(-.14,.83,-.11,.045,.16,.018,0x3f2e22);
  g.cord([[-.14,.91,-.105],[-.14,.74,-.112]],.004,palette.brassLight);
 }else if(id==='SN_GUARD'||id==='ARCH_GUARD'){
  const [x,y,z]=LAMP_CENTER;
  const lamp=(rows,c,joint=RIGID)=>g.loft(rows.map(([h,r])=>[y+h,r,r,z,x]),c,8,joint);
  lamp([[-.121,.073],[-.099,.104],[-.048,.121],[.068,.119],[.108,.091]],0xffc477,LAMPLIGHT);
  for(const [h,r] of [[-.132,.08],[.104,.097]])lamp([[h,r],[h+.018,r+.005]],0x815635);
  for(let i=0;i<8;i++){
   const a=i*TAU/8;
   g.cord([[-.107,.102],[-.049,.123],[.066,.122],[.112,.096]].map(([h,r])=>[x+r*Math.sin(a),y+h,z-r*Math.cos(a)]),.0045,0x915a38);
  }
  g.cord([[x-.083,y+.12,z],[x-.062,y+.23,z],[x,1.11,z],[x+.062,y+.23,z],[x+.083,y+.12,z]],.007,palette.brass);
  lamp([[-.215,.011],[-.15,.018],[-.13,.006]],0xaf553c);
  g.sweep([[.153,.755,.092],[.180,1.025,.082]],[.026,.024],[.026,.024],0xa77d50);
 }else{
  // An unfastened winter overcoat: broad pale lining and a visibly asymmetric fold.
  for(const side of [-1,1]){
   const fold=[[side*.074,1.407,-.091],[side*.093,1.34,-.132],[side*.064,1.22,-.154],[side*.042,1.057,-.146],[side*.049,.86,-.151],[side*.066,.53,-.155],[side*.077,.406,-.151]];
   g.sweep(fold,[.017,.020,.019,.018,.020,.020,.018],[.005,.006,.006,.006,.006,.006,.006],0x687b81,HEM,8);
   g.cord(fold.map(([x,y,z])=>[x+side*.010,y,z-.005]),.0036,s.trim,HEM);
  }
 }
}
function buildMissingActor(id){
 const style=CAST[id];
 if(!style)throw Error('Unknown missing-case actor: '+id);
 const g=sculpt(style);
 bootsAndTrousers(g,style,id==='SN_GUARD');robes(g,style,id);
 arms(g,style,id);accessories(g,id,style);g.startHead();face(g,style,id);
 return g.finish();
}
module.exports={sculpt,buildMissingActor,positionGuardLight,guardLamp};
