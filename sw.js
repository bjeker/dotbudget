const C='dotbudget-v18',F=['./','index.html','app.js','graph.js','mascot.js','markdown.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','fonts/source-serif-4-latin-500-normal.woff2','fonts/exo-2-latin-400-normal.woff2','fonts/inter-latin-500-normal.woff2','fonts/texgyreheros-regular.otf','fonts/inter-latin-600-normal.woff2','fonts/inter-latin-400-normal.woff2','fonts/exo-2-latin-500-normal.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('dotbudget-')&&n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
// network first, cache as offline fallback
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok||r.type==='opaque'){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return r}).catch(()=>caches.match(e.request)))});
