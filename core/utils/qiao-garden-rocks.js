'use strict';

/* Weathered garden limestone. Cavities and bedding joints are part of the
 * surface, not a dark decal; the original walking collision stays with the
 * garden author. Sizes remain in the existing game's coordinate system.
 */
function buildGardenRock(api,spec) {
  const {tri,quad,at}=api,mark=api.markMaterial||((kind,fn)=>fn());
  const x=spec.x,z=spec.z,r=spec.r,h=spec.h,seed=spec.seed||1;
  const sides=r>1?28:r>.65?24:20,bands=r>1?23:r>.65?20:17;
  let triangles=0;
  const pi=Math.PI,tau=pi*2;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const fract=n=>n-Math.floor(n);
  const rand=n=>fract(Math.sin(n*12.9898+seed*78.233)*43758.5453);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const limestone=[.61,.60,.545],pale=[.725,.71,.645],damp=[.395,.425,.385];
  const pits=[];
  // Larger dissolution pockets have a pronounced lip and rounded inner floor.
  // Two smaller pores break their regularity. The mesh remains fully closed.
  for(let j=0;j<6;j++)pits.push({a:rand(j+4)*tau,t:.17+rand(j+21)*.65,
    wa:.16+rand(j+42)*.16,wt:.07+rand(j+65)*.06,depth:.12+rand(j+86)*.18});
  const fissures=[];
  for(let j=0;j<3;j++)fissures.push({a:rand(j+120)*tau,t:.28+rand(j+132)*.49,
    slope:(rand(j+144)-.5)*.7,length:.16+rand(j+155)*.23});

  function surface(a,t) {
    // A broad split crown and displaced lobes replace the old pointed prism.
    const envelope=.72+.27*Math.sin(pi*t)-.28*Math.pow(t,5);
    const lobes=.073*Math.sin(a*3+seed*.7+t*3.3)+.045*Math.cos(a*5-seed*.9-t*4.8);
    const angular=.020*Math.sin(a*11+seed+t*1.7)+.011*Math.cos(a*17-t*8);
    const bedding=.025*Math.sin(t*29+a*.8+seed*.33)+.016*Math.sin(t*53-a*.7);
    let cavity=0,rim=0;
    for(let j=0;j<pits.length;j++){
      const p=pits[j],da=wrap(a-p.a)/p.wa,dt=(t-p.t)/p.wt,q=da*da+dt*dt;
      cavity+=p.depth*Math.exp(-q*1.75);
      rim+=.023*Math.exp(-Math.pow(Math.sqrt(q)-1.1,2)*13);
    }
    let split=0;
    for(let j=0;j<fissures.length;j++){
      const f=fissures[j],dy=t-f.t,da=wrap(a-f.a-dy*f.slope-.023*Math.sin(t*38+seed));
      split+=.085*Math.exp(-da*da/.0017)*Math.exp(-Math.pow(dy/f.length,6));
    }
    // Layer edges fold inward, giving genuine narrow ledges and shadow pockets.
    const shelf=.065*Math.exp(-Math.pow((t-(.30+.035*Math.sin(a*2+seed)))/.024,2))+
      .055*Math.exp(-Math.pow((t-(.61+.028*Math.cos(a*3-seed)))/.021,2));
    const radius=r*clamp(envelope+lobes+angular+bedding+rim-cavity-split-shelf,.29,1.055);
    const dx=r*.043*Math.sin(t*4+seed),dz=r*.047*Math.cos(t*3.4+seed*.6);
    const y=.05+t*(h-.05)+(Math.sin(a*3+seed)+.35*Math.cos(a*7-seed))*h*.012*Math.sin(pi*t);
    return {p:[dx+radius*Math.cos(a),y,dz+radius*Math.sin(a)],cavity,split,t,radius,a};
  }
  function tint(s) {
    const strata=.09*Math.sin(s.t*31+s.a*.9+seed)+.06*Math.cos(s.a*4-seed);
    let c=mix(limestone,pale,clamp(.31+strata,.06,.61));
    // Damp deposits follow sheltered recesses, without obscuring their shape.
    const moisture=clamp((.29-s.t)*.8+s.cavity*.9+s.split*.65,0,.25);
    c=mix(c,damp,moisture);
    return c;
  }
  const grid=[];
  for(let k=0;k<=bands;k++){
    const row=[];for(let i=0;i<sides;i++)row.push(surface(i*tau/sides,k/bands));grid.push(row);
  }
  function triangle(a,b,c,color){tri(a,c,b,color);triangles++;}
  mark(2,()=>at(x,z,0,()=>{
    for(let k=0;k<bands;k++)for(let i=0;i<sides;i++){
      const j=(i+1)%sides,a=grid[k][i],b=grid[k][j],c=grid[k+1][j],d=grid[k+1][i];
      const tintA=tint(a),tintB=tint(c);
      // Alternate the split to avoid a repeated diagonal highlight on strata.
      if((k+i)%2){triangle(a.p,b.p,d.p,tintA);triangle(b.p,c.p,d.p,tintB);}
      else{triangle(a.p,b.p,c.p,tintA);triangle(a.p,c.p,d.p,tintB);}
    }
    const crown=[r*.043*Math.sin(4+seed),h+.019*r,r*.047*Math.cos(3.4+seed*.6)];
    const bottom=[r*.043*Math.sin(seed),.05,r*.047*Math.cos(seed*.6)];
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides;
      triangle(grid[bands][i].p,grid[bands][j].p,crown,mix(limestone,pale,.41));
      triangle(grid[0][j].p,grid[0][i].p,bottom,limestone);
    }
    // Small attached moss rosettes cling to the foot and a few damp cavities.
    // Irregular strips hug the actual surface; they never become separate shrubs.
    for(let m=0;m<9;m++){
      const a=rand(m+191)*tau,t=.085+rand(m+212)*.19,
        width=.08+rand(m+234)*.10,height=.017+rand(m+256)*.035;
      const moss=[.235+rand(m+277)*.055,.30+rand(m+298)*.07,.16+rand(m+319)*.04];
      for(let q=0;q<5;q++){
        const aa=a+(q/4-.5)*width;
        const lo=surface(aa,t+height*.15*Math.sin(q*2.1+m)),
          hi=surface(aa,t+height*(.66+.22*Math.sin(q*1.9+m)));
        const ab=a+((q+1)/4-.5)*width,
          nextLo=surface(ab,t+height*.15*Math.sin((q+1)*2.1+m)),
          nextHi=surface(ab,t+height*(.66+.22*Math.sin((q+1)*1.9+m)));
        const lift=s=>s.p.map((v,i)=>v+(i===0?Math.cos(s.a)*.003:i===2?Math.sin(s.a)*.003:0));
        quad(lift(hi),lift(nextHi),lift(nextLo),lift(lo),moss);triangles+=2;
      }
    }
  }));
  return {version:'weathered-limestone-1',triangles,stoneCount:1,
    dissolutionPockets:pits.length,layerFissures:fissures.length,material:'weathered limestone'};
}

module.exports={buildGardenRock};
