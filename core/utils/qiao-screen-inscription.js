'use strict';

const GLYPH = require('./qiao-screen-fu-data');
const PLAQUE = require('./qiao-screen-plaque-data');

// A photograph-derived outline is extruded once at startup. This uses the
// shared opaque material pass, so the relief receives the courtyard lighting.
function createScreenFuMesh(config) {
  const vertices = [];
  const cosine = Math.cos(config.rotation);
  const sine = Math.sin(config.rotation);
  const origin = config.origin;

  function worldPoint(point) {
    return [
      origin[0] + cosine * point[0] + sine * point[2],
      origin[1] + point[1],
      origin[2] - sine * point[0] + cosine * point[2]
    ];
  }

  function triangle(a, b, c, color) {
    const points = [worldPoint(a), worldPoint(b), worldPoint(c)];
    const u = points[1].map((value, axis) => value - points[0][axis]);
    const v = points[2].map((value, axis) => value - points[0][axis]);
    const normal = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]
    ];
    const length = Math.hypot(...normal);
    if (length < 1e-8) return;
    for (const point of points) {
      vertices.push(...point, ...normal.map(value => value / length), ...color, 0, 0, 0);
    }
  }

  const centerY = config.centerY;
  const frontZ = config.surfaceDepth;
  const height = config.glyphHeight;
  const width = height * GLYPH.width / GLYPH.height;
  const baseZ = frontZ + .002;
  const topZ = baseZ + config.reliefDepth;
  const points = [];
  for (let index = 0; index < GLYPH.points.length; index += 2) {
    points.push([
      (GLYPH.points[index] - .5) * width,
      centerY + (GLYPH.points[index + 1] - .5) * height,
      topZ
    ]);
  }
  for (let index = 0; index < GLYPH.indices.length; index += 3) {
    const a = points[GLYPH.indices[index]];
    const b = points[GLYPH.indices[index + 1]];
    const c = points[GLYPH.indices[index + 2]];
    const orientation = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (orientation > 0) triangle(a, b, c, config.faceColor);
    else triangle(a, c, b, config.faceColor);
  }
  for (const loop of GLYPH.loops) {
    for (let index = 0; index < loop.length; index++) {
      const a = points[loop[index]];
      const b = points[loop[(index + 1) % loop.length]];
      const backA = [a[0], a[1], baseZ];
      const backB = [b[0], b[1], baseZ];
      triangle(backA, backB, b, config.edgeColor);
      triangle(backA, b, a, config.edgeColor);
    }
  }

  const plaque = config.plaque;
  if (plaque && plaque.enabled) {
    const scaleX = plaque.width / PLAQUE.width;
    const scaleY = plaque.height / PLAQUE.height;
    const backZ = plaque.surfaceDepth;
    const frontZ = backZ + plaque.reliefDepth;
    for (const stroke of PLAQUE.strokes) {
      const left = -plaque.width / 2 + stroke[0] * scaleX;
      const right = left + stroke[2] * scaleX;
      const bottom = plaque.bottom + (PLAQUE.height - stroke[1] - stroke[3]) * scaleY;
      const top = bottom + stroke[3] * scaleY;
      const a = [left, bottom, frontZ];
      const b = [right, bottom, frontZ];
      const c = [right, top, frontZ];
      const d = [left, top, frontZ];
      triangle(a, b, c, config.faceColor);
      triangle(a, c, d, config.faceColor);
      const front = [a, b, c, d];
      for (let edge = 0; edge < front.length; edge++) {
        const start = front[edge];
        const end = front[(edge + 1) % front.length];
        const backStart = [start[0], start[1], backZ];
        const backEnd = [end[0], end[1], backZ];
        triangle(backStart, backEnd, end, config.edgeColor);
        triangle(backStart, end, start, config.edgeColor);
      }
    }
  }
  return new Float32Array(vertices);
}

module.exports = {createScreenFuMesh};
