'use strict';
// Optional desktop bindings. Every action also has a phone UI control.
function attachArchitectureInput(canvas,callbacks,runtime,host){
 const held=new Set(),off=[],c=callbacks||{};let disposed=false;
 const key=e=>String(e.key||e.code||'').replace(/^Key/,'').replace(/^Digit/,'').toLowerCase();
 const editing=e=>e.target&&(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable);
 const reset=()=>{held.clear();if(c.move)c.move(0,0);};
 const move=()=>{const x=(held.has('d')?1:0)-(held.has('a')?1:0),y=(held.has('w')?1:0)-(held.has('s')?1:0),d=Math.max(1,Math.hypot(x,y));if(c.move)c.move(x/d,y/d);};
 const down=e=>{if(disposed||editing(e)||e.ctrlKey||e.metaKey||e.altKey)return;const k=key(e);if(['f2','`','backquote'].includes(k)){if(e.preventDefault)e.preventDefault();if(!e.repeat)c.debug();return;}if(k==='escape'){if(!e.repeat)c.close();return;}if(c.enabled&&!c.enabled())return;if(!['1','2','3','tab','w','a','s','d','q','e','escape'].includes(k))return;if(e.preventDefault)e.preventDefault();if(e.repeat)return;if(['1','2','3'].includes(k))c.mode(['ground','roof','overview'][Number(k)-1]);else if(k==='tab')c.scan();else if(k==='q')c.rotate(-.5);else if(k==='e')c.inspect();else if(k==='escape')c.close();else{held.add(k);move();}};
 const up=e=>{if(held.delete(key(e)))move();};
 const bind=(target,name,fn,opts)=>{if(target&&target.addEventListener){target.addEventListener(name,fn,opts);off.push(()=>target.removeEventListener(name,fn,opts));}};
 if(runtime&&runtime.onKeyDown&&runtime.onKeyUp){runtime.onKeyDown(down);runtime.onKeyUp(up);off.push(()=>{if(runtime.offKeyDown)runtime.offKeyDown(down);if(runtime.offKeyUp)runtime.offKeyUp(up);});}else{bind(host,'keydown',down);bind(host,'keyup',up);}
 bind(host,'blur',reset);bind(canvas,'wheel',e=>{if(c.enabled&&!c.enabled()||e.ctrlKey||e.metaKey)return;if(e.preventDefault)e.preventDefault();c.zoom(Math.exp(Math.max(-140,Math.min(140,e.deltaY))*.002));},{passive:false});
 return {reset,keyDown:down,keyUp:up,dispose(){if(disposed)return;reset();off.forEach(fn=>fn());disposed=true;}};
}
module.exports={attachArchitectureInput};

