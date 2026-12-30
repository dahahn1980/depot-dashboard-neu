const CACHE="depot-dashboard-neu-pwa-v3";
const ASSETS=["./","./index.html","./style.css?v=5.3","./app.js?v=6.1-fix1","./data.js?v=6.1-fix1","./manifest.webmanifest","./v54.css?v=5.6","./v54.js?v=6.1-fix1","./auto-quotes.js?v=6.2","./compact.js?v=6.2","./compact.css?v=6.2","./auto-quotes.css?v=6.1","./icons/depot-180.png","./icons/depot-192.png","./icons/depot-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith("depot-dashboard-neu-pwa-")||k==="depot-v6-1-fix1")).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function networkFirst(request,navigate=false){
 const cache=await caches.open(CACHE);
 try{const response=await fetch(request,{cache:"no-store"});if(response.ok)try{await cache.put(request,response.clone())}catch{}return response}
 catch{ return (await cache.match(request))||(navigate?await cache.match("./"):null)||Response.error() }
}
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 // Financial data is always requested from the server; offline handling stays with the dashboard.
 if(u.pathname.endsWith("/verified-quotes.json")){e.respondWith(fetch(e.request,{cache:"no-store"}));return}
 if(e.request.mode==="navigate"||["data.js","app.js","index.html","style.css","v54.js","v54.css","auto-quotes.js","auto-quotes.css","compact.js","compact.css","manifest.webmanifest"].some(n=>u.pathname.endsWith("/"+n))){
  e.respondWith(networkFirst(e.request,e.request.mode==="navigate"));return;
 }
 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});

