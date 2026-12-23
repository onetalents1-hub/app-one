begin;
alter table public.usuarios
 add column if not exists email_contato text,
 add column if not exists cargo text,
 add column if not exists data_inicio date,
 add column if not exists superior_id uuid references public.usuarios(id),
 add column if not exists foto text,
 add column if not exists observacoes text;
alter table public.usuarios
 add constraint one_usuario_superior_diferente check (superior_id is distinct from id),
 add constraint one_usuario_foto_valida check (foto is null or (length(foto)<=180000 and foto ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
 add constraint one_usuario_cargo_valido check (cargo is null or (length(btrim(cargo)) between 1 and 100));

insert into public.perfis(nome,descricao) values
 ('supervisor','Acompanhamento de contatos, agenda e recuperação técnica'),
 ('administrativo','Recepção e rotinas administrativas da unidade')
 on conflict(nome) do nothing;
insert into public.perfis_permissoes(perfil_id,permissao_id)
 select p.id,m.id from public.perfis p cross join public.permissoes m
 where (p.nome='supervisor' and (m.codigo='agendamentos.recuperar' or exists(
   select 1 from public.perfis pr join public.perfis_permissoes pp on pp.perfil_id=pr.id
   where pr.nome='agendador' and pp.ativo and pp.permissao_id=m.id)))
 or (p.nome='administrativo' and m.codigo in ('dashboard.visualizar','agendamentos.visualizar','recepcao.visualizar','recepcao.editar','atendimentos.visualizar','contatos.visualizar','notificacoes.visualizar','notificacoes.editar'))
 on conflict(perfil_id,permissao_id) do nothing;

-- Preserve the role-based checks used by stages 04 and 05.
create or replace function app_privado.one_equipe_captacao()
returns boolean language sql stable security definer set search_path=''
as $$
 select app_privado.usuario_ativo() and (
 app_privado.tem_perfil('administrador') or app_privado.tem_perfil('gestor') or
 app_privado.tem_perfil('agendador') or app_privado.tem_perfil('recepcionista') or
 app_privado.tem_perfil('avaliador') or app_privado.tem_perfil('supervisor'))
$$;

-- Only active administrators can provision an account. The public wrappers are
-- invoker functions; privileged code remains in the existing private schema.
create or replace function app_privado.one_gestao_autorizada(p_acao text)
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and app_privado.tem_perfil('administrador') and
 case p_acao when 'criar' then app_privado.tem_permissao('usuarios.cadastrar')
 when 'editar' then app_privado.tem_permissao('usuarios.editar') else false end
$$;
create or replace function public.one_gestao_autorizada(p_acao text)
returns boolean language sql stable security invoker set search_path=''
as $$ select app_privado.one_gestao_autorizada(p_acao) $$;

create or replace function app_privado.one_gestao_salvar(p_usuario uuid,p_dados jsonb,p_novo boolean)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 ator uuid:=auth.uid();
 v_nome text:=btrim(coalesce(p_dados->>'nome_completo',''));
 v_cargo text:=btrim(coalesce(p_dados->>'cargo',''));
 v_email text;
 v_superior uuid:=nullif(p_dados->>'superior_id','')::uuid;
 v_ativo boolean:=coalesce((p_dados->>'ativo')::boolean,true);
 v_perfis uuid[];
 v_unidades uuid[];
 v_principal uuid;
 v_existe boolean;
begin
 if not app_privado.one_gestao_autorizada(case when p_novo then 'criar' else 'editar' end)
 then raise exception 'ONE: Acesso administrativo necessário.'; end if;
 if p_usuario=ator then raise exception 'ONE: A própria conta não pode ter o acesso alterado aqui.'; end if;
 -- Serialize account changes and validate references before mutating.
 perform pg_advisory_xact_lock(120012);
 if not app_privado.one_gestao_autorizada(case when p_novo then 'criar' else 'editar' end)
 then raise exception 'ONE: Acesso administrativo necessário.'; end if;
 if length(v_nome) not between 2 and 150 or length(v_cargo) not between 1 and 100
 then raise exception 'ONE: Informe nome completo e cargo.'; end if;
 select email into v_email from auth.users where id=p_usuario;
 if v_email is null or v_email !~ '^[a-z0-9][a-z0-9._-]{1,63}@app-one[.]invalid$'
 then raise exception 'ONE: Identificador de login inválido.'; end if;
 select exists(select 1 from public.usuarios where id=p_usuario) into v_existe;
 if v_existe=p_novo then raise exception 'ONE: Cadastro inexistente ou já cadastrado.'; end if;
 select array_agg(distinct x::uuid) into v_perfis from jsonb_array_elements_text(p_dados->'perfis') t(x);
 select array_agg(distinct x::uuid) into v_unidades from jsonb_array_elements_text(p_dados->'unidades') t(x);
 if coalesce(cardinality(v_perfis),0)=0 or coalesce(cardinality(v_unidades),0)=0
 or (select count(*) from public.perfis where id=any(v_perfis) and ativo)<>cardinality(v_perfis)
 or (select count(*) from public.unidades where id=any(v_unidades) and ativo)<>cardinality(v_unidades)
 then raise exception 'ONE: Selecione perfis e unidades ativos.'; end if;
 v_principal:=nullif(p_dados->>'unidade_principal','')::uuid;
 if v_principal is null or not(v_principal=any(v_unidades)) then raise exception 'ONE: Selecione uma unidade principal.'; end if;
 if v_superior is not null then
  if not exists(select 1 from public.usuarios u join public.usuarios_unidades uu on uu.usuario_id=u.id where u.id=v_superior and u.ativo and uu.ativo and uu.unidade_id=any(v_unidades))
  then raise exception 'ONE: O superior precisa estar ativo e pertencer a uma unidade selecionada.'; end if;
  if exists(with recursive cadeia as (select id,superior_id,array[id] visited from public.usuarios where id=v_superior union all select u.id,u.superior_id,c.visited||u.id from public.usuarios u join cadeia c on u.id=c.superior_id where not(u.id=any(c.visited))) select 1 from cadeia where id=p_usuario)
  then raise exception 'ONE: A hierarquia não pode formar um ciclo.'; end if;
 end if;
 if length(coalesce(p_dados->>'email_contato',''))>200 or length(coalesce(p_dados->>'telefone',''))>40 or length(coalesce(p_dados->>'observacoes',''))>4000
 then raise exception 'ONE: Um dos campos excede o tamanho permitido.'; end if;
 if p_novo then
   insert into public.usuarios(id,nome_completo,email,telefone,ativo,cargo,data_inicio,superior_id,email_contato,foto,observacoes)
   values(p_usuario,v_nome,v_email,nullif(btrim(p_dados->>'telefone'),''),v_ativo,v_cargo,nullif(p_dados->>'data_inicio','')::date,v_superior,nullif(btrim(p_dados->>'email_contato'),''),nullif(p_dados->>'foto',''),nullif(btrim(p_dados->>'observacoes'),''));
 else
   update public.usuarios set nome_completo=v_nome,telefone=nullif(btrim(p_dados->>'telefone'),''),ativo=v_ativo,cargo=v_cargo,data_inicio=nullif(p_dados->>'data_inicio','')::date,superior_id=v_superior,email_contato=nullif(btrim(p_dados->>'email_contato'),''),foto=nullif(p_dados->>'foto',''),observacoes=nullif(btrim(p_dados->>'observacoes'),'') where id=p_usuario;
 end if;
 update public.usuarios_perfis set ativo=false where usuario_id=p_usuario and ativo and not(perfil_id=any(v_perfis));
 insert into public.usuarios_perfis(usuario_id,perfil_id,ativo,atribuido_por_id)
 select p_usuario,x,true,ator from unnest(v_perfis) t(x)
 on conflict(usuario_id,perfil_id) do update set ativo=true,atribuido_por_id=ator where not public.usuarios_perfis.ativo;
 update public.usuarios_unidades set ativo=false,unidade_principal=false where usuario_id=p_usuario and ativo and not(unidade_id=any(v_unidades));
 insert into public.usuarios_unidades(usuario_id,unidade_id,ativo,unidade_principal)
 select p_usuario,x,true,x=v_principal from unnest(v_unidades) t(x)
 on conflict(usuario_id,unidade_id) do update set ativo=true,unidade_principal=excluded.unidade_principal where not public.usuarios_unidades.ativo or public.usuarios_unidades.unidade_principal is distinct from excluded.unidade_principal;
 return p_usuario;
end
$$;
create or replace function public.one_gestao_salvar(p_usuario uuid,p_dados jsonb,p_novo boolean)
returns uuid language sql security invoker set search_path=''
as $$ select app_privado.one_gestao_salvar(p_usuario,p_dados,p_novo) $$;

create or replace function app_privado.one_gestao_registrar_senha(p_usuario uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not app_privado.one_gestao_autorizada('editar') or p_usuario=auth.uid() or not exists(select 1 from public.usuarios where id=p_usuario) then
 raise exception 'ONE: Operação não autorizada.'; end if;
 insert into public.historico(usuario_id,tabela,registro_id,acao,dados_novos)
 values(auth.uid(),'usuarios',p_usuario,'UPDATE',jsonb_build_object('evento','Redefinição de senha'));
 return true;
end
$$;
create or replace function public.one_gestao_registrar_senha(p_usuario uuid)
returns boolean language sql security invoker set search_path=''
as $$ select app_privado.one_gestao_registrar_senha(p_usuario) $$;

revoke all on function app_privado.one_gestao_autorizada(text),app_privado.one_gestao_salvar(uuid,jsonb,boolean),app_privado.one_gestao_registrar_senha(uuid) from public,anon,authenticated;
grant execute on function app_privado.one_gestao_autorizada(text),app_privado.one_gestao_salvar(uuid,jsonb,boolean),app_privado.one_gestao_registrar_senha(uuid) to authenticated;
revoke all on function public.one_gestao_autorizada(text),public.one_gestao_salvar(uuid,jsonb,boolean),public.one_gestao_registrar_senha(uuid) from public,anon,authenticated;
grant execute on function public.one_gestao_autorizada(text),public.one_gestao_salvar(uuid,jsonb,boolean),public.one_gestao_registrar_senha(uuid) to authenticated;
-- Writes to user membership tables must use the validated atomic operation above.
revoke insert,update,delete on public.usuarios,public.usuarios_perfis,public.usuarios_unidades,public.perfis,public.perfis_permissoes,public.permissoes from anon,authenticated;
commit;
