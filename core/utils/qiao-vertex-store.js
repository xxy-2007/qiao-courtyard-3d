'use strict';
// Keep authored double precision until normals have been smoothed, without a
// multi-million-element ordinary JS array. Blocks never grow or copy on append.
const BLOCK_VALUES=9*8192;
function createVertexStore(){
 let blocks=[],length=0,current=null,cursor=BLOCK_VALUES,finished=false;
 return{
  get length(){return length;},
  push(x,y,z,nx,ny,nz,r,g,b){
   if(finished)throw new Error('Vertex store already finalized');
   if(cursor===BLOCK_VALUES){current=new Float64Array(BLOCK_VALUES);blocks.push(current);cursor=0;}
   current[cursor]=x;current[cursor+1]=y;current[cursor+2]=z;
   current[cursor+3]=nx;current[cursor+4]=ny;current[cursor+5]=nz;
   current[cursor+6]=r;current[cursor+7]=g;current[cursor+8]=b;
   cursor+=9;length+=9;
  },
  get(index){return blocks[Math.floor(index/BLOCK_VALUES)][index%BLOCK_VALUES];},
  set(index,value){blocks[Math.floor(index/BLOCK_VALUES)][index%BLOCK_VALUES]=value;},
  finish(){
   if(finished)throw new Error('Vertex store already finalized');
   const result=new Float32Array(length);let offset=0;
   for(const block of blocks){const count=Math.min(block.length,length-offset);result.set(count===block.length?block:block.subarray(0,count),offset);offset+=count;}
   blocks.length=0;current=null;finished=true;return result;
  }
 };
}
module.exports={createVertexStore,BLOCK_VALUES};
