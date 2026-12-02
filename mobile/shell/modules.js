'use strict';
(function(){
 const definitions={/*MODULES*/},cache=Object.create(null);
 window.qiaoRequire=function load(id){
  if(cache[id])return cache[id].exports;
  if(!definitions[id])throw Error('Missing module '+id);
  const mod=cache[id]={exports:{}};
  function local(name){
   const segments=id.split('/');segments.pop();
   for(const part of name.split('/')){if(part==='..')segments.pop();else if(part!=='.')segments.push(part);}
   const result=segments.join('/');return load(result.endsWith('.js')?result:result+'.js');
  }
  definitions[id](mod,mod.exports,local);return mod.exports;
 };
})();
