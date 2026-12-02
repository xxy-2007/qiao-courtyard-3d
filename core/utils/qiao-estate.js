'use strict';
// World metres, +X east and -Z north. Enclosure dimensions are gameplay dimensions.
const rect=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ});
const center=b=>({x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2});
// Deskewed photograph. Equal plan units on both axes; keep the east gate fixed.
const unit=56/110,pt=(u,v)=>({x:-28+u*unit,z:11.2+(v-96)*unit});
function boxFor(poly){return rect(Math.min(...poly.map(p=>p.x)),Math.max(...poly.map(p=>p.x)),Math.min(...poly.map(p=>p.z)),Math.max(...poly.map(p=>p.z)));}
function patch(u0,u1,v0,v1){const a=pt(u0,v0),b=pt(u1,v1);return rect(a.x,b.x,a.z,b.z);}
const source=[
 ['zaizhong','在中堂',[[0,0],[110,0],[110,148],[0,148]],[110,96],'east',2.25,[55,75]],
 ['dexing','德兴堂',[[-74,3],[-3,3],[-3,146],[-42,146],[-42,85],[-74,85]],[-18,146],'south',2.7,[-43,48]],
 ['baoyuan','保元堂',[[-73,-99],[-2,-99],[-2,-65],[-20,-65],[-20,-5],[-73,-5]],[-46,-5],'south',2.7,[-47,-54]],
 ['ningshou','宁守堂',[[59,-100],[124,-100],[124,-62],[121,-62],[121,-49],[59,-49]],[90,-49],'south',2.7,[90,-74]],
 ['garden','花园',[[-17,-62],[46,-62],[46,-55],[56,-55],[56,-44],[125,-44],[125,-59],[149,-59],[149,-38],[137,-38],[137,-3],[-17,-3]], [57,-3],'south',2.6,[60,-24]]
];
const plots=source.map(([id,name,trace,door,face,width,label])=>{
 const outline=trace.map(v=>pt(...v)),bounds=boxFor(outline);
 return {id,name,outline,bounds,center:center(bounds),label:pt(...label),gate:{id:id+'-entry',name:id==='zaizhong'?'东大门':id==='garden'?'花园园门':name+'正门',...pt(...door),face,width}};
});
plots.find(p=>p.id==='garden').passages=[{id:'garden-north',name:'花园北便门',...pt(90,-44),face:'north',width:2.2}];
const front=plots[0].gate;
const spawn={x:40.5,y:.05,z:front.z,yaw:-Math.PI/2};
// Square visitor grounds, in the same world coordinates as the gate and rooms.
const floor=rect(-88,72,-105,55);
const forecourt={...rect(pt(118,0).x,54,3.2,19.2),kind:'screen-forecourt'};
const streets=[patch(-76,139,-3,0),patch(-3,0,-3,150),patch(-46,114,148,153),patch(110,118,0,150),
 patch(-20,-17,-61,-3),patch(56,59,-99,-45),patch(56,125,-47,-44),patch(121,125,-61,-46),
 patch(-77,-74,1,88),patch(-74,-42,85,88),patch(-45,-42,85,150),patch(-48,-3,-5,-2),forecourt];
const gardenOrigin={x:4.4,z:-48.5};
function gardenPoint(p){return {...p,x:gardenOrigin.x-p.z,z:gardenOrigin.z+p.x};}
const roomCourts=[
 ['dx-1','德兴堂',-61.2,-20.3,6.944,16.4,'犀牛望月镜会客厅','reception','mirror'],
 ['dx-2','德兴堂',-52.7,-19.34,6.944,14.48,'长辈起居厅','bedroom'],
 ['by-1','保元堂',-59.2,-65.5,6.944,16.16,'家塾书房','study'],
 ['by-2','保元堂',-50.85,-65.5,6.944,16.16,'九龙灯书房','study','lantern'],
 ...[10.9,17.25,23.6].map((x,i)=>['ns-'+(i+1),'宁守堂',x,-75.15,6.112,21.9,['礼仪厅','万人球厅','静思厅'][i],i===1?'reception':'study',i===1?'ball':null])
];
const annexes=[
 ['northwest-range','在中堂',-17.9,-33.4,15.2,6.8],['inner-north-1','在中堂',17.9,-23.1,15.8,22],['inner-north-2','在中堂',0,-23.1,15.8,22],
 ['south-rear-1','在中堂',17.9,32.8,15.3,7.4],['south-rear-2','在中堂',0,32.8,15.3,7.4],['south-rear-3','在中堂',-17.9,32.8,15.3,7.4],
 ['dx-east','德兴堂',-37.7,-19.8,10.5,24],['dx-south','德兴堂',-40.9,19.3,11.5,25],
 ['by-upper','保元堂',-45,-82.1,20,7.4],['by-front','保元堂',-52.5,-47.5,19,7.8],
 ['garden-east','花园',40.6,-59.7,8,9.0]
];
const innerGarden=patch(4,36,14,62);
// Traced secondary roof runs. [owner, minX, maxX, minZ, maxZ].
// Store the footprint once for the roof, pillars and both map scales.
const galleryRuns=[
 ['baoyuan',-63.4,-57.0,-85.8,-82.4],['baoyuan',-62.9,-56.2,-79.4,-76.8],
 ['baoyuan',-44.5,-41.0,-76.6,-62.0],['baoyuan',-62.7,-55.8,-56.7,-53.6],
 ['baoyuan',-52.9,-43.0,-56.7,-53.6],['baoyuan',-62.6,-54.4,-45.3,-42.2],
 ['baoyuan',-48.2,-40.1,-45.3,-42.2],
 ['ningshou',3.7,6.0,-85.6,-66.3],['ningshou',29.4,32.2,-85.6,-70.1],
 ['dexing',-63.7,-50.0,-34.3,-31.2],['dexing',-63.3,-59.6,-9.3,2.6],
 ['dexing',-55.7,-52.7,-9.3,.8],['dexing',-47.9,-45.4,-12.8,-2.1],
 ['dexing',-41.7,-33.3,-5.0,-1.9],['dexing',-46.6,-40.6,31.9,34.6],
 ['garden',-33.8,-20.8,-67.6,-65.3],['garden',-18.7,-9.6,-67.6,-65.3],
 ['garden',-34.0,-20.2,-42.6,-40.3],['garden',-18.7,-3.0,-42.6,-40.3],
 ['zaizhong',-24.8,-10.3,34.3,36.5],['zaizhong',-7.8,7.8,34.3,36.5],
 ['zaizhong',10.3,24.8,34.3,36.5],['zaizhong',-7.5,7.5,-10.8,-8.7],
 ['zaizhong',10.4,24.9,-10.8,-8.7]
].map(([plot,minX,maxX,minZ,maxZ])=>({plot,...rect(minX,maxX,minZ,maxZ)}));
const shrine={id:'ancestral',name:'乔家祠堂',x:-26.5,z:11.2,w:2.8,d:2.1};
const north=[-17.92,0,17.92].map((x,i)=>({id:'zz-home-'+(i+1),x,z:1.36,w:16.16,d:16.16}));
// Edited apertures and room types only. Heights approximate the photographed forms.
const sills={'zz-home-3-main':.46,'zz-home-2-main':.18,'by-1-main':.16,'by-2-main':.16,ancestral:.20};
const oldCourts=[
 [rect(-26.68,-19.72,-16.37,.1),'dx-1',-23.2,-8.16,16.4],
 [rect(-19.48,-12.52,-14.45,.1),'dx-2',-16,-7.2,14.48],
 [rect(-26.7,-19.7,-34,-17.5),'by-1',-23.2,-25.76,16.16],
 [rect(-19.5,-12.5,-34,-17.5),'by-2',-16,-25.76,16.16],
 ...[9.68,16,22.32].map((x,i)=>[rect(x-3.15,x+3.15,-34,-8),'ns-'+(i+1),x,-21.04,25.76])
];
function migratePoint(p){
 if(!p)return p;
 if(p.z>=2.592&&p.z<=9.44 && north.slice(0,2).some(c=>Math.abs(c.x-p.x)<=c.w/2)){
  // Keep the original north door, wing-door and court entry on matching sections.
  const cuts=[[2.592,-6.72],[5.19424,-2.72],[7.03212,3.075],[8.96,8.96],[9.44,9.44]];
  for(let i=1;i<cuts.length;i++){const [a,b]=cuts[i-1],[c,d]=cuts[i];if(p.z<=c)return {...p,z:b+(p.z-a)/(c-a)*(d-b)};}
 }
 for(const [b,id,x,z,depth] of oldCourts)if(p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ){
  const row=roomCourts.find(c=>c[0]===id),oldRear=z-depth/2,newRear=row[3]-row[5]/2,d=p.z-oldRear;
  return {...p,x:p.x+row[2]-x,z:newRear+(d<=4?d:4+(d-4)*(row[5]-4)/(depth-4))};
 }
 if(p.x>=-11.8&&p.x<=5.7&&p.z>=-34&&p.z<=1)return gardenPoint(p);
 return p;
}
module.exports={version:'photo-estate-2',spawn,plots,floor,streets,gardenOrigin,gardenPoint,roomCourts,annexes,galleryRuns,innerGarden,pt,shrine,north,sills,center,migratePoint};
