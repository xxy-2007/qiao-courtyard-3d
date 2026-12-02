'use strict';

/* Photo-led garden interpretation. Coordinates are game units, not a survey.
 * The bridge's visible deck and walking surfaces share the same samples.
 * Plants are authored separately so only their leaves receive wind animation.
 */
const {buildStyledWall}=require('./qiao-walls');
const {buildGardenRock}=require('./qiao-garden-rocks');

function buildDetailedGarden(api) {
  const {box,tri,quad,at,cylinder,obstacle}=api;
  const C={stone:[.64,.625,.56],edge:[.72,.70,.63],stoneDark:[.44,.465,.44],
    paving:[.61,.60,.54],joint:[.43,.45,.41],earth:[.43,.45,.32],grass:[.32,.41,.24],
    water:[.105,.34,.33],waterLight:[.17,.42,.40],waterDark:[.085,.285,.30],
    roof:[.265,.29,.29],tile:[.43,.45,.435],tileLight:[.52,.535,.50],
    wood:[.29,.12,.095],red:[.43,.105,.085],worn:[.53,.235,.16],
    blue:[.15,.33,.38],green:[.16,.37,.30],gold:[.74,.56,.265],
    plaster:[.72,.685,.585],window:[.16,.205,.185],dark:[.135,.16,.145]};
  const surfaces=[],inspectionPoints=[],stats={version:'garden-photo-1',schematic:true,
    waterBodies:2,stoneBridges:1,hexagonalPavilions:1,rockeryPavilions:1,
    paintedGalleryBays:6,watersideHalls:1,grapePergolas:1,rockeryStones:0,
    bridgeRampSegments:16,referenceWallHeight:7.6,referenceRockeryHeight:3.6,
    source:'User-supplied garden photos and descriptions; artistic interpretation in game units.'};
  function mix(a,b,t){return a.map((q,i)=>q+(b[i]-q)*t);}
  const material=(kind,fn)=>api.markMaterial?api.markMaterial(kind,fn):fn();
  function rod(a,b,r,color,sides) {
    sides=sides||5;const d=b.map((q,i)=>q-a[i]),len=Math.hypot.apply(null,d);
    if(len<.0001)return;
    const v=d.map(q=>q/len),basis=Math.abs(v[1])<.8?[0,1,0]:[1,0,0];
    let u=[v[1]*basis[2]-v[2]*basis[1],v[2]*basis[0]-v[0]*basis[2],v[0]*basis[1]-v[1]*basis[0]];
    const l=Math.hypot.apply(null,u);u=u.map(q=>q/l);
    const w=[v[1]*u[2]-v[2]*u[1],v[2]*u[0]-v[0]*u[2],v[0]*u[1]-v[1]*u[0]];
    const point=(p,t)=>p.map((q,i)=>q+r*(u[i]*Math.cos(t)+w[i]*Math.sin(t)));
    for(let i=0;i<sides;i++)quad(point(a,i*2*Math.PI/sides),point(b,i*2*Math.PI/sides),point(b,(i+1)*2*Math.PI/sides),point(a,(i+1)*2*Math.PI/sides),color);
  }
  function disk(x,y,z,r,color,n) {
    n=n||12;for(let i=0;i<n;i++)tri([x,y,z],[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)],[x+r*Math.cos((i+1)*2*Math.PI/n),y,z+r*Math.sin((i+1)*2*Math.PI/n)],color);
  }
  function pave(x,z,w,d,step) {
    step=step||.7;box(x,.047,z,w,.009,d,C.joint);
    let row=0;for(let zz=z-d/2;zz<z+d/2-.01;zz+=step,row++)for(let xx=x-w/2-(row%2)*step/2;xx<x+w/2;xx+=step*1.5){
      const x0=Math.max(x-w/2+.012,xx+.012),x1=Math.min(x+w/2-.012,xx+step*1.5-.012);
      const z0=zz+.012,z1=Math.min(z+d/2-.012,zz+step-.012);
      if(x1>x0&&z1>z0)quad([x0,.059,z0],[x1,.059,z0],[x1,.059,z1],[x0,.059,z1],mix(C.paving,C.stoneDark,((row+Math.floor((xx+17)*3))%5)*.04));
    }
  }
  function carvedPanel(x,y,z,w,h,side,floral) {
    side=side||1;box(x,y,z,w,h,.060,C.wood);
    box(x,y+.055,z+side*.039,w-.105,h-.11,.019,C.worn);
    box(x,y+.095,z+side*.052,w-.18,h-.19,.020,C.wood);
    const face=z+side*.074,cy=y+h*.53;
    if(floral){
      rod([x-w*.27,y+.13,face],[x+w*.25,y+h*.82,face],.019,C.gold,4);
      for(let i=0;i<5;i++){
        const bx=x-w*.2+i*w*.09,by=y+.2+i*h*.105,s=i%2?1:-1;
        quad([bx,by,face],[bx+s*w*.15,by+h*.04,face+.01],[bx+s*w*.21,by+h*.18,face],[bx+s*w*.07,by+h*.14,face],mix(C.worn,C.gold,.25));
      }
      // Small circular blossom relief, deliberately without invented inscriptions.
      for(let i=0;i<7;i++){const a=i*Math.PI*2/7;rod([x+w*.21,cy,face],[x+w*.21+Math.cos(a)*.11,cy+Math.sin(a)*.11,face],.026,C.gold,4);}
    }else{
      for(let i=0;i<3;i++){const yy=y+.17+i*(h-.34)/2;box(x,yy,face,w*.60,.020,.013,C.gold);}
    }
  }
  function latticePanel(x,z,w,h,pattern,side) {
    side=side||1;const y=.70,face=z+side*.065;
    carvedPanel(x,.075,z,w,.56,side,true);
    box(x,y,z,w,h,.038,C.window);
    [-1,1].forEach(s=>box(x+s*(w/2-.035),y-.045,face,.068,h+.09,.065,C.worn));
    [y-.04,y+h-.02].forEach(yy=>box(x,yy,face,w,.065,.07,C.worn));
    if(pattern==='ice'){
      // Irregular cells follow an authored crackle pattern, clipped to each pane.
      const pts=[[-.44,.10],[-.13,.38],[.08,.08],[.40,.26],[-.36,.65],[.09,.66],[.43,.80],[-.18,.92]];
      [[0,1],[1,2],[1,4],[1,5],[2,3],[3,5],[4,5],[4,7],[5,6],[5,7]].forEach(pair=>{
        const a=pts[pair[0]],b=pts[pair[1]];rod([x+a[0]*w,y+a[1]*h,face+.025],[x+b[0]*w,y+b[1]*h,face+.025],.024,C.gold,4);
      });
      [[0,[-.46,0]], [2,[.1,0]], [3,[.46,.27]], [4,[-.46,.66]], [6,[.46,.81]], [7,[-.18,1]]].forEach(pair=>{
        const a=pts[pair[0]],b=pair[1];rod([x+a[0]*w,y+a[1]*h,face+.025],[x+b[0]*w,y+b[1]*h,face+.025],.024,C.gold,4);
      });
    }else{
      for(let row=0;row<4;row++)for(let col=0;col<3;col++){
        const cx=x-w/2+(col+.5)*w/3,cy=y+(row+.5)*h/4,cw=w/3*.75,ch=h/4*.65;
        box(cx,cy-ch/2,face+.022,cw,.026,.035,C.gold);box(cx,cy+ch/2,face+.022,cw,.026,.035,C.gold);
        box(cx-cw/2,cy-ch/2,face+.022,.024,ch,.035,C.gold);box(cx+cw/2,cy-ch/2,face+.022,.024,ch,.035,C.gold);
        if(row<3)box(cx+(col%2?cw/2:-cw/2),cy+ch/2,face+.023,.023,h/4-ch,.035,C.worn);
      }
    }
    obstacle(x,.05,z,w,2.18,.12,'garden-partition');
  }
  function paintedBeam(x,y,z,w,depth) {
    box(x,y,z,w,.24,depth,C.blue);
    [-1,1].forEach(s=>{
      const face=z+s*(depth/2+.005);
      box(x,y+.032,face,w-.035,.025,.021,C.gold);box(x,y+.191,face,w-.035,.019,.021,C.gold);
      const n=Math.max(1,Math.floor(w/1.05));
      for(let i=0;i<n;i++){
        const cx=x-w/2+(i+.5)*w/n,pw=Math.min(.87,w/n-.08);
        quad([cx-pw/2,y+.072,face],[cx+pw/2,y+.072,face],[cx+pw*.37,y+.170,face],[cx-pw*.37,y+.170,face],C.green);
        rod([cx-pw*.38,y+.105,face+s*.011],[cx,y+.166,face+s*.011],.008,C.gold,4);
        rod([cx,y+.166,face+s*.011],[cx+pw*.38,y+.105,face+s*.011],.008,C.gold,4);
      }
    });
  }
  function post(x,z,h,r) {
    r=r||.10;cylinder(x,.05,z,r*1.60,.18,C.stone,8);cylinder(x,.20,z,r,h-.15,C.red,10);
    // The warm strip is wear in the timber, kept away from the foliage palette.
    box(x+r*.75,.50,z,r*.19,h*.51,r*.35,C.worn);
    cylinder(x,h-.11,z,r*1.27,.14,C.gold,8);obstacle(x,.05,z,r*2,h,r*2,'garden-column');
  }
  function gableRoof(w,d,y,rise) {
    const ex=w/2+.22,ez=d/2+.30;rise=rise||.96;
    const pro=[{z:0,y:y+rise},{z:ez*.36,y:y+.48*rise},{z:ez*.80,y:y+.035},{z:ez,y:y+.11}];
    [-1,1].forEach(s=>{
      for(let j=0;j<3;j++){const a=pro[j],b=pro[j+1];quad([s*ex,a.y,s*a.z],[-s*ex,a.y,s*a.z],[-s*ex,b.y,s*b.z],[s*ex,b.y,s*b.z],C.roof);}
      for(let xx=-ex+.06;xx<ex;xx+=.18)for(let j=0;j<3;j++){
        const a=pro[j],b=pro[j+1];
        quad([xx+s*.025,a.y+.021,s*a.z],[xx,a.y+.045,s*a.z],[xx,b.y+.045,s*b.z],[xx+s*.025,b.y+.021,s*b.z],C.tile);
        quad([xx,a.y+.045,s*a.z],[xx-s*.025,a.y+.021,s*a.z],[xx-s*.025,b.y+.021,s*b.z],[xx,b.y+.045,s*b.z],C.tileLight);
      }
      box(0,y-.035,s*ez,w+.5,.065,.10,C.dark);
      for(let xx=-ex+.08;xx<ex;xx+=.18)cylinder(xx,y+.08,s*ez,.051,.075,C.tile,6);
      [-1,1].forEach(end=>{
        rod([end*ex,y+.11,s*ez],[end*(ex+.19),y+.32,s*(ez+.08)],.075,C.tileLight,6);
        rod([end*(ex+.19),y+.32,s*(ez+.08)],[end*(ex+.20),y+.48,s*(ez+.07)],.058,C.tileLight,6);
      });
    });
    box(0,y+rise,0,w+.60,.15,.22,C.tileLight);
    [-1,1].forEach(s=>{
      // The end wall follows the same broken pitch as the tiles above it.
      for(const half of [-1,1])for(let j=0;j<3;j++){
        const a=pro[j],b=pro[j+1],end=Math.min(b.z,d/2);
        if(end<=a.z)continue;
        const endY=a.y+(b.y-a.y)*(end-a.z)/(b.z-a.z),x=s*w/2;
        const face=[[x,y,half*a.z],[x,a.y,half*a.z],[x,endY,half*end],[x,y,half*end]];
        if(s!==half)face.reverse();
        quad(...face,C.plaster);
      }
      rod([s*(ex-.1),y+rise+.03,0],[s*(ex+.12),y+rise+.37,0],.075,C.tileLight,6);
    });
    // Visible underside rafters and paired red/green brackets.
    for(let xx=-w/2+.2;xx<w/2;xx+=.46)box(xx,y-.14,0,.065,.11,d+.38,C.wood);
  }

  // Stone paving ties the independent garden objects together and keeps both
  // outside corridors, the E-W gallery, and the southern junction continuous.
  // The estate terrain continues beneath the hall and the path junctions.
  pave(-10.9,-17.1,1.20,29.2,.68);pave(4.5,-17.1,1.15,29.2,.68);
  pave(-3.2,-30.9,14.3,1.10,.64);pave(-3.2,-12.0,16.6,2.5,.69);
  pave(-3.3,-2.0,16.4,1.06,.62);
  pave(-3.1,-27.4,9.5,1.3,.6);pave(-8.8,-19.8,1.30,8.8,.65);
  pave(2.85,-20.0,1.30,9.2,.65);pave(-3.1,-14.0,12.3,1.28,.65);
  pave(-7,-6.5,6.0,7.5,.63);pave(.6,-6.5,5.9,7.3,.64);

  // High brick enclosure follows the gate masonry language. This north wall
  // bounds the garden only; it does not overwrite the compound's courtyard walls.
  at(-3.2,-32.30,0,()=>buildStyledWall(api,{length:16.4,height:7.60,thickness:.36,outer:true,baseY:.05}));
  [-10.4,-6.8,-3.2,.4,4].forEach(x=>{
    box(x,.05,-32.04,.42,7.67,.16,C.stoneDark);
    box(x,.08,-31.94,.54,.34,.15,C.stone);
    box(x,7.33,-31.98,.59,.12,.19,C.edge);
  });

  // The broad crescent is sampled in short strips. Matching flat strip AABBs
  // block the water without approximating the entire pool as one giant box.
  const pond={z0:-26.1,z1:-14.65};
  function edges(z){const t=(z-pond.z0)/(pond.z1-pond.z0),center=-3.0+.72*Math.sin(t*Math.PI*2-.55),width=1.1+4.15*Math.pow(Math.sin(Math.PI*t),.70);return [center-width/2,center+width/2];}
  const bridge={x0:-8.15,x1:3.35,z:-20.35,width:1.86,peak:.78};
  const n=32;
  for(let i=0;i<n;i++){
    const z0=pond.z0+(pond.z1-pond.z0)*i/n,z1=pond.z0+(pond.z1-pond.z0)*(i+1)/n;
    const a=edges(z0),b=edges(z1),zm=(z0+z1)/2;
    material(1,()=>{
      const across=Math.max(3,Math.ceil(Math.max(a[1]-a[0],b[1]-b[0])/.23));
      for(let j=0;j<across;j++){
        const t0=j/across,t1=(j+1)/across;
        quad([a[0]+(a[1]-a[0])*t0,.08,z0],[a[0]+(a[1]-a[0])*t1,.08,z0],
          [b[0]+(b[1]-b[0])*t1,.08,z1],[b[0]+(b[1]-b[0])*t0,.08,z1],C.water);
      }
    });
    // A narrow dark bed gives depth at the bank, remaining below the foot plane.
    quad([a[0]-.07,.055,z0],[a[1]+.07,.055,z0],[b[1]+.07,.055,z1],[b[0]-.07,.055,z1],C.waterDark);
    const cuts=[z0,z1];
    [-1,1].forEach(s=>{const edge=bridge.z+s*bridge.width/2;if(edge>z0&&edge<z1)cuts.push(edge);});cuts.sort((x,y)=>x-y);
    for(let j=0;j<cuts.length-1;j++){
      const lo=cuts[j],hi=cuts[j+1],mid=(lo+hi)/2;
      if(mid>bridge.z-bridge.width/2&&mid<bridge.z+bridge.width/2)continue;
      const e0=edges(lo),e1=edges(hi),x0=Math.min(e0[0],e1[0]),x1=Math.max(e0[1],e1[1]);
      obstacle((x0+x1)/2,.0,(lo+hi)/2,x1-x0,1.0,hi-lo,'garden-water');
    }
    if(Math.abs(zm-bridge.z)>bridge.width/2+.15){
      [-1,1].forEach(s=>{
        const k=s<0?0:1,xx=(a[k]+b[k])/2+s*.13;
        obstacle(xx,.05,zm,.28,.19,(z1-z0)+.025,'garden-bank');
        quad([a[k]+s*.04,.05,z0],[b[k]+s*.04,.05,z1],[b[k]+s*.04,.245,z1],[a[k]+s*.04,.245,z0],i%4===0?C.edge:C.stone);
        quad([a[k]+s*.26,.05,z0],[b[k]+s*.26,.05,z1],[b[k]+s*.26,.245,z1],[a[k]+s*.26,.245,z0],C.stoneDark);
        // Uneven flagstone coping follows each bank in small, shallow facets.
        quad([a[k]+s*.04,.245,z0],[a[k]+s*.26,.245,z0],[b[k]+s*.26,.245,z1],[b[k]+s*.04,.245,z1],C.edge);
      });
    }
  }
  // Scattered lotus pads keep long open water views towards the bridge.
  for(let i=0;i<26;i++){
    const z=i<14?-25.45+(i%7)*.33:-16.5+(i%6)*.22,e=edges(z);
    const x=i%2?e[1]-.36-(i%3)*.19:e[0]+.36+(i%3)*.19,r=.12+(i%4)*.027;
    disk(x,.097,z,r,[.20+(i%3)*.012,.34+(i%2)*.025,.17],9);
    rod([x-r*.62,.101,z-.02],[x+r*.62,.101,z+.02],.004,[.38,.46,.25],3);
    if(i%6===0){cylinder(x,.085,z,.009,.19,[.26,.37,.18],5);for(let j=0;j<6;j++){
      const a=j*Math.PI/3,b=a+.8;
      tri([x,.27,z],[x+Math.cos(a)*.07,.31,z+Math.sin(a)*.07],[x+Math.cos(b)*.085,.35,z+Math.sin(b)*.085],[.75,.55,.55]);
    }}
  }
  // Small shallow foreground pool between the waterside façade and south path.
  const front=[[-2.15,-3.27],[-1.3,-3.72],[.45,-3.77],[2.45,-3.36],[2.9,-2.75],[1.55,-2.62],[-.8,-2.68],[-2.35,-2.88]];
  for(let i=0;i<front.length;i++){
    const a=front[i],b=front[(i+1)%front.length];
    material(1,()=>{
      const n=6,point=(u,v)=>[.3*(1-u-v)+a[0]*u+b[0]*v,.083,-3.1*(1-u-v)+a[1]*u+b[1]*v];
      for(let u=0;u<n;u++)for(let v=0;v<n-u;v++){
        tri(point(u/n,v/n),point((u+1)/n,v/n),point(u/n,(v+1)/n),C.water);
        if(v<n-u-1)tri(point((u+1)/n,v/n),point((u+1)/n,(v+1)/n),point(u/n,(v+1)/n),C.water);
      }
    });
    rod([a[0],.13,a[1]],[b[0],.13,b[1]],.10,C.stone,5);
  }
  obstacle(.25,0,-3.16,5.20,.70,1.14,'garden-water');

  // A single low arch with uninterrupted, properly sloped walking deck.
  const deckY=t=>.05+(bridge.peak-.05)*Math.sin(Math.PI*t),deckDepth=.16,N=stats.bridgeRampSegments;
  for(let i=0;i<N;i++){
    const t0=i/N,t1=(i+1)/N,x0=bridge.x0+(bridge.x1-bridge.x0)*t0,x1=bridge.x0+(bridge.x1-bridge.x0)*t1,y0=deckY(t0),y1=deckY(t1);
    const z0=bridge.z-bridge.width/2,z1=bridge.z+bridge.width/2;
    quad([x0,y0,z0],[x1,y1,z0],[x1,y1,z1],[x0,y0,z1],i%2?C.stone:C.edge);
    [-1,1].forEach(s=>{
      const zz=bridge.z+s*bridge.width/2;
      quad([x0,y0-deckDepth,zz],[x1,y1-deckDepth,zz],[x1,y1,zz],[x0,y0,zz],C.stoneDark);
      // Border strips and handrails carry the same slope as the deck.
      rod([x0,y0+.055,zz],[x1,y1+.055,zz],.055,C.edge,5);
      rod([x0,y0+.86,zz],[x1,y1+.86,zz],.058,C.stone,6);
      rod([x0,y0+.39,zz],[x1,y1+.39,zz],.043,C.stone,5);
      const mid=(x0+x1)/2,ym=(y0+y1)/2;
      box(mid,ym+.11,zz,.050,.62,.07,C.stone);
      // A small diamond pierced panel, raised above the passable floor.
      const rad=(x1-x0)*.26;
      rod([mid-rad,ym+.55,zz],[mid,ym+.75,zz],.021,C.edge,4);rod([mid,ym+.75,zz],[mid+rad,ym+.55,zz],.021,C.edge,4);
      rod([mid+rad,ym+.55,zz],[mid,ym+.43,zz],.021,C.edge,4);rod([mid,ym+.43,zz],[mid-rad,ym+.55,zz],.021,C.edge,4);
      obstacle(mid,Math.min(y0,y1)+.02,zz,(x1-x0)+.016,1.03,.10,'garden-bridge-rail');
    });
    // Expand to the inside face of the side rail, never into open pond water.
    surfaces.push({minX:x0,maxX:x1,minZ:z0+.055,maxZ:z1-.055,axis:'x',y0,y1,kind:'garden-bridge'});
    box(x0,y0+.007,bridge.z,.015,.008,bridge.width-.11,C.stoneDark);
  }
  for(let i=0;i<=8;i++){
    const t=i/8,x=bridge.x0+(bridge.x1-bridge.x0)*t,y=deckY(t);
    [-1,1].forEach(s=>{
      box(x,y,bridge.z+s*bridge.width/2,.15,1.03,.16,C.stone);
      box(x,y+.98,bridge.z+s*bridge.width/2,.20,.09,.21,C.edge);
      cylinder(x,y+1.07,bridge.z+s*bridge.width/2,.078,.085,C.stone,8);
    });
  }

  function hexPavilion(x,z) {at(x,z,0,()=>{
    disk(0,.06,0,1.92,C.stone,6);disk(0,.065,0,1.78,C.paving,6);
    const R=1.47,h=2.82;
    for(let i=0;i<6;i++){
      const a=Math.PI/6+i*Math.PI/3,b=a+Math.PI/3,px=Math.cos(a)*R,pz=Math.sin(a)*R;
      post(px,pz,h,.095);
      rod([px,h, pz],[Math.cos(b)*R,h,Math.sin(b)*R],.10,C.blue,6);
      rod([px,h+.115,pz],[Math.cos(b)*R,h+.115,Math.sin(b)*R],.029,C.gold,5);
      // Carved brackets under every eave junction.
      rod([px,h-.30,pz],[px*.79,h+.04,pz*.79],.069,C.green,5);
      rod([px,h-.14,pz],[px*1.13,h+.035,pz*1.13],.060,C.red,5);
      // Four silk lanterns under the outer eaves, clear of the entry bays.
      if(i%3!==1){
        const x=px*1.23,z=pz*1.23;
        cylinder(x,2.72,z,.014,.33,C.wood,6);
        cylinder(x,2.69,z,.11,.045,C.gold,8);
        const profile=[[2.69,.105],[2.62,.162],[2.47,.179],[2.32,.158],[2.27,.10]];
        for(let k=1;k<profile.length;k++)for(let rib=0;rib<12;rib++){
          const point=(level,j)=>[x+profile[level][1]*Math.cos(j*Math.PI/6),profile[level][0],z+profile[level][1]*Math.sin(j*Math.PI/6)];
          quad(point(k-1,rib),point(k-1,rib+1),point(k,rib+1),point(k,rib),rib%3?[.73,.16,.105]:[.61,.118,.08]);
        }
        cylinder(x,2.24,z,.105,.035,C.gold,8);
        cylinder(x,2.10,z,.021,.14,C.red,6);
      }
    }
    // Six sectors, radial tile ridges and upswept corners retain the pointed
    // silhouette from both the garden path and the aerial view.
    const rings=[{r:0,y:4.53},{r:.34,y:4.23},{r:.87,y:3.64},{r:1.63,y:3.18},{r:2.12,y:3.12}];
    function rp(ring,a){const sector=Math.PI/3,phase=((a-Math.PI/6)%sector+sector)%sector,
      hexRadius=ring.r*Math.cos(Math.PI/6)/Math.cos(phase-Math.PI/6),corner=Math.pow((1+Math.cos((a-Math.PI/6)*6))/2,5);
      return [hexRadius*Math.cos(a),ring.y+(ring.r>1.6?.19*corner:0),hexRadius*Math.sin(a)];}
    for(let sector=0;sector<6;sector++)for(let j=0;j<8;j++){
      const a=Math.PI/6+sector*Math.PI/3+j*Math.PI/24,b=a+Math.PI/24;
      for(let k=0;k<rings.length-1;k++){
        const q0=rp(rings[k],a),q1=rp(rings[k],b),q2=rp(rings[k+1],b),q3=rp(rings[k+1],a);
        if(k===0)tri(q0,q2,q3,C.roof);else quad(q0,q1,q2,q3,C.roof);
        const ra=q0.map((q,l)=>q+(l===1?.024:0)),rb=q3.map((q,l)=>q+(l===1?.024:0));rod(ra,rb,.026,C.tile,5);
      }
      rod(rp(rings[4],a),rp(rings[4],b),.046,C.tileLight,5);
    }
    for(let i=0;i<6;i++){
      const a=Math.PI/6+i*Math.PI/3;
      for(let k=1;k<rings.length-1;k++)rod(rp(rings[k],a),rp(rings[k+1],a),.072,C.tileLight,5);
      rod(rp(rings[4],a),[2.24*Math.cos(a),3.52,2.24*Math.sin(a)],.057,C.tileLight,5);
    }
    cylinder(0,4.51,0,.11,.25,C.tileLight,8);cylinder(0,4.74,0,.065,.16,C.gold,8);
    // Low stone table leaves a walkable ring and two clear entry axes.
    cylinder(0,.05,0,.11,.57,C.stoneDark,8);cylinder(0,.62,0,.47,.09,C.stone,12);
    obstacle(0,.05,0,.90,.68,.90,'garden-table');
  });}
  hexPavilion(1.1,-27.9);

  // Faceted limestone stacks: silhouette, fissures and pale weathered faces.
  function rock(x,z,r,h,seed) {
    const detail=buildGardenRock(api,{x,z,r,h,seed});
    stats.rockDissolutionPockets=(stats.rockDissolutionPockets||0)+detail.dissolutionPockets;
    stats.rockLayerFissures=(stats.rockLayerFissures||0)+detail.layerFissures;
    obstacle(x,.05,z,r*1.2,h,r*1.2,'garden-rock');stats.rockeryStones++;
  }
  [[-8.0,-29.25,1.25,3.50],[-9.0,-29.65,1.12,2.0],[-6.8,-29.45,.85,2.75],[-7.7,-30.20,.89,2.30],[-8.9,-28.45,.87,1.65],[-6.65,-28.70,.70,1.20],[-8,-28.25,.66,1.28],[-5.75,-27.4,.50,.80],[-5.9,-25.5,.54,.81],[-6.6,-16.1,.54,.66]].forEach((r,i)=>rock(r[0],r[1],r[2],r[3],i+1));
  // The small rockery pavilion is on the accessible garden floor beside the
  // stones. It gives the reference roof-over-rock silhouette without a fake
  // inaccessible upper room or an unguarded climb.
  at(-8.6,-25.8,0,()=>{
    pave(0,0,2.50,2.30,.53);[-1,1].forEach(s=>[-1,1].forEach(t=>post(s*.96,t*.84,2.22,.077)));
    [-1,1].forEach(s=>paintedBeam(0,2.22,s*.84,2.13,.16));
    gableRoof(2.55,2.25,2.53,.73);
    [-1,1].forEach(s=>box(s*.88,.40,0,.29,.08,1.1,C.wood));
  });

  // Painted long gallery. The three middle bays are entirely open, and its
  // ends retain a continuous E-W route between the neighboring courtyards.
  at(-3.2,-12.0,0,()=>{
    gableRoof(15.8,2.15,2.92,.75);
    for(let x=-7.5;x<=7.51;x+=2.5){
      [-1,1].forEach(s=>post(x,s*.96,2.70,.08));
      at(x,0,Math.PI/2,()=>paintedBeam(0,2.52,0,2.13,.18));
    }
    [-1,1].forEach(s=>paintedBeam(0,2.65,s*.96,15.8,.18));
    [-6.25,6.25].forEach(x=>[-1,1].forEach(s=>latticePanel(x,s*.96,1.55,1.36,s>0?'step':'ice',s)));
    for(let x=-5;x<=5;x+=2.5)box(x,2.73,0,.075,.08,2.05,C.gold);
  });

  // Flat grape pergola: paired main beams, closely spaced rafters and open
  // walking space below. Vine leaves are supplied by the plant module.
  at(-7,-6.6,0,()=>{
    [-1,1].forEach(s=>[-1,1].forEach(t=>{
      post(s*2.45,t*1.40,2.65,.082);
      rod([s*2.45,2.16,t*1.40],[s*1.93,2.57,t*1.40],.057,C.wood,5);
    }));
    [-1,1].forEach(s=>box(0,2.58,s*1.40,5.60,.15,.17,C.wood));
    for(let x=-2.55;x<=2.56;x+=.36)box(x,2.74,0,.095,.105,3.46,C.worn);
    [-1,1].forEach(s=>box(s*2.45,2.72,0,.12,.13,3.54,C.wood));
    // Low bench at the west side, outside the main route to the water hall.
    box(-2.33,.47,0,.36,.075,1.25,C.wood);[-1,1].forEach(s=>box(-2.33,.05,s*.47,.19,.43,.13,C.wood));
    obstacle(-2.33,.05,0,.36,.50,1.25,'garden-bench');
  });

  // Waterside hall with full-height carved partition doors on both façades.
  // Central openings stay physically open; the back opens onto the gallery.
  at(.60,-6.35,0,()=>{
    const w=5.60,d=3.70;
    [-1,1].forEach(s=>{
      [-2.52,2.52].forEach(x=>post(x,s*1.60,2.74,.102));
      paintedBeam(0,2.54,s*1.60,w,.20);
      [-1,1].forEach(t=>latticePanel(t*1.67,s*1.65,1.78,1.56,t*s>0?'step':'ice',s));
      // Narrow folded door leaves sit by the jamb, preserving a 1.48-unit gap.
      box(s*.86,.05,1.53,.09,2.27,.31,C.wood,'garden-door-jamb');
      box(s*.86,.05,-1.53,.09,2.27,.31,C.wood,'garden-door-jamb');
      at(s*2.60,0,Math.PI/2,()=>{
        latticePanel(0,0,2.94,1.56,'step',s);paintedBeam(0,2.53,0,3.5,.17);
      });
    });
    gableRoof(w+.18,d+.18,2.87,1.20);
    // Side tables and warm back panels keep the pavilion legible inside.
    [-1,1].forEach(s=>{
      box(s*1.92,.67,0,.76,.08,.64,C.wood);[-1,1].forEach(t=>box(s*1.92+t*.28,.05,0,.065,.64,.42,C.wood));
      obstacle(s*1.92,.05,0,.76,.74,.64,'garden-furniture');
      cylinder(s*1.92,.76,0,.085,.15,C.edge,8);
    });
  });

  inspectionPoints.push(
    {id:'garden-bridge-west',name:'石拱桥西侧',x:-8.45,y:.05,z:-20.35,yaw:Math.PI/2},
    {id:'garden-bridge-center',name:'石拱桥顶',x:-2.4,y:bridge.peak,z:-20.35,yaw:0},
    {id:'garden-bridge-east',name:'石拱桥东侧',x:3.60,y:.05,z:-20.35,yaw:-Math.PI/2},
    {id:'garden-hex-pavilion',name:'六角亭南入口',x:1.1,y:.05,z:-25.62,yaw:Math.PI},
    {id:'garden-gallery',name:'彩画游廊',x:-3.2,y:.05,z:-12.0,yaw:Math.PI/2},
    {id:'garden-pergola',name:'葡萄藤架',x:-7,y:.05,z:-6.6,yaw:Math.PI/2},
    {id:'garden-waterside-hall',name:'水榭隔扇门',x:.60,y:.05,z:-6.35,yaw:Math.PI},
    {id:'garden-rockery',name:'假山小亭入口',x:-8.6,y:.05,z:-24.30,yaw:Math.PI}
  );
  return {surfaces,stats,inspectionPoints,
    landmarks:{garden:{target:[-3.2,2.0,-16.2],radius:18.2}},
    planting:{willows:[{x:-6.65,z:-23.30,height:8.1,spread:2.65},{x:1.60,z:-16.4,height:7.35,spread:2.42}],
      cypresses:[{x:-10,z:-30.5,height:4.6},{x:-10,z:-27.8,height:4.35},{x:-10,z:-23.1,height:4.9},{x:-10,z:-17.2,height:4.45},{x:3.6,z:-31,height:4.8},{x:3.6,z:-24.8,height:5.1},{x:3.6,z:-17.3,height:4.4}],
      pergola:{x:-7,z:-6.6,width:5.4,depth:3.5,height:2.74,roots:[[-9.45,-8],[-4.55,-5.2]]},
      bridge:{x0:bridge.x0,x1:bridge.x1,z:bridge.z,width:bridge.width,peak:bridge.peak},
      clearCrossings:[{z:-12.0,depth:2.2},{z:-1.0,depth:1.1}]}
  };
}

module.exports={buildDetailedGarden};
