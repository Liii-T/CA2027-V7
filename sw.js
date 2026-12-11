/* Only static shell assets; never cache authenticated HTTP responses. */
const CACHE='ca2027-v76-shell-20261211-photo-viewer-5';
const FILES=['./','./index.html','./config.js','./api.js','./transport.js','./model.js','./travel.js','./app.js','./v7.js','./design-system.css','./v7.css','./ui.css','./interactions.js','./manifest.json','./assets/apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ca2027-v76-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;
 const scoped=FILES.map(p=>new URL(p,self.registration.scope).href);
 // The deployment URL can change independently of the app shell version.
 if(u.href===new URL('./config.js',self.registration.scope).href){
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error('Configuration unavailable');
   const c=await caches.open(CACHE);await c.put(e.request,response.clone());return response;
  }).catch(()=>caches.open(CACHE).then(c=>c.match(e.request))));return;
 }
 if(e.request.mode==='navigate'&&u.pathname.startsWith(new URL(self.registration.scope).pathname)){e.respondWith(caches.open(CACHE).then(c=>c.match('./index.html')).then(r=>r||fetch(e.request)));return}
 if(!scoped.includes(u.href))return;
 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
