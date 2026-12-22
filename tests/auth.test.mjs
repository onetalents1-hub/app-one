import assert from 'node:assert/strict';
const storage=()=>({data:{},getItem(k){return this.data[k]??null},setItem(k,v){this.data[k]=v},removeItem(k){delete this.data[k]}});
globalThis.window={localStorage:storage(),sessionStorage:storage()};globalThis.localStorage=window.localStorage;globalThis.sessionStorage=window.sessionStorage;
const api=await import('../auth.js');
assert.equal(api.emailFor(' Thiago '),'thiago@app-one.invalid');assert.throws(()=>api.emailFor('t híago'));
let requests=[];
globalThis.fetch=async(url,init)=>{
 requests.push([url,init]);const body=init.body?JSON.parse(init.body):{};
 if(url.includes('grant_type=password')){
  if(body.password==='invalid')return new Response('{}',{status:400});
  assert.equal(body.email,'thiago@app-one.invalid');
  return Response.json({access_token:'mock-token',refresh_token:'mock-refresh',expires_in:3600});
 }
 if(url.includes('/user'))return Response.json({id:'mock-id'});
 if(init.method==='HEAD')return new Response(null,{status:200,headers:{'content-range':'*/0'}});
 if(url.includes('/logout'))return new Response(null,{status:204});
 return Response.json([]);
};
await assert.rejects(()=>api.login('thiago','invalid'),/inválidos/);
await api.login('Thiago','fake-test-password',false);
assert.equal(window.localStorage.getItem('one.auth.v1'),null);
assert(window.sessionStorage.getItem('one.auth.v1'));
assert.equal(await api.token(),'mock-token');
assert.equal((await api.currentUser()).id,'mock-id');
assert.equal(await api.count('captacoes'),0);
assert.equal(requests.at(-1)[1].headers.Authorization,'Bearer mock-token');
await api.logout();
assert.equal(window.sessionStorage.getItem('one.auth.v1'),null);
await api.login('Thiago','fake-test-password',true);
assert(window.localStorage.getItem('one.auth.v1'));
assert(api.restoreSession());
await api.logout();
assert.equal(window.localStorage.getItem('one.auth.v1'),null);
console.log('PASS: username, invalid login, mock valid login, session persistence, authorized count, API key and logout.');
