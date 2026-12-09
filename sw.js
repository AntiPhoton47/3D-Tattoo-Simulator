const VERSION='1.6.265';
const CACHE='ink-atlas-v'+VERSION;
const SHELL=[
  './','./index.html',`./body-detail.js?v=${VERSION}`,`./v6.css?v=${VERSION}`,`./v7.css?v=${VERSION}`,
  `./v6.js?v=${VERSION}`,`./v7.js?v=${VERSION}`,`./appearance-catalog.js?v=${VERSION}`,
  './base-vertex-map.js?v=1.6.158','./anatomy-targets.js?v=1.6.158','./pose-presets.js?v=1.6.158',
  './assets/male-base-mesh-base_male.glb','./assets/female-base-mesh-base_female.glb',
  './icon.svg','./manifest.json','./README.md','./THIRD_PARTY_NOTICES.md','./PRIVACY.md'
];
self.addEventListener('install',event=>event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('ink-atlas-v')&&key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim())
));

async function loadFromCacheOrNetwork(request){
  const cache=await caches.open(CACHE);
  if(request.mode==='navigate'){
    try{
      const response=await fetch(request);
      if(response.ok)await cache.put('./index.html',response.clone());
      return response;
    }catch(error){
      const fallback=await cache.match('./index.html');
      if(fallback)return fallback;
      throw error;
    }
  }
  const cached=await cache.match(request);
  if(cached)return cached;
  const response=await fetch(request);
  if(response.ok)await cache.put(request,response.clone());
  return response;
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith(loadFromCacheOrNetwork(request));
});
