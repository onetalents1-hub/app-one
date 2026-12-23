// Authentication and authorization are performed for every request, before using the secret.
const origin = 'https://onetalents1-hub.github.io';
const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
const reply=(data:object,status=200)=>new Response(JSON.stringify(data),{status,headers});
const url=Deno.env.get('SUPABASE_URL')!;
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const key=Deno.env.get('SUPABASE_ANON_KEY')!;
const validId=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({erro:'Método inválido.'},405);
 const auth=req.headers.get('Authorization');
 if(!auth?.startsWith('Bearer '))return reply({erro:'Sessão inválida.'},401);
 const userHeaders={apikey:key,Authorization:auth,'Content-Type':'application/json'};
 const adminHeaders={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
 const rpc=(name:string,body:object)=>fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:userHeaders,body:JSON.stringify(body)});
 try{
  const actorRes=await fetch(url+'/auth/v1/user',{headers:userHeaders});
  if(!actorRes.ok)return reply({erro:'Sessão inválida.'},401);
  const actor=await actorRes.json();
  const raw=await req.text(); if(raw.length>220000)return reply({erro:'Dados muito grandes.'},413);
  const body=JSON.parse(raw);
  if(!['criar','senha'].includes(body.acao))return reply({erro:'Operação inválida.'},400);
  const allowed=await rpc('one_gestao_autorizada',{p_acao:body.acao==='criar'?'criar':'editar'});
  if(!allowed.ok||await allowed.json()!==true)return reply({erro:'Acesso restrito à administração.'},403);
  if(typeof body.senha!=='string'||body.senha.length<12||body.senha.length>72)return reply({erro:'A senha deve ter de 12 a 72 caracteres.'},400);
  if(body.acao==='criar'){
   const username=typeof body.login==='string'?body.login.trim().toLowerCase():'';
   if(!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(username)||!body.dados||typeof body.dados!=='object')return reply({erro:'Nome de usuário ou cadastro inválido.'},400);
   const created=await fetch(url+'/auth/v1/admin/users',{method:'POST',headers:adminHeaders,body:JSON.stringify({email:username+'@app-one.invalid',password:body.senha,email_confirm:true})});
   if(!created.ok)return reply({erro:'Não foi possível criar a conta. Confira se o usuário já existe e se a senha atende às regras.'},400);
   const newUser=await created.json();
   if(!validId(newUser.id))return reply({erro:'Resposta inesperada ao criar a conta. Procure o administrador.'},502);
   const saved=await rpc('one_gestao_salvar',{p_usuario:newUser.id,p_dados:body.dados,p_novo:true});
   if(!saved.ok){
    // The user is not usable without a linked active application profile.
    // Delete only the newly created, unlinked account. RESTRICT FK prevents removal of a linked account.
    const undo=await fetch(url+'/auth/v1/admin/users/'+newUser.id,{method:'DELETE',headers:adminHeaders});
    const problem=await saved.json().catch(()=>({}));
    const reason=typeof problem.message==='string'&&problem.message.startsWith('ONE: ')?problem.message.slice(5):'Confira os campos, perfis e unidades.';
    return reply({erro:undo.ok?'Cadastro não concluído. '+reason:'Verifique a conta no painel antes de tentar novamente.'},400);
   }
   return reply({id:newUser.id});
  }
  if(!validId(body.id)||body.id===actor.id)return reply({erro:'Para alterar sua própria senha, use Minha conta.'},400);
  const target=await fetch(url+'/rest/v1/usuarios?select=id&id=eq.'+body.id,{headers:userHeaders});
  if(!target.ok||(await target.json()).length!==1)return reply({erro:'Usuário não localizado.'},404);
  const changed=await fetch(url+'/auth/v1/admin/users/'+body.id,{method:'PUT',headers:adminHeaders,body:JSON.stringify({password:body.senha})});
  if(!changed.ok)return reply({erro:'Não foi possível redefinir a senha.'},400);
  const audit=await rpc('one_gestao_registrar_senha',{p_usuario:body.id});
  return reply({id:body.id,...(!audit.ok?{aviso:'Senha redefinida, mas o registro de auditoria não pôde ser gravado.'}:{})});
 }catch{return reply({erro:'Falha na operação. Confira a situação do cadastro antes de tentar novamente.'},500)}
});
