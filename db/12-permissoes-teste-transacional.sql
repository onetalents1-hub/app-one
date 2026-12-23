-- Run ONLY on a disposable test database with the new migration applied.
-- Synthetic data, no production records; rollback even after successful checks.
begin;
do $test$
declare
 a uuid:=gen_random_uuid(); sup uuid:=gen_random_uuid(); sub uuid:=gen_random_uuid(); peer uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid();
 admin_role uuid; cap_role uuid; agenda_role uuid; sup_role uuid; motivo uuid;
 d jsonb; payload jsonb; res jsonb; c1 uuid; c2 uuid; c3 uuid; cr uuid;
 rejected boolean;
begin
 select id into admin_role from public.perfis where nome='administrador' and ativo;
 select id into cap_role from public.perfis where nome='captador' and ativo;
 select id into agenda_role from public.perfis where nome='agendador' and ativo;
 select id into sup_role from public.perfis where nome='supervisor' and ativo;
 select id into motivo from public.agenda_motivos where destino='recuperacao' and ativo limit 1;
 if admin_role is null or cap_role is null or agenda_role is null or sup_role is null or motivo is null then raise exception 'Prerequisite migrations missing'; end if;
 insert into public.unidades(id,nome) values(u,'QA unidade '||u),(v,'QA unidade '||v);
 insert into public.locais_captacao(id,unidade_id,nome_local) values(l,u,'QA local '||l),(l2,v,'QA local '||l2);
 insert into auth.users(id,email) select x,'qa-'||x||'@app-one.invalid' from unnest(array[a,sup,sub,peer,other]) t(x);
 insert into public.usuarios(id,nome_completo,email,cargo) values(a,'QA admin','qa-'||a||'@app-one.invalid','QA');
 insert into public.usuarios_perfis(usuario_id,perfil_id,ativo,atribuido_por_id) values(a,admin_role,true,a);
 insert into public.usuarios_unidades(usuario_id,unidade_id,unidade_principal,ativo) values(a,u,true,true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 d:=jsonb_build_object('nome_completo','QA funcionário','cargo','QA','perfis',jsonb_build_array(cap_role,agenda_role),'unidades',jsonb_build_array(u),'unidade_principal',u,'ativo',true);
 perform public.one_gestao_salvar(sup,d||jsonb_build_object('perfis',jsonb_build_array(sup_role),'escopo_registros','equipe','permissoes_individuais',jsonb_build_object('captacao.visualizar',true)),true);
 perform public.one_gestao_salvar(sub,d||jsonb_build_object('superior_id',sup,'escopo_registros','proprios'),true);
 perform public.one_gestao_salvar(peer,d||jsonb_build_object('escopo_registros','todos'),true);
 perform public.one_gestao_salvar(other,d||jsonb_build_object('unidades',jsonb_build_array(v),'unidade_principal',v,'escopo_registros','todos'),true);
 -- Individual denies must override both profiles and be visible in effective RPC.
 perform public.one_gestao_salvar(sub,d||jsonb_build_object('superior_id',sup,'escopo_registros','proprios','permissoes_individuais',jsonb_build_object('captacao.cadastrar',false)),false);
 perform set_config('request.jwt.claim.sub',sub::text,true);
 if public.one_minhas_permissoes() ? 'captacao.cadastrar' or app_privado.tem_permissao('captacao.cadastrar') then raise exception 'Deny bypass'; end if;
 payload:=jsonb_build_object('acao','nova','local_captacao_id',l,'nome_completo','QA captação '||sub,'data_nascimento','2000-01-01','telefone_talento','15912340001','confirmar_telefone_repetido',true);
 rejected:=false; begin perform public.registrar_captacao(payload); exception when insufficient_privilege then rejected:=true; end;
 if not rejected then raise exception 'Capture registration bypass'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.one_gestao_salvar(sub,d||jsonb_build_object('superior_id',sup,'escopo_registros','proprios','permissoes_individuais','{}'::jsonb),false);
 -- Not permitted to escalate administration through individual grants.
 rejected:=false; begin perform public.one_gestao_salvar(sub,d||jsonb_build_object('permissoes_individuais',jsonb_build_object('usuarios.editar',true)),false);
 exception when others then if sqlerrm like 'ONE:%' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Administrative grant allowed'; end if;
 perform set_config('request.jwt.claim.sub',sub::text,true);
 if not public.one_minhas_permissoes() ? 'captacao.cadastrar' then raise exception 'Inheritance not restored'; end if;
 res:=public.registrar_captacao(payload); c1:=(res->>'captacao_id')::uuid;
 perform set_config('request.jwt.claim.sub',peer::text,true);
 res:=public.registrar_captacao(payload||jsonb_build_object('nome_completo','QA captação '||peer,'telefone_talento','15912340002'));c2:=(res->>'captacao_id')::uuid;
 perform set_config('request.jwt.claim.sub',other::text,true);
 res:=public.registrar_captacao(payload||jsonb_build_object('local_captacao_id',l2,'nome_completo','QA captação '||other,'telefone_talento','15912340003'));c3:=(res->>'captacao_id')::uuid;
 if c1 is null or c2 is null or c3 is null then raise exception 'Fixture creation failed'; end if;
 perform set_config('request.jwt.claim.sub',sub::text,true);
 if not app_privado.acesso_captacao(c1) or app_privado.acesso_captacao(c2) or app_privado.acesso_captacao(c3) then raise exception 'Own scope wrong'; end if;
 res:=public.agenda_acao(c2,'contato',jsonb_build_object('resultado','respondeu'));
 if coalesce((res->>'ok')::boolean,false) then raise exception 'Agenda outside scope allowed'; end if;
 res:=public.agenda_acao(c1,'contato',jsonb_build_object('resultado','recusou','motivo_id',motivo,'observacoes','QA recusa fictícia'));
 if not coalesce((res->>'ok')::boolean,false) then raise exception 'Recovery creation failed: %',res; end if;
 cr:=(res->>'recuperacao_id')::uuid;
 if not exists(select 1 from public.agenda_recuperacoes where id=cr and supervisor_id=sup and status='pendente') then raise exception 'Missing supervisor assignment'; end if;
 if not exists(select 1 from public.notificacoes where usuario_id=sup and registro_id=cr) then raise exception 'Missing notification'; end if;
 perform set_config('request.jwt.claim.sub',sup::text,true);
 if not app_privado.acesso_captacao(c1) or app_privado.acesso_captacao(c2) or app_privado.acesso_captacao(c3) then raise exception 'Team scope wrong'; end if;
 res:=public.agenda_contato(c1);
 if coalesce((res->>'disponivel')::boolean,false) then raise exception 'Contact before acceptance'; end if;
 res:=public.agenda_acao(c1,'assumir','{}'::jsonb);
 if not coalesce((res->>'ok')::boolean,false) then raise exception 'Assigned supervisor cannot claim: %',res; end if;
 perform set_config('request.jwt.claim.sub',peer::text,true);
 if not app_privado.acesso_captacao(c1) or not app_privado.acesso_captacao(c2) or app_privado.acesso_captacao(c3) then raise exception 'Unit scope wrong'; end if;
 res:=public.agenda_acao(c2,'contato',jsonb_build_object('resultado','recusou','motivo_id',motivo,'observacoes','QA sem superior'));
 if not coalesce((res->>'ok')::boolean,false) or not exists(select 1 from public.agenda_recuperacoes where id=(res->>'recuperacao_id')::uuid and supervisor_id is null and status='pendente') then raise exception 'Unassigned fallback failed'; end if;
 -- Store identifiers only for RLS assertions under the genuine authenticated role.
 perform set_config('one.qa.sub',sub::text,true);
 perform set_config('one.qa.sup',sup::text,true);
 perform set_config('one.qa.peer',peer::text,true);
 perform set_config('one.qa.c1',c1::text,true);
 perform set_config('one.qa.c2',c2::text,true);
 perform set_config('one.qa.c3',c3::text,true);
end $test$;
set local role authenticated;
do $rls$
declare c1 uuid:=current_setting('one.qa.c1')::uuid; c2 uuid:=current_setting('one.qa.c2')::uuid; c3 uuid:=current_setting('one.qa.c3')::uuid;
begin
 perform set_config('request.jwt.claim.sub',current_setting('one.qa.sub'),true);
 if (select count(*) from public.captacoes where id in (c1,c2,c3))<>1 or not exists(select 1 from public.captacoes where id=c1) then raise exception 'RLS own scope failed'; end if;
 perform set_config('request.jwt.claim.sub',current_setting('one.qa.sup'),true);
 if (select count(*) from public.captacoes where id in (c1,c2,c3))<>1 or not exists(select 1 from public.captacoes where id=c1) then raise exception 'RLS team scope failed'; end if;
 perform set_config('request.jwt.claim.sub',current_setting('one.qa.peer'),true);
 if (select count(*) from public.captacoes where id in (c1,c2,c3))<>2 or exists(select 1 from public.captacoes where id=c3) then raise exception 'RLS unit boundary failed'; end if;
 if has_table_privilege('authenticated','public.usuarios_permissoes_individuais','INSERT') then raise exception 'Individual permission table writable'; end if;
end $rls$;
reset role;
rollback;
