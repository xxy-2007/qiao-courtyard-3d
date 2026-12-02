'use strict';
// Small opaque, batched facade details. The lantern silhouette follows the
// silk body, dark caps and red tassel visible in the courtyard photographs.
const glyphs={"保":[6192,16304,14768,6296,6552,8072,1932,17948,65054,8154,2041,3864,7960,14232,63192,124504,67096,1560,1536,0],"元":[3840,2016,0,0,0,15872,8160,1020,968,864,864,864,816,816,66328,197388,197382,261635,130560,12288],"堂":[384,4992,14720,6576,3504,130432,253942,245790,20230,8179,3105,2016,448,384,1920,2016,384,16256,65532,126],"德":[0,3072,3168,15472,15920,3608,62472,130864,56304,31376,32664,8604,16156,100126,232475,137688,17240,50808,130056,30720],"興":[0,1984,31936,26352,26576,29912,10232,14328,16336,14320,13520,130704,262142,65598,2112,6240,12384,12336,8216,12],"寧":[256,768,65280,114936,29068,15140,7412,8080,16128,14320,128176,262128,6270,16352,864,768,768,896,896,256],"守":[384,896,768,130820,246782,246278,1539,1539,65024,32764,1660,1552,1584,1632,1536,1536,1536,1920,768,768],"花":[3072,3168,3264,65472,16380,1244,0,9056,13920,12896,6704,3600,1560,956,694,66098,197168,261648,130064,16],"園":[57344,262080,230398,200452,200580,210820,212964,200420,204740,199876,212934,211334,198086,204774,211366,196998,262134,262142,196610,65536],"祠":[32,224,192,129024,245504,65984,80124,72814,65632,80112,98032,75320,79468,212070,196707,196640,245792,114720,98336,0],"在":[768,768,768,29440,32512,4080,224,7360,6208,2144,63536,32560,7992,2108,2102,261171,262128,1008,48,32],"中":[384,896,768,768,127744,262135,99102,115462,49926,65292,65532,780,768,768,768,768,768,768,768,256],"喬":[1536,1920,448,7360,8176,1784,3680,8176,30320,254968,6,16306,13304,14280,13928,13144,12760,15368,6144,4096],"家":[192,384,65412,59388,8198,1926,2035,6368,7280,1656,992,1968,4056,31200,127408,396,384,480,192,0]};
const gold=[.82,.62,.29],ink=[.105,.138,.145],wood=[.30,.175,.11];
function lantern(api,x,y,z,scale=1){
 const {box,cylinder,quad}=api;
 const rings=[[0,.065],[.045,.128],[.11,.157],[.30,.166],[.38,.145],[.423,.073]];
 const point=(row,i)=>{const angle=Math.PI*i/8,r=scale*row[1]*(i%2?.975:1);
  return [x+r*Math.cos(angle),y+row[0]*scale,z+r*Math.sin(angle)];};
 const silk=()=>{
  for(let j=1;j<rings.length;j++)for(let i=0;i<16;i++){
   const a=rings[j-1],b=rings[j],shade=i%2?[.61,.095,.098]:[.65,.105,.105];
   quad(point(a,i+1),point(a,i),point(b,i),point(b,i+1),shade);
  }
 };
 if(api.roundShade)api.roundShade(x,z,silk);else silk();
 cylinder(x,y-.025*scale,z,.081*scale,.031*scale,gold,8);
 cylinder(x,y+.416*scale,z,.078*scale,.03*scale,ink,8);
 box(x,y+.442*scale,z,.012*scale,.14*scale,.012*scale,wood);
 for(let i=-1;i<=1;i++){
  const dx=.020*i,low=.175-.019*Math.abs(i);
  box(x+dx*scale,y-low*scale,z,.015*scale,(low-.023)*scale,.018*scale,[.46,.068,.073]);
 }
}
const signs={dexing:'德興堂',baoyuan:'保元堂',ningshou:'寧守堂',garden:'花園',ancestral:'喬家祠堂'};
function plaque(api,id,y,z,width){
 const text=signs[id];if(!text)return;
 const {box,quad}=api,h=.43,cell=Math.min(.016,(width-.12)/(21*text.length));
 box(0,y,z,width,h,.09,wood);box(0,y+.025,z+.047,width-.055,h-.05,.018,ink);
 for(const dx of [-1,1])box(dx*(width/2-.025),y+.012,z+.063,.012,h-.024,.008,gold);
 const sx=-text.length*21*cell/2,sy=y+(h+20*cell)/2;
 [...text].reverse().forEach((ch,index)=>{
  const glyph=glyphs[ch];if(!glyph)return;
  for(let row=0;row<20;row++)for(let c=0;c<18;){
   if(!(glyph[row]&(1<<c))){c++;continue;}
   const left=c++;while(c<18&&(glyph[row]&(1<<c)))c++;
   const x0=sx+(21*index+left)*cell,x1=sx+(21*index+c)*cell,top=sy-row*cell,bottom=top-cell;
   quad([x0,bottom,z+.059],[x1,bottom,z+.059],[x1,top,z+.059],[x0,top,z+.059],gold);
  }
 });
}
function gateTrim(api,id,width){
 const {box}=api;
 box(0,2.67,.24,width+.48,.11,.22,[.14,.27,.244]);
 for(const side of [-1,1]){
  const x=side*(width/2-.16);
  box(x,2.68,.31,.26,.14,.25,wood);box(x,2.80,.37,.43,.09,.22,[.27,.34,.29]);
  lantern(api,x,2.08,.43,.98);
 }
 plaque(api,id,2.63,.39,1.5);
}
module.exports={lantern,plaque,gateTrim};
