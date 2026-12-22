const C='playlists-v15';
const FILES=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-512-maskable.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||r.headers.has('range')||r.destination==='audio'||r.destination==='video'||r.destination==='track')return;
 e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{
  if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}
  return res}).catch(()=>caches.match('index.html'))));
});
