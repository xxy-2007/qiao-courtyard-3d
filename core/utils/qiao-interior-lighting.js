'use strict';

const DEFAULT_CONFIG = require('./qiao-visual-config');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;

function interiorSettings(config) {
  return Object.assign({
    enabled: true,
    roomSuffix: '-main',
    includeRooms: ['ancestral'],
    height: 2.30,
    treasureHeight: 2.60,
    inward: 1.15,
    wideThreshold: 10,
    wideSideFraction: .22,
    radius: 7,
    energy: 1.6,
    boundsInset: .075,
    bodyRadius: .17,
    bodyHeight: .32,
    color: config.windowColor || [1, .604, .235]
  }, config.interiorLighting);
}

function entrySettings(config) {
  return Object.assign({
    enabled: false,
    radius: .30,
    height: .46,
    segments: 12,
    bands: 6,
    color: [.70, .09, .045],
    litColor: [1, .22, .055],
    trimColor: [.68, .43, .12],
    paperShade: [.38, 1, .60],
    mountOffset: [-.24, 0, 0],
    tasselLength: .22,
    hangHeight: 3.55
  }, config.entryLanterns);
}

function roomFrame(room) {
  if (!room || !room.bounds || !room.door) return null;
  const bounds = room.bounds;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const dx = centerX - room.door.x;
  const dz = centerZ - room.door.z;
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < .001) return null;
  const inwardX = dx / length;
  const inwardZ = dz / length;
  return {
    inwardX,
    inwardZ,
    sideX: -inwardZ,
    sideZ: inwardX,
    width: Math.abs(inwardZ) * (bounds.maxX - bounds.minX) + Math.abs(inwardX) * (bounds.maxZ - bounds.minZ),
    depth: Math.abs(inwardX) * (bounds.maxX - bounds.minX) + Math.abs(inwardZ) * (bounds.maxZ - bounds.minZ)
  };
}

function addTriangle(vertices, a, b, c, color, colorB, colorC) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  if (length < 1e-8) return;
  const points = [a, b, c], colors = [color, colorB || color, colorC || color];
  for (let index = 0; index < points.length; index++) {
    const point = points[index], vertexColor = colors[index];
    vertices.push(point[0], point[1], point[2], nx / length, ny / length, nz / length,
      vertexColor[0], vertexColor[1], vertexColor[2]);
  }
}

function addQuad(vertices, a, b, c, d, color) {
  addTriangle(vertices, a, b, c, color);
  addTriangle(vertices, a, c, d, color);
}

function addColoredQuad(vertices, a, b, c, d, colors) {
  addTriangle(vertices, a, b, c, colors[0], colors[1], colors[2]);
  addTriangle(vertices, a, c, d, colors[0], colors[2], colors[3]);
}

function addBeam(vertices, from, to, width, color) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const length = Math.hypot(dx, dy, dz);
  if (length < .00001) return;
  const direction = [dx / length, dy / length, dz / length];
  const reference = Math.abs(direction[1]) > .95 ? [1, 0, 0] : [0, 1, 0];
  const side = [
    direction[1] * reference[2] - direction[2] * reference[1],
    direction[2] * reference[0] - direction[0] * reference[2],
    direction[0] * reference[1] - direction[1] * reference[0]
  ];
  const sideLength = Math.hypot(side[0], side[1], side[2]);
  for (let axis = 0; axis < 3; axis++) side[axis] /= sideLength;
  const up = [
    side[1] * direction[2] - side[2] * direction[1],
    side[2] * direction[0] - side[0] * direction[2],
    side[0] * direction[1] - side[1] * direction[0]
  ];
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const ring = center => corners.map(([u, v]) => center.map((value, axis) =>
    value + (side[axis] * u + up[axis] * v) * width / 2));
  const start = ring(from), end = ring(to);
  for (let index = 0; index < 4; index++) {
    const next = (index + 1) % 4;
    addQuad(vertices, start[next], end[next], end[index], start[index], color);
  }
  addQuad(vertices, start[3], start[2], start[1], start[0], color);
  addQuad(vertices, end[0], end[1], end[2], end[3], color);
}

function addFrustum(vertices, x, bottom, z, bottomRadius, topRadius, height, color, sides, caps) {
  if (height <= .00001) return;
  const top = bottom + height;
  for (let index = 0; index < sides; index++) {
    const angleA = index * Math.PI * 2 / sides;
    const angleB = (index + 1) * Math.PI * 2 / sides;
    const a = [x + Math.cos(angleA) * bottomRadius, bottom, z + Math.sin(angleA) * bottomRadius];
    const b = [x + Math.cos(angleB) * bottomRadius, bottom, z + Math.sin(angleB) * bottomRadius];
    const c = [x + Math.cos(angleB) * topRadius, top, z + Math.sin(angleB) * topRadius];
    const d = [x + Math.cos(angleA) * topRadius, top, z + Math.sin(angleA) * topRadius];
    addQuad(vertices, b, a, d, c, color);
    if (caps) {
      addTriangle(vertices, [x, top, z], c, d, color);
      addTriangle(vertices, [x, bottom, z], a, b, color);
    }
  }
}

function addCylinder(vertices, x, bottom, z, radius, height, color, sides) {
  addFrustum(vertices, x, bottom, z, radius, radius, height, color, sides, true);
}

function addPanelStrip(vertices, panelPoint, fromU, fromV, toU, toV, width, color) {
  const du = toU - fromU, dv = toV - fromV;
  const length = Math.hypot(du, dv);
  const uOffset = -dv / length * width / 2;
  const vOffset = du / length * width / 2;
  addQuad(vertices,
    panelPoint(fromU + uOffset, fromV + vOffset),
    panelPoint(toU + uOffset, toV + vOffset),
    panelPoint(toU - uOffset, toV - vOffset),
    panelPoint(fromU - uOffset, fromV - vOffset), color);
}

function addInteriorLantern(bodyVertices, emissiveVertices, light, ceiling, settings) {
  const radius = settings.bodyRadius;
  const height = settings.bodyHeight;
  const bottom = light.y - height / 2;
  const top = light.y + height / 2;
  const wood = settings.woodColor || settings.bodyColor || [.26, .13, .065];
  const paper = settings.paperColor || light.color.map(value => .38 + value * .58);
  const gold = settings.goldColor || settings.trimColor || [.58, .37, .13];

  // The six-sided cap projects beyond the paper shade like a small eave.
  addCylinder(bodyVertices, light.x, bottom - .027, light.z, radius * 1.15, .027, wood, 6);
  addFrustum(bodyVertices, light.x, top, light.z, radius * 1.23, radius * .54, .052, wood, 6, true);
  addCylinder(bodyVertices, light.x, top - .006, light.z, radius * 1.14, .012, gold, 6);
  addCylinder(bodyVertices, light.x, top + .052, light.z, radius * .24, .036, wood, 6);
  const hangerBottom = top + .088;
  const hangerTop = Math.max(hangerBottom, ceiling - .12);
  addCylinder(bodyVertices, light.x, hangerBottom, light.z, .010, hangerTop - hangerBottom, wood, 4);
  addCylinder(emissiveVertices, light.x, bottom, light.z, radius * .965, height, paper, 6);

  for (let index = 0; index < 6; index++) {
    const angleA = index * Math.PI / 3;
    const angleB = (index + 1) * Math.PI / 3;
    addCylinder(bodyVertices, light.x + Math.cos(angleA) * radius, bottom,
      light.z + Math.sin(angleA) * radius, .010, height, wood, 4);
    const ax = Math.cos(angleA) * radius * 1.008;
    const az = Math.sin(angleA) * radius * 1.008;
    const bx = Math.cos(angleB) * radius * 1.008;
    const bz = Math.sin(angleB) * radius * 1.008;
    const panelPoint = (u, v) => [light.x + ax + (bx - ax) * u, bottom + height * v, light.z + az + (bz - az) * u];
    // A paired chevron is visible from across the room without thin dense grids.
    addPanelStrip(bodyVertices, panelPoint, .12, .64, .50, .84, .032, wood);
    addPanelStrip(bodyVertices, panelPoint, .50, .84, .88, .64, .032, wood);
  }
}

function entryRadius(radius, verticalFraction) {
  return radius * (.40 + .60 * Math.sin(verticalFraction * Math.PI));
}

function entryPaperColor(settings, verticalFraction, angle) {
  const shade = settings.paperShade;
  const low = clamp(finite(shade[0], .38), 0, 1);
  const peak = clamp(finite(shade[1], 1), low, 1);
  const angularContrast = clamp(finite(shade[2], .60), 0, 1);
  const latitude = Math.pow(Math.max(0, Math.sin(verticalFraction * Math.PI)), .60);
  // Both sides of the east-west entrance retain a bright central paper face.
  const longitude = 1 - angularContrast * (1 - Math.abs(Math.cos(angle)));
  const brightness = low + (peak - low) * latitude * longitude;
  return settings.litColor.map(channel => channel * brightness);
}

function addEntryLantern(bodyVertices, emissiveVertices, position, settings) {
  const x = position[0], y = position[1], z = position[2];
  const radius = settings.radius, height = settings.height;
  const bottom = y - height / 2, top = y + height / 2;
  const segments = Math.max(6, Math.floor(finite(settings.segments, 12)));
  const bands = Math.max(4, Math.floor(finite(settings.bands, 6)));
  const red = settings.color;
  const gold = settings.trimColor;

  for (let band = 0; band < bands; band++) {
    const lower = band / bands, upper = (band + 1) / bands;
    const lowerRadius = entryRadius(radius, lower);
    const upperRadius = entryRadius(radius, upper);
    for (let segment = 0; segment < segments; segment++) {
      const angle = segment * Math.PI * 2 / segments;
      const nextAngle = (segment + 1) * Math.PI * 2 / segments;
      const lowerA = [x + Math.cos(angle) * lowerRadius, bottom + height * lower, z + Math.sin(angle) * lowerRadius];
      const lowerB = [x + Math.cos(nextAngle) * lowerRadius, bottom + height * lower, z + Math.sin(nextAngle) * lowerRadius];
      const upperA = [x + Math.cos(angle) * upperRadius, bottom + height * upper, z + Math.sin(angle) * upperRadius];
      const upperB = [x + Math.cos(nextAngle) * upperRadius, bottom + height * upper, z + Math.sin(nextAngle) * upperRadius];
      addColoredQuad(emissiveVertices, lowerB, lowerA, upperA, upperB, [
        entryPaperColor(settings, lower, nextAngle), entryPaperColor(settings, lower, angle),
        entryPaperColor(settings, upper, angle), entryPaperColor(settings, upper, nextAngle)
      ]);
      // Narrow darker paper ribs follow the curvature of the red shade.
      const halfWidth = .018;
      const a = angle - halfWidth, b = angle + halfWidth;
      const r0 = lowerRadius + .0025, r1 = upperRadius + .0025;
      addQuad(bodyVertices,
        [x + Math.cos(b) * r0, bottom + height * lower, z + Math.sin(b) * r0],
        [x + Math.cos(a) * r0, bottom + height * lower, z + Math.sin(a) * r0],
        [x + Math.cos(a) * r1, bottom + height * upper, z + Math.sin(a) * r1],
        [x + Math.cos(b) * r1, bottom + height * upper, z + Math.sin(b) * r1], red);
    }
  }

  addCylinder(bodyVertices, x, bottom - .026, z, radius * .43, .026, gold, 8);
  addCylinder(bodyVertices, x, top, z, radius * .43, .026, gold, 8);
  const hangerBottom = top + .026;
  addCylinder(bodyVertices, x, hangerBottom, z, .013,
    Math.max(0, settings.hangHeight - hangerBottom), red, 4);
  const mount = settings.mountOffset;
  const wallMount = [x + mount[0], settings.hangHeight + mount[1], z + mount[2]];
  addBeam(bodyVertices, wallMount, [x, settings.hangHeight, z], .028, gold);
  addBeam(bodyVertices, [wallMount[0], wallMount[1] - .06, wallMount[2]],
    [wallMount[0], wallMount[1] + .06, wallMount[2]], .042, gold);

  const tasselTop = bottom - .026;
  const tasselLength = Math.max(0, finite(settings.tasselLength, .22));
  addCylinder(bodyVertices, x, tasselTop - .036, z, .037, .036, gold, 6);
  for (let index = 0; index < 5; index++) {
    const angle = index * Math.PI * 2 / 5;
    const tx = x + Math.cos(angle) * .027;
    const tz = z + Math.sin(angle) * .027;
    addFrustum(bodyVertices, tx, tasselTop - .036 - tasselLength, tz,
      .012, .007, tasselLength, red, 4, true);
  }
}

function buildInteriorLighting(world, config) {
  config = config || DEFAULT_CONFIG;
  const settings = interiorSettings(config);
  const lights = [], bodyVertices = [], emissiveVertices = [], fixtures = [], rooms = new Map();
  const initiallyLit = new Set(settings.nightLitRooms);
  function finishFixture(bodyStart, emissionStart, room) {
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for(const [vertices,start] of [[bodyVertices,bodyStart],[emissiveVertices,emissionStart]]) {
      for(let i=start;i<vertices.length;i+=9)for(let k=0;k<3;k++){
        min[k]=Math.min(min[k],vertices[i+k]);max[k]=Math.max(max[k],vertices[i+k]);
      }
    }
    const fixture={min,max,bodyStart:bodyStart/9,bodyEnd:bodyVertices.length/9,emissionStart:emissionStart/9,emissionEnd:emissiveVertices.length/9};
    fixtures.push(fixture);
    if(room)room.fixtures.push(fixture);
  }
  const includedRooms = new Set(settings.includeRooms || []);
  const treasureRooms = new Set((world.treasureSpots || []).map(spot => spot.roomId));
  if (settings.enabled !== false) {
    for (const room of world.rooms || []) {
      if (!room.id.endsWith(settings.roomSuffix) && !includedRooms.has(room.id)) continue;
      const frame = roomFrame(room);
      if (!frame) continue;
      const circuit={on:initiallyLit.has(room.id),lights:[],fixtures:[],windows:[]};
      rooms.set(room.id,circuit);
      const floor = finite(room.floorY, .05);
      const treasure = treasureRooms.has(room.id);
      const ceiling = finite(room.wallHeight, treasure ? 3.95 : 3.0);
      const desiredHeight = treasure ? settings.treasureHeight : settings.height;
      const y = Math.min(floor + desiredHeight, ceiling - settings.bodyHeight / 2 - .16);
      const inward = clamp(settings.inward, settings.bodyRadius + .18,
        Math.max(settings.bodyRadius + .18, frame.depth - settings.bodyRadius - .18));
      const offsets = frame.width >= settings.wideThreshold
        ? [-frame.width * settings.wideSideFraction, frame.width * settings.wideSideFraction] : [0];
      for (let index = 0; index < offsets.length; index++) {
        const side = clamp(offsets[index], -frame.width / 2 + settings.bodyRadius + .18,
          frame.width / 2 - settings.bodyRadius - .18);
        const bounds = room.bounds;
        const light = {
          id: room.id + '-interior-' + (index + 1),
          roomId: room.id,
          sourceKind: 'interior',
          off: !circuit.on,
          x: room.door.x + frame.inwardX * inward + frame.sideX * side,
          y,
          z: room.door.z + frame.inwardZ * inward + frame.sideZ * side,
          radius: settings.radius,
          energy: settings.energy,
          color: settings.color.slice(),
          // Limit illumination to the room's interior wall faces and floor.
          bounds: {
            minX: bounds.minX + settings.boundsInset,
            maxX: bounds.maxX - settings.boundsInset,
            minZ: bounds.minZ + settings.boundsInset,
            maxZ: bounds.maxZ - settings.boundsInset
          }
        };
        lights.push(light);
        circuit.lights.push(light);
        const bodyStart=bodyVertices.length, emissionStart=emissiveVertices.length;
        addInteriorLantern(bodyVertices, emissiveVertices, light, ceiling, settings);
        finishFixture(bodyStart,emissionStart,circuit);
      }
    }
  }

  const entry = entrySettings(config);
  let entryLanternCount = 0;
  if (entry.enabled !== false) {
    for (const lantern of config.lanterns || []) {
      const position = lantern.position;
      if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) continue;
      const bodyStart=bodyVertices.length, emissionStart=emissiveVertices.length;
      addEntryLantern(bodyVertices, emissiveVertices, position, entry);
        finishFixture(bodyStart,emissionStart);
      entryLanternCount++;
    }
  }
  return {
    fixtures,lights,rooms,
    bodyVertices: new Float32Array(bodyVertices),
    emissiveVertices: new Float32Array(emissiveVertices),
    interiorLampCount: lights.length,
    entryLanternCount
  };
}

// Pack one signed lamp-minus-window offset into a negative Float32 attribute.
// The three unsigned bytes occupy 24 bits, so this encoding is exact.
function packWindowLightOffset(dx, dy, dz) {
  const qx = Math.round((clamp(dx, -16, 16) + 16) / 32 * 255);
  const qy = Math.round((clamp(dy, -4, 4) + 4) / 8 * 255);
  const qz = Math.round((clamp(dz, -16, 16) + 16) / 32 * 255);
  return -1 - (qx * 65536 + qy * 256 + qz);
}

function bindWindowLightSources(mesh, lights, world, config, circuits) {
  config = config || DEFAULT_CONFIG;
  const settings = interiorSettings(config);
  const stats = {candidates: 0, boundVertices: 0, unboundVertices: 0, rangeRejected: 0, rooms: 0, lightCount: lights.length, roomCounts: {}};
  if (settings.enabled === false || !mesh || !mesh.vertices || !mesh.windWeights || !mesh.materialKinds) return stats;
  const vertices = mesh.vertices;
  const vertexCount = vertices.length / 9;
  if (!Number.isInteger(vertexCount) || mesh.windWeights.length !== vertexCount || mesh.materialKinds.length !== vertexCount) {
    throw new Error('Interior window binding requires matching render attributes');
  }
  if (!(mesh.windWeights instanceof Float32Array)) mesh.windWeights = new Float32Array(mesh.windWeights);
  const wind = mesh.windWeights;
  const lightsByRoom = new Map();
  for (const light of lights) {
    if (light.sourceKind !== 'interior' || !light.roomId) continue;
    const list = lightsByRoom.get(light.roomId) || [];
    list.push(light);
    lightsByRoom.set(light.roomId, list);
  }
  const rooms = (world.rooms || []).map(room => ({room, frame: roomFrame(room)}))
    .filter(item => item.frame && lightsByRoom.has(item.room.id));
  const glass = config.glassMatch || [.45, .61, .61, .052];
  const glassLength = Math.hypot(glass[0], glass[1], glass[2]);
  const scaleRange = config.glassScaleRange || [.70, 1.15];
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    if (wind[vertex] < 0) wind[vertex] = 0;
    const offset = vertex * 9;
    if (mesh.materialKinds[vertex] !== 0 || wind[vertex] > 0 || Math.abs(vertices[offset + 4]) >= .75) continue;
    const r = vertices[offset + 6], g = vertices[offset + 7], b = vertices[offset + 8];
    const colorLength = Math.hypot(r, g, b);
    if (colorLength < .001) continue;
    const scale = colorLength / glassLength;
    const chromaDistance = Math.hypot(r / colorLength - glass[0] / glassLength,
      g / colorLength - glass[1] / glassLength, b / colorLength - glass[2] / glassLength);
    if (scale < scaleRange[0] || scale > scaleRange[1] || chromaDistance >= glass[3]) continue;
    stats.candidates++;
    const x = vertices[offset], y = vertices[offset + 1], z = vertices[offset + 2];
    let nearest = null, nearestDistance = Infinity;
    for (const item of rooms) {
      const room = item.room, frame = item.frame, bounds = room.bounds;
      if (x < bounds.minX - .22 || x > bounds.maxX + .22 || z < bounds.minZ - .22 || z > bounds.maxZ + .22) continue;
      const frontDistance = (x - room.door.x) * frame.inwardX + (z - room.door.z) * frame.inwardZ;
      const normalAlignment = vertices[offset + 3] * frame.inwardX + vertices[offset + 5] * frame.inwardZ;
      if (Math.abs(frontDistance) > .22 || Math.abs(normalAlignment) < .75) continue;
      if (y < finite(room.floorY, .05) + .55 || y > 2.30) continue;
      for (const light of lightsByRoom.get(room.id)) {
        const distance = Math.hypot(light.x - x, light.y - y, light.z - z);
        if (distance < nearestDistance) {
          nearest = light;
          nearestDistance = distance;
        }
      }
    }
    if (!nearest) {
      stats.unboundVertices++;
      continue;
    }
    const dx = nearest.x - x, dy = nearest.y - y, dz = nearest.z - z;
    if (Math.abs(dx) > 16 || Math.abs(dy) > 4 || Math.abs(dz) > 16) {
      stats.rangeRejected++;
      continue;
    }
    const encoded=packWindowLightOffset(dx, dy, dz);
    // -.25 identifies unlit window paper; values <= -1 encode a lit fixture.
    wind[vertex]=nearest.off?-.25:encoded;
    const circuit=circuits&&circuits.get(nearest.roomId);
    if(circuit){
      let run=circuit.windows[circuit.windows.length-1];
      if(!run||vertex!==run.start+run.values.length){
        run={start:vertex,values:[]};circuit.windows.push(run);
      }
      run.values.push(encoded);
    }
    stats.boundVertices++;
    stats.roomCounts[nearest.roomId] = (stats.roomCounts[nearest.roomId] || 0) + 1;
  }
  stats.rooms = Object.keys(stats.roomCounts).length;
  if(circuits)for(const circuit of circuits.values())for(const run of circuit.windows){
    run.values=new Float32Array(run.values);
    run.dark=new Float32Array(run.values.length).fill(-.25);
  }
  return stats;
}

module.exports = {buildInteriorLighting, bindWindowLightSources, packWindowLightOffset};
