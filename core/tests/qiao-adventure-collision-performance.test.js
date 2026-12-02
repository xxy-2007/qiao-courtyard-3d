'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {QiaoAdventure, circleHits,indexBakedArchitecture} = require('../utils/qiao-adventure');

function originalCanStand(x, z, y) {
  const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
  const bounds = this.world.walkBounds;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (x < bounds.minX + this.radius || x > bounds.maxX - this.radius ||
      z < bounds.minZ + this.radius || z > bounds.maxZ - this.radius) return false;
  const floor = finite(y, this.floorAt(x, z));
  return !this.world.colliders.some(collider => finite(collider.maxY, 4) > floor + .14 &&
    finite(collider.minY, 0) < floor + this.eyeHeight + .10 && circleHits(x, z, this.radius, collider));
}

function simpleWorld() {
  return {version: 'collision-test', spawn: {x: 0, z: 0},
    walkBounds: {minX: -20, maxX: 20, minZ: -20, maxZ: 20},
    rooms: [], treasureSpots: [], surfaces: [], colliders: []};
}

test('a supplied floor height avoids a duplicate floor query and preserves fallback heights', () => {
  const game = new QiaoAdventure(simpleWorld());
  let queries = 0;
  game.floorAt = () => { queries++; return .05; };
  assert.equal(game.canStand(0, 0, .05), true);
  assert.equal(queries, 0);
  for (const height of [undefined, null, NaN, Infinity]) assert.equal(game.canStand(0, 0, height), true);
  assert.equal(queries, 4);
  queries = 0;
  game.moveBy(.04, .03);
  assert.equal(queries, 3, 'one movement substep queries two candidate floors and the resulting floor');
});

test('the broad phase matches the original circle collision at corners, contact edges and height limits', () => {
  const world = simpleWorld();
  world.colliders = [
    {minX: 1, maxX: 2, minZ: 1, maxZ: 2, minY: 0, maxY: 3},
    {bounds: {minX: -3, maxX: -2, minZ: -3, maxZ: -2}, minY: .7, maxY: 1.1}
  ];
  const game = new QiaoAdventure(world);
  const offsets = [-.2000001, -.2, -.1999999, -.14142136, 0, .14142136, .1999999, .2, .2000001];
  for (const corner of [[1, 1], [1, 2], [2, 1], [2, 2], [-3, -3], [-2, -2]]) {
    for (const dx of offsets) for (const dz of offsets) for (const floor of [.05, .56, .7, 1, 3]) {
      const x = corner[0] + dx, z = corner[1] + dz;
      assert.equal(game.canStand(x, z, floor), originalCanStand.call(game, x, z, floor));
    }
  }
  for (const point of [[NaN, 0], [0, Infinity], [-20, 0], [20, 0]]) {
    assert.equal(game.canStand(...point), originalCanStand.call(game, ...point));
  }
});

test('inserted, replaced, moved and removed door colliders take effect immediately', () => {
  const world = simpleWorld(), game = new QiaoAdventure(world);
  const door = {minX: -.5, maxX: .5, minZ: -.06, maxZ: .06, minY: .05, maxY: 2.2};
  assert.equal(game.canStand(0, 0, .05), true);
  world.colliders.push(door);
  assert.equal(game.canStand(0, 0, .05), false);
  world.colliders[0] = {...door, minX: 5, maxX: 6};
  assert.equal(game.canStand(0, 0, .05), true);
  world.colliders[0].minX = -.5;
  assert.equal(game.canStand(0, 0, .05), false);
  world.colliders.splice(0, 1);
  assert.equal(game.canStand(0, 0, .05), true);
});

test('the full courtyard collision and movement path match the previous rules', () => {
  const world = require('../utils/qiao-game-world').createGameWorld({renderDetail: 'clear', visitorDetails: true});
  indexBakedArchitecture(world);
  const game = new QiaoAdventure(world);
  let random = 0x1234abcd;
  const sample = () => { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; return random / 4294967296; };
  const bounds = world.walkBounds;
  for (let index = 0; index < 6000; index++) {
    const x = bounds.minX + sample() * (bounds.maxX - bounds.minX);
    const z = bounds.minZ + sample() * (bounds.maxZ - bounds.minZ);
    const y = index % 3 ? game.floorAt(x, z) : undefined;
    assert.equal(game.canStand(x, z, y), originalCanStand.call(game, x, z, y));
  }
  const previous = new QiaoAdventure(world);
  previous.canStand = originalCanStand;
  game.start(); previous.start();
  for (let frame = 0; frame < 500; frame++) {
    const x = Math.sin(frame * .13), forward = frame % 80 < 55 ? .85 : -.4;
    game.setMove(x, forward); previous.setMove(x, forward);
    game.look(.4, 0); previous.look(.4, 0);
    game.tick(1 / 30); previous.tick(1 / 30);
    assert.deepEqual(game.player, previous.player);
  }
  assert.deepEqual(game.snapshot(), previous.snapshot());
});
