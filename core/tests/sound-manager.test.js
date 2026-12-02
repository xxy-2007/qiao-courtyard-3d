'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {SoundManager, AUDIO_CONFIG} = require('../utils/sound-manager');

function fixture(options) {
 options = options || {};
 let now = 1000, contextCreates = 0, vibrationCount = 0, sequence = 0;
 const timers = new Map(), nodes = [], buffers = [];
 const parameter = initial => ({value: initial, events: [], setValueAtTime(value, at) {this.events.push(['set', value, at]);}, linearRampToValueAtTime(value, at) {this.events.push(['linear', value, at]);}, exponentialRampToValueAtTime(value, at) {assert.ok(value > 0); this.events.push(['exponential', value, at]);}});
 const node = kind => {
  const n = {kind, connected: [], disconnected: false, starts: [], stops: [], gain: parameter(1), frequency: parameter(440), Q: parameter(1),
   connect(target) {this.connected.push(target);}, disconnect() {this.disconnected = true; this.connected = [];},
   start(at) {this.starts.push(at);}, stop(at) {this.stops.push(at);}};
  nodes.push(n); return n;
 };
 const context = {state: 'suspended', sampleRate: 44100, currentTime: 0, destination: {}, resumeCalls: 0, suspendCalls: 0, closeCalls: 0,
  resume() {this.resumeCalls++; this.state = 'running'; return Promise.resolve();},
  suspend() {this.suspendCalls++; this.state = 'suspended'; return Promise.resolve();},
  close() {this.closeCalls++; this.state = 'closed'; return Promise.resolve();},
  createGain: () => node('gain'), createOscillator: () => node('oscillator'), createBufferSource: () => node('bufferSource'),
  createBiquadFilter: () => node('filter'),
  createBuffer(channels, length, rate) {const data = Array.from({length: channels}, () => new Float32Array(length)); const b = {channels, length, sampleRate: rate, getChannelData: index => data[index]}; buffers.push(b); return b;},
  createConvolver: () => node('convolver')};
 if (options.noConvolver) delete context.createConvolver;
 const api = {createWebAudioContext() {contextCreates++; return context;}, vibrateShort() {vibrationCount++;}};
 const sound = new SoundManager({wx: api, enabled: options.enabled, now: () => now,
  setTimeout(callback, delay) {const id = ++sequence; timers.set(id, {callback, due: now + delay}); return id;},
  clearTimeout(id) {timers.delete(id);}});
 return {sound, context, nodes, buffers, timers, get creates() {return contextCreates;}, get vibrations() {return vibrationCount;},
  advance(ms) {now += ms; context.currentTime += ms / 1000; for (const [id, timer] of Array.from(timers)) if (timer.due <= now) {timers.delete(id); timer.callback();}},
  elapseWithoutTimers(ms) {now += ms; context.currentTime += ms / 1000;}};
}

test('audio is created only in user unlock and all five procedural cues schedule with bounded shared buffers', async () => {
 const f = fixture();
 assert.equal(f.sound.playUISound(), false); assert.equal(f.creates, 0);
 assert.equal(await f.sound.resume(), false); assert.equal(f.creates, 0);
 assert.equal(await f.sound.unlock(), true); assert.equal(f.creates, 1);
 const buffers = f.buffers.length;
 assert.equal(f.sound.playFootstep(false), true);
 f.advance(200); assert.equal(f.sound.playFootstep(true), true);
 assert.equal(f.sound.playUISound(), true);
 assert.equal(f.sound.playAbacusClick(), true);
 assert.equal(f.sound.playDialTick(), true);
 assert.equal(f.sound.playClueFound(), true);
 assert.equal(f.vibrations, 1);
 assert.equal(f.buffers.length, buffers, 'noise and reverb are reused, not allocated per footstep');
 assert.ok(f.nodes.some(n => n.kind === 'filter' && n.frequency.value === 420));
 assert.ok(f.nodes.some(n => n.kind === 'filter' && n.frequency.value === 2100));
 assert.ok(f.nodes.some(n => n.kind === 'oscillator' && n.frequency.value === 528));
 assert.ok(f.nodes.some(n => n.kind === 'oscillator' && n.frequency.value === 792));
 assert.ok(f.nodes.every(n => n.starts.every(t => t >= 0)));
 f.advance(2000); assert.equal(f.sound.getState().sourceCount, 0); assert.equal(f.timers.size, 0);
 f.sound.destroy();
});

test('rapid touches are rate-limited and source nodes never exceed twelve', async () => {
 const f = fixture(); await f.sound.unlock();
 assert.equal(f.sound.playDialTick(), true); assert.equal(f.sound.playDialTick(), false);
 for (let i = 0; i < 100; i++) {
  f.elapseWithoutTimers(30); f.sound.playDialTick();
  assert.ok(f.sound.getState().sourceCount <= AUDIO_CONFIG.maxSources);
 }
 assert.equal(f.sound.getState().sourceCount, 12);
 assert.ok(f.nodes.some(n => n.kind === 'oscillator' && n.disconnected), 'oldest voices are stolen when overloaded');
 f.sound.destroy(); assert.equal(f.timers.size, 0);
});

test('hiding and muting stop active voices, clear pending cleanup, and prevent background feedback', async () => {
 const f = fixture(); await f.sound.unlock(); f.sound.playClueFound();
 assert.ok(f.sound.getState().voiceCount > 0);
 const oldReverb = f.sound.reverb, impulse = oldReverb.buffer;
 await f.sound.suspend();
 assert.equal(oldReverb.disconnected, true);
 assert.equal(f.sound.reverb.buffer, impulse, 'clear the old reverb tail without another impulse allocation');
 assert.equal(f.sound.getState().sourceCount, 0); assert.equal(f.timers.size, 0);
 assert.equal(f.sound.playFootstep(false), false); assert.equal(f.sound.playClueFound(), false);
 assert.equal(f.vibrations, 1); assert.equal(f.context.state, 'suspended');
 await f.sound.resume(); assert.equal(f.context.state, 'running');
 f.sound.playUISound(); f.sound.setEnabled(false);
 assert.equal(f.sound.master.gain.value, 0); assert.equal(f.timers.size, 0);
 assert.equal(f.sound.playClueFound(), false); assert.equal(f.vibrations, 1);
 f.sound.setEnabled(true); f.sound.setHapticsEnabled(false);
 assert.equal(f.sound.playClueFound(), true); assert.equal(f.vibrations, 1);
 f.sound.destroy(); f.sound.destroy();
 assert.equal(f.context.closeCalls, 1); assert.equal(f.sound.getState().voiceCount, 0);
 assert.equal(await f.sound.unlock(), false); assert.equal(await f.sound.resume(), false);
});

test('no convolver and unavailable Web Audio are supported without blocking game actions', async () => {
 const f = fixture({noConvolver: true});
 assert.equal(await f.sound.unlock(), true); assert.equal(f.sound.reverb, null);
 assert.equal(f.sound.playClueFound(), true); f.sound.destroy();
 const silent = new SoundManager({wx: {createWebAudioContext() {throw Error('unsupported');}}});
 assert.equal(await silent.unlock(), false); assert.equal(silent.getState().supported, false);
 for (const name of ['playFootstep', 'playUISound', 'playAbacusClick', 'playDialTick', 'playClueFound']) assert.equal(silent[name](), false);
 silent.destroy();
});

test('browser fallback and resume rejection are handled without unhandled promises', async () => {
 const f = fixture();
 const browserSound = new SoundManager({AudioContext: function() {return f.context;}, navigator: {vibrate(ms) {assert.equal(ms, 40);}}});
 assert.equal(await browserSound.unlock(), true); assert.equal(browserSound.playClueFound(), true); browserSound.destroy();
 const bad = fixture(); bad.context.resume = () => Promise.reject(Error('gesture required'));
 assert.equal(await bad.sound.unlock(), false); assert.equal(bad.sound.getState().unlocked, false);
 assert.equal(bad.sound.playUISound(), false); bad.sound.destroy();
});

test('a late unlock promise cannot reactivate an already hidden or destroyed instance', async () => {
 const f = fixture(); let resolveResume;
 f.context.resume = () => new Promise(resolve => {resolveResume = resolve;});
 const promise = f.sound.unlock();
 await f.sound.suspend(); resolveResume();
 assert.equal(await promise, false); assert.equal(f.sound.getState().hidden, true);
 assert.equal(f.sound.playUISound(), false); f.sound.destroy();
});

test('case wind follows first touch, mute and visibility; field cues release their voices',async()=>{
 const f=fixture(),m=f.sound;m.setEnvironment('NIGHT');assert.equal(f.creates,0);
 await m.unlock();assert.ok(m.wind.src.loop);const initial=m.wind.src;
 m.setEnvironment('DAY');assert.equal(m.wind.src,initial);
 for(const cue of ['birds','watchKnock','doorCreak','lampClick','scatter','heartbeat','gavel'])assert.equal(m[cue](),true,cue);
 await m.suspend();assert.equal(m.wind,null);assert.equal(m.sources,0);assert.ok(initial.stops.length);
 await m.resume();assert.ok(m.wind);m.setEnabled(false);assert.equal(m.wind,null);assert.equal(m.gavel(),false);
 m.setEnabled(true);assert.ok(m.wind);m.destroy();assert.equal(m.wind,null);
});
