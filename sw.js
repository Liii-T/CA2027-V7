/* Only static shell assets; never cache authenticated HTTP responses. */
const RELEASE='20261212-smart-sync-17';
const CACHE_PREFIX='ca2027-v76-shell-';
const CACHE=CACHE_PREFIX+RELEASE;
const FILES=['./','./index.html','./config.js','./api.js','./session-owner.js','./transport.js','./model.js','./travel.js','./app.js','./v7.js','./release.js','./design-system.css','./v7.css','./ui.css','./interactions.js','./manifest.json','./assets/apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png'];
const SCOPE=new URL(self.registration.scope);
const ASSETS=new Map(FILES.map(path=>{const url=new URL(path,SCOPE);return [url.pathname,url]}));
const CONFIG=new URL('./config.js',SCOPE).href;
const versioned=url=>{const next=new URL(url);if(/\.(?:js|css)$/.test(next.pathname)&&next.href!==CONFIG)next.searchParams.set('v',RELEASE);return next.href};
const inScope=url=>{const parsed=new URL(url);return parsed.origin===SCOPE.origin&&parsed.pathname.startsWith(SCOPE.pathname)};
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // A new cache name alone does not invalidate the browser's HTTP cache.
 await cache.addAll(FILES.map(path=>new Request(versioned(new URL(path,SCOPE)),{cache:'reload'})));
 // Unversioned aliases let the existing client upgrade once without deleting
 // its login or offline operation queue. Future pages use the versioned keys.
 await Promise.all(FILES.map(async path=>{
  const url=new URL(path,SCOPE).href,key=versioned(url);
  if(key!==url)await cache.put(url,(await cache.match(key)).clone());
 }));
 // Legacy clients have no update UI. Activate the downloaded shell, but never
 // navigate/reload a page here: the page owns when it is safe to update its UI.
 await self.skipWaiting();
})()));
// Existing pages identify their running bundle on load, controller change and focus.
// An unreported tab (including a legacy client) postpones cleanup until a later check.
const clientVersions=new Map();
async function pruneShells(){
 const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>inScope(c.url));
 const ids=new Set(windows.map(c=>c.id));
 for(const id of clientVersions.keys())if(!ids.has(id))clientVersions.delete(id);
 if(windows.some(c=>!clientVersions.has(c.id)))return;
 const keys=await caches.keys(),index=keys.indexOf(CACHE);
 if(index<0)return;
 const keep=new Set([CACHE,...windows.map(c=>CACHE_PREFIX+clientVersions.get(c.id))]);
 // Never touch another scope or a newer worker's in-progress installation.
 for(const key of keys.slice(0,index)){
  if(!key.startsWith(CACHE_PREFIX)||keep.has(key))continue;
  const cache=await caches.open(key);
  if(await cache.match(new URL('./index.html',SCOPE).href))await caches.delete(key);
 }
}
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await pruneShells().catch(()=>{});
 await self.clients.claim();
 for(const client of await self.clients.matchAll({type:'window'})){
  if(inScope(client.url))client.postMessage({type:'APP_RELEASE',release:RELEASE});
 }
})()));
self.addEventListener('message',e=>{
 if(e.data?.type!=='GET_RELEASE')return;
 if(e.source?.id&&e.source.url&&inScope(e.source.url)&&/^[a-zA-Z0-9_-]{1,100}$/.test(e.data.clientRelease||'')){
  clientVersions.set(e.source.id,e.data.clientRelease);
  e.waitUntil(pruneShells().catch(()=>{}));
 }
 const target=e.ports?.[0]||e.source;
 target?.postMessage({type:'APP_RELEASE',release:RELEASE});
});
async function previousAsset(request){
 for(const key of (await caches.keys()).filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).reverse()){
  const response=await (await caches.open(key)).match(request);
  if(response)return response;
 }
 return fetch(request);
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;
 // The deployment URL can change independently of the app shell version.
 if(u.pathname===new URL(CONFIG).pathname){
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error('Configuration unavailable');
   const c=await caches.open(CACHE);await c.put(CONFIG,response.clone());return response;
  }).catch(()=>caches.open(CACHE).then(c=>c.match(CONFIG))));return;
 }
 if(e.request.mode==='navigate'&&inScope(u.href)&&[SCOPE.pathname,new URL('./index.html',SCOPE).pathname].includes(u.pathname)){e.respondWith(caches.open(CACHE).then(c=>c.match(new URL('./index.html',SCOPE).href)).then(r=>r||fetch(e.request)));return}
 const asset=ASSETS.get(u.pathname);if(!asset)return;
 const release=u.searchParams.get('v');
 // Never answer a previous page's explicit version with the current bundle.
 if(release&&release!==RELEASE){e.respondWith(previousAsset(e.request));return}
 const key=release?versioned(asset):asset.href;
 e.respondWith(caches.open(CACHE).then(c=>c.match(key)).then(r=>r||fetch(e.request)));
});
