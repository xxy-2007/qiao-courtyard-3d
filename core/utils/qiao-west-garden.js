'use strict';

// First-person garden, in estate metres (+X east, -Z north). The pool, paths
// and map silhouettes below are authored together. No per-frame scene objects.
const tau = 2 * Math.PI;
const westGarden = {
  id:'west-pool',
  lawn: [[-34,-54],[-32,-60],[-28,-62],[-20,-62.8],[-14,-61.8],[-7,-61.7],
    [-3.8,-59],[-4.8,-55.4],[-1.7,-51.9],[-3.7,-48.4],[-7,-45.8],
    [-13,-45],[-20,-45.7],[-26,-44.8],[-31,-46.7],[-33,-50]],
  pool: {x:-18.4,z:-54.4,rx:7.05,rz:3.55},
  paths: [
    {id:'pool-walk',width:1.55,loop:true,points:[[-8.2,-53.4],[-10.1,-49.9],
      [-16.8,-48.9],[-22.8,-49.1],[-27.9,-51.2],[-28.3,-55.1],[-25.6,-58.2],
      [-19.4,-59.8],[-13.7,-59.3],[-9.6,-57.4]]},
    {id:'south-gate',width:1.65,points:[[1.02,-39.6],[1.1,-42.5],[-1.9,-45.9],
      [-5.7,-47.9],[-10.1,-49.9]]},
    {id:'east-walk',width:1.55,points:[[-8.2,-53.4],[-4.8,-52.7],[-1.6,-51.1],
      [2.2,-50.8],[6.4,-50.9]]}
  ],
  // Open the south and east sightlines across the pool to the ranges beyond.
  trees: [[-29.9,-59.5,4.3,'pine'],[-23.3,-61.7,5.5,'elm'],[-9.3,-60.4,4.4,'elm'],
    [-5.8,-56.9,3.5,'pine'],[-30.7,-51.1,4.6,'elm'],[-23.9,-46.9,4.0,'pine']],
  stones: [[-23.6,-56.1,1.05],[-24.2,-55.6,.69],[-22.9,-56.7,.63],
    [-13.85,-52.8,.57],[-13.35,-53.2,.38],[-28.9,-58.8,.88],[-29.7,-58.5,.53]],
  reeds:[[-24,-56.5],[-20.3,-57.6],[-15.1,-51.7],[-25.2,-54.4],[-27.7,-59.2],[-11.8,-54.7],[-29.8,-49.5],[-8.4,-59.4]]
};

// The smaller planted court uses its traced footprint. The crossing runs south
// of the pool, away from the main-room doors and the case's roof corridor.
function innerCourt(bounds) {
  const w=bounds.maxX-bounds.minX,d=bounds.maxZ-bounds.minZ;
  const point=([u,v])=>[bounds.minX+w*u,bounds.minZ+d*v];
  const [x,z]=point([.49,.47]);
  return {
    id:'inner-pool',
    pool:{x,z,rx:w*.19,rz:d*.15},
    lawn:[[.10,.25],[.22,.11],[.51,.09],[.82,.12],[.91,.27],[.87,.46],[.94,.69],
      [.80,.84],[.55,.91],[.25,.86],[.11,.76],[.07,.51]].map(point),
    paths:[{id:'inner-walk',width:1.25,points:[[.045,.73],[.24,.68],[.44,.70],[.71,.79],[.94,.74]].map(point)}],
    trees:[[...point([.24,.27]),3.85,'pine'],[...point([.71,.20]),4.35,'elm'],[...point([.80,.57]),3.55,'pine']],
    stones:[[...point([.31,.50]),.62],[...point([.30,.52]),.42],[...point([.61,.35]),.53]],
    reeds:[[.33,.49],[.57,.36],[.62,.54]].map(point)
  };
}

function smooth(points,closed,steps) {
  const n=points.length,at=i=>points[closed?(i+n)%n:Math.max(0,Math.min(n-1,i))];
  const sampled=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
    for(let j=0;j<steps;j++){
      const t=j/steps,t2=t*t,t3=t*t2;
      const v=k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);
      sampled.push({x:v(0),z:v(1)});
    }
  }
  if(!closed)sampled.push({x:at(n-1)[0],z:at(n-1)[1]});
  return sampled;
}
const xyz=(p,y)=>[p.x,y,p.z];
const shade=(c,k)=>c.map(v=>v*k);
const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});

function layPath(api,path,layer) {
  const line=smooth(path.points,path.loop,7),n=line.length;
  const sides=line.map((p,i)=>{
    const a=line[i>0?i-1:path.loop?n-1:0],b=line[i+1<n?i+1:path.loop?0:n-1];
    const scale=path.width/(2*Math.hypot(b.x-a.x,b.z-a.z));
    const dx=(b.z-a.z)*scale,dz=(a.x-b.x)*scale;
    return [{x:p.x-dx,z:p.z-dz},{x:p.x+dx,z:p.z+dz}];
  });
  const y=.071+layer*.008;
  // One mortar strip below two rows of worn flags, with narrow visible joints.
  for(let i=0;i<(path.loop?n:n-1);i++){
    const a=sides[i],b=sides[(i+1)%n];
    api.quad(xyz(a[0],y),xyz(b[0],y),xyz(b[1],y),xyz(a[1],y),[.35,.35,.31]);
    const rowStart=[blend(a[0],b[0],.023),blend(a[1],b[1],.023)];
    const rowEnd=[blend(a[0],b[0],.977),blend(a[1],b[1],.977)];
    const seam=.5+.12*Math.sin(i*1.61);
    for(const [lo,hi] of [[.012,seam-.012],[seam+.012,.988]]){
      const v=y+.003,c=shade([.61,.60,.55],.94+.065*Math.sin(i*2.8+lo*7));
      api.quad(xyz(blend(...rowStart,lo),v),xyz(blend(...rowEnd,lo),v),
        xyz(blend(...rowEnd,hi),v),xyz(blend(...rowStart,hi),v),c);
    }
  }
  // Keep the loop as separate quads; filling either bank outline covers the pond.
  return {id:path.id,loop:!!path.loop,width:path.width,line,edges:sides};
}

function lotus(api,x,z,phase,flower) {
  const r=.23+.095*(1+Math.sin(phase))*.5,h=.18+.20*(1+Math.cos(phase))*.5;
  api.cylinder(x,.085,z,.012,h-.085,[.23,.32,.15],5);
  const rim=[];
  for(let j=0;j<11;j++){
    const a=phase+j*tau/11,span=r*(1+.11*Math.sin(j*3+phase));
    rim.push([x+Math.cos(a)*span,h+.045+.055*Math.cos(a+phase),z+Math.sin(a)*span]);
  }
  for(let j=0;j<10;j++)api.tri([x,h,z],rim[j+1],rim[j],shade([.25,.46,.28],.91+.09*Math.sin(j)));
  if(!flower)return;
  const fy=h+.21;
  api.cylinder(x+.11,.085,z,.012,fy-.085,[.28,.37,.19],5);
  for(let j=0;j<9;j++){
    const a=j*tau/9,reach=j%2?.095:.14,top=j%2?.16:.12;
    const p=(d,w,y)=>[x+.11+Math.cos(a)*d-Math.sin(a)*w,fy+y,z+Math.sin(a)*d+Math.cos(a)*w];
    const base=p(0,0,0),left=p(reach*.72,-.043,.056),right=p(reach*.72,.043,.056),tip=p(reach,0,top);
    api.quad(base,left,tip,right,j%2?[.87,.58,.55]:[.95,.76,.70]);
  }
}

function buildPool(api,spec) {
  // Stations close smoothly at both ends. Use their conservative envelope for
  // the walking collider, and their exact outline for the coping and map.
  const rows=[],left=[],right=[],count=40;
  for(let j=0;j<=count;j++){
    const a=Math.PI*j/count,t=(1-Math.cos(a))/2;
    const x=spec.x+spec.rx*(2*t-1),mid=spec.z+.79*Math.sin(t*tau-.65);
    const span=spec.rz*Math.sin(a)*(.88+.15*Math.cos(t*tau+.5));
    rows.push({x,mid,span});
    left.push({x,z:mid-span});right.push({x,z:mid+span});
  }
  const outline=left.concat(right.slice(1,-1).reverse());
  api.markMaterial(1,()=>{
    for(let i=0;i<count;i++){
      const a=rows[i],b=rows[i+1],segments=8;
      for(let k=0;k<segments;k++){
        const p=(v,j)=>[v.x,.085,v.mid+v.span*(2*j/segments-1)];
        api.quad(p(a,k),p(a,k+1),p(b,k+1),p(b,k),[.11,.34,.31]);
      }
      const low=Math.min(left[i].z,left[i+1].z),high=Math.max(right[i].z,right[i+1].z);
      api.obstacle((a.x+b.x)/2,0,(low+high)/2,b.x-a.x,.75,high-low,'garden-water');
    }
  });
  const center={x:spec.x,z:spec.z};
  function bank(p){
    const dx=p.x-center.x,dz=p.z-center.z;
    const angle=Math.atan2(dz/spec.rz,dx/spec.rx);
    const variation=.5+.29*Math.cos(3*angle+.6)+.18*Math.sin(5*angle);
    return {outer:{x:p.x+dx*(.035+.048*variation),z:p.z+dz*(.065+.081*variation)},
      lip:.128+.083*variation,ground:.04+.045*variation};
  }
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length];
    const from=bank(a),to=bank(b),c=to.outer,d=from.outer;
    const stone=shade([.57,.565,.51],.91+.08*Math.sin(i*3));
    api.quad(xyz(a,.055),xyz(b,.055),xyz(b,to.lip),xyz(a,from.lip),shade(stone,.78));
    api.quad(xyz(d,0),xyz(d,from.ground),xyz(c,to.ground),xyz(c,0),stone);
    api.quad(xyz(a,from.lip),xyz(b,to.lip),xyz(c,to.ground),xyz(d,from.ground),stone);
  }
  api.markMaterial(4,()=>{
    for(let k=0;k<42;k++){
      const i= k<22?6+k%8:24+k%10,r=rows[i],side=k<22?-1:1;
      const inset=.27+.24*Math.floor((k<22?k:k-22)/(k<22?8:10));
      lotus(api,r.x+.14*Math.sin(k*2.3),r.mid+side*Math.max(0,r.span-inset),k*1.47,k%8===2);
    }
  });
  return outline;
}

// Tapered woody limbs with real forks, plus open sprays around the crown edges.
function limb(api,a,b,r0,r1) {
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
  const flat=Math.hypot(dx,dz),u=flat?[dz/flat,0,-dx/flat]:[1,0,0];
  const v=[dy*u[2]/len,(dz*u[0]-dx*u[2])/len,-dy*u[0]/len];
  const ring=(p,r,j)=>p.map((value,k)=>value+r*(Math.cos(j*tau/6)*u[k]+Math.sin(j*tau/6)*v[k]));
  for(let j=0;j<6;j++)api.quad(ring(a,r0,j),ring(a,r0,j+1),ring(b,r1,j+1),ring(b,r1,j),shade([.34,.27,.20],.88+.09*(j%3)));
}
function crown(api,x,y,z,r,h,seed,pine) {
  const base=pine?[.20,.36,.25]:[.31,.46,.22],n=11;
  const rim=Array.from({length:n},(_,j)=>{
    const a=j*tau/n+.13*seed,span=r*(.81+.14*Math.sin(seed+j*2.7));
    return [x+Math.cos(a)*span,y+h*.12*Math.cos(j*1.8+seed),z+Math.sin(a)*span];
  });
  const shoulder=rim.map(([px,py,pz],j)=>[x+(px-x)*.67,py+h*(.61+.10*Math.cos(j+seed)),z+(pz-z)*.67]);
  for(let j=0;j<n;j++){
    const a=rim[j],b=rim[(j+1)%n],c=shade(base,.95+.12*Math.sin(seed+j*.73));
    const s=shoulder[j],t=shoulder[(j+1)%n];
    api.quad(a,s,t,b,c);
    api.tri([x+.12*r,y+h,z],t,s,shade(c,1.07));
    api.tri([x,y-h*.36,z],a,b,shade(c,.83));
    // Small tapered sprays break up the silhouette at a visitor's eye height.
    for(let k=0;k<3;k++){
      const t=(k+.4)/3,m=a.map((q,i)=>q+(b[i]-q)*t),vx=m[0]-x,vz=m[2]-z;
      const tip=[m[0]+vx*.23,m[1]+h*(pine?.09:.035)*Math.sin(j+seed+k)-.08,m[2]+vz*.23];
      const w=pine?.065:.095;
      api.quad(m,[m[0]+vx*.10-vz*w,m[1]+.05,m[2]+vz*.10+vx*w],tip,
        [m[0]+vx*.10+vz*w,m[1]-.04,m[2]+vz*.10-vx*w],c);
    }
  }
}
function plantTree(api,spec,index) {
  const [x,z,h,type]=spec,pine=type==='pine',fork=[x+.20,h*.47,z-.18],top=[x+.42,h*.89,z+.12];
  const ends=[];
  api.markMaterial(3,()=>{
    limb(api,[x,.05,z],fork,.19,.135);limb(api,fork,top,.135,.053);
    for(let j=0;j<8;j++){
      const a=j*2.399+index*.92+.28*Math.sin(1.8*j+index),t=j/8;
      const span=(pine?2.15:1.82)*(1-.54*t)*(.92+.21*Math.sin(3*j+index));
      const knee=[x+Math.cos(a)*span*.60,h*(.51+.34*t),z+Math.sin(a)*span*.60];
      const tip=[x+Math.cos(a)*span,h*(.54+.39*t),z+Math.sin(a)*span];
      limb(api,[fork[0]+.18*t,h*(.40+.36*t),fork[2]+.21*t],knee,.092-.042*t,.047);
      limb(api,knee,tip,.047,.018);ends.push(tip);
    }
  });
  api.markMaterial(4,()=>{
    ends.forEach(([cx,cy,cz],j)=>{
      const s=1-j*.044;
      crown(api,cx,cy,cz,(pine?1.26:1.35)*s,(pine?.48:.95)*s,index*9+j,pine);
      const a=j*2.399+index*.92;
      crown(api,cx+.59*Math.sin(a),cy+.24,cz-.59*Math.cos(a),.79*s,(pine?.27:.56)*s,38+j,pine);
    });
    crown(api,top[0],top[1],top[2],1.02,pine?.56:.82,index+73,pine);
  });
  api.obstacle(x,.05,z,.42,h*.5,.42,'garden-tree');
}
function shoreStone(api,x,z,r,seed) {
  const ring=(j,scale,y)=>{
    const a=j*tau/7+seed*.17,rr=r*scale*(.92+.13*Math.sin(j*4.2+seed));
    return [x+Math.cos(a)*rr+.13*y,y*(1+.12*Math.cos(j+seed)),z+Math.sin(a)*rr*.82];
  };
  api.markMaterial(2,()=>{
    for(let j=0;j<7;j++){
      const a=ring(j,1,.05),b=ring(j+1,1,.05),c=ring(j+1,.72,r*.60),d=ring(j,.72,r*.60);
      const col=shade([.58,.58,.52],.87+.12*Math.sin(j+seed));
      api.quad(a,d,c,b,col);api.tri(d,[x+.13*r,.87*r,z-.08*r],c,shade(col,1.09));
    }
  });
  if(r>.45)api.obstacle(x,.05,z,r*1.55,r*.8,r*1.27,'garden-rock');
}
function sedge(api,x,z,seed,scale) {
  for(let j=0;j<19;j++){
    const a=j*2.399+seed,h=scale*(.23+.32*(1+Math.sin(j*4+seed))*.5),r=.12+.23*(1+Math.cos(j+seed))*.5;
    const dx=Math.cos(a),dz=Math.sin(a),w=.035*scale;
    const root=[x+dx*.07,.057,z+dz*.07],mid=[x+dx*r*.59,h*.84,z+dz*r*.59];
    const l=[mid[0]-dz*w,mid[1],mid[2]+dx*w],b=[mid[0]+dz*w,mid[1],mid[2]-dx*w];
    const c=shade([.36,.46,.23],.88+.12*(j%3));
    api.quad(root,l,[x+dx*r*1.45,h,z+dz*r*1.45],b,c);
  }
}

function buildGardenBed(api,design) {
  const outline=smooth(design.lawn,true,4);
  const paths=design.paths.map((p,i)=>layPath(api,p,i));
  const water=buildPool(api,design.pool);
  design.trees.forEach((s,i)=>plantTree(api,s,i));
  design.stones.forEach(([x,z,r],i)=>shoreStone(api,x,z,r,i));
  api.markMaterial(4,()=>{
    for(const [x,z] of design.reeds){
      for(let j=0;j<5;j++){
        const a=j*2.4+x,spread=.24+.16*j;
        sedge(api,x+spread*Math.cos(a),z+.67*spread*Math.sin(a),a,.45+.50*(1+Math.sin(z+j))*.5);
      }
    }
    // Taper planting from a few taller sedges at the bole into short tufts.
    for(const [x,z,h] of design.trees){
      for(let j=0;j<11;j++){
        const a=j*2.399+x,r=.30+.10*j;
        sedge(api,x+r*Math.cos(a),z+r*.67*Math.sin(a),a+h,.42-.022*j);
      }
    }
  });
  return {id:design.id,outline,water,paths};
}

function buildEstateGardens(api,bounds) {
  return [buildGardenBed(api,innerCourt(bounds)),buildGardenBed(api,westGarden)];
}

function inOutline(x,z,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}
function buildEstateGround(api,estate){
  const {floor:f,innerGarden:inner,plots}=estate;
  const beds=[westGarden,innerCourt(inner)];
  const paths=beds.flatMap(b=>b.paths.flatMap(path=>{
    const points=smooth(path.points,path.loop,4);
    if(path.loop)points.push(points[0]);
    return points.slice(1).map((b,i)=>({a:points[i],b,half:path.width/2}));
  }));
  // Sample one continuous soil/grass field under the planting and paths.
  // Colour on either side of a mesh boundary depends only on world position.
  function turf([x,,z]){
    let pathDistance=4;
    for(const {a,b,half} of paths){
      if(x<Math.min(a.x,b.x)-4||x>Math.max(a.x,b.x)+4||z<Math.min(a.z,b.z)-4||z>Math.max(a.z,b.z)+4)continue;
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
      pathDistance=Math.min(pathDistance,Math.hypot(x-a.x-t*dx,z-a.z-t*dz)-half);
    }
    const moss=.48+.22*Math.sin(x*.37+Math.sin(z*.46))+.17*Math.cos(z*.62+x*.15)+.09*Math.sin(x*1.06-z*.72);
    const grass=Math.min(1,Math.max(0,pathDistance/1.10+.18))*moss;
    return [.42-.13*grass,.365+.103*grass,.253-.025*grass];
  }
  const field=([x,,z])=>{
    const patina=.5+.28*Math.sin(x*.21+z*.093)+.20*Math.cos(z*.27-x*.067);
    return [.48-.06*patina,.45+.008*patina,.355-.034*patina];
  };
  // Cut at all plot boundaries first. A lawn replaces the ground in its
  // cells, so there is never a second nearly coplanar grass sheet above it.
  const xs=new Set([f.minX,f.maxX,inner.minX,inner.maxX]),zs=new Set([f.minZ,f.maxZ,inner.minZ,inner.maxZ]);
  for(const plot of plots)for(const p of plot.outline){xs.add(p.x);zs.add(p.z);}
  const X=[...xs].sort((a,b)=>a-b),Z=[...zs].sort((a,b)=>a-b);
  for(let i=1;i<X.length;i++)for(let j=1;j<Z.length;j++){
    const x=(X[i]+X[i-1])/2,z=(Z[j]+Z[j-1])/2;
    const plot=plots.find(p=>inOutline(x,z,p.outline));
    const grass=plot?.id==='garden'||(x>=inner.minX&&x<=inner.maxX&&z>=inner.minZ&&z<=inner.maxZ);
    const gap=grass?1.45:7.5,nx=Math.ceil((X[i]-X[i-1])/gap),nz=Math.ceil((Z[j]-Z[j-1])/gap);
    const color=grass?turf:plot?[.57,.56,.51]:field;
    const point=(u,v)=>[X[i-1]+(X[i]-X[i-1])*u/nx,0,Z[j-1]+(Z[j]-Z[j-1])*v/nz];
    api.markMaterial(grass||!plot?11:8,()=>{
      for(let u=0;u<nx;u++)for(let v=0;v<nz;v++)
        api.quad(point(u,v),point(u,v+1),point(u+1,v+1),point(u+1,v),color);
    });
  }
  const corners=[[f.minX,f.minZ],[f.maxX,f.minZ],[f.maxX,f.maxZ],[f.minX,f.maxZ]];
  const inset=corners.map(([x,z])=>[x+(x===f.minX?.26:-.26),z+(z===f.minZ?.26:-.26)]);
  for(let i=0;i<4;i++){
    const j=(i+1)%4,[x,z]=corners[i],[xx,zz]=corners[j],[u,v]=inset[i],[uu,vv]=inset[j];
    api.quad([x,.055,z],[xx,.055,zz],[xx,-.24,zz],[x,-.24,z],[.34,.33,.29]);
    api.quad([x,.055,z],[u,.055,v],[uu,.055,vv],[xx,.055,zz],[.46,.47,.43]);
    api.quad([u,0,v],[uu,0,vv],[uu,.055,vv],[u,.055,v],[.41,.41,.38]);
  }
}

module.exports={buildEstateGardens,buildEstateGround};
