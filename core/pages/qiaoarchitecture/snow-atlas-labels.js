'use strict';

const { REGIONS } = require('./qiaoArchitectureConfig');

function atlasLabels(world) {
  const labels = [];
  function add(id, kind, name, x, z, detailName = name) {
    labels.push({id, kind, name, detailName, x, z});
  }
  const landmarks = world.landmarks || {};
  const court=(world.streets||[]).find(s=>s.kind==='screen-forecourt');
  if(court)add('screen-forecourt','lane','影壁前场',(court.minX+court.maxX)/2,(court.minZ+court.maxZ)/2);
  for(const plot of world.plots||[]){
    const label=plot.label||plot.center;
    add(plot.id,'hall',plot.name,label.x,plot.id==='zaizhong'?plot.bounds.minZ+3.0:label.z);
  }
  const shrine=world.rooms.find(r=>r.id==='ancestral');
  if(shrine)add(shrine.id,'hall','乔家祠堂',(shrine.bounds.minX+shrine.bounds.maxX)/2,shrine.door.z);
  for(const g of world.entrances||[]){
    add(g.id==='zaizhong-entry'?'gate':g.id,'portal',g.name,g.x,g.z);
    labels[labels.length-1].vertical=g.face==='east';
  }
  for (const region of REGIONS) {
    const {x, z} = region.center;
    if (region.kind === 'axis') {
      add(region.id, 'lane', region.name, x, z);
      continue;
    }
    const name = region.shortName + '院';
    add(region.id, 'court', name, x, region.id.startsWith('north')?-14:25, region.name.replace(' · ', '·'));
    // court() puts both jambs on the centerline, .48 units inside the street edge.
    const north = region.id.startsWith('north-');
    const gateZ = north ? region.bounds.maxZ - .48 : region.bounds.minZ + .48;
    add(region.id+'-gate', 'gate', name+'门', x, gateZ);
  }
  for (const [id,name] of [['zz-home-3-main','东北正房门'],['zz-home-3-west-2','西厢工房门']]) {
    const room = world.rooms.find(r => r.id === id);
    if (room && room.door) add(id, 'door', name, room.door.x, room.door.z);
  }
  return labels;
}

module.exports = { atlasLabels };
