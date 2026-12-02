'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const defaultCore=fs.existsSync(path.join(__dirname,'../core'))?path.join(__dirname,'../core'):path.join(__dirname,'../乔家大院_匠心遗恨_微信小游戏');
const source=path.resolve(process.argv[2]||defaultCore);
const out=path.join(__dirname,'web'), modules=new Map(),assets=[];
function emit(file,bytes){
 const dest=path.join(out,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes);assets.push(file);
}
function collect(id){
 if(modules.has(id))return;
 const js=fs.readFileSync(path.join(source,id),'utf8');
 modules.set(id,js);
 for(const match of js.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)){
  const dep=path.posix.join(path.posix.dirname(id),match[1]);
  collect(dep.endsWith('.js')?dep:dep+'.js');
 }
}
for(const id of ['runtime/bootstrap.js','pages/qiaoarchitecture/qiaoarchitecture.js','utils/vendor/pako-inflate.min.js'])collect(id);
const defs=[...modules].map(([id,code])=>JSON.stringify(id)+':function(module,exports,require){\n'+code+'\n}').join(',\n');
const loader=fs.readFileSync(path.join(__dirname,'shell/modules.js'),'utf8');
emit('game-bundle.js',loader.replace('/*MODULES*/',()=>defs));
const manifest=require(path.join(source,'pages/qiaoarchitecture/architecture-scene-manifest'));
for(const part of manifest.parts){
 const file=fs.readFileSync(path.join(source,part.filePath));
 if(crypto.createHash('sha256').update(file).digest('hex')!==part.sha256)throw Error('Scene hash mismatch '+part.packageName);
 const raw=zlib.brotliDecompressSync(file);
 if(raw.length!==part.byteLength)throw Error('Scene length mismatch');
 const encoded=zlib.deflateSync(raw,{level:9}).toString('base64');
 emit(part.filePath+'.js','window.receiveScenePart('+JSON.stringify(part.filePath)+','+part.byteLength+',"'+encoded+'");');
}
for(const file of ['index.html','mobile.js','style.css','app.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','three-vendor.js','three-adapter.js'])emit(file,fs.readFileSync(path.join(__dirname,'shell',file)));
const modelsDir=path.join(__dirname,'models');
if(fs.existsSync(modelsDir)){
 const copyTree=(dir,rel)=>{for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const nextRel=path.posix.join(rel,ent.name),full=path.join(dir,ent.name);if(ent.isDirectory())copyTree(full,nextRel);else if(ent.isFile())emit(nextRel,fs.readFileSync(full));}};
 copyTree(modelsDir,'models');
}
for(const file of ['pages/launch/portraits/female.jpg','pages/launch/portraits/male.jpg','pages/qiaoarchitecture/assets/surface.jpg'])emit(file,fs.readFileSync(path.join(source,file)));
const hash=crypto.createHash('sha256');for(const file of assets)hash.update(fs.readFileSync(path.join(out,file)));
emit('sw.js',fs.readFileSync(path.join(__dirname,'shell/sw.js'),'utf8').replace('__VERSION__',hash.digest('hex').slice(0,16)).replace('/*ASSETS*/',JSON.stringify(assets)));
console.log(modules.size+' game modules, '+assets.length+' offline files');

