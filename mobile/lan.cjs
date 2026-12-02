'use strict';
const http=require('node:http'),os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const port=18796,root=path.join(__dirname,'web'),allowed=new Map();
function inventory(dir){
 for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
  const dest=path.join(dir,ent.name);if(ent.isDirectory())inventory(dest);
  else if(ent.isFile())allowed.set('/'+path.relative(root,dest).split(path.sep).join('/'),dest);
 }
}
inventory(root);
allowed.set('/',path.join(root,'index.html'));
allowed.set('/install.apk',path.join(__dirname,'QiaoJiangxin.apk'));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.json':'application/json; charset=utf-8','.bin':'application/octet-stream','.wasm':'application/wasm','.webmanifest':'application/manifest+json','.apk':'application/vnd.android.package-archive'};
const server=http.createServer((req,res)=>{
 const f=allowed.get(new URL(req.url,'http://localhost').pathname);
 if(!['GET','HEAD'].includes(req.method)||!f||!fs.existsSync(f)){res.writeHead(404);res.end();return;}
 const headers={'Content-Type':mime[path.extname(f)],'Content-Length':fs.statSync(f).size,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'};
 if(f.endsWith('.apk'))headers['Content-Disposition']='attachment; filename="QiaoJiangxin.apk"';
 res.writeHead(200,headers);if(req.method==='HEAD')res.end();else fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res);
});
const interfaces=Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));
const address=process.argv[2]||interfaces[0]?.address||'127.0.0.1';
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'入口已在运行，请使用当前无线网地址。':e.message);process.exitCode=1;});
server.listen(port,address,()=>{console.log('iPhone Safari: http://'+address+':'+port+'/');console.log('Android APK: http://'+address+':'+port+'/install.apk');});

