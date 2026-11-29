const C="sascoffe-v16";
const BASE=new URL("./",self.location.href).pathname;
const FILES=["./","./storefront.js","./matches.js","./products.json","./icon-192.png","./icon-512.png","./icon-maskable-192.png","./icon-maskable-512.png","./apple-touch-icon.png","./logo-3d.jpg","./share.png","./banner.jpg"];
const CACHEABLE=new Set(FILES.map(file=>new URL(file,self.location.href).pathname));
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return;
  if(!CACHEABLE.has(url.pathname)&&!url.pathname.startsWith(BASE+"manus-storage/"))return;
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const copy=r.clone();caches.open(C).then(c=>c.put(e.request,copy));}
    return r;
  }).catch(()=>caches.match(e.request)));
});

