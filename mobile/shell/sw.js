const prefix='qiaoyuan-mobile-'+new URL(self.registration.scope).pathname+'-',cacheName=prefix+'__VERSION__',files=/*ASSETS*/;
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(event.request.mode==='navigate'?'./index.html':event.request))||fetch(event.request)));
});
