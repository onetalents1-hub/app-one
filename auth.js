import { CONFIG } from './config.js?v=0.4.0';
const STORAGE='one.auth.v1';
let session=null, persistent=false, refreshing=null;
const safeStorage=(type)=>{try{return window[type]}catch{return null}};
function load(storage){try{const s=JSON.parse(storage?.getItem(STORAGE)||'null');return s&&typeof s.access_token==='string'&&typeof s.refresh_token==='string'&&Number.isFinite(s.expires_at)?s:null}catch{return null}}
function save(data,remember=persistent){
  if(!data?.access_token||!data?.refresh_token)throw new Error('Sessão inválida.');
  session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in};
  persistent=remember;
  const target=safeStorage(remember?'localStorage':'sessionStorage');
  const other=safeStorage(remember?'sessionStorage':'localStorage');
  try{other?.removeItem(STORAGE);target?.setItem(STORAGE,JSON.stringify(session))}catch{}
  return session;
}
export function clearSession(){session=null;try{sessionStorage.removeItem(STORAGE);localStorage.removeItem(STORAGE)}catch{}}
export function restoreSession(){let remembered=load(safeStorage('localStorage'));session=remembered||load(safeStorage('sessionStorage'));persistent=Boolean(remembered);return Boolean(session)}
export function normalizeUsername(username){const normalized=username.trim().toLowerCase();if(!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(normalized))throw Error('Informe um usuário válido, sem espaços ou acentos.');return normalized}
export function emailFor(username){return normalizeUsername(username)+'@'+CONFIG.loginDomain}
async function request(path,{method='GET',body,token,headers={},signal}={}){
  const response=await fetch(CONFIG.url+path,{method,cache:'no-store',credentials:'omit',signal,headers:{apikey:CONFIG.key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok){const details=await response.json().catch(()=>({}));const safe=typeof details?.message==='string'&&details.message.startsWith('ONE: ')?details.message.slice(5):'Não foi possível concluir a solicitação.';const err=new Error(safe);err.status=response.status;throw err}
  return response;
}
export async function login(username,password,remember=false){
  let r;try{r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:emailFor(username),password}})}catch(e){if(e.status===429)throw Error('Muitas tentativas. Aguarde e tente novamente.');if(e.status)throw Error('Usuário ou senha inválidos.');throw e}
  return save(await r.json(),remember);
}
async function doRefresh(){
  if(!session)throw Error('Sessão encerrada.');
  // Shared browser tabs may have renewed the persistent session already.
  if(persistent){const saved=load(safeStorage('localStorage'));if(saved&&saved.refresh_token!==session.refresh_token)session=saved;}
  if(session.expires_at>Date.now()/1000+75)return session.access_token;
  try{
    const r=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
    return save(await r.json()).access_token;
  }catch(e){if(e.status===400||e.status===401||e.status===403)clearSession();throw e}
}
export async function token(){
  if(!session)throw Error('Sessão encerrada.');
  if(session.expires_at>Date.now()/1000+75)return session.access_token;
  if(!refreshing){
    const task=()=>doRefresh();
    refreshing=(persistent&&navigator.locks?navigator.locks.request('one-refresh-v1',task):task()).finally(()=>{refreshing=null});
  }
  return refreshing;
}
export async function currentUser(){const r=await request('/auth/v1/user',{token:await token()});return r.json()}
export async function logout(){const active=session;clearSession();if(active){try{await request('/auth/v1/logout?scope=local',{method:'POST',token:active.access_token})}catch{}}}
export async function changePassword(username,current,newPassword){await login(username,current,persistent);const r=await request('/auth/v1/user',{method:'PUT',token:await token(),body:{password:newPassword}});return r.json()}
export async function rows(table,params={}){
  const r=await request('/rest/v1/'+table+'?'+new URLSearchParams(params),{token:await token()});return r.json();
}
export async function count(table,params={}){
  const r=await request('/rest/v1/'+table+'?'+new URLSearchParams({select:'id',...params}),{method:'HEAD',token:await token(),headers:{Prefer:'count=exact',Range:'0-0'}});
  const result=r.headers.get('content-range')?.split('/').pop();if(result==null||result==='*'||!Number.isFinite(Number(result)))throw Error('Contagem indisponível');return Number(result);
}


// All calls reuse the authenticated session; no administrative key is used.
export async function rpc(name,body={}){
 if(!/^[a-z][a-z0-9_]*$/.test(name))throw Error('Operação inválida.');
 const r=await request('/rest/v1/rpc/'+name,{method:'POST',token:await token(),body});
 return r.json();
}
export async function insertRow(table,body){
 if(!/^[a-z][a-z0-9_]*$/.test(table))throw Error('Operação inválida.');
 const r=await request('/rest/v1/'+table,{method:'POST',token:await token(),body,headers:{Prefer:'return=representation'}});
 return r.json();
}
export async function updateRows(table,params,body){
 if(!/^[a-z][a-z0-9_]*$/.test(table)||!(params?.id||(table==='agenda_configuracoes'&&params?.unidade_id)))throw Error('Operação inválida.');
 const r=await request('/rest/v1/'+table+'?'+new URLSearchParams(params),{method:'PATCH',token:await token(),body,headers:{Prefer:'return=representation'}});
 return r.json();
}


// Administrative Auth operations are executed by the protected Edge Function.
export async function manageUser(body){
 const response=await fetch(CONFIG.url+'/functions/v1/one-usuarios',{method:'POST',cache:'no-store',credentials:'omit',headers:{apikey:CONFIG.key,Authorization:'Bearer '+await token(),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.erro||'Não foi possível concluir a operação administrativa.');
 return data;
}
