/* Garden planting interpreted from photographs; open foliage with actual leaves. */
'use strict';

function buildGardenPlants(api, layout) {
  layout = layout || {};
  const clear=api.renderDetail==='clear';
  const stats = { version: 'garden-planting-2', willows: 0, cypresses: 0, shrubs: 0,
    hangingWillowStrands: 0, grapeLeaves: 0, grapeBunches: 0, triangles: 0, windGroups: 0,
    willowLeaves: 0, shrubLeaves: 0, cypressSprays: 0, barkRidges: 0,
    foliageStyle: 'individual curved leaves and layered evergreen sprays' };
  const C = { bark: [.25, .215, .163], barkLight: [.325, .278, .197], root: [.285, .245, .18],
    vine: [.28, .225, .135], grape: [.195, .145, .23], soil: [.265, .29, .20] };
  function tri(a,b,c,col) { api.tri(a,b,c,col); stats.triangles++; }
  function quad(a,b,c,d,col) { tri(a,b,c,col); tri(a,c,d,col); }
  function wind(fn) { stats.windGroups++; if (api.markWind) api.markWind(fn); else fn(); }
  function bark(fn) { if (api.markMaterial) api.markMaterial(3,fn); else fn(); }
  function rng(seed) { let n = seed >>> 0; return function() { n = (Math.imul(n,1664525)+1013904223) >>> 0; return n/4294967296; }; }
  function mixColor(col, f) { return col.map(c => Math.max(.03,Math.min(.9,c*f))); }
  function add(a,b) { return [a[0]+b[0],a[1]+b[1],a[2]+b[2]]; }
  function mul(a,s) { return [a[0]*s,a[1]*s,a[2]*s]; }
  function sub(a,b) { return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
  function lerp(a,b,t) { return add(a,mul(sub(b,a),t)); }
  function cross(a,b) { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
  function norm(a) { const m=Math.hypot(a[0],a[1],a[2])||1; return mul(a,1/m); }

  function branch(points, radii, color, sides, ridges) {
    sides=sides||5;
    const rings=points.map((p,i)=>{
      const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];
      const tangent=norm(sub(after,before));
      const u=norm(cross(tangent,Math.abs(tangent[1])>.90?[1,0,0]:[0,1,0])),v=cross(tangent,u);
      const r=radii[Math.min(i,radii.length-1)],ring=[];
      for(let j=0;j<sides;j++) {
        const a=j*Math.PI*2/sides;
        const relief=ridges ? 1+(j%2===0?.075:-.055)+.025*Math.sin(i*1.3+j*1.9) : 1;
        ring.push(add(p,add(mul(u,Math.cos(a)*r*relief),mul(v,Math.sin(a)*r*relief))));
      }
      return ring;
    });
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++) {
      const k=(j+1)%sides;
      const shade=ridges?(j%2===0?1.08:.72):(.83+(j%3)*.10);
      quad(rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j],mixColor(color,shade));
    }
    for(let j=0;j<sides;j++)tri(points[points.length-1],rings[rings.length-1][j],rings[rings.length-1][(j+1)%sides],color);
    if(ridges)stats.barkRidges+=Math.ceil(sides/2);
  }

  // Six bent triangles form a narrow leaf with a raised midrib and pointed tip.
  // Open gaps replace the former sealed, low-polygon canopy shells.
  function leaf(p, direction, length, halfWidth, roll, color, sag) {
    const axis=norm(direction),raw=norm(cross(axis,Math.abs(axis[1])>.92?[1,0,0]:[0,1,0]));
    const up=norm(cross(raw,axis));
    const side=add(mul(raw,Math.cos(roll)),mul(up,Math.sin(roll)));
    const normal=norm(cross(side,axis));
    const c1=add(p,add(mul(axis,length*.31),[0,-sag*.27,0]));
    const c2=add(p,add(mul(axis,length*.69),[0,-sag*.66,0]));
    const tip=add(p,add(mul(axis,length),[0,-sag,0]));
    const center=add(p,add(mul(axis,length*.49),add([0,-sag*.40,0],mul(normal,halfWidth*.32))));
    const edge=[p,add(c1,mul(side,halfWidth*.78)),add(c2,mul(side,halfWidth)),tip,
      add(c2,mul(side,-halfWidth)),add(c1,mul(side,-halfWidth*.78))];
    // Four folded facets retain every leaf and its pointed silhouette in the
    // clear mobile scene. The full authoring model keeps its six edge facets.
    if(clear){
      const rim=[edge[0],edge[2],edge[3],edge[4]];
      for(let i=0;i<4;i++)tri(center,rim[i],rim[(i+1)%4],mixColor(color,i<2?1:.90));
    }else for(let i=0;i<6;i++)tri(center,edge[i],edge[(i+1)%6],mixColor(color,i<3?1:.90));
  }

  function willow(spec, index) {
    const x=spec.x,z=spec.z,h=spec.height||7.7,r=spec.spread||2.8,random=rng(11031+index*7853);
    const local=(a,y,b)=>[x+a,y,z+b],lean=(index%2?-.15:.18),anchors=[],arms=[];
    bark(()=>{
      const trunk=[local(0,.05,0),local(-.08,1.05,.04),local(.09,2.30,.05),
        local(lean,h*.48,-.08),local(.34,h*.65,-.20)];
      branch(trunk,[.23,.20,.17,.13,.07],C.bark,18,true);
      for(let j=0;j<6;j++) {
        const a=j*Math.PI/3+.23;
        branch([local(0,.16,0),local(Math.cos(a)*.38,.08,Math.sin(a)*.38),
          local(Math.cos(a)*.58,.058,Math.sin(a)*.58)], [.10,.055,.007],C.root,7,true);
      }
      for(let j=0;j<9;j++) {
        const a=j*Math.PI*2/9+.15*(random()-.5),rad=r*(.63+random()*.30),y=h*(.74+random()*.11);
        const start=local(lean,h*(.43+.07*(j%3)),-.08),mid=local(Math.cos(a)*rad*.64,y+.13,Math.sin(a)*rad*.64);
        const tip=local(Math.cos(a)*rad,y,Math.sin(a)*rad);
        branch([start,local(Math.cos(a)*rad*.27,h*.69,Math.sin(a)*rad*.27),mid,tip],
          [.12,.083,.043,.009],C.bark,8,true);
        arms.push({root:mid,tip:tip,a:a});
        anchors.push({p:tip,a:a});
        for(let k=0;k<2;k++) {
          const aa=a+(k?1:-1)*(.28+random()*.15),end=local(Math.cos(aa)*rad*1.08,y-.08,Math.sin(aa)*rad*1.08);
          branch([mid,local(Math.cos(aa)*rad*.9,y+.20,Math.sin(aa)*rad*.9),end], [.038,.017,.003],C.barkLight,5);
          anchors.push({p:end,a:aa});
        }
      }
    });
    api.obstacle(x,.05,z,.45,h*.51,.45,'garden-tree');
    const shoots=[],crownSprigs=[],count=80;
    bark(()=>{
      for(let j=0;j<count;j++) {
        const support=anchors[j%anchors.length],a=support.a+(random()-.5)*.24;
        const top=add(support.p,[Math.cos(a)*(random()-.5)*.18,-random()*.32,Math.sin(a)*(random()-.5)*.18]);
        const bottom=Math.max(.75,top[1]-h*(.34+random()*.28)),pts=[];
        const reach=.26+random()*.38,phase=random()*6.283;
        for(let k=0;k<=8;k++) {
          const t=k/8,bow=Math.sin(t*Math.PI*.87)*reach-.10*t*t;
          pts.push([top[0]+Math.cos(a)*bow+Math.sin(t*4.2+phase)*.025,
            top[1]+(bottom-top[1])*t,top[2]+Math.sin(a)*bow+Math.cos(t*4.9+phase)*.025]);
        }
        if(clear)branch(pts.filter((q,k)=>k%2===0),[.009,.0075,.0055,.0035,.0015],C.barkLight,3);
        else branch(pts,[.009,.0085,.0075,.0065,.0055,.0045,.0035,.0025,.0015],C.barkLight,3);
        shoots.push({points:pts,a:a});
      }
      // Leaf-bearing crown twigs rise over, beside and inward from every main arm.
      // Overlapping leaf clusters fill the upper crown without a sealed leaf mass.
      arms.forEach((arm,j)=>{
        for(let k=0;k<4;k++) {
          const start=lerp(arm.root,arm.tip,.13+k*.22),a=arm.a+[Math.PI,.75,-.75,0][k];
          const span=.48+random()*.55,rise=.54+random()*.63;
          const mid=add(start,[Math.cos(a)*span*.43,rise*.55,Math.sin(a)*span*.43]);
          const end=add(start,[Math.cos(a)*span,rise,Math.sin(a)*span]);
          branch([start,mid,end],[.014,.008,.002],C.barkLight,4);
          crownSprigs.push({points:[start,mid,end],a:a});
        }
      });
    });
    wind(()=>{
      shoots.forEach((shoot,j)=>{
        for(let k=0;k<13;k++) {
          const t=(k+.34)/13,pos=t*8,seg=Math.floor(pos),p=lerp(shoot.points[seg],shoot.points[seg+1],pos-seg);
          [-1,1].forEach(s=>{
            const a=shoot.a+s*(.63+random()*.23)+k*.11;
            const len=.25+random()*.19,w=.025+random()*.019;
            const color=[.235+random()*.060,.35+random()*.095,.095+random()*.038];
            leaf(p,[Math.cos(a),-.53-random()*.46,Math.sin(a)],len,w,(random()-.5)*1.3,color,.025+random()*.023);
            stats.willowLeaves++;
          });
        }
      });
      anchors.forEach((anchor,j)=>{
        for(let k=0;k<13;k++) {
          const a=anchor.a+(random()-.5)*1.2,len=.28+random()*.15;
          const p=add(anchor.p,[Math.cos(a)*(random()-.5)*.45,random()*.42,Math.sin(a)*(random()-.5)*.45]);
          leaf(p,[Math.cos(a),-.20-random()*.35,Math.sin(a)],len,.028+random()*.016,
            (random()-.5)*1.65,[.25+random()*.065,.37+random()*.085,.09+random()*.035],.022);
          stats.willowLeaves++;
        }
      });
      crownSprigs.forEach((sprig,j)=>{
        for(let k=0;k<14;k++) {
          const t=(k+.25)/14,pos=t*2,seg=Math.floor(pos),p=lerp(sprig.points[seg],sprig.points[seg+1],pos-seg);
          [-1,1].forEach(side=>{
            const a=sprig.a+side*(.55+random()*.56)+k*.07;
            leaf(p,[Math.cos(a),-.25-random()*.40,Math.sin(a)],.30+random()*.19,.029+random()*.017,
              (random()-.5)*1.5,[.25+random()*.060,.38+random()*.084,.092+random()*.043],.031);
            stats.willowLeaves++;
          });
        }
      });
    });
    stats.hangingWillowStrands+=count;
    stats.willows++;
  }

  function cypress(spec,index) {
    const x=spec.x,z=spec.z,h=spec.height||4.6,r=spec.radius||.67,random=rng(30701+index*3121),sprays=[];
    bark(()=>{
      branch([[x,.05,z],[x+.025,h*.57,z-.014],[x+.035,h*.93,z]], [.095,.04,.013],C.bark,10,true);
      for(let level=0;level<10;level++) {
        const t=level/10,y=.45+t*(h-.45),radius=r*Math.pow(Math.sin(Math.PI*(.08+t*.84)),.57)*Math.pow(1-t,.31);
        for(let j=0;j<8;j++) {
          const a=j*Math.PI/4+level*.78+(random()-.5)*.22,rr=radius*(.81+random()*.30);
          const start=[x+.022,y,z],mid=[x+Math.cos(a)*rr*.53,y+.12,z+Math.sin(a)*rr*.53];
          const end=[x+Math.cos(a)*rr,y+.22+random()*.15,z+Math.sin(a)*rr];
          branch([start,mid,end],[.014,.009,.002],C.barkLight,3);
          sprays.push({p:mid,root:start,tip:end,a:a,t:t});
        }
      }
    });
    api.obstacle(x,.05,z,.24,.75,.24,'garden-tree');
    wind(()=>{
      // Flattened branching fans have scalloped scale-leaf edges and open gaps.
      function fan(s,j,inner) {
        const base=inner?lerp(s.root,s.tip,.15):s.p;
        const tip=inner?add(lerp(s.root,s.tip,.82),[0,.09,0]):s.tip;
        const aa=s.a+(inner?(j%2?.32:-.32):0);
        const along=sub(tip,base),across=[-Math.sin(aa),.12,Math.cos(aa)],normal=norm(cross(along,across));
        const center=add(lerp(base,tip,.50),mul(normal,.026));
        const w=(.11+.095*(1-s.t))*(inner?.96:1.08);
        const outline=[base,add(lerp(base,tip,.19),mul(across,w*.45)),add(lerp(base,tip,.25),mul(across,w)),
          add(lerp(base,tip,.41),mul(across,w*.59)),add(lerp(base,tip,.48),mul(across,w*.95)),
          add(lerp(base,tip,.67),mul(across,w*.44)),tip,
          add(lerp(base,tip,.67),mul(across,-w*.44)),add(lerp(base,tip,.48),mul(across,-w*.95)),
          add(lerp(base,tip,.41),mul(across,-w*.59)),add(lerp(base,tip,.25),mul(across,-w)),
          add(lerp(base,tip,.19),mul(across,-w*.45))];
        const col=[.085+random()*.025,.20+random()*.048,.115+random()*.034];
        if(clear){
          const rim=[outline[0],outline[2],outline[4],outline[6],outline[8],outline[10]];
          for(let k=0;k<rim.length;k++)tri(center,rim[k],rim[(k+1)%rim.length],mixColor(col,k<3?1.06:.84));
        }else for(let k=0;k<outline.length;k++)tri(center,outline[k],outline[(k+1)%outline.length],mixColor(col,k<6?1.06:.84));
        stats.cypressSprays++;
      }
      sprays.forEach((s,j)=>{fan(s,j,false);fan(s,j,true);});
      for(let j=0;j<16;j++) {
        const a=j*2.399963,p=[x+Math.cos(a)*.085,h*.90+random()*h*.06,z+Math.sin(a)*.085];
        leaf(p,[Math.cos(a)*.2,1,Math.sin(a)*.2],.23+random()*.22,.049+random()*.025,
          a,[.095,.235,.14],.005);
      }
    });
    stats.cypresses++;
  }

  function shrub(spec,index) {
    const x=spec.x,z=spec.z,r=spec.radius||.57,h=spec.height||.95,random=rng(9733+index*5677),stems=[];
    bark(()=>{
      branch([[x,.05,z],[x,h*.51,z]],[.075,.025],C.bark,6,true);
      for(let j=0;j<9;j++) {
        const a=j*2.399963+index*.37,rr=r*(.34+random()*.46),end=[x+Math.cos(a)*rr,h*(.51+random()*.46),z+Math.sin(a)*rr];
        branch([[x,h*.30,z],lerp([x,h*.55,z],end,.58),end],[.017,.007,.002],C.barkLight,3);
        stems.push({p:end,a:a});
      }
    });
    api.obstacle(x,.05,z,r*.9,h*.65,r*.9,'garden-shrub');
    wind(()=>{
      stems.forEach((s,j)=>{
        for(let k=0;k<10;k++) {
          const a=s.a+k*2.399963,rr=random()*.17,p=add(s.p,[Math.cos(a)*rr,(random()-.5)*.13,Math.sin(a)*rr]);
          leaf(p,[Math.cos(a),.14+random()*.40,Math.sin(a)],.14+random()*.10,.044+random()*.030,
            (random()-.5)*1.6,[.17+random()*.052,.285+random()*.07,.08+random()*.03],.018);
          stats.shrubLeaves++;
        }
      });
    });
    stats.shrubs++;
  }

  function grapeLeaf(p,size,angle,tilt,color) {
    // Toothed palmate margins, five lobes, a folded centre and visible fine veins.
    const outline=[[0,-1],[.15,-.62],[.26,-.50],[.53,-.60],[.72,-.64],[.65,-.42],[.57,-.20],
      [.77,-.10],[1,.02],[.80,.11],[.53,.23],[.63,.46],[.64,.63],[.42,.60],[.24,.47],
      [.14,.69],[0,.85],[-.14,.69],[-.24,.47],[-.42,.60],[-.64,.63],[-.63,.46],[-.53,.23],
      [-.80,.11],[-1,.02],[-.77,-.10],[-.57,-.20],[-.65,-.42],[-.72,-.64],[-.53,-.60],[-.26,-.50],[-.15,-.62]];
    const ca=Math.cos(angle),sa=Math.sin(angle);
    const point=(a,b,raised)=>[p[0]+(a*ca-b*sa)*size,
      p[1]+b*size*tilt-(a*a+b*b)*size*.08+(raised||0),p[2]+(a*sa+b*ca)*size];
    const center=point(0,.08,size*.033),verts=outline.map(v=>point(v[0],v[1],0));
    for(let i=0;i<verts.length;i++)tri(center,verts[i],verts[(i+1)%verts.length],mixColor(color,i<16?1:.90));
    [[0,-.96],[.68,-.61],[.95,.02],[.60,.60],[0,.81],[-.60,.60],[-.95,.02],[-.68,-.61]].forEach(end=>{
      const start=center,finish=point(end[0]*.82,end[1]*.82,size*.009),dx=finish[0]-start[0],dz=finish[2]-start[2],m=Math.hypot(dx,dz)||1;
      const width=size*.0065,side=[-dz/m*width,0,dx/m*width];
      quad(add(start,side),add(start,mul(side,-1)),add(finish,mul(side,-.28)),add(finish,mul(side,.28)),mixColor(color,1.19));
    });
    stats.grapeLeaves++;
  }

  function grapeBerry(x,y,z,r,color) {
    const top=[x,y+r,z],bottom=[x,y-r,z],ring=[];
    for(let j=0;j<7;j++){const a=j*Math.PI*2/7;ring.push([x+Math.cos(a)*r,y,z+Math.sin(a)*r]);}
    for(let i=0;i<7;i++){
      tri(top,ring[i],ring[(i+1)%7],mixColor(color,1.03+(i%3)*.035));
      tri(bottom,ring[(i+1)%7],ring[i],mixColor(color,.77+(i%2)*.06));
    }
  }

  function grapePergola(spec) {
    const x=spec.x,z=spec.z,w=spec.width||5.4,d=spec.depth||3.5,y=spec.height||2.65,random=rng(68307);
    const roots=spec.roots||[[x-w/2+.2,z-d/2+.2],[x+w/2-.2,z+d/2-.15]];
    bark(()=>{
      roots.forEach((p,j)=>{
        const s=j?-1:1,spine=[];
        for(let k=0;k<=10;k++){const a=k*.95;spine.push([p[0]+Math.cos(a)*.065,.06+k*(y+.13)/10,p[1]+Math.sin(a)*.065]);}
        branch(spine,[.05,.047,.044,.041,.038,.035,.032,.029,.025,.022,.015],C.vine,7,true);
        branch([[p[0],y+.11,p[1]],[p[0]+s*w*.3,y+.18,p[1]+s*d*.2],[p[0]+s*w*.7,y+.17,p[1]+s*d*.55]], [.035,.024,.006],C.vine,5);
      });
      for(let j=0;j<5;j++) {
        const zz=z-d/2+.35+j*(d-.7)/4,points=[];
        for(let k=0;k<8;k++)points.push([x-w/2+.18+k*(w-.36)/7,y+.14+Math.sin(k*1.25+j)*.05,zz+Math.sin(k*1.7+j)*.10]);
        branch(points,[.023,.023,.022,.02,.018,.016,.013,.007],C.vine,5);
      }
    });
    const bunches=[];
    for(let i=0;i<12;i++) bunches.push({x:x+(random()-.5)*(w-.65),z:z+(random()-.5)*(d-.45),y:y+.10});
    bark(()=>bunches.forEach(p=>branch([[p.x,p.y,p.z],[p.x+.04,p.y-.21,p.z+.02]],[.008,.004],C.vine,4)));
    bunches.forEach(p=>{
      for(let k=0;k<15;k++) {
        const ring=Math.floor(k/4),a=(k%4)*Math.PI/2+ring*.55,r=.058*(1-ring*.18);
        grapeBerry(p.x+Math.cos(a)*r,p.y-.16-ring*.068,p.z+Math.sin(a)*r,.034+random()*.006,
          mixColor(C.grape,.9+(k%3)*.10));
      }
      stats.grapeBunches++;
    });
    wind(()=>{
      for(let i=0;i<150;i++) {
        const px=x+(random()-.5)*(w+.05),pz=z+(random()-.5)*(d-.08),py=y+.18+random()*.16;
        grapeLeaf([px,py,pz],.14+random()*.10,random()*6.283,(random()-.5)*.65,
          [.18+random()*.055,.315+random()*.095,.075+random()*.045]);
      }
      bunches.forEach(p=>grapeLeaf([p.x+.12,p.y-.11,p.z+.04],.17,random()*6.283,.6,[.23,.38,.11]));
    });
  }

  const willows=layout.willows||[
    {x:-6.8,z:-23.3,height:8.1,spread:2.65},
    {x:1.6,z:-16.4,height:7.35,spread:2.42}
  ];
  const cypresses=layout.cypresses||[
    {x:-10,z:-30.5,height:4.6},{x:-10,z:-27.8,height:4.35},
    {x:-10,z:-23.1,height:4.9},{x:-10,z:-17.2,height:4.45},
    {x:3.6,z:-31,height:4.8},{x:3.6,z:-24.8,height:5.1},
    {x:3.6,z:-17.3,height:4.4}
  ];
  const shrubs=layout.shrubs||[
    {x:-6.0,z:-30.7,radius:.68,height:1.13},
    {x:-4.4,z:-29.8,radius:.61,height:1.00},
    {x:-1.85,z:-29.5,radius:.64,height:1.08},
    {x:3.65,z:-28.1,radius:.48,height:.9},
    {x:-9.1,z:-15.05,radius:.60,height:1.1},
    {x:-7.1,z:-14.4,radius:.60,height:1.00},
    {x:-.3,z:-14.4,radius:.55,height:.92},
    {x:3.8,z:-14.6,radius:.52,height:1.10},
    {x:-10.0,z:-9.1,radius:.57,height:1.05},
    {x:-10.0,z:-4.4,radius:.51,height:1.02},
    {x:-5.9,z:-3.9,radius:.57,height:.90}
  ];
  willows.forEach(willow); cypresses.forEach(cypress); shrubs.forEach(shrub);
  grapePergola(layout.pergola||{x:-7,z:-6.6,width:5.4,depth:3.5,height:2.65,
    roots:[[-9.5,-8.15],[-4.5,-5.0]]});
  return stats;
}

module.exports = { buildGardenPlants };
