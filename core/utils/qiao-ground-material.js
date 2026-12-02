'use strict';
// World-space value noise. Shared corner hashes keep the grain continuous across
// triangles and the distant fade removes subpixel detail on a moving phone.
module.exports=`
float groundHash(vec2 cell){
 vec2 q=fract(mod(cell,89.)*vec2(.1031,.1137));
 q+=dot(q,q.yx+17.13);
 return fract((q.x+q.y)*q.x);
}
float groundGrain(vec2 p){
 vec2 c=floor(p),w=fract(p);w=w*w*(3.-2.*w);
 return mix(mix(groundHash(c),groundHash(c+vec2(1.,0.)),w.x),
            mix(groundHash(c+vec2(0.,1.)),groundHash(c+1.),w.x),w.y)-.5;
}
float groundFinish(vec2 p,float nearMix){
 return 1.+.19*groundGrain(p*1.7)+.25*nearMix*groundGrain(vec2(p.x*.87+p.y*.49,p.y*.87-p.x*.49)*19.);
}
float courtBrickFinish(vec2 p,float nearMix){
 vec2 grid=p/vec2(.50,.255);
 grid.x+=mod(floor(grid.y),2.)*.5;
 vec2 edge=(.5-abs(fract(grid)-.5))*vec2(.50,.255);
 float joint=1.-smoothstep(.003,.012,min(edge.x,edge.y));
 float patina=groundHash(floor(grid))-.5;
 return 1.+nearMix*(.15*patina-.25*joint+.10*groundGrain(p*8.3));
}`;

