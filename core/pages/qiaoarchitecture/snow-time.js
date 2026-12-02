'use strict';
const config=require('../../utils/qiao-visual-config');
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const DAY={...config.presets.day,tint:[1,.96,.88]};
const NIGHT={...config.presets.night,moonSun:[.416*.35,.522*.35,.714*.35]};
const DAWN={...DAY,...config.sky.dawn,tint:[1,.95,.91]};
const profiles={DAY,NIGHT,DAWN};
function lighting(phase){
 const preset=profiles[phase],sun=phase==='NIGHT'?NIGHT.moonSun:[1.3,1.3*210/255,1.3*157/255];
 return {...preset,moonSun:NIGHT.moonSun,sun,night:phase==='NIGHT'?1:0,dawn:phase==='DAWN'?1:0,
  direction:phase==='NIGHT'?config.sky.moon.direction:config.sky.sun.direction};
}
class TimeSystem{
 constructor(phase){this.phase=profiles[phase]?phase:'DAY';this.value=lighting(this.phase);this.elapsed=1.2;}
 set(phase){if(!profiles[phase]||phase===this.phase)return;this.from=this.value;this.phase=phase;this.to=lighting(phase);this.elapsed=0;}
 tick(dt){
  if(this.elapsed>=1.2)return this.value;
  this.elapsed=Math.min(1.2,this.elapsed+dt);const u=this.elapsed/1.2,t=u*u*(3-2*u),a=this.from,b=this.to;
  const out={...b};for(const k of ['skyLow','skyHigh','tint','sun','direction'])out[k]=rgb(a[k],b[k],t);
  for(const k of ['night','dawn','exposure','windowEmission'])out[k]=mix(a[k],b[k],t);
  out.sceneFog={color:rgb(a.sceneFog.color,b.sceneFog.color,t)};
  for(const k of ['near','far','maxMix'])out.sceneFog[k]=mix(a.sceneFog[k],b.sceneFog[k],t);
  this.value=out;return out;
 }
}
module.exports={TimeSystem};
