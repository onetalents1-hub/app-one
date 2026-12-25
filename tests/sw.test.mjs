import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const handlers={},cached=new Map(),fetches=[];
let offline=false,installAssets=[];
const cache={async addAll(reqs){installAssets=reqs;},async put(k,r){cached.set(k,r);},async match(k){return cached.get(k);}};
const caches={async open(){return cache},async keys(){return ['one-shell-0.2.3','one-shell-0.4.1','other-cache'];},async delete(k){cached.set('deleted:'+k,true);}};
const scope='https://example.test/app-one/';
const self={registration:{scope},addEventListener:(n,h)=>handlers[n]=h,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
const fetch=async(req,opts)=>{fetches.push([req.url,opts.cache]);if(offline)throw Error('offline');return new Response('fresh');};
runInNewContext(code,{URL,Request,Response,fetch,caches,self});
async function handle(type){let promise;handlers[type]({waitUntil:p=>promise=p});await promise;}
await handle('install');assert(installAssets.some(r=>r.url.endsWith('agendamentos.js?v=0.8.0')));assert(installAssets.some(r=>r.url.endsWith('captacao.js?v=0.6.3')&&r.cache==='reload'));
assert(installAssets.some(r=>r.url.endsWith('negociacao.js?v=0.8.0')));assert(installAssets.some(r=>r.url.endsWith('recepcao.js?v=0.8.0')));assert(installAssets.some(r=>r.url.endsWith('gestao.js?v=0.6.4')));
assert(installAssets.some(r=>r.url.endsWith('atendimento.js?v=0.8.0')));
assert(installAssets.some(r=>r.url.endsWith('app.js?v=0.8.0')));assert(installAssets.some(r=>r.url.endsWith('styles.css?v=0.8.0')));await handle('activate');assert(cached.has('deleted:one-shell-0.2.3'));assert(!cached.has('deleted:other-cache'));
async function request(url,mode='cors',method='GET'){let p;handlers.fetch({request:{url,mode,method},respondWith:r=>p=r});return p&&await p;}
const home=await request(scope+'?v=0.6.3','navigate');assert.equal(await home.text(),'fresh');assert.equal(fetches.at(-1)[1],'no-cache');
const js=scope+'captacao.js?v=0.6.3';assert.equal(await (await request(js)).text(),'fresh');assert(cached.has(js));
assert.equal(await request('https://example.supabase.co/rest/v1/pessoas'),undefined);
assert.equal(await request(scope+'captacao.js?v=0.2.3'),undefined);
offline=true;assert.equal(await (await request(scope+'?v=0.6.3','navigate')).text(),'fresh');
assert.equal(await (await request(js)).text(),'fresh');
console.log('PASS: service worker — versão de ativos, revalidação online, fallback estático e exclusão da API.');



