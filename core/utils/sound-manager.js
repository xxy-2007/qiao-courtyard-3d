'use strict';

// All sounds are synthesized locally. This class owns its AudioContext; callers
// unlock it from the first user gesture and suspend it with the page lifecycle.
const AUDIO_CONFIG = Object.freeze({
 maxSources: 12,
 masterVolume: .48,
 noiseSeconds: .24,
 reverbSeconds: 1.5,
 wetMix: .13,
 intervalsMs: Object.freeze({footstep: 180, ui: 65, abacus: 22, dial: 28, clue: 450})
});
const safeCall = (object, method, ...args) => {
 try { return object && typeof object[method] === 'function' ? object[method](...args) : undefined; } catch (_) { return undefined; }
};
const resolved = value => Promise.resolve(value);

class SoundManager {
 constructor(options) {
  options = options || {};
  this.api = options.wx || null;
  this.enabled = options.enabled !== false;
  this.hapticsEnabled = options.hapticsEnabled !== false;
  this.context = null;
  this.master = null;
  this.noise = null;
  this.reverb = null;
  this.wetSend = null;
  this.unlocked = false;
  this.hidden = false;
  this.destroyed = false;
  this.supported = null;
  this.reason = '';
  this.voices = [];
  this.sources = 0;
  this.lastPlayed = Object.create(null);
  this._clock = typeof options.now === 'function' ? options.now : Date.now;
  this._setTimeout = options.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  this._clearTimeout = options.clearTimeout || (id => clearTimeout(id));
  this._AudioContext = options.AudioContext || null;
  this._navigator = options.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  this._generation = 0;
  this._unlocking = null;
 }
 playCourtEcho() {
  return this._play('dial',3,.8,false,voice=>{
   this._tone(voice,710,.10,.14);
   this._tone(voice,710,.09,.07,.23);
   this._tone(voice,260,.14,.024,.62);
  });
 }
 playMaterialTap(material) {
  const sample=[[190,.11],[830,.16],[115,.32]][material];
  return !!sample && this._play('ui',2,sample[1]+.04,false,voice=>{
   this._tone(voice,sample[0],sample[1],.16);
   this._tone(voice,sample[0]*1.54,sample[1]*.7,.065,.012);
  });
 }

 _createContext() {
  if (this.context || this.destroyed || this.supported === false) return !!this.context;
  try {
   if (this.api && typeof this.api.createWebAudioContext === 'function') this.context = this.api.createWebAudioContext();
   else {
    const Constructor = this._AudioContext || (typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
    if (Constructor) this.context = new Constructor();
   }
   const c = this.context;
   if (!c || !c.createGain || !c.createBuffer || !c.createBufferSource || !c.createOscillator) throw Error('WEB_AUDIO_UNAVAILABLE');
   this.master = c.createGain();
   this.master.gain.value = this.enabled && !this.hidden ? AUDIO_CONFIG.masterVolume : 0;
   this.master.connect(c.destination);
   const sampleRate = Math.min(48000, Math.max(8000, c.sampleRate || 44100));
   this.noise = c.createBuffer(1, Math.ceil(sampleRate * AUDIO_CONFIG.noiseSeconds), sampleRate);
   const samples = this.noise.getChannelData(0);
   for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
   // Convolver support is optional on mini-program WebAudio implementations.
   // One short, low-rate impulse is shared by all musical success cues.
   if (typeof c.createConvolver === 'function') {
    try {
     const impulseRate = c.sampleRate || sampleRate;
     const length = Math.ceil(AUDIO_CONFIG.reverbSeconds * impulseRate);
     const impulse = c.createBuffer(1, length, impulseRate);
     const data = impulse.getChannelData(0);
     for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.4);
     this.reverb = c.createConvolver();
     this.reverb.buffer = impulse;
     this.wetSend = c.createGain();
     this.wetSend.gain.value = AUDIO_CONFIG.wetMix;
     this.wetSend.connect(this.reverb);
     this.reverb.connect(this.master);
    } catch (_) {
     safeCall(this.wetSend, 'disconnect'); safeCall(this.reverb, 'disconnect');
     this.wetSend = null; this.reverb = null;
    }
   }
   this.supported = true;
   return true;
  } catch (_) {
   safeCall(this.master, 'disconnect');
   const closing = safeCall(this.context, 'close');
   if (closing && closing.catch) closing.catch(() => {});
   this.context = null; this.master = null; this.noise = null;
   this.supported = false;
   this.reason = '本机不支持程序化音效';
   return false;
  }
 }

 unlock() {
  if (this.destroyed || this.hidden) return resolved(false);
  if (this._unlocking) return this._unlocking;
  if (!this._createContext()) return resolved(false);
  const c = this.context;
  const generation = this._generation;
  // Resume is invoked synchronously in the touch handler, before awaiting it.
  let result;
  try { result = typeof c.resume === 'function' ? c.resume() : undefined; }
  catch (_) { this.reason = '请再次轻触屏幕以开启声音'; return resolved(false); }
  this.unlocked = true;
  this._unlocking = resolved(result).then(() => {
   if (this.destroyed || generation !== this._generation || this.hidden) return false;
   if (c.state === 'suspended' || c.state === 'closed') { this.unlocked = false; return false; }
   this.reason = '';this._wind(); return true;
  }, () => {
   if (!this.destroyed && generation === this._generation) { this.unlocked = false; this.reason = '请再次轻触屏幕以开启声音'; }
   return false;
  }).then(ok => { this._unlocking = null; return ok; });
  return this._unlocking;
 }

 _allowed(type) {
  if (this.destroyed || this.hidden || !this.enabled || !this.unlocked || !this.context || this.context.state === 'closed') return false;
  const now = this._clock();
  if (this.lastPlayed[type] !== undefined && now - this.lastPlayed[type] < AUDIO_CONFIG.intervalsMs[type]) return false;
  this.lastPlayed[type] = now;
  return true;
 }

 _voice(sourceCount, seconds, reverberate) {
  if (sourceCount > AUDIO_CONFIG.maxSources) return null;
  while (this.sources + sourceCount > AUDIO_CONFIG.maxSources && this.voices.length) this._endVoice(this.voices[0]);
  const voice = {live: true, sources: [], nodes: [], reserved: sourceCount, timer: null};
  this.voices.push(voice);
  this.sources += sourceCount;
  try {
   voice.output = this.context.createGain();
   voice.output.gain.value = 1;
   voice.output.connect(this.master);
   if (reverberate && this.wetSend) voice.output.connect(this.wetSend);
   voice.nodes.push(voice.output);
   voice.timer = this._setTimeout(() => this._endVoice(voice), Math.ceil((seconds + .1) * 1000));
   // A timer must not keep Node-based verification or tools alive by itself.
   if (voice.timer && typeof voice.timer.unref === 'function') voice.timer.unref();
   return voice;
  } catch (_) { this._endVoice(voice); return null; }
 }

 _endVoice(voice) {
  if (!voice || !voice.live) return;
  voice.live = false;
  if (voice.timer !== null) this._clearTimeout(voice.timer);
  for (const source of voice.sources) { source.onended = null; safeCall(source, 'stop'); }
  for (const node of voice.nodes) safeCall(node, 'disconnect');
  this.sources = Math.max(0, this.sources - voice.reserved);
  const index = this.voices.indexOf(voice);
  if (index !== -1) this.voices.splice(index, 1);
  voice.sources.length = 0; voice.nodes.length = 0;
 }

 _envelope(node, start, duration, level) {
  const gain = node.gain;
  gain.setValueAtTime(.0001, start);
  gain.linearRampToValueAtTime(level, start + Math.min(.004, duration / 4));
  gain.exponentialRampToValueAtTime(.0001, start + duration);
 }

 _tone(voice, frequency, duration, level, delay, type) {
  const c = this.context, start = c.currentTime + (delay || 0);
  const source = c.createOscillator(), amp = c.createGain();
  voice.sources.push(source); voice.nodes.push(source, amp);
  source.type = type || 'sine'; source.frequency.value = frequency;
  this._envelope(amp, start, duration, level);
  source.connect(amp); amp.connect(voice.output);
  source.start(start); source.stop(start + duration + .015);
 }

 _noiseBurst(voice, roof) {
  const c = this.context, start = c.currentTime, duration = roof ? .105 : .12;
  const source = c.createBufferSource(), amp = c.createGain();
  source.buffer = this.noise;
  voice.sources.push(source); voice.nodes.push(source, amp);
  let last = source;
  if (typeof c.createBiquadFilter === 'function') {
   const filter = c.createBiquadFilter();
   filter.type = roof ? 'bandpass' : 'lowpass';
   filter.frequency.value = roof ? 2100 : 420;
   filter.Q.value = roof ? .55 : .7;
   voice.nodes.push(filter); source.connect(filter); last = filter;
  }
  last.connect(amp); amp.connect(voice.output);
  this._envelope(amp, start, duration, roof ? .19 : .26);
  source.start(start); source.stop(start + duration + .01);
 }

 _play(type, count, seconds, reverb, build) {
  if (!this._allowed(type)) return false;
  const voice = this._voice(count, seconds, reverb);
  if (!voice) return false;
  try { build(voice); return true; }
  catch (_) { this._endVoice(voice); return false; }
 }

 playFootstep(isRoof) {
  return this._play('footstep', 2, .16, false, voice => {
   this._noiseBurst(voice, !!isRoof);
   this._tone(voice, isRoof ? 710 : 86, isRoof ? .047 : .075, isRoof ? .035 : .085);
  });
 }
 playUISound() {
  return this._play('ui', 1, .13, false, voice => this._tone(voice, 620, .12, .16));
 }
 playAbacusClick() {
  return this._play('abacus', 2, .095, false, voice => {
   this._tone(voice, 1420, .043, .12);
   this._tone(voice, 1730, .037, .08, .025);
  });
 }
 playDialTick() {
  return this._play('dial', 2, .075, false, voice => {
   this._tone(voice, 1680, .043, .085);
   this._tone(voice, 2490, .062, .035, .002);
  });
 }
 playClueFound() {
  // Haptics belong only to an intentional successful discovery, never hover,
  // restoring a save, or merely opening a panel. Mute also silences feedback.
  if (this.destroyed || this.hidden || !this.enabled) return false;
  const now = this._clock(), last = this.lastPlayed.clue;
  if (last !== undefined && now - last < AUDIO_CONFIG.intervalsMs.clue) return false;
  const played = this._play('clue', 3, 1.55, true, voice => {
   this._tone(voice, 528, 1.5, .18);
   this._tone(voice, 792, 1.35, .10, .012);
   this._tone(voice, 1584, .72, .028, .018);
  });
  if (!played) this.lastPlayed.clue = now;
  if (this.hapticsEnabled) {
   if (this.api && typeof this.api.vibrateShort === 'function') safeCall(this.api, 'vibrateShort', {type: 'light', fail() {}});
   else safeCall(this._navigator, 'vibrate', 40);
  }
  return played;
 }

 setEnvironment(phase){this.environment=phase;this._wind();}
 _wind(){
  if(!this.environment||this.destroyed||this.hidden||!this.enabled||!this.unlocked||!this.context)return;
  const c=this.context;if(!c.createBiquadFilter)return;
  try{
   if(!this.wind){
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),amp=c.createGain();
    src.buffer=this.noise;src.loop=true;filter.type='lowpass';amp.gain.value=.0001;
    src.connect(filter);filter.connect(amp);amp.connect(this.master);this.wind={src,filter,amp};src.start();
   }
   const night=this.environment==='NIGHT';
   for(const [param,value] of [[this.wind.amp.gain,night?.066:.027],[this.wind.filter.frequency,night?240:690]]){
    if(param.setTargetAtTime)param.setTargetAtTime(value,c.currentTime,.38);else param.value=value;
   }
  }catch(_){this._stopWind();}
 }
 _stopWind(){if(!this.wind)return;safeCall(this.wind.src,'stop');for(const n of Object.values(this.wind))safeCall(n,'disconnect');this.wind=null;}
 birds(){return this._play('birds',2,.52,false,v=>{this._tone(v,2240,.07,.016);this._tone(v,2860,.10,.013,.25);});}
 watchKnock(){
  // Hollow bamboo has a pitched body and a short, brighter strike.
  return this._play('watch',6,.82,true,voice=>{
   for(const delay of [0,.42,.57]){
    this._tone(voice,740,.095,.14,delay,'triangle');
    this._tone(voice,1870,.033,.046,delay);
   }
  });
 }
 doorCreak(){return this._play('door',3,.50,false,v=>{for(const [i,hz] of [96,145,118].entries())this._tone(v,hz,.22,.075,i*.10,'sawtooth');});}
 lampClick(){return this._play('lamp',2,.20,false,v=>{this._tone(v,810,.06,.06);this._tone(v,1390,.13,.04,.014);});}
 scatter(){return this._play('scatter',2,.22,false,v=>{this._noiseBurst(v,true);this._tone(v,270,.10,.018,.035);});}
 heartbeat(){
  return this._play('heart',4,1.9,false,v=>{
   if(this.context.createBiquadFilter){
    const filter=this.context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=145;
    v.output.disconnect();v.output.connect(filter);filter.connect(this.master);v.nodes.push(filter);
   }
   for(const delay of [0,.19,.91,1.12])this._tone(v,delay===0?60:48,.14,.16,delay,'triangle');
  });
 }
 gavel(){
  const ok=this._play('gavel',3,.42,true,v=>{this._noiseBurst(v,false);this._tone(v,88,.24,.42);this._tone(v,340,.115,.24,.005,'triangle');});
  if(this.hapticsEnabled&&this.enabled&&!this.hidden&&!this.destroyed){if(this.api&&this.api.vibrateShort)safeCall(this.api,'vibrateShort',{type:'light'});else safeCall(this._navigator,'vibrate',40);}
  return ok;
 }
 _stopAll() {
  this._stopWind();
  for (const voice of this.voices.slice()) this._endVoice(voice);
  this.lastPlayed = Object.create(null);
  // Suspended contexts freeze the convolver's history. Replace just the node
  // (reuse its impulse buffer) so an old success chime cannot resume on show.
  if (this.reverb && this.wetSend && this.context && !this.destroyed) {
   const impulse = this.reverb.buffer;
   safeCall(this.wetSend, 'disconnect'); safeCall(this.reverb, 'disconnect');
   this.reverb = null;
   try {
    this.reverb = this.context.createConvolver(); this.reverb.buffer = impulse;
    this.wetSend.connect(this.reverb); this.reverb.connect(this.master);
   } catch (_) { safeCall(this.reverb, 'disconnect'); this.reverb = null; this.wetSend = null; }
  }
 }
 setEnabled(enabled) {
  this.enabled = !!enabled;
  if (!this.enabled) this._stopAll();
  if (this.master) this.master.gain.value = this.enabled && !this.hidden ? AUDIO_CONFIG.masterVolume : 0;
  if(this.enabled)this._wind();
  return this.enabled;
 }
 setHapticsEnabled(enabled) { this.hapticsEnabled = !!enabled; return this.hapticsEnabled; }
 suspend() {
  if (this.destroyed) return resolved(false);
  this.hidden = true; this._generation++; this._stopAll();
  if (this.master) this.master.gain.value = 0;
  const result = safeCall(this.context, 'suspend');
  return resolved(result).then(() => true, () => false);
 }
 resume() {
  if (this.destroyed) return resolved(false);
  this.hidden = false;
  if (this.master) this.master.gain.value = this.enabled ? AUDIO_CONFIG.masterVolume : 0;
  if (!this.unlocked || !this.context) return resolved(false);
  return resolved(safeCall(this.context, 'resume')).then(()=>{this._wind();return !this.destroyed&&!this.hidden;},()=>false);
 }
 getState() {
  return {enabled: this.enabled, hapticsEnabled: this.hapticsEnabled, unlocked: this.unlocked,
   supported: this.supported, hidden: this.hidden, destroyed: this.destroyed,
   voiceCount: this.voices.length, sourceCount: this.sources, maxSources: AUDIO_CONFIG.maxSources,
   state: this.context && this.context.state || (this.supported === false ? 'unavailable' : 'locked'), reason: this.reason};
 }
 destroy() {
  if (this.destroyed) return;
  this.destroyed = true; this.hidden = true; this._generation++; this._stopAll();
  if (this.master) this.master.gain.value = 0;
  safeCall(this.wetSend, 'disconnect'); safeCall(this.reverb, 'disconnect'); safeCall(this.master, 'disconnect');
  const result = safeCall(this.context, 'close');
  if (result && result.catch) result.catch(() => {});
  this.context = null; this.master = null; this.noise = null; this.reverb = null; this.wetSend = null;
  this.unlocked = false; this._unlocking = null;
 }
}

module.exports = {SoundManager, AUDIO_CONFIG};
