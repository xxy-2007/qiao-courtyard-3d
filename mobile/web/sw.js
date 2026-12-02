const prefix='qiaoyuan-mobile-'+new URL(self.registration.scope).pathname+'-',cacheName=prefix+'8028b36df0f3ed78',files=["game-bundle.js","qiao_scene_a/assets/scene-a.br.js","qiao_scene_b/assets/scene-b.br.js","qiao_scene_c/assets/scene-c.br.js","index.html","mobile.js","style.css","app.webmanifest","icon-192.png","icon-512.png","apple-touch-icon.png","three-vendor.js","three-adapter.js","models/manifest.json","pages/launch/portraits/female.jpg","pages/launch/portraits/male.jpg","pages/qiaoarchitecture/assets/surface.jpg"];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(event.request.mode==='navigate'?'./index.html':event.request))||fetch(event.request)));
});
