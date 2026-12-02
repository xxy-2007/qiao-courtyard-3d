'use strict';
// Keep a slightly wider set on the GPU. Hardware clipping uses the exact
// camera on every frame. Wall occlusion has a separate eye-position bound.
function extent(groups, padding) {
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const g of groups)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],g.min[i]-padding);hi[i]=Math.max(hi[i],g.max[i]+padding);}
 return groups.length?{center:lo.map((n,i)=>(n+hi[i])/2),half:lo.map((n,i)=>(hi[i]-n)/2)}:null;
}
function enlarge(planes,margin){
 const out=new Float64Array(planes);
 for(let i=3;i<24;i+=4)out[i]+=margin;
 return out;
}
function covers(oldPlanes,planes,box,margin){
 if(!box||!oldPlanes)return false;
 // Bound the change in signed plane distance for *every* point of the
 // padded world AABB. An old rejection beyond the margin remains rejected.
 const c=box.center,h=box.half;
 for(let i=0;i<24;i+=4){
  const x=planes[i]-oldPlanes[i],y=planes[i+1]-oldPlanes[i+1],z=planes[i+2]-oldPlanes[i+2];
  if(!(Math.abs(x*c[0]+y*c[1]+z*c[2]+planes[i+3]-oldPlanes[i+3])+Math.abs(x)*h[0]+Math.abs(y)*h[1]+Math.abs(z)*h[2] < margin-1e-5))return false;
 }
 return true;
}
module.exports={extent,enlarge,covers};
