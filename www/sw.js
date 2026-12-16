// Offline cache so Rep Coach opens like an app after the first visit (the pose model is ~6 MB).
const V='rc-v8';
const FILES=['./','index.html','counter.js','learn.js','exercises.js','expicker.js','camera.js','weights.js','setcount.js','gesture.js','plans.js','voice.js','voice/manifest.json','manifest.json','icon.svg','icon-512.png','apple-touch-icon.png','mp/vision_bundle.mjs','mp/wasm/vision_wasm_internal.js','mp/wasm/vision_wasm_internal.wasm','mp/pose_landmarker_lite.task','mp/gesture_recognizer.task'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// app files: network first (so updates arrive), falling back to cache; big model files: cache first
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const big=u.pathname.includes('/mp/')||u.pathname.endsWith('.mp3');
  e.respondWith(big
    ? caches.match(e.request).then(r=>r||fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}))
    : fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
