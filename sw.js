const CACHE="depot-v6-1";
const ASSETS=["./","./index.html","./style.css?v=5.3","./app.js?v=6.1","./data.js?v=5.3","./manifest.webmanifest","./v54.css?v=5.6","./v54.js?v=6.1","./auto-quotes.js?v=6.1","./auto-quotes.css?v=6.1"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)))});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;if(u.pathname.endsWith("/verified-quotes.json")){e.respondWith(fetch(e.request,{cache:"no-store"}));return}
if(e.request.mode==="navigate"||["data.js","app.js","index.html","style.css","v54.js","v54.css","auto-quotes.js","auto-quotes.css"].some(n=>u.pathname.endsWith("/"+n))){e.respondWith(fetch(e.request,{cache:"no-store"}).catch(()=>caches.match(e.request).then(r=>r|| (e.request.mode==="navigate"?caches.match("./"):Response.error()))));return}e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
