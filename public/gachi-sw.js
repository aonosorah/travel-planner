/* Cache only the exported app shell and immutable, same-origin static assets.
   NEVER cache Supabase calls, external APIs, signed media or documents. */
const CACHE='gachi-shell-v1';
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    const response=await fetch('/',{cache:'reload'});
    if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw new Error('App shell unavailable');
    await cache.put('/',response.clone());
    const html=await response.text();
    for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      const url=new URL(match[1],self.location.origin);
      if(url.origin===self.location.origin&&url.pathname.startsWith('/_expo/static/')){
        try{await cache.add(url.href);}catch{}
      }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('gachi-shell-')&&key!==CACHE)await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      try{
        const response=await fetch(req);
        if(url.pathname==='/'&&!url.search&&response.ok&&response.headers.get('content-type')?.includes('text/html')){
          const cache=await caches.open(CACHE);
          await cache.put('/',response.clone());
        }
        return response;
      }catch{return (await caches.match('/'))??Response.error();}
    })());
    return;
  }
  if(!url.pathname.startsWith('/_expo/static/')&&!url.pathname.startsWith('/assets/')&&url.pathname!=='/favicon.ico')return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const stored=await cache.match(req);
    if(stored)return stored;
    const response=await fetch(req);
    if(response.ok&&response.type==='basic')await cache.put(req,response.clone());
    return response;
  })());
});
