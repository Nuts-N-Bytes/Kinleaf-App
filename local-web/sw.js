const cacheName='kinleaf-af058bfcbb163ccc'
const shell=['./','./index.html','./style.css','./app.js','./model.js','./illustration.svg']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kinleaf-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url)
  if(e.request.method!=='GET'||url.origin!==location.origin||url.pathname.startsWith('/api/'))return
  if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('./index.html')));return}
  if(shell.some(path=>new URL(path,self.registration.scope).href===url.href))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
})
