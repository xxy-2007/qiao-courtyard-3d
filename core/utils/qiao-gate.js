'use strict';

/* Image-reference entrance, built entirely from local 3-D geometry.
 * Local +Z is the public-facing side. Units follow the game, not a survey.
 * The 2.25-unit central passage is open at floor level throughout.
 */
const COLORS = {
  brick: [.34,.365,.365], brick2: [.40,.416,.406], mortar: [.245,.275,.273],
  stone: [.64,.625,.56], pale: [.72,.69,.61], shade: [.48,.48,.435],
  roof: [.265,.29,.29], tile: [.435,.455,.439], ridge: [.54,.54,.485],
  wood: [.22,.125,.075], wood2: [.32,.195,.11], iron: [.105,.117,.113],
  dark: [.20,.21,.195]
};

function geometry(api) {
  const box=api.box, tri=api.tri, quad=api.quad, at=api.at;
  function ellipsoid(x,y,z,rx,ry,rz,color,segments,rings) {
    segments=Math.min(segments||10,Math.max(rx,ry,rz)<.10?5:8);rings=Math.min(rings||6,Math.max(rx,ry,rz)<.10?3:4);
    function p(a,b){return [x+rx*Math.sin(b)*Math.cos(a),y+ry*Math.cos(b),z+rz*Math.sin(b)*Math.sin(a)];}
    for(let j=0;j<rings;j++)for(let i=0;i<segments;i++) {
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments,c=j*Math.PI/rings,d=(j+1)*Math.PI/rings;
      if(j===0)tri(p(a,c),p(a,d),p(b,d),color);
      else if(j===rings-1)tri(p(a,c),p(a,d),p(b,c),color);
      else quad(p(a,c),p(a,d),p(b,d),p(b,c),color);
    }
  }
  // Tubes keep every tile, carved band and metal ring genuinely volumetric.
  function tube(points,radius,color,sides) {
    sides=Math.min(sides||6,4);
    const rings=points.map((p,i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],t=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(t[0],t[1],t[2])||1;
      t.forEach((v,k)=>t[k]=v/l);
      const ref=Math.abs(t[1])>.9?[1,0,0]:[0,1,0];
      const u=[t[1]*ref[2]-t[2]*ref[1],t[2]*ref[0]-t[0]*ref[2],t[0]*ref[1]-t[1]*ref[0]],ul=Math.hypot(u[0],u[1],u[2]);
      u.forEach((v,k)=>u[k]=v/ul);
      const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]];
      return Array.from({length:sides},(_,k)=>{const q=k*Math.PI*2/sides;return p.map((n,j)=>n+radius*(Math.cos(q)*u[j]+Math.sin(q)*v[j]));});
    });
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<sides;k++)quad(rings[i][k],rings[i][(k+1)%sides],rings[i+1][(k+1)%sides],rings[i+1][k],color);
    for(let k=1;k<sides-1;k++){tri(rings[0][0],rings[0][k+1],rings[0][k],color);const r=rings[rings.length-1];tri(r[0],r[k],r[k+1],color);}
  }
  function ring(x,y,z,r,t,color,n) {
    const p=[];n=Math.min(n||18,14);
    for(let i=0;i<=n;i++){const a=i*Math.PI*2/n;p.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z]);}
    tube(p,t,color,5);
  }
  function spiral(x,y,z,scale,turn,color) {
    const p=[];
    for(let i=0;i<=9;i++){const a=i/9*Math.PI*2.5*turn,r=scale*(1-i/11.25);p.push([x+Math.cos(a)*r,y+Math.sin(a)*r,z]);}
    tube(p,Math.max(.012,scale*.09),color,5);
  }
  function frame(x,y,z,w,h,color,thickness) {
    const t=thickness||.055;
    box(x-w/2,y,z,t,h,.08,color);box(x+w/2,y,z,t,h,.08,color);
    box(x,y,z,w,t,.08,color);box(x,y+h-t,z,w,t,.08,color);
  }
  function diamond(x,y,z,w,h,color) {
    const p=[[x,y+h/2,z],[x+w/2,y,z],[x,y-h/2,z],[x-w/2,y,z],[x,y+h/2,z]];
    tube(p,.025,color,5);
  }
  function flower(x,y,z,r,color) {
    ellipsoid(x,y,z,.11*r/.22,.11*r/.22,.055,color,8,4);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;
      ellipsoid(x+Math.cos(a)*r*.7,y+Math.sin(a)*r*.7,z,.10*r/.22,.10*r/.22,.038,color,8,4);
    }
  }
  function fretBand(x,y,z,w,scale,color) {
    const cell=scale||.38,n=Math.max(1,Math.floor(w/cell));
    for(let i=0;i<n;i++) {
      const a=x-w/2+(i+.12)*w/n,b=x-w/2+(i+.84)*w/n,m=(a+b)/2;
      tube([[a,y,z],[a,y+.14,z],[b,y+.14,z],[b,y+.025,z],[m,y+.025,z],[m,y+.085,z]],.016,color,4);
    }
  }
  // Curved grey-tile roofs: twin concave pitches, upturned corners, cylindrical
  // tile channels, round eave ends, decorated ridge and small end sculptures.
  function tiledRoof(cx,base,z,width,depth,rise,ornate) {
    const ex=width/2,ez=depth/2,rows=4;
    function height(x,u){return base+rise*Math.pow(1-u,1.7)+.13*Math.pow(u,8)+.17*Math.pow(Math.abs(x)/ex,8)*Math.pow(u,.7);}
    [-1,1].forEach(s=>{
      for(let j=0;j<rows;j++) {
        const u=j/rows,v=(j+1)/rows;
        for(let i=0;i<8;i++) {
          const x=-ex+width*i/8,x2=-ex+width*(i+1)/8;
          quad([cx+x,height(x,u),z+s*ez*u],[cx+x2,height(x2,u),z+s*ez*u],
            [cx+x2,height(x2,v),z+s*ez*v],[cx+x,height(x,v),z+s*ez*v],COLORS.roof);
        }
      }
      const count=Math.round(width/.18);
      for(let i=0;i<=count;i++) {
        const x=-ex+width*i/count,p=[];
        for(let j=0;j<=rows;j++){const u=j/rows;p.push([cx+x,height(x,u)+.048,z+s*ez*u]);}
        tube(p,.067,i%4===0?COLORS.ridge:COLORS.tile,6);
        // Round tile end and tiny raised boss are visible from street level.
        ellipsoid(cx+x,height(x,1)+.025,z+s*(ez+.024),.071,.071,.030,COLORS.tile,8,4);
        if(i%4===0)ellipsoid(cx+x,height(x,1)+.025,z+s*(ez+.05),.023,.024,.014,COLORS.ridge,6,3);
      }
      // Clay overlaps across each roof slope, and double fascia under the eave.
      for(let j=2;j<rows;j+=2){const u=j/rows,p=[];for(let i=0;i<=12;i++){const x=-ex+width*i/12;p.push([cx+x,height(x,u)+.014,z+s*ez*u]);}tube(p,.012,COLORS.shade,4);}
      const edge=[];for(let i=0;i<=16;i++){const x=-ex+width*i/16;edge.push([cx+x,height(x,1)-.06,z+s*(ez-.02)]);}tube(edge,.075,COLORS.dark,6);
      for(let x=-ex+.16;x<ex;x+=.29){
        const y=height(x,1);box(cx+x,y-.27,z+s*(ez-.18),.095,.23,.33,COLORS.shade);
        box(cx+x,y-.25,z+s*(ez-.14),.19,.085,.44,COLORS.stone);
        box(cx+x,y-.16,z+s*(ez-.13),.26,.065,.48,COLORS.shade);
      }
    });
    // Raised perimeter ridges follow the curved pitches up to the ridge ends.
    [-1,1].forEach(t=>[-1,1].forEach(s=>{
      const p=[];for(let i=0;i<=rows;i++){const u=i/rows;p.push([cx+t*ex,height(t*ex,u)+.13,z+s*ez*u]);}
      p.push([cx+t*(ex+.09),height(t*ex,1)+.27,z+s*(ez+.09)]);
      tube(p,.090,COLORS.ridge,7);
      ellipsoid(cx+t*(ex+.09),height(t*ex,1)+.28,z+s*(ez+.09),.085,.14,.075,COLORS.stone,8,4);
    }));
    box(cx,base+rise+.015,z,width+.04,.18,.20,COLORS.shade);
    box(cx,base+rise+.18,z,width+.09,.065,.25,COLORS.ridge);
    for(let x=-ex+.16;x<ex-.1;x+=.28)box(cx+x,base+rise+.067,z+.112,.10,.09,.023,COLORS.stone);
    if(ornate) {
      [-1,1].forEach(s=>{
        // Stylized chiwen silhouette with curled tail, chest, head and horn.
        const x=cx+s*(ex-.10),y=base+rise+.28;
        tube([[x-s*.15,y,z],[x+s*.06,y+.10,z],[x+s*.18,y+.30,z],[x+s*.11,y+.45,z],[x-s*.01,y+.46,z]],.085,COLORS.ridge,7);
        ellipsoid(x,y+.12,z,.14,.16,.09,COLORS.stone,9,5);
        ellipsoid(x-s*.03,y+.36,z,.115,.10,.10,COLORS.ridge,8,4);
        ellipsoid(x-s*.10,y+.37,z+.026,.085,.042,.074,COLORS.stone,8,4);
        tube([[x+.025*s,y+.41,z],[x+.055*s,y+.55,z],[x-.025*s,y+.56,z]],.028,COLORS.ridge,5);
        // Four little ridge beasts descend the projecting front rake.
        for(let k=0;k<3;k++) {
          const u=.2+k*.18,by=height(s*ex,u)+.18,bz=z+ez*u;
          ellipsoid(cx+s*ex,by,bz,.063,.081,.13,COLORS.ridge,7,4);
          ellipsoid(cx+s*ex,by+.10,bz+.08,.052,.074,.062,COLORS.stone,7,4);
        }
      });
    }
  }
  // A stone-and-brick wall with a true semicircular opening, including soffit.
  function archedWall(cx,width,height,r,spring,depth) {
    const side=(width-2*r)/2,top=spring+r,z=depth/2;
    [-1,1].forEach(s=>box(cx+s*(r+side/2),.05,0,side,height-.05,depth,COLORS.brick,'wall'));
    box(cx,top,0,2*r,height-top,depth,COLORS.brick,'wall');
    const n=22;
    for(let i=0;i<n;i++){
      const a=i*Math.PI/n,b=(i+1)*Math.PI/n;
      const x=cx+Math.cos(a)*r,x2=cx+Math.cos(b)*r,y=spring+Math.sin(a)*r,y2=spring+Math.sin(b)*r;
      quad([x,y,z],[x2,y2,z],[x2,top,z],[x,top,z],COLORS.brick2);
      quad([x2,y2,-z],[x,y,-z],[x,top,-z],[x2,top,-z],COLORS.brick);
      quad([x,y,-z],[x2,y2,-z],[x2,y2,z],[x,y,z],COLORS.shade);
    }
  }
  function stoneArch(cx,r,spring,depth,band) {
    const z=depth/2+.022,n=23;
    [-1,1].forEach(front=>{
      const z1=front*z,z2=front*(z+.078);
      for(let i=0;i<n;i++){
        const a=i*Math.PI/n+.006,b=(i+1)*Math.PI/n-.006;
        const q=(a,r,z)=>[cx+Math.cos(a)*r,spring+Math.sin(a)*r,z];
        quad(q(a,r,z2),q(b,r,z2),q(b,r+band,z2),q(a,r+band,z2),i%3===0?COLORS.pale:COLORS.stone);
        quad(q(a,r,z1),q(a,r,z2),q(a,r+band,z2),q(a,r+band,z1),COLORS.shade);
        quad(q(b,r,z2),q(b,r,z1),q(b,r+band,z1),q(b,r+band,z2),COLORS.shade);
      }
      [-1,1].forEach(s=>{
        for(let y=.08,i=0;y<spring;y+=.31,i++)box(cx+s*(r+band/2),y,front*(z+.041),band-.012,Math.min(.294,spring-y),.09,i%3===0?COLORS.pale:COLORS.stone);
      });
    });
  }
  function closedDoor(cx,r,spring,z) {
    if(api.obstacle)api.obstacle(cx,.075,z,2*r,spring+r-.085,.15,'wall');
    const columns=12,w=2*r/columns;
    for(let i=0;i<columns;i++) {
      const x=-r+(i+.5)*w,h=spring+Math.sqrt(Math.max(0,r*r-x*x));
      box(cx+x,.075,z,w-.012,h-.085,.12,i%3?COLORS.wood:COLORS.wood2);
    }
    box(cx,.08,z+.067,.026,spring+r-.10,.025,COLORS.iron);
    [.50,1.14,1.69].forEach(y=>{
      box(cx,y,z+.087,r*2-.08,.055,.032,COLORS.iron);
      for(let i=-3;i<=3;i++)ellipsoid(cx+i*r*.25,y+.027,z+.116,.033,.033,.023,COLORS.iron,7,4);
    });
    [-1,1].forEach(s=>{
      ellipsoid(cx+s*.15,1.29,z+.12,.075,.07,.027,COLORS.iron,9,4);
      ring(cx+s*.15,1.19,z+.15,.09,.017,COLORS.iron,14);
    });
  }
  function brickPanel(cx,y,z,w,h,back) {
    const bh=.205,rows=Math.ceil(h/bh),bw=.42;
    for(let j=0;j<rows;j++){
      const yy=y+j*bh,hh=Math.min(.187,y+h-yy);if(hh<=0)continue;
      for(let xx=-w/2-(j%2)*bw/2;xx<w/2;xx+=bw){
        const l=Math.max(-w/2,xx+.012),r=Math.min(w/2,xx+bw-.012);
        if(r-l>.018)box(cx+(l+r)/2,yy,z,r-l,hh,back?.018:.026,(j+Math.round(xx*8))%4===0?COLORS.brick2:COLORS.brick);
      }
    }
  }
  function stoneLion(x,z,mirror) {
    box(x,.05,z,.60,.12,.71,COLORS.shade,'wall');
    box(x,.17,z,.54,.30,.64,COLORS.stone,'wall');
    box(x,.47,z,.62,.10,.73,COLORS.pale,'wall');
    frame(x,.225,z+.327,.40,.16,COLORS.pale,.035);
    ellipsoid(x,.79,z-.02,.195,.28,.225,COLORS.stone,10,6);
    [-1,1].forEach(s=>ellipsoid(x+s*.125,.62,z+.19,.09,.075,.14,COLORS.pale,8,4));
    ellipsoid(x,.99,z+.12,.21,.195,.19,COLORS.pale,10,6);
    ellipsoid(x,1.055,z+.265,.135,.074,.10,COLORS.stone,9,4);
    ellipsoid(x,.96,z+.264,.12,.035,.10,COLORS.shade,8,4);
    [-1,1].forEach(s=>{
      ellipsoid(x+s*.165,1.135,z+.12,.078,.09,.068,COLORS.stone,8,4);
      ellipsoid(x+s*.075,1.083,z+.275,.025,.021,.015,COLORS.dark,7,3);
    });
    for(let i=0;i<10;i++){const a=i*Math.PI*2/10;ellipsoid(x+Math.cos(a)*.188,1.005+Math.sin(a)*.188,z+.03,.068,.065,.068,COLORS.stone,7,4);}
    tube([[x,.76,z-.21],[x+mirror*.21,.73,z-.27],[x+mirror*.26,.92,z-.18],[x+mirror*.16,.96,z-.11]],.056,COLORS.pale,6);
    ellipsoid(x+mirror*.12,.67,z+.30,.085,.082,.083,COLORS.stone,8,4);
  }
  function drumStone(x,z) {
    box(x,.05,z,.59,.12,.72,COLORS.shade,'wall');
    box(x,.17,z,.48,.38,.64,COLORS.stone,'wall');
    box(x,.55,z,.57,.09,.69,COLORS.pale,'wall');
    frame(x,.235,z+.329,.37,.22,COLORS.pale,.028);
    diamond(x,.35,z+.382,.24,.13,COLORS.stone);
    // A round drum supported by a carved stone saddle.
    box(x,.64,z,.33,.19,.42,COLORS.stone,'wall');
    ellipsoid(x,.99,z,.34,.40,.22,COLORS.stone,16,8);
    ring(x,.99,z+.204,.294,.031,COLORS.pale,20);
    ring(x,.99,z-.204,.294,.027,COLORS.shade,20);
    spiral(x,.99,z+.235,.17,1,COLORS.pale);
    [-1,1].forEach(s=>spiral(x+s*.12,.70,z+.251,.078,s,COLORS.pale));
    if(api.obstacle)api.obstacle(x,.05,z,.59,1.33,.72,'wall');
  }
  return {box,tri,quad,at,ellipsoid,tube,ring,spiral,frame,diamond,flower,fretBand,tiledRoof,archedWall,stoneArch,closedDoor,brickPanel,stoneLion,drumStone};
}

function buildDetailedGate(api) {
  const g=geometry(api),C=COLORS;
  const {box,at,archedWall,stoneArch,brickPanel,tiledRoof,frame,flower,diamond,fretBand,spiral}=g;
  // Central volume and side portals remain separate, so the arch is a real hole.
  archedWall(0,4.6,5.17,1.125,2.30,1.35);
  stoneArch(0,1.13,2.30,1.35,.285);
  [-1,1].forEach(s=>{
    archedWall(s*3.60,2.60,3.70,.66,1.77,1.15);
    stoneArch(s*3.60,.66,1.77,1.15,.22);
    g.closedDoor(s*3.60,.642,1.77,.52);
    // The two outer wings meet the existing compound wall at local ±6.3.
    box(s*5.60,.05,0,1.40,3.32,1.02,C.brick,'wall');
    [-1,1].forEach(f=>brickPanel(s*5.60,.20,f*.524,1.35,2.84,true));
    box(s*5.60,.05,0,1.45,.21,1.11,C.shade);
    box(s*5.60,3.18,0,1.48,.10,1.10,C.stone);
    tiledRoof(s*5.60,3.32,0,1.50,1.32,.35,false);
    // Narrow pilasters at each side of the central high pavilion.
    for(let y=.16,i=0;y<4.0;y+=.30,i++)box(s*2.21,y,.721,.25,.285,.20,i%2?C.stone:C.pale);
    box(s*2.21,.05,0,.37,.19,1.55,C.shade);
    box(s*2.21,.24,.03,.34,.11,1.52,C.stone);
    box(s*2.21,3.90,.0,.38,.13,1.56,C.pale);
    // Stone courses beside the central opening, stopped before the arch.
    for(let row=0;row<11;row++) {
      const y=.12+row*.31,w=.54+(row%2)*.08;
      box(s*1.84,y,.698,w,.285,.065,row%3===0?C.pale:C.stone);
      box(s*1.84,y,-.698,w,.285,.065,row%3===0?C.stone:C.shade);
    }
    // Shallow brick faces above and beside the side portals.
    brickPanel(s*3.60,2.72,.591,2.40,.41);
    brickPanel(s*3.60,2.72,-.591,2.40,.72,true);
    [-1,1].forEach(t=>brickPanel(s*3.60+t*1.08,.18,.591,.39,2.32));
    box(s*3.60,3.16,.02,2.78,.12,1.31,C.shade);
    box(s*3.60,3.30,.02,2.72,.13,1.28,C.stone);
    [-1,1].forEach(f=>{
      fretBand(s*3.60,3.33,f*.70,2.30,.32,C.pale);
      box(s*3.60,3.56,f*.625,2.73,.085,.16,C.shade);
    });
    tiledRoof(s*3.60,3.77,.0,3.04,1.94,.66,true);
    g.stoneLion(s*4.72,1.12,s);
    g.drumStone(s*1.69,1.10);
    // Open leaves tuck behind the jambs, entirely outside the central clear gap.
    at(s*1.175,-.17,0,()=>{
      box(0,.07,0,.075,2.26,1.09,C.wood,'wall');
      for(let z=-.45;z<=.45;z+=.14)box(s*.045,.10,z,.026,2.18,.12,C.wood2);
      [.48,1.12,1.73].forEach(y=>box(s*.061,y,0,.03,.06,1.10,C.iron));
      for(let z=-.4;z<=.42;z+=.20)[.51,1.15,1.76].forEach(y=>g.ellipsoid(s*.086,y,z,.021,.025,.025,C.iron,6,3));
    });
  });
  // Front and back entablatures: moldings, rectangular panels and floral relief.
  [-1,1].forEach(f=>{
    box(0,3.83,f*.715,4.38,.13,.21,C.shade);
    box(0,3.99,f*.741,4.55,.115,.24,C.pale);
    box(0,4.14,f*.702,4.29,.90,.16,C.stone);
    frame(0,4.12,f*.803,4.18,.91,C.pale,.064);
    frame(0,4.22,f*.822,2.14,.65,C.shade,.052);
    // Reserved plaque rectangle: front z=.832, y 4.26..4.84, width 1.82.
    box(0,4.26,f*.810,1.82,.58,.044,C.pale);
    [-1,1].forEach(s=>{
      frame(s*1.56,4.27,f*.822,.65,.57,C.shade,.037);
      flower(s*1.56,4.555,f*.876,.19,C.pale);
      diamond(s*1.56,4.555,f*.873,.48,.43,C.shade);
      [-1,1].forEach(t=>spiral(s*1.99,4.52+t*.17,f*.861,.076,t,C.pale));
    });
    fretBand(0,4.975,f*.801,4.20,.33,C.pale);
    box(0,5.15,f*.732,4.61,.15,.33,C.shade);
    // Floral band follows the stone arch crown under the main plaque.
    for(let i=0;i<9;i++){
      const x=-1.86+i*.465;spiral(x,3.90,f*.837,.095,i%2?1:-1,C.pale);
    }
  });
  // Front/back arch spandrels have small raised diamonds, not empty flat blocks.
  [-1,1].forEach(f=>[-1,1].forEach(s=>diamond(s*1.48,3.47,f*.726,.32,.33,C.pale)));
  tiledRoof(0,5.37,0,5.37,2.76,1.08,true);
  return {width:12.60,clearWidth:2.25,archSpringY:2.30,archTopY:3.425,
    bounds:{min:[-6.525,.05,-1.545],max:[6.525,7.32,1.545]},
    plaque:{x:0,y:4.26,z:.832,width:1.82,height:.58},
    basis:'+Z faces outward; y values are above the unchanged game floor'};
}

function buildDetailedScreen(api) {
  const g=geometry(api),C=COLORS,{box,frame,fretBand,flower}=g;
  const panelStone=[.52,.515,.49];
  const stoneColorAt=point=>{
    const broad=Math.sin(point[0]*2.6+point[2]*1.8+point[1]*2.2)*Math.sin(point[1]*3.7-point[2]*.8);
    const grain=Math.sin(point[0]*9.2+point[1]*11.7+point[2]*8.3);
    const variation=.030*broad+.008*grain;
    return[panelStone[0]+variation,panelStone[1]+variation,panelStone[2]+variation*.9];
  };
  function stonePanelSkin(x,bottom,depth,width,height,face){
    const z=face*depth,columns=6,rows=8;
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
      const left=x-width/2+width*column/columns,right=x-width/2+width*(column+1)/columns;
      const low=bottom+height*row/rows,high=bottom+height*(row+1)/rows;
      if(face===1)api.quad([left,low,z],[right,low,z],[right,high,z],[left,high,z],stoneColorAt);
      else api.quad([right,low,z],[left,low,z],[left,high,z],[right,high,z],stoneColorAt);
    }
  }

  // The reference screen has a raised central pavilion and two lower wings.
  // All three share the existing stepped plinth and its ground-level footprint.
  box(0,.05,0,6.46,.14,.86,C.shade,'wall');
  box(0,.19,0,6.32,.20,.72,C.stone,'wall');
  box(0,.39,0,6.20,.13,.79,C.pale,'wall');
  box(0,.52,0,2.82,2.86,.48,C.brick,'wall');
  for(const side of[-1,1]){
    box(side*2.22,.52,0,1.62,2.34,.48,C.brick,'wall');
    for(let row=0;row<9;row++){
      box(side*2.91,.53+row*.266,0,.32,.255,.65,row%3?C.stone:C.pale);
    }
    box(side*2.91,2.91,0,.43,.12,.76,C.shade);
    for(let row=0;row<11;row++){
      box(side*1.32,.54+row*.255,0,.18,.245,.61,row%3?C.stone:C.pale);
    }
    box(side*1.32,3.29,0,.26,.10,.68,C.shade);
  }

  for(const face of[-1,1]){
    // A rectangular stone field supports the large raised Fu inscription.
    box(0,.68,face*.262,2.46,2.53,.085,C.shade);
    frame(0,.70,face*.334,2.42,2.49,C.stone,.075);
    frame(0,.91,face*.367,2.17,2.11,C.pale,.05);
    box(0,1.01,face*.412,1.96,1.88,.04,panelStone);
    stonePanelSkin(0,1.01,.434,1.96,1.88,face);
    frame(0,.99,face*.438,2.01,1.92,C.stone,.035);

    // The photographed wings are recessed plain stone fields beneath low eaves.
    for(const side of[-1,1]){
      const x=side*2.22;
      box(x,.73,face*.262,1.48,1.92,.075,C.shade);
      frame(x,.77,face*.334,1.43,1.86,C.stone,.065);
      frame(x,.91,face*.367,1.21,1.58,C.pale,.035);
      box(x,.95,face*.405,1.10,1.47,.035,panelStone);
      stonePanelSkin(x,.95,.4245,1.10,1.47,face);
      box(x,2.69,face*.285,1.59,.065,.12,C.shade);
      box(x,2.80,face*.28,1.66,.07,.14,C.pale);
    }

    // Small floral corner blocks and the carved lower band join the three bays.
    for(const side of[-1,1]){
      flower(side*1.12,.91,face*.432,.085,C.stone);
      flower(side*1.12,2.93,face*.432,.085,C.stone);
    }
    fretBand(0,.55,face*.41,5.54,.32,C.pale);
    box(0,3.31,face*.28,2.86,.08,.14,C.shade);
    box(0,3.40,face*.26,2.98,.07,.17,C.pale);

    if(face===1){
      // The title reads right-to-left as 尊古. Its letters are supplied by the
      // shared inscription mesh, with a dark plaque and narrow aged-gold frame.
      box(0,3.045,.45,.98,.25,.09,C.dark);
      frame(0,3.045,.498,.98,.25,[.65,.53,.30],.022);
    }else{
      fretBand(0,3.10,-.39,2.18,.36,C.pale);
    }
  }

  // Inner ends of the low roofs tuck into the taller central masonry.
  for(const side of[-1,1])g.tiledRoof(side*2.22,2.95,0,1.83,.97,.35,false);
  g.tiledRoof(0,3.41,0,3.16,1.05,.50,true);
  return{
    width:6.63,height:4.78,
    bounds:{min:[-3.49,.05,-.70],max:[3.49,4.78,.70]},
    tiers:{center:{roofBase:3.41,ridgeHeight:4.778,width:3.16},wings:{roofBase:2.95,ridgeHeight:3.67,width:1.83}},
    inscription:{centerY:1.95,glyphHeight:1.45,fieldBottom:1.01,fieldHeight:1.88,fieldWidth:1.96,fieldFront:.434,surfaceDepth:.446},
    plaque:{bottom:3.045,height:.25,width:.98,fieldFront:.495,textBottom:3.095,textHeight:.15,textWidth:.74,surfaceDepth:.506},
    reference:'Photo-based three-bay raised-center silhouette; interpreted game dimensions.'
  };
}

module.exports={buildDetailedGate,buildDetailedScreen};

