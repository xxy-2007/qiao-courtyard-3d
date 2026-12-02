'use strict';
const {classifySurfaceTriangle,meshBounds}=require('./qiao-render-chunks');

// Convert a small authored overlay once, not during the frame loop. Physical
// masonry/wood uses the exact same material IDs as the baked courtyard. The
// negative tag belongs to opaque tile geometry, never to animated FX vertices.
function prepareSupplementalSurfaces(source){
 if(!(source instanceof Float32Array)||source.length%36)throw Error('Invalid supplemental surface mesh');
 const count=source.length/12,vertices=new Float32Array(count*9),materialKinds=new Uint8Array(count);
 for(let vertex=0;vertex<count;vertex++)for(let k=0;k<9;k++)vertices[vertex*9+k]=source[vertex*12+k];
 for(let vertex=0;vertex<count;vertex+=3){
  const tile=source[vertex*12+9]===-5;
  const kind=tile?5:classifySurfaceTriangle(vertices,vertex*9);
  materialKinds.fill(kind,vertex,vertex+3);
 }
 return{vertices,materialKinds,count,bounds:meshBounds(vertices)};
}
module.exports={prepareSupplementalSurfaces};
