'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const performanceConfig = require('../utils/qiao-performance-config');
const {wrapText} = require('../runtime/game-ui');

test('dialogue layout reuses identical text and evicts old layouts within the configured bound', () => {
 let measures = 0;
 const context = {measureText(value) {measures++; return {width: value.length * 10};}};
 const text = '顾怀木留下的修缮记录，逐一记下旧料的位置和工匠姓名。';
 const first = wrapText(context, text, 120, 15);
 assert.ok(measures > 0);
 measures = 0;
 assert.deepEqual(wrapText(context, text, 120, 15), first);
 assert.equal(measures, 0);
 wrapText(context, text, 130, 15);
 assert.ok(measures > 0, 'a changed available width needs a new layout');
 for (let index = 0; index < performanceConfig.ui.textLayoutCacheEntries; index++) {
  wrapText(context, '另一条记录 ' + index, 120, 15);
 }
 measures = 0;
 wrapText(context, text, 120, 15);
 assert.ok(measures > 0, 'the bounded cache evicts the oldest dialogue');
});

function runtimeFixture() {
 let now = 1000;
 let sequence = 0;
 let worldDraws = 0;
 const frames = new Map();
 const timers = new Map();
 const painted = [];
 const composites = [];
 const canvas = {
  getContext() {return {};},
  requestAnimationFrame(callback) {const id = ++sequence; frames.set(id, callback); return id;},
  cancelAnimationFrame(id) {frames.delete(id);}
 };
 const definition = {
  data: {ready: false, jxPanel: '', nativeDesktopLayout: false, joyStyle: ''},
  onLoad() {},
  onReady() {
   this.viewer = {
    paused: false,
    render() {worldDraws++;},
    pause() {this.paused = true;},
    resume() {this.paused = false;},
    requestRender() {
     if (!this.paused) canvas.requestAnimationFrame(() => this.render());
    }
   };
   this.setData({ready: true});
  },
  onHide() {this.viewer.pause();},
  onShow() {this.viewer.resume();},
  onUnload() {},
  onResize() {},
  clearInput() {},
  save() {}
 };
 const module = {exports: {}};
 const source = fs.readFileSync(path.join(__dirname, '../runtime/bootstrap.js'), 'utf8');
 vm.runInNewContext(source, {
  module,
  require(name) {
   if (name === '../utils/qiao-performance-config') return performanceConfig;
   if (name === '../utils/qiao-render-look') return require(name);
   if (name === '../utils/case-catalog') return require(name);
   if (name === '../utils/sound-manager') return require(name);
   if (name === './compositor') return {createCompositor() {return {
    present(source, cached, capture) {composites.push({source, cached, capture});},
    invalidateScene() {},
    destroy() {}
   };}};
   assert.equal(name, './game-ui');
   return {createGameUI(options) {return {
    render() {painted.push(options.page.data.joyStyle);},
    needsMinimapFrame() {return false;},
    needsAnimationFrame(t) {return !!options.page.data.animatingUntil && t < options.page.data.animatingUntil;},
    resize() {},
    touchCancel() {},
    destroy() {}
   };}};
  },
  Date: {now() {return now;}},
  setTimeout(callback, delay) {
   const id = ++sequence;
   timers.set(id, {callback, due: now + delay});
   return id;
  },
  clearTimeout(id) {timers.delete(id);}
 });
 const runtime = module.exports.startGame({
  createCanvas() {return canvas;},
  getWindowInfo() {return {windowWidth: 844, windowHeight: 390, pixelRatio: 3};}
 }, {definition, bindTouches: false, bindLifecycle: false});
 const frame = () => {
  const pending = [...frames.values()];
  frames.clear();
  for (const callback of pending) callback(now);
 };
 const advance = milliseconds => {
  now += milliseconds;
  for (const [id, timer] of [...timers]) {
   if (timer.due <= now) {timers.delete(id); timer.callback();}
  }
 };
 return {runtime, frames, timers, painted, composites, frame, advance, draws: () => worldDraws};
}

test('the HUD coalesces active input and flushes the last update when the scene becomes idle', () => {
 const fixture = runtimeFixture();
 fixture.frame(); fixture.frame();
 assert.equal(fixture.painted.length, 1);
 fixture.advance(5);
 for (let index = 1; index <= 20; index++) fixture.runtime.page.setData({joyStyle: String(index)});
 fixture.frame(); fixture.frame();
 assert.equal(fixture.painted.length, 1);
 assert.equal(fixture.timers.size, 1, 'the final dirty update has a pending wakeup');
 fixture.advance(performanceConfig.ui.frameIntervalMs);
 fixture.frame(); fixture.frame();
 assert.equal(fixture.painted.length, 2);
 assert.equal(fixture.painted.at(-1), '20');
 assert.equal(fixture.timers.size, 0);
 const queued = fixture.frames.size;
 fixture.runtime.page.setData({joyStyle: '20'});
 assert.equal(fixture.frames.size, queued, 'identical values do not schedule another upload');
 fixture.runtime.destroy();
});

test('paused dialogue updates immediately and hiding does not render another courtyard frame', () => {
 const fixture = runtimeFixture();
 fixture.frame(); fixture.frame();
 fixture.advance(1);
 fixture.runtime.page.viewer.paused = true;
 fixture.runtime.page.setData({jxPanel: 'npc', joyStyle: 'dialogue'});
 fixture.frame();
 assert.equal(fixture.painted.at(-1), 'dialogue');
 assert.equal(fixture.composites.at(-1).cached, true);
 const draws = fixture.draws();
 fixture.runtime.hide();
 assert.equal(fixture.draws(), draws);
 assert.equal(fixture.frames.size, 0);
 assert.equal(fixture.timers.size, 0);
 fixture.runtime.destroy();
});

test('a changed backing size refreshes an idle HUD once without a new touch or data update', () => {
 const fixture = runtimeFixture();
 fixture.frame(); fixture.frame();
 const {canvas, page, stats} = fixture.runtime;
 const uploads = stats.uiUploads;
 canvas.width = 1688; canvas.height = 780;
 page.viewer.render();
 assert.equal(stats.uiUploads, uploads + 1);
 page.viewer.render();
 assert.equal(stats.uiUploads, uploads + 1);
 fixture.runtime.destroy();
});

test('paused modal animations advance automatically via needsAnimationFrame and stop once idle', () => {
 const fixture = runtimeFixture();
 fixture.frame(); fixture.frame();
 const before = fixture.painted.length;
 fixture.runtime.page.viewer.paused = true;
 fixture.runtime.page.setData({jxPanel: 'menu', animatingUntil: 1200});
 fixture.frame();
 assert.equal(fixture.painted.length, before + 1);
 assert.equal(fixture.timers.size, 1);
 fixture.advance(50);
 fixture.frame();
 assert.equal(fixture.painted.length, before + 2);
 fixture.advance(200);
 fixture.frame();
 assert.equal(fixture.timers.size, 0, 'animation loop stops once modal entrance settles');
 fixture.runtime.destroy();
});
