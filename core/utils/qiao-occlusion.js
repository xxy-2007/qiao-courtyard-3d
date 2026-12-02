'use strict';
// Conservative CPU visibility: a complete chunk is hidden only if all eight
// expanded corners lie behind the same solid wall. A convex box's shadow cone
// is convex, so this also covers every point between those corners. No guesses
// based on room names or camera directions, and no removal of authored geometry.
const {boundsVisible}=require('./qiao-render-chunks');
function buildWallOccluders(colliders){
 const result=[];
 for(const c of colliders||[]){
  if(c.kind!=='wall')continue;
  const min=[c.minX,c.minY,c.minZ],max=[c.maxX,c.maxY,c.maxZ];
  if(!min.concat(max).every(Number.isFinite)||min.some((v,i)=>max[i]-v<.01))continue;
  // An inset protects decorative edges and floating-point wall boundaries.
  for(let i=0;i<3;i++){const inset=Math.min(.04,(max[i]-min[i])*.15);min[i]+=inset;max[i]-=inset;}
  result.push({min,max});
 }
 return result;
}
function rayBlocked(eye,x,y,z,wall){
 const min=wall.min,max=wall.max;let enter=0,leave=1;
 for(let axis=0;axis<3;axis++){
  const direction=(axis===0?x:axis===1?y:z)-eye[axis];
  if(Math.abs(direction)<1e-10){if(eye[axis]<=min[axis]||eye[axis]>=max[axis])return false;continue;}
  let a=(min[axis]-eye[axis])/direction,b=(max[axis]-eye[axis])/direction;
  if(a>b){const swap=a;a=b;b=swap;}
  enter=Math.max(enter,a);leave=Math.min(leave,b);
  if(enter>=leave-1e-6)return false;
 }
 return enter>1e-6&&leave<1-1e-5;
}
function hiddenByWall(bounds,eye,wall,padding){
 const min=bounds.min,max=bounds.max;padding=padding===undefined?.09:padding;
 for(let corner=0;corner<8;corner++){
  const x=corner&1?max[0]+padding:min[0]-padding;
  const y=corner&2?max[1]+padding:min[1]-padding;
  const z=corner&4?max[2]+padding:min[2]-padding;
  if(!rayBlocked(eye,x,y,z,wall))return false;
 }
 return true;
}
// Through one solid wall face, project its four edges away from the entire
// possible eye box. Only boxes wholly inside that common shadow are omitted.
function guardedWallFaces(walls,eye,margin){
 const faces=[];
 for(const wall of walls){
  for(let axis=0;axis<3;axis++){
   const sign=eye[axis]<wall.min[axis]?1:-1;
   const near=sign>0?wall.min[axis]:wall.max[axis],far=sign>0?wall.max[axis]:wall.min[axis];
   const dist=(near-eye[axis])*sign;
   if(dist<=margin+.01)continue;
   const sides=[];
   for(let k=1;k<=2;k++){
    const j=(axis+k)%3,lo=wall.min[j],hi=wall.max[j];
    const a=lo-eye[j]+margin,b=hi-eye[j]-margin;
    sides.push({j,lo,hi,lower:a/(a>=0?dist-margin:dist+margin),upper:b/(b>=0?dist+margin:dist-margin)});
   }
   faces.push({axis,sign,near,far,sides});
  }
 }
 return faces;
}
function hiddenFromEyeBox(box,faces,pad){
 for(const f of faces){
  const j=f.axis,min=box.min,max=box.max;
  const front=f.sign>0?min[j]-pad:max[j]+pad,back=f.sign>0?max[j]+pad:min[j]-pad;
  if((front-f.far)*f.sign<=0)continue;
  const d0=(front-f.near)*f.sign,d1=(back-f.near)*f.sign;
  let inside=true;
  for(const s of f.sides){
   if(min[s.j]-pad<=s.lo+s.lower*(s.lower>0?d1:d0)||
      max[s.j]+pad>=s.hi+s.upper*(s.upper<0?d1:d0)){inside=false;break;}
  }
  if(inside)return true;
 }
 return false;
}
function selectOccluders(walls,eye,planes,maxCount){
 const candidates=[];
 for(const wall of walls){
  if(!boundsVisible(wall,planes,0))continue;
  let distance=0;for(let i=0;i<3;i++){const d=Math.max(wall.min[i]-eye[i],0,eye[i]-wall.max[i]);distance+=d*d;}
  if(distance<.0025)continue;
  candidates.push({wall,distance});
 }
 candidates.sort((a,b)=>a.distance-b.distance);
 return candidates.slice(0,maxCount||32).map(c=>c.wall);
}
function visibleUnoccludedChunks(chunks,eye,walls,planes,options){
 const occluders=selectOccluders(walls,eye,planes,options&&options.maxOccluders);
 const padding=options&&options.padding!==undefined?options.padding:.09;
 const visible=[];
 for(const chunk of chunks){
  let hidden=false;
  for(const wall of occluders)if(hiddenByWall(chunk,eye,wall,padding)){hidden=true;break;}
  if(!hidden)visible.push(chunk);
 }
 return visible;
}
module.exports={buildWallOccluders,rayBlocked,hiddenByWall,guardedWallFaces,hiddenFromEyeBox,selectOccluders,visibleUnoccludedChunks};
