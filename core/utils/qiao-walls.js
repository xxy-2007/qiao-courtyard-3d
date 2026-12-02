'use strict';

/* The entrance's grey-brick / carved-stone vocabulary, scaled for long walls.
 * Every wall keeps exactly one collider at its original core dimensions.
 * The brick faces are deliberately coplanar quads: this detail must remain
 * inexpensive enough for the complete, walkable mini-program on a phone.
 */
const C = {
  brick:[.34,.365,.365], brick2:[.40,.416,.406], mortar:[.245,.275,.273],
  stone:[.64,.625,.56], pale:[.72,.69,.61], shade:[.48,.48,.435],
  roof:[.265,.29,.29], tile:[.435,.455,.439], ridge:[.54,.54,.485],
  dark:[.20,.21,.195]
};

function buildStyledWall(api, options) {
  options=options||{};
  const length=Number(options.length),height=Number(options.height),thickness=Number(options.thickness);
  const baseY=options.baseY===undefined?.05:Number(options.baseY),outer=!!options.outer;
  const clear=options.renderDetail==='clear'||api.renderDetail==='clear';
  if(![length,height,thickness,baseY].every(Number.isFinite)||length<=0||height<=.60||thickness<=0)
    throw new Error('Styled wall requires finite positive dimensions and height > 0.60.');
  const box=api.box,quad=api.quad,tri=api.tri,half=length/2,depth=thickness/2;
  const top=baseY+height,baseTop=Math.min(baseY+.22,.28),friezeH=Math.min(.33,height*.12);
  const friezeY=top-friezeH-.10,brickBottom=baseTop+.025,brickTop=friezeY-.022;
  let brickFaces=0,stoneFaces=0,medallions=0;
  // Deliberately identical to the old collision box: decoration never seals a
  // door, adds a second collider or widens an existing narrow passage.
  box(0,baseY,0,length,height,thickness,C.mortar,'wall');

  function face(x1,y1,x2,y2,z,color,side) {
    if(x2-x1<.006||y2-y1<.006)return;
    const a=[x1,y1,z],b=[x2,y1,z],c=[x2,y2,z],d=[x1,y2,z];
    if(side>0)quad(a,b,c,d,color);else quad(b,a,d,c,color);
  }
  function mix(a,b,t){return a.map((n,i)=>n+(b[i]-n)*t);}
  function reliefDiamond(cx,cy,z,w,h,side) {
    // Four sloping stone facets create a shallow carved boss rather than a
    // decal. Its projection is only 0.030 beyond the frieze face.
    const rim=[[cx,cy+h/2,z],[cx-w/2,cy,z],[cx,cy-h/2,z],[cx+w/2,cy,z]],center=[cx,cy,z+side*.025];
    for(let j=0;j<4;j++) {
      const a=rim[j],b=rim[(j+1)%4];
      if(side>0)tri(a,b,center,j%2?C.shade:C.stone);else tri(b,a,center,j%2?C.shade:C.stone);
    }
  }

  // A modest projecting ashlar footing and three continuous stone cornices.
  // At walking height no part projects more than 0.041 beyond the core.
  box(0,baseY,0,length,baseTop-baseY,thickness+.064,C.shade);
  box(0,baseTop-.032,0,length,.038,thickness+.080,C.stone);
  box(0,friezeY-.030,0,length,.050,thickness+.048,C.shade);
  box(0,friezeY+.021,0,length,.037,thickness+.060,C.stone);
  box(0,top-.105,0,length,.055,thickness+.094,C.stone);
  box(0,top-.050,0,length,.052,thickness+.125,C.shade);

  [-1,1].forEach(side=>{
    const z=side*(depth+.006),courses=Math.max(1,Math.ceil((brickTop-brickBottom)/.238)),courseH=(brickTop-brickBottom)/courses;
    const brickW=outer?.68:.68;
    // The clear mobile scene uses the surface atlas for the brick pattern.
    // Keep the same facade plane; core walls, cornices and all coping stay solid.
    if(clear)face(-half+.004,brickBottom,half-.004,brickTop,z,mix(C.brick,C.brick2,.50),side);
    else for(let row=0;row<courses;row++) {
      const y=brickBottom+row*courseH+.009,y2=brickBottom+(row+1)*courseH-.009;
      const start=-half-(row%2)*brickW/2;
      for(let x=start,j=0;x<half;x+=brickW,j++) {
        const a=Math.max(-half+.004,x+.011),b=Math.min(half-.004,x+brickW-.011);
        const pattern=((row*17+j*13+7)%11)/10;
        face(a,y,b,y2,z,mix(C.brick,C.brick2,.15+pattern*.72),side);brickFaces++;
      }
    }
    // Staggered stone footing joints are visible without individual boxes.
    const blocks=Math.max(1,Math.ceil(length/.93));
    for(let i=0;i<blocks;i++) {
      face(-half+i*length/blocks+.009,baseY+.017,-half+(i+1)*length/blocks-.009,baseTop-.039,
        side*(depth+.033),i%3===0?C.stone:mix(C.shade,C.stone,.5),side);stoneFaces++;
    }
    // A restrained row of inset stone panels and diamond reliefs. This is the
    // same grey/pale masonry language as the ornate entrance, with smaller
    // motifs appropriate to the compound's quieter courtyard walls.
    face(-half+.004,friezeY+.059,half-.004,top-.106,side*(depth+.008),C.shade,side);
    const cells=Math.max(1,Math.floor(length/.92)),cw=length/cells;
    for(let i=0;i<cells;i++) {
      const cx=-half+(i+.5)*cw,w=Math.min(.59,cw-.06),h=friezeH-.12,cy=friezeY+.062+h/2;
      if(w>.06&&h>.03) {
        face(cx-w/2,cy-h/2,cx+w/2,cy+h/2,side*(depth+.012),C.dark,side);
        reliefDiamond(cx,cy,side*(depth+.016),w*.65,h*.9,side);medallions++;
      }
    }
  });

  // Low, concave grey-tile coping. Lengthwise bounds are never extended, so
  // adjoining rooms and gates retain their precisely established openings.
  const ez=depth+.13,rise=outer?.22:.18,eaveY=top+.025;
  const profile=[{z:0,y:eaveY+rise},{z:ez*.58,y:eaveY+.063},{z:ez,y:eaveY+.020}];
  [-1,1].forEach(side=>{
    for(let j=0;j<profile.length-1;j++) {
      const a=profile[j],b=profile[j+1];
      const p=[[-half,a.y,side*a.z],[half,a.y,side*a.z],[half,b.y,side*b.z],[-half,b.y,side*b.z]];
      if(side>0)quad(p[3],p[2],p[1],p[0],C.roof);else quad(p[0],p[1],p[2],p[3],C.roof);
    }
    box(0,top-.005,side*(ez-.018),length,.037,.060,C.dark);
  });
  // Each raised pan tile has two facets around its crown and two
  // curved pitch segments. Only the street-facing end is capped; the middle
  // joins under the ridge, avoiding invisible polygons at every tile.
  const radius=outer?.048:.042,tiles=Math.max(1,Math.floor(length/(clear&&outer&&length>18?.55:.36)));
  for(let i=0;i<tiles;i++) {
    const x=-half+(i+.5)*length/tiles,r=Math.min(radius,length/(tiles*2)*.9),color=i%4===0?C.ridge:C.tile;
    [-1,1].forEach(side=>{
      const rings=profile.map(q=>Array.from({length:3},(_,k)=>{
        const angle=Math.PI*k/2;return [x+Math.cos(angle)*r,q.y+.008+Math.sin(angle)*r,side*q.z];
      }));
      for(let j=0;j<rings.length-1;j++)for(let k=0;k<2;k++) {
        const a=rings[j][k],b=rings[j][k+1],c=rings[j+1][k+1],d=rings[j+1][k];
        if(side>0)quad(a,b,c,d,color);else quad(b,a,d,c,color);
      }
      const cap=rings[rings.length-1],center=[x,profile[2].y+.008,side*ez];
      for(let k=0;k<2;k++) {
        if(side>0)tri(center,cap[k],cap[k+1],color);else tri(center,cap[k+1],cap[k],color);
      }
    });
  }
  box(0,eaveY+rise-.010,0,length,.075,.115,C.ridge);
  box(0,eaveY+rise+.065,0,length,.025,.14,C.shade);
  // Solid end cheeks close the otherwise hollow coping where a wall ends.
  [-1,1].forEach(end=>{
    const x=end*half;
    for(let j=0;j<profile.length-1;j++)[-1,1].forEach(side=>{
      const a=profile[j],b=profile[j+1],p=[[x,top,side*a.z],[x,top,side*b.z],[x,b.y,side*b.z],[x,a.y,side*a.z]];
      if(end*side>0)quad(p[3],p[2],p[1],p[0],C.shade);else quad(p[0],p[1],p[2],p[3],C.shade);
    });
  });
  return {length,height,thickness,baseY,outer,style:'gate-masonry',brickFaces,stoneFaces,medallions,tileRows:tiles,
    coreColliderCount:1,maximumLowProjection:.041,maximumRoofProjection:.16};
}

module.exports={buildStyledWall};
