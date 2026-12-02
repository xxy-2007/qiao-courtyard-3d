'use strict';
const {buildMissingActor}=require('./missing-cast');
const wood=[.32,.17,.10],bronze=[.61,.44,.24],ash=[.78,.75,.67];
function createProps(geometry,buildActor,script){
 const meshes={};
 function make(id,fn){const g=geometry();fn(g);meshes[id]=new Float32Array(g.data);}
 const active=script||require('./snow-script').SCRIPT_DATA;
 const missing=active.id==='missing-cipher'||active.id==='architect-murder';
 for(const d of active.actors){
  meshes[d.id]=missing?buildMissingActor(d.id):
   buildActor([{kind:'npc',color:d.color,position:{x:0,y:0,z:0}}]).solid;
 }
 if(active.id==='missing-cipher')meshes.rescued=buildMissingActor('rescued');
 make('door',g=>{
  const frame=[.37,.17,.09],panel=[.43,.215,.12],bevel=[.49,.27,.15],iron=[.28,.245,.18];
  g.box(.74,0,0,1.48,2.15,.06,frame);
  for(const side of [-1,1]){
   // Bevels around solid timber panels read from either room. All hardware
   // rotates with the existing hinge and fits within its swept clearance.
   const face=(a,b,c,d,color)=>side===1?g.quad(a,b,c,d,color):g.quad(d,c,b,a,color);
   for(const x of [.12,.78])for(const [y,h] of [[.17,.62],[.94,1.03]]){
    const w=.58,r=.041,outer=side*.047,inner=side*.032;
    const rim=[[x,y,outer],[x+w,y,outer],[x+w,y+h,outer],[x,y+h,outer]];
    const inset=[[x+r,y+r,inner],[x+w-r,y+r,inner],[x+w-r,y+h-r,inner],[x+r,y+h-r,inner]];
    face(...inset,panel);
    for(let j=0;j<4;j++){const k=(j+1)%4;face(rim[j],rim[k],inset[k],inset[j],j<2?wood:bevel);}
   }
   const z=side*.056;
   g.box(1.29,.84,z,.109,.19,.018,iron);
   for(let i=0;i<12;i++){
    const ring=(j,r)=>[1.29+Math.cos(j*Math.PI/6)*r,.88+Math.sin(j*Math.PI/6)*r,side*.084];
    face(ring(i,.071),ring(i+1,.071),ring(i+1,.052),ring(i,.052),bronze);
   }
   g.box(1.29,.94,side*.070,.043,.043,.038,bronze);
  }
 });
 const high=active.objects.find(o=>o.sillHeight);
 if(high){
  meshes.doorHigh=meshes.door.slice();
  for(let i=1;i<meshes.doorHigh.length;i+=10)meshes.doorHigh[i]=high.sillHeight+meshes.doorHigh[i]*(1-high.sillHeight/2.15);
 }
 meshes.gateLeaf=meshes.door.slice();
 {const s=1.125/1.48;for(let i=0;i<meshes.gateLeaf.length;i+=10)meshes.gateLeaf[i]*=s;}
 for(const lit of [0,1])make('lamp'+lit,g=>{
  const paper=lit?[1,.53,.17]:[.28,.18,.13];
  g.cylinder(0,-.23,0,.23,.46,paper,0,10);
  for(const h of [-.26,.22])g.cylinder(0,h,0,.24,.045,bronze,0,10);
  g.cylinder(0,.26,0,.018,.35,wood);g.cylinder(0,-.40,0,.022,.14,[.58,.16,.07]);
 });
 make('stand',g=>{g.cylinder(.32,.05,0,.17,.13,bronze);g.cylinder(.32,.18,0,.046,2.58,wood);g.box(.16,2.74,0,.41,.065,.07,wood);});
 make('censer',g=>{g.cylinder(0,0,0,.29,.09,bronze);g.cylinder(0,.09,0,.14,.29,bronze);g.cylinder(0,.38,0,.37,.22,bronze);g.cylinder(0,.60,0,.33,.012,ash);for(const x of [-.09,0,.09])g.cylinder(x,.61,0,.011,.23,wood);});
 make('ash',g=>g.box(0,0,0,2.85,.012,.53,ash));
 make('prints',g=>{for(let i=0;i<9;i++)for(const side of [-1,1]){const x=(i-4)*.33,z=side*.13+(i%2?.05:-.05);
  g.box(x,.018,z,.18,.008,.075,[.22,.21,.19]);g.box(x-.12*side,.018,z,.046,.008,.07,[.28,.24,.21]);}});
 make('drawer',g=>{g.box(0,0,0,.54,.10,.32,wood);g.box(0,.10,.03,.39,.015,.24,[.59,.13,.08]);g.box(0,.035,.17,.11,.025,.03,bronze);});
 make('snow',g=>{for(let i=0;i<80;i++)g.data.push(((i*.618033)%1)*17-8.5,(i*.754877)%1*7,((i*.414213)%1)*17-8.5,0,1,0,.84,.9,.99,0);});
 return meshes;
}
module.exports={createProps};
