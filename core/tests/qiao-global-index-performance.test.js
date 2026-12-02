'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {createGlobalIndexBatch} = require('../utils/qiao-global-index');
const {buildVisibilityBatches, selectVisibilityBatches, createResidentRanges} = require('../utils/qiao-visibility-batches');
const {QiaoGameViewer} = require('../utils/qiao-game-viewer');
const {guardedWallFaces,hiddenFromEyeBox,hiddenByWall} = require('../utils/qiao-occlusion');

test('a cached wall shadow preserves the view revealed by walking sideways past a wall',()=>{
  const wall={min:[-1.2,-.1,0],max:[1.2,3,.3]};
  const eye=[0,1.6,2],margin=.55,faces=guardedWallFaces([wall],eye,margin);
  const behindWall={min:[-.13,1.1,-1.2],max:[.13,1.5,-1]};
  const byDoorway={min:[1.47,1.1,-1.2],max:[1.62,1.5,-1]};
  assert.equal(hiddenFromEyeBox(behindWall,faces,.09),true);
  assert.equal(hiddenByWall(byDoorway,eye,wall,.09),true);
  assert.equal(hiddenByWall(byDoorway,[margin,eye[1],eye[2]+margin],wall,.09),false);
  assert.equal(hiddenFromEyeBox(byDoorway,faces,.09),false);
});

function fixture(largeVertexBase = false) {
  const secondBase = largeVertexBase ? 65535 : 12;
  const vertexCount = secondBase + 6;
  const vertices = new Float32Array(vertexCount * 9);
  function triangle(base, x, z) {
    const points = [[x, 0, z], [x + .5, 0, z], [x, .5, z + .5]];
    points.forEach((point, index) => vertices.set([...point, 0, 1, 0, .4, .4, .4], (base + index) * 9));
  }
  // Interleave fine groups in source order, as authored triangles can be.
  triangle(0, -4, -.8); triangle(3, 4, -.8);
  triangle(6, -4, .3); triangle(9, 4, .3);
  triangle(secondBase, -4, 10); triangle(secondBase + 3, 4, 10);
  const indices = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5]);
  return {vertices, indices, windWeights: new Uint8Array(vertexCount), materialKinds: new Uint8Array(vertexCount),
    chunks: [
      {vertexStart: 0, vertexCount: secondBase, indexStart: 0, indexCount: 12, min: [-4, 0, -.8], max: [4.5, .5, .8], cell: [0, 0]},
      {vertexStart: secondBase, vertexCount: 6, indexStart: 12, indexCount: 6, min: [-4, 0, 10], max: [4.5, .5, 10.5], cell: [0, 1]}
    ]};
}

function view(minX = -100, maxX = 100, minZ = -100, maxZ = 100) {
  return new Float32Array([1, 0, 0, -minX, -1, 0, 0, maxX,
    0, 1, 0, 100, 0, -1, 0, 100, 0, 0, 1, -minZ, 0, 0, -1, maxZ]);
}

function select(batches, planes) {
  return selectVisibilityBatches(batches, [0, 2, 0], [], planes, {padding: 0, occlusion: false});
}

function triangleSet(indices) {
  const triangles = [];
  for (let index = 0; index < indices.length; index += 3) triangles.push(Array.from(indices.subarray(index, index + 3)).join(','));
  return triangles.sort();
}

function localSelectionIndices(selection, packedIndices) {
  const indices = [];
  for (const chunk of selection.drawChunks) {
    for (let index = chunk.indexStart; index < chunk.indexStart + chunk.indexCount; index++) indices.push(chunk.vertexStart + packedIndices[index]);
  }
  return new Uint32Array(indices);
}

test('resident ranges match packed walk geometry across turns, empty views and a return from the overview', () => {
 for(const [wide,multi] of [[false,false],[true,false],[true,true]]){
  const mesh=fixture(true),legacy=buildVisibilityBatches(mesh,{cellSize:2}),resident=buildVisibilityBatches(mesh,{cellSize:2});
  const indices=wide?createGlobalIndexBatch(mesh,resident,true).worldIndices:mesh.indices;
  const grouped=resident.groupIndexData;
  const bytes=wide?4:2,ext=multi?{multiDrawElementsWEBGL(mode,counts,ci,type,offsets,oi,len){
   for(let i=0;i<len;i++)gl.drawElements(mode,counts[ci+i],type,offsets[oi+i]);
  }}:null;
  resident.residentRanges=createResidentRanges(resident.groups.length,bytes,ext,0);
  resident.packedIndices=null;resident.groupIndexData=null;
  const drawn=[];let base=0,bound=null;
  const gl={TRIANGLES:4,ELEMENT_ARRAY_BUFFER:34963,UNSIGNED_SHORT:5123,bindBuffer(target,b){bound=b;},
   drawElements(mode,count,type,offset){
    for(const i of bound.subarray(offset/bytes,offset/bytes+count))drawn.push(i+base);
   }};
  const v=Object.assign(Object.create(QiaoGameViewer.prototype),{gl,visibilityBatches:resident,
   worldIndexBuffer:indices,mainIndexBuffer:grouped,globalIndices:wide,indexType:wide?5125:5123,indexBytes:bytes,
   bind(b,wind,start){base=start;},renderStats:{drawCalls:0,mainTriangles:0}});
  for(const planes of [view(-100,0),view(),view(55,65),view(0,100),view(0,100)]){
   drawn.length=0;const expected=select(legacy,planes),selected=select(resident,planes);
   v.drawWorld(selected.drawChunks,false,true);
   assert.deepEqual(triangleSet(Uint32Array.from(drawn)),triangleSet(localSelectionIndices(expected,legacy.packedIndices)));
   drawn.length=0;v.drawWorld(mesh.chunks,false,false);
   assert.deepEqual(triangleSet(Uint32Array.from(drawn)),triangleSet(localSelectionIndices({drawChunks:mesh.chunks},mesh.indices)));
  }
 }
});

test('compatibility ranges only bridge small gaps inside the same local vertex base',()=>{
 const r=createResidentRanges(4,2,null,6);
 for(const [start,n,base] of [[0,3,0],[9,3,0],[12,3,65535],[30,6,65535]])r.add({indexStart:start,indexCount:n},base);
 assert.deepEqual([...r.counts.slice(0,r.count)],[12,3,6]);
 assert.deepEqual([...r.offsets.slice(0,r.count)],[0,24,60]);
 assert.equal(r.indexCount,21);r.reset();assert.equal(r.count,0);assert.equal(r.indexCount,0);
});

function createDrawHarness(mesh, batches, globalBatch) {
  const buffers = new Map(), uploads = [], draws = [];
  const main = {}, world = {};
  let boundBuffer, vertexBase = 0;
  buffers.set(main, new (globalBatch ? Uint32Array : Uint16Array)(mesh.indices.length));
  buffers.set(world, globalBatch ? globalBatch.worldIndices : mesh.indices);
  const gl = {ELEMENT_ARRAY_BUFFER: 34963, TRIANGLES: 4, UNSIGNED_SHORT: 5123,
    bindBuffer(target, buffer) { boundBuffer = buffer; },
    bufferSubData(target, byteOffset, data) {
      assert.equal(byteOffset, 0);
      buffers.get(boundBuffer).set(data);
      uploads.push(new data.constructor(data));
    },
    drawElements(mode, count, type, byteOffset) {
      const indices = buffers.get(boundBuffer), start = byteOffset / indices.BYTES_PER_ELEMENT;
      draws.push({count, type, vertexBase,
        indices: new Uint32Array(Array.from(indices.subarray(start, start + count), index => vertexBase + index))});
    }};
  const viewer = Object.create(QiaoGameViewer.prototype);
  Object.assign(viewer, {gl, globalIndexBatch: globalBatch || null, globalIndices: !!globalBatch,
    mainIndexBuffer: main, worldIndexBuffer: world, worldBuffer: {},
    indexType: globalBatch ? 5125 : 5123, indexBytes: globalBatch ? 4 : 2,
    renderStats: {indexUploads: 0, drawCalls: 0, mainTriangles: 0},
    bind(buffer, isWorld, base) { vertexBase = base || 0; }});
  return {viewer, uploads, draws, uploadLocalSelection(selection) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, main);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, batches.packedIndices.subarray(0, selection.indexCount));
  }};
}

test('global batches preserve all source triangles and match the local selector across views', () => {
  const mesh = fixture();
  const local = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batch = createGlobalIndexBatch(mesh, batches);
  assert.strictEqual(batch.packedIndices, batches.packedIndices);
  assert.ok(batches.groupIndexData instanceof Uint32Array);
  assert.ok(batches.packedIndices instanceof Uint32Array);
  assert.ok(local.groupIndexData instanceof Uint16Array);
  const expected = [];
  for (const chunk of mesh.chunks) {
    for (let index = chunk.indexStart; index < chunk.indexStart + chunk.indexCount; index++) expected.push(chunk.vertexStart + mesh.indices[index]);
  }
  assert.deepEqual(Array.from(batch.worldIndices), expected);
  for (const planes of [view(), view(-10, 0, -2, 2), view(0, 10, -2, 2), view(-10, 10, 9, 12)]) {
    const original = select(local, planes), current = select(batches, planes);
    const packed = batch.pack(current.drawChunks, true);
    assert.equal(current.visibleGroupCount, original.visibleGroupCount);
    assert.equal(packed.indexCount, original.indexCount);
    assert.deepEqual(triangleSet(packed.indices.subarray(0, packed.indexCount)),
      triangleSet(localSelectionIndices(original, local.packedIndices)));
  }
  const overview = batch.pack(mesh.chunks, false);
  assert.deepEqual(triangleSet(overview.indices.subarray(0, overview.indexCount)), triangleSet(batch.worldIndices));
});

test('different fine groups with the same packed length force an upload, and stable views reuse it', () => {
  const mesh = fixture(), batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batch = createGlobalIndexBatch(mesh, batches), harness = createDrawHarness(mesh, batches, batch);
  const left = select(batches, view(-10, 0, -2, 2));
  harness.viewer.drawWorld(left.drawChunks, false, true);
  const firstUpload = harness.uploads[0];
  const firstLength = left.indexCount;
  const right = select(batches, view(0, 10, -2, 2));
  assert.equal(right.indexCount, firstLength);
  assert.equal(right.changed, true);
  harness.viewer.drawWorld(right.drawChunks, false, true);
  assert.equal(harness.uploads.length, 2);
  assert.notDeepEqual(harness.uploads[1], firstUpload);
  const stable = select(batches, view(0, 10, -2, 2));
  assert.equal(stable.changed, false);
  harness.viewer.drawWorld(stable.drawChunks, false, true);
  assert.equal(harness.uploads.length, 2);
  // The viewer also explicitly clears changed when its camera cache is reused.
  batches.selection.changed = false;
  harness.viewer.drawWorld(stable.drawChunks, false, true);
  assert.equal(harness.uploads.length, 2);
  assert.equal(harness.viewer.renderStats.indexUploads, 2);
});

test('overview overwrites the shared buffer and the same walking groups are restored afterward', () => {
  const mesh = fixture(), batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batch = createGlobalIndexBatch(mesh, batches), harness = createDrawHarness(mesh, batches, batch);
  const planes = view(-10, 0, -2, 2);
  let selection = select(batches, planes);
  harness.viewer.drawWorld(selection.drawChunks, false, true);
  const originalWalk = harness.uploads[0];
  harness.viewer.drawWorld(mesh.chunks, false, false);
  assert.equal(batches.previousCount, -1);
  assert.equal(harness.uploads.length, 2);
  selection = select(batches, planes);
  assert.equal(selection.changed, true);
  harness.viewer.drawWorld(selection.drawChunks, false, true);
  assert.equal(harness.uploads.length, 3);
  assert.deepEqual(harness.uploads[2], originalWalk);
  assert.deepEqual(harness.draws.at(-1).indices, originalWalk);
});

test('multiple parents translate local U16 indices past 65535 without truncation', () => {
  const mesh = fixture(true), batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batch = createGlobalIndexBatch(mesh, batches), harness = createDrawHarness(mesh, batches, batch);
  assert.deepEqual(Array.from(batch.worldIndices.subarray(12)), [65535, 65536, 65537, 65538, 65539, 65540]);
  const selection = select(batches, view());
  harness.viewer.drawWorld(selection.drawChunks, false, true);
  assert.equal(harness.draws.length, 1);
  assert.equal(harness.draws[0].type, 5125);
  assert.deepEqual(triangleSet(harness.draws[0].indices), triangleSet(batch.worldIndices));
});

test('the U16 fallback retains local arrays and per-parent vertex bases', () => {
  const mesh = fixture(true), batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const groupData = batches.groupIndexData, packedData = batches.packedIndices;
  const harness = createDrawHarness(mesh, batches, null);
  const selection = select(batches, view());
  harness.uploadLocalSelection(selection);
  harness.viewer.drawWorld(selection.drawChunks, false, true);
  assert.strictEqual(batches.groupIndexData, groupData);
  assert.strictEqual(batches.packedIndices, packedData);
  assert.ok(groupData instanceof Uint16Array);
  assert.ok(packedData instanceof Uint16Array);
  assert.equal(harness.draws.length, 2);
  assert.deepEqual(harness.draws.map(draw => draw.type), [5123, 5123]);
  assert.deepEqual(harness.draws.map(draw => draw.vertexBase), [0, 65535]);
  const drawn = new Uint32Array(harness.draws.flatMap(draw => Array.from(draw.indices)));
  assert.deepEqual(triangleSet(drawn), triangleSet(localSelectionIndices(selection, batches.packedIndices)));
});

test('an empty selection draws no stale geometry and the next populated selection uploads again', () => {
  const mesh = fixture(), batches = buildVisibilityBatches(mesh, {cellSize: 2, heightSize: 0});
  const batch = createGlobalIndexBatch(mesh, batches), harness = createDrawHarness(mesh, batches, batch);
  const populated = select(batches, view());
  harness.viewer.drawWorld(populated.drawChunks, false, true);
  const empty = select(batches, view(50, 60, 50, 60));
  harness.viewer.drawWorld(empty.drawChunks, false, true);
  assert.equal(empty.indexCount, 0);
  assert.equal(harness.draws.length, 1);
  assert.equal(harness.uploads.length, 1);
  const returned = select(batches, view());
  harness.viewer.drawWorld(returned.drawChunks, false, true);
  assert.equal(harness.draws.length, 2);
  assert.equal(harness.uploads.length, 2);
});
