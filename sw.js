const VERSION='0.8.0';
const CACHE='one-shell-'+VERSION;
const versioned=path=>path+'?v='+VERSION;
const ASSETS=['./','index.html',versioned('app.js'),versioned('styles.css'),versioned('agendamentos.js'),'captacao.js?v=0.6.3','gestao.js?v=0.6.4',versioned('atendimento.js'),versioned('recepcao.js'),versioned('negociacao.js'),'negociacao.js?v=0.5.0',...['auth.js','config.js','captacao.js'].map(p=>p+'?v=0.4.1'),'ficha-form.js?v=0.4.2','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];
const allowed=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
const home=new URL('./',self.registration.scope).href;
const index=new URL('index.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('one-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const path=new URL(req.url);path.search='';path.hash='';
 const nav=req.mode==='navigate'&&(path.href===home||path.href===index);
 if(!nav&&!allowed.has(req.url))return;
 const key=nav?home:req.url;
 // Only public static assets; never API responses or personal data.
 // Revalidate online, including when an older installation previously cached HTML/JS.
 event.respondWith((async()=>{
  try{
   const res=await fetch(req,{cache:'no-cache'});
   if(res.ok){try{const c=await caches.open(CACHE);await c.put(key,res.clone());}catch{/* Cache failure must not block an online response. */}}
   return res;
  }catch{return (await caches.open(CACHE)).match(key).then(r=>r||Response.error());}
 })());
});




