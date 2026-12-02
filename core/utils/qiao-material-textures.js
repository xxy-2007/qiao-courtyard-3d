'use strict';
// A small deterministic, tileable material atlas. Each channel is an independent
// smooth noise field; mipmaps are generated once by the viewer, not every frame.
let cached;
function createMaterialNoiseTextureData(){
 if(cached)return cached;
 const size=256,data=new Uint8Array(size*size*4);
 const layers=[{cells:16,seed:0x72b483a1},{cells:128,seed:0x39d50c87},{cells:128,seed:0xb13e5279},{cells:32,seed:0x68a4f20d}];
 layers.forEach((layer,channel)=>{
  const cells=layer.cells,mask=cells-1,values=new Float32Array(cells*cells);let seed=layer.seed>>>0;
  for(let i=0;i<values.length;i++){
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   values[i]=(seed>>>0)/4294967295;
  }
  for(let y=0;y<size;y++){
   const py=(y+.5)*cells/size,iy=Math.floor(py),fy=py-iy,sy=fy*fy*(3-2*fy);
   const row0=(iy&mask)*cells,row1=((iy+1)&mask)*cells;
   for(let x=0;x<size;x++){
    const px=(x+.5)*cells/size,ix=Math.floor(px),fx=px-ix,sx=fx*fx*(3-2*fx),x0=ix&mask,x1=(ix+1)&mask;
    const a=values[row0+x0]+(values[row0+x1]-values[row0+x0])*sx;
    const b=values[row1+x0]+(values[row1+x1]-values[row1+x0])*sx;
    data[(y*size+x)*4+channel]=Math.round((a+(b-a)*sy)*255);
   }
  }
 });
 cached={width:size,height:size,data};return cached;
}
module.exports={createMaterialNoiseTextureData};
