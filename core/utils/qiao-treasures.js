/*
 * Three sculpted, mobile-friendly treasure props from the user's photo references.
 * These are interpreted silhouettes, not scans or measured museum reproductions.
 * Local coordinates: Y up, front +Z; all mesh minima are normalized to Y = 0.
 * Vertex layout: position XYZ, normal XYZ, colour RGB. No external assets.
 */
'use strict';

const TAU = Math.PI * 2;
function createTreasureMeshes() {
  const wood = [0.195, 0.160, 0.115];
  const carved = [0.29, 0.255, 0.18];
  const bronze = [0.385, 0.30, 0.16];
  const brass = [0.66, 0.46, 0.19];
  const gold = [0.84, 0.67, 0.34];
  const red = [0.62, 0.026, 0.026];
  const green = [0.065, 0.255, 0.17];
  const pale = [0.85, 0.80, 0.64];
  function tint(c, f) { return c.map(function(v) { return Math.max(0, Math.min(1, v * f)); }); }
  function sub(a,b) { return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
  function cross(a,b) { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
  function unit(v) { const n=Math.hypot(v[0],v[1],v[2]); return n > 1e-10 ? v.map(function(x){return x/n;}) : [0,1,0]; }
  function add(a,b) { return a.map(function(v,i){return v+b[i];}); }
  function scale(a,k) { return a.map(function(v){return v*k;}); }

  function sculpt() {
    const data=[];
    function tri(a,b,c,color,normals) {
      const n=cross(sub(b,a),sub(c,a));
      if(Math.hypot(n[0],n[1],n[2])<1e-10) return;
      const normal=unit(n);
      [a,b,c].forEach(function(p,i){const v=normals ? normals[i] : normal; data.push(p[0],p[1],p[2],v[0],v[1],v[2],color[0],color[1],color[2]);});
    }
    function quad(a,b,c,d,color) { tri(a,b,c,color);tri(a,c,d,color); }
    function box(x,y,z,w,h,d,c) {
      const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2,t=y+h;
      quad([l,y,f],[r,y,f],[r,t,f],[l,t,f],c);
      quad([r,y,b],[l,y,b],[l,t,b],[r,t,b],c);
      quad([r,y,f],[r,y,b],[r,t,b],[r,t,f],c);
      quad([l,y,b],[l,y,f],[l,t,f],[l,t,b],c);
      quad([l,t,f],[r,t,f],[r,t,b],[l,t,b],c);
      quad([l,y,b],[r,y,b],[r,y,f],[l,y,f],c);
    }
    function tube(a,b,r1,r2,c,sides,capStart,capEnd) {
      sides=sides||8;
      const axis=unit(sub(b,a));
      const basis=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0]));
      const other=cross(axis,basis);
      function p(t,r,origin){return add(origin,add(scale(basis,Math.cos(t)*r),scale(other,Math.sin(t)*r)));}
      for(let i=0;i<sides;i++){
        const t=i*TAU/sides,u=(i+1)*TAU/sides;
        const aa=p(t,r1,a),ab=p(u,r1,a),ba=p(t,r2,b),bb=p(u,r2,b);
        quad(aa,ab,bb,ba,tint(c,.96+.04*(i%3)));
        if(r1>0 && capStart!==false)tri(a,ab,aa,c);
        if(r2>0 && capEnd!==false)tri(b,ba,bb,c);
      }
    }
    function path(points,r,c,sides){
      for(let i=0;i<points.length-1;i++)tube(points[i],points[i+1],Array.isArray(r)?r[i]:r,Array.isArray(r)?r[i+1]:r,c,sides||7,i===0,i===points.length-2);
    }
    function ellipsoid(center,radius,c,segments,rings) {
      segments=segments||20;rings=rings||12;
      function p(a,b){return [center[0]+radius[0]*Math.sin(a)*Math.cos(b),center[1]+radius[1]*Math.cos(a),center[2]+radius[2]*Math.sin(a)*Math.sin(b)];}
      function n(p0){return unit(p0.map(function(v,i){return (v-center[i])/(radius[i]*radius[i]);}));}
      for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
        const a=p(j*Math.PI/rings,i*TAU/segments),b=p(j*Math.PI/rings,(i+1)*TAU/segments),d=p((j+1)*Math.PI/rings,i*TAU/segments),e=p((j+1)*Math.PI/rings,(i+1)*TAU/segments);
        tri(a,b,e,c,[n(a),n(b),n(e)]);tri(a,e,d,c,[n(a),n(e),n(d)]);
      }
    }
    function ring(center,r,minor,c,axis,segments,sides){
      axis=axis||'z';segments=segments||40;sides=sides||6;
      function p(a,b){const u=(r+minor*Math.cos(b))*Math.cos(a),v=(r+minor*Math.cos(b))*Math.sin(a),w=minor*Math.sin(b);return add(center,axis==='y'?[u,w,v]:axis==='x'?[w,u,v]:[u,v,w]);}
      for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){
        const a=p(i*TAU/segments,j*TAU/sides),b=p((i+1)*TAU/segments,j*TAU/sides),d=p(i*TAU/segments,(j+1)*TAU/sides),e=p((i+1)*TAU/segments,(j+1)*TAU/sides);
        if(axis==='y')quad(d,e,b,a,tint(c,.94+.04*(j%4)));
        else quad(a,b,e,d,tint(c,.94+.04*(j%4)));
      }
    }
    function lathe(x,y,z,profile,c,sides){
      sides=sides||16;
      for(let j=0;j<profile.length-1;j++)for(let i=0;i<sides;i++){
        const a=i*TAU/sides,b=(i+1)*TAU/sides,lo=profile[j],hi=profile[j+1];
        quad([x+lo[1]*Math.sin(a),y+lo[0],z+lo[1]*Math.cos(a)],[x+lo[1]*Math.sin(b),y+lo[0],z+lo[1]*Math.cos(b)],[x+hi[1]*Math.sin(b),y+hi[0],z+hi[1]*Math.cos(b)],[x+hi[1]*Math.sin(a),y+hi[0],z+hi[1]*Math.cos(a)],tint(c,.96+.03*(i%3)));
      }
    }
    function finish(meta){
      let low=Infinity;for(let i=1;i<data.length;i+=9)low=Math.min(low,data[i]);
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<data.length;i+=9){data[i+1]-=low;for(let k=0;k<3;k++){min[k]=Math.min(min[k],data[i+k]);max[k]=Math.max(max[k],data[i+k]);}}
      return Object.assign({},meta,{vertices:new Float32Array(data),vertexCount:data.length/9,bounds:{min:min,max:max}});
    }
    return {tri:tri,quad:quad,box:box,tube:tube,path:path,ellipsoid:ellipsoid,ring:ring,lathe:lathe,finish:finish};
  }

  function mirror(){
    const m=sculpt();
    // Raised ornamental plinth and a reclining rhinoceros, with its head to the right.
    m.box(0,0,0,1.08,.055,.49,carved);
    m.box(0,.055,0,1.025,.034,.44,bronze);
    m.box(0,.089,0,1.005,.027,.41,wood);
    for(let i=0;i<14;i++){
      const x=-.48+i*.074;
      m.path([[x,.025,.253],[x+.015,.052,.259],[x+.03,.025,.253],[x+.052,.052,.259]],.006,tint(bronze,1.15),5);
    }
    m.ellipsoid([-.105,.265,0],[.36,.155,.187],wood,28,14);
    m.ellipsoid([-.35,.195,.124],[.15,.108,.097],tint(wood,1.13),18,10);
    m.ellipsoid([-.27,.154,-.128],[.20,.048,.07],wood,18,8);
    m.ellipsoid([.185,.155,.147],[.18,.043,.065],wood,18,8);
    m.ellipsoid([.14,.15,-.139],[.175,.041,.053],wood,16,8);
    m.ellipsoid([.248,.295,.008],[.147,.152,.157],wood,20,12);
    m.ellipsoid([.369,.35,.025],[.147,.112,.118],wood,20,12);
    m.ellipsoid([.457,.326,.06],[.087,.067,.088],tint(wood,1.1),18,10);
    // Two distinct horns and upright ears are geometry, not a texture.
    m.path([[.476,.372,.063],[.50,.433,.055],[.487,.49,.04]],[.032,.020,0],carved,9);
    m.path([[.398,.42,.035],[.405,.468,.025]],[.019,0],carved,8);
    m.ellipsoid([.308,.443,-.02],[.037,.062,.025],wood,12,8);
    m.ellipsoid([.285,.43,.102],[.033,.057,.026],wood,12,8);
    m.ellipsoid([.393,.382,.126],[.012,.010,.009],[.04,.035,.027],10,6);
    m.ellipsoid([.462,.338,.145],[.010,.007,.006],wood,8,6);
    m.path([[-.405,.29,-.10],[-.476,.27,-.11],[-.475,.18,-.085]],.012,wood,7);
    m.ring([-.34,.202,.214],.067,.009,tint(wood,1.6),'z',28,5);
    // Dense carved stem under the circular mirror: cloud curls, leaves and raised beads.
    m.lathe(0,.37,-.035,[[0,.105],[.06,.075],[.15,.125],[.28,.11],[.36,.165],[.45,.185]],carved,12);
    for(let row=0;row<4;row++)for(let s=-1;s<=1;s++){
      const x=s*(.07+row*.012),y=.44+row*.075;
      m.ring([x,y,.075],.035,.009,tint(bronze,1.1),'z',18,5);
      m.ellipsoid([x+.015,y-.013,.081],[.017,.032,.018],carved,8,6);
    }
    m.path([[-.075,.64,.02],[-.22,.77,.01],[-.33,.87,0]],.024,carved,8);
    m.path([[.075,.64,.02],[.22,.77,.01],[.33,.87,0]],.024,carved,8);
    const cy=1.263,rr=.486;
    // Glass is a solid shaded disc: reflection is intentionally an artistic cue.
    m.tube([0,cy,-.071],[0,cy,-.027],rr,rr,wood,64);
    for(let i=0;i<64;i++){
      const a=i*TAU/64,b=(i+1)*TAU/64;
      m.tri([0,cy,-.024],[rr*Math.cos(a),cy+rr*Math.sin(a),-.024],[rr*Math.cos(b),cy+rr*Math.sin(b),-.024],[.27,.40,.39]);
    }
    m.quad([-.34,cy+.31,-.021],[.07,cy-.44,-.021],[.14,cy-.39,-.021],[-.27,cy+.36,-.021],[.43,.56,.53]);
    m.quad([-.385,cy+.235,-.020],[.055,cy-.457,-.020],[.07,cy-.444,-.020],[-.371,cy+.251,-.020],[.58,.68,.62]);
    m.ring([0,cy,-.02],.491,.032,wood,'z',64,8);
    m.ring([0,cy,.006],.464,.010,tint(bronze,1.28),'z',64,5);
    m.ring([0,cy,-.025],.524,.008,carved,'z',64,5);
    for(let i=0;i<40;i++){
      const a=i*TAU/40;
      m.ellipsoid([.513*Math.cos(a),cy+.513*Math.sin(a),-.007],[.01,.01,.008],tint(bronze,.87),6,4);
    }
    return m.finish({id:'mirror',name:'犀牛望月镜',subtitle:'伏犀托镜 · 云纹镜座',description:'参考照片塑造伏卧犀牛、双角、雕花镜座与直立圆镜。镜面使用着色几何表现，不模拟真实反射；摆放位置为游戏设计。',placement:'floor'});
  }

  function ball(){
    const m=sculpt();
    // Brass canopy, suspended silver globe and three concentric curtains of red silk.
    m.lathe(0,.845,0,[[0,0],[0,.475],[.015,.508],[.049,.508],[.065,.47],[.065,0]],brass,56);
    m.ring([0,.87,0],.491,.012,gold,'y',56,5);
    m.ring([0,.88,0],.365,.007,bronze,'y',48,5);
    m.ring([0,.88,0],.222,.006,bronze,'y',40,5);
    m.tube([0,.90,0],[0,1,0],.014,.014,bronze,10);
    m.ring([0,.99,0],.022,.007,bronze,'z',14,6);
    m.tube([0,.675,0],[0,.85,0],.027,.027,brass,10);
    m.ellipsoid([0,.475,0],[.255,.255,.255],[.64,.70,.69],32,20);
    m.ring([0,.51,0],.254,.006,[.85,.87,.83],'y',48,5);
    // Silver curved ribs catch light and maintain the spherical silhouette at small sizes.
    for(let k=0;k<10;k++){
      const a=k*TAU/10,points=[];
      for(let j=1;j<12;j++){
        const theta=j*Math.PI/12;
        points.push([.257*Math.sin(theta)*Math.cos(a),.475+.257*Math.cos(theta),.257*Math.sin(theta)*Math.sin(a)]);
      }
      m.path(points,.0035,k%2?[.78,.83,.80]:[.42,.50,.50],5);
    }
    function tassels(count,r,top,bottom,phase){
      for(let i=0;i<count;i++){
        const a=i*TAU/count+phase,x=r*Math.cos(a),z=r*Math.sin(a),drop=bottom+.018*Math.sin(i*1.9);
        m.tube([x,top,z],[x,top-.05,z],.017,.016,gold,8);
        m.tube([x,top-.05,z],[x,drop+.034,z],.019,.025,tint(red,.91+.05*(i%4)),7);
        m.ring([x,top-.045,z],.018,.0035,gold,'y',8,3);
        // Split ends read as separate strands, not flat red planes.
        for(let f=0;f<4;f++){
          const fa=f*TAU/4;
          m.path([[x+.012*Math.cos(fa),drop+.052,z+.012*Math.sin(fa)],[x+.025*Math.cos(fa),drop,z+.025*Math.sin(fa)]],.0048,tint(red,1.1),5);
        }
      }
    }
    tassels(24,.468,.836,.048,0);
    tassels(16,.35,.834,.192,.13);
    tassels(12,.215,.83,.422,.26);
    return m.finish({id:'ball',name:'万人球',subtitle:'银球映影 · 千缕红穗',description:'参考照片塑造黄铜顶盘、银色圆球与三圈红色垂穗。球体为着色曲面，未模拟房间倒影；摆放位置为游戏设计。',placement:'hanging'});
  }

  function lantern(){
    const m=sculpt();
    function radial(r,y,a){return [Math.cos(a)*r,y,Math.sin(a)*r];}
    // Central wooden spine and a faceted, framed glass lantern.
    m.lathe(0,.065,0,[[0,.018],[.04,.045],[.10,.06],[.16,.027],[.25,.072],[.32,.045],[.43,.11],[.52,.12],[.58,.155]],wood,12);
    m.lathe(0,.69,0,[[0,.20],[.035,.225],[.065,.20],[.095,.176]],carved,8);
    m.lathe(0,1.21,0,[[0,.176],[.035,.20],[.070,.225],[.095,.175]],carved,8);
    for(let i=0;i<8;i++){
      const a=(i+.5)*TAU/8,b=(i+1.5)*TAU/8,r=.176;
      const p=radial(r,.784,a),q=radial(r,.784,b),topQ=radial(r,1.21,b),topP=radial(r,1.21,a);
      m.quad(p,q,topQ,topP,i%3===0?[.40,.49,.43]:[.29,.37,.32]);
      m.tube(p,topP,.013,.013,wood,6);
      m.tube(radial(r,.955,a),radial(r,.955,b),.006,.006,carved,6);
      m.tube(radial(r,.805,a),radial(r,.805,b),.007,.007,wood,6);
      m.tube(radial(r,1.185,a),radial(r,1.185,b),.007,.007,wood,6);
    }
    m.lathe(0,1.30,0,[[0,.12],[.13,.085],[.2,.12],[.26,.07],[.32,.078],[.37,.035]],wood,14);
    for(let y=.33;y<.67;y+=.1)m.ring([0,y,0],.059,.011,carved,'y',16,5);
    for(let y=1.37;y<1.59;y+=.07)m.ring([0,y,0],.09,.012,carved,'y',16,5);
    // Four lower and four upper dragon arms, plus a ninth dragon on the central spine.
    function dragon(a,y,upper){
      const rTip=upper?.555:.54,side=[-Math.sin(a),0,Math.cos(a)];
      const line=[radial(.105,y,a),radial(.20,y-.025,a),radial(.29,y+.005,a),radial(.34,y+.058,a),radial(.43,y+.022,a),radial(rTip,y+.093,a)];
      m.path(line,[.040,.044,.038,.032,.028,.028],wood,9);
      const snout=radial(rTip+.035,y+.10,a);
      m.ellipsoid(snout,[.05,.037,.047],carved,12,8);
      const jaw=radial(rTip+.040,y+.066,a);m.ellipsoid(jaw,[.044,.016,.040],wood,10,6);
      for(let sign=-1;sign<=1;sign+=2){
        const eye=add(radial(rTip+.006,y+.123,a),scale(side,.033*sign));
        m.ellipsoid(eye,[.010,.010,.010],gold,8,6);
        const horn=add(radial(rTip-.025,y+.12,a),scale(side,.022*sign));
        m.path([horn,add(horn,add(scale(side,.032*sign),[0,.058,0])),add(horn,add(scale(side,.035*sign),scale(radial(1,.09,a),-.03)))],[.012,.008,0],carved,6);
      }
      // Dorsal points, looping whiskers, hooked claws and relief rings.
      for(let j=1;j<5;j++){
        const p=line[j];m.tube(add(p,[0,.026,0]),add(p,[0,.065,0]),.016,0,carved,6);
        m.ring(add(p,[0,.018,.012]),.027,.006,carved,'z',8,4);
      }
      for(let sign=-1;sign<=1;sign+=2){
        const p=add(snout,scale(side,.035*sign));
        m.path([p,add(p,scale(side,.07*sign)),add(p,add(scale(side,.065*sign),[0,.046,0]))],.007,carved,6);
        const foot=radial(.27,y-.018,a);
        m.path([foot,add(foot,add(scale(side,.045*sign),[0,-.043,0])),add(foot,add(scale(side,.067*sign),[0,-.034,0]))],.012,wood,6);
      }
      if(!upper){
        const p=radial(.51,y+.12,a);
        m.lathe(p[0],p[1],p[2],[[0,.025],[.04,.028],[.05,.073],[.065,.075],[.10,.045],[.13,.040]],wood,14);
        m.lathe(p[0],p[1]+.13,p[2],[[0,.045],[.013,.045],[.013,0]],carved,14);
      }
      return radial(rTip,y+.085,a);
    }
    for(let i=0;i<4;i++)dragon(i*TAU/4+Math.PI/4,.47,false);
    for(let i=0;i<4;i++){
      const p=dragon(i*TAU/4,1.42,true);
      m.tube(add(p,[0,-.015,0]),add(p,[0,-.105,0]),.007,.007,bronze,6);
      for(let b=0;b<3;b++)m.ellipsoid(add(p,[0,-.115-b*.03,0]),[.017,.020,.017],pale,10,6);
      const start=add(p,[0,-.21,0]);
      m.tube(start,add(start,[0,-.55,0]),.015,.025,green,7);
      for(let j=0;j<5;j++){
        const a=j*TAU/5;
        m.path([add(start,[.012*Math.cos(a),-.12,.012*Math.sin(a)]),add(start,[.026*Math.cos(a),-.64,.026*Math.sin(a)])],.0036,tint(green,.8+.1*j),5);
      }
    }
    const coil=[];
    for(let i=0;i<=24;i++){const a=i*TAU/12;coil.push([.091*Math.cos(a),1.295+i*.0105,.091*Math.sin(a)]);}
    m.path(coil,.015,carved,6);
    m.ellipsoid([.09,1.57,.018],[.027,.036,.029],carved,12,8);
    m.tube([.093,1.589,.02],[.105,1.645,.032],.009,0,carved,6);
    // Top suspension links alternate their planes and remain open in 3D.
    for(let i=0;i<9;i++)m.ring([0,1.704+i*.031,0],.022,.006,bronze,i%2?'x':'z',12,5);
    return m.finish({id:'lantern',name:'九龙灯',subtitle:'九条雕龙 · 木骨彩窗',description:'参考照片塑造中央多面灯芯、上下盘曲龙臂、烛托、绿穗与悬链。雕花为移动端简化设计，摆放位置为游戏设计。',placement:'hanging'});
  }

  return [mirror(),ball(),lantern()];
}

module.exports = { createTreasureMeshes: createTreasureMeshes };
