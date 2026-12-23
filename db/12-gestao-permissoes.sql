-- Módulo 12: ajustes individuais, escopo operacional e recuperação hierárquica.
begin;
alter table public.usuarios add column escopo_registros text not null default 'perfil'
 check (escopo_registros in ('perfil','proprios','equipe','todos'));
create table public.usuarios_permissoes_individuais (
 usuario_id uuid not null references public.usuarios(id) on delete cascade,
 permissao_id uuid not null references public.permissoes(id),
 permitido boolean not null,
 primary key (usuario_id,permissao_id)
);
alter table public.usuarios_permissoes_individuais enable row level security;
revoke all on public.usuarios_permissoes_individuais from public,anon,authenticated;
grant select on public.usuarios_permissoes_individuais to authenticated;
create policy one_permissoes_individuais_ler on public.usuarios_permissoes_individuais for select to authenticated
 using (app_privado.usuario_ativo() and (usuario_id=auth.uid() or app_privado.one_gestao_autorizada('editar')));

-- Only the implemented operational actions can be individually customized.
create function app_privado.one_permissao_personalizavel(p_codigo text)
returns boolean language sql immutable set search_path='' as $$
 select p_codigo in ('captacao.visualizar','captacao.cadastrar','captacao.editar',
 'agendamentos.visualizar','agendamentos.cadastrar','agendamentos.editar','agendamentos.recuperar',
 'contatos.visualizar','contatos.cadastrar','contatos.editar',
 'recepcao.visualizar','recepcao.editar','dashboard.visualizar','notificacoes.visualizar','notificacoes.editar')
$$;
create function app_privado.one_permissao_usuario(p_usuario uuid,p_codigo text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.usuarios u where u.id=p_usuario and u.ativo)
 and exists(select 1 from public.usuarios_perfis up join public.perfis p on p.id=up.perfil_id and p.ativo where up.usuario_id=p_usuario and up.ativo)
 and exists(select 1 from public.permissoes pe where pe.codigo=p_codigo and pe.ativo and
 coalesce(
  (select pi.permitido from public.usuarios_permissoes_individuais pi where pi.usuario_id=p_usuario and pi.permissao_id=pe.id
   and app_privado.one_permissao_personalizavel(pe.codigo)
   and not exists(select 1 from public.usuarios_perfis up join public.perfis p on p.id=up.perfil_id and p.ativo where up.usuario_id=p_usuario and up.ativo and p.nome='administrador')),
  exists(select 1 from public.usuarios_perfis up join public.perfis p on p.id=up.perfil_id and p.ativo join public.perfis_permissoes pp on pp.perfil_id=p.id and pp.ativo where up.usuario_id=p_usuario and up.ativo and pp.permissao_id=pe.id)
 ))
$$;
create or replace function app_privado.tem_permissao(p_codigo text)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.one_permissao_usuario(auth.uid(),p_codigo)
$$;
create or replace function app_privado.tem_permissao_id(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.permissoes p where p.id=p_id and app_privado.tem_permissao(p.codigo))
$$;
create function app_privado.one_minhas_permissoes()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(p.codigo order by p.codigo),'[]'::jsonb) from public.permissoes p where app_privado.tem_permissao(p.codigo)
$$;
create function public.one_minhas_permissoes()
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_privado.one_minhas_permissoes()
$$;
create function app_privado.one_escopo_atual()
returns text language sql stable security definer set search_path='' as $$
 select case when app_privado.tem_perfil('administrador') then 'perfil'
 when app_privado.one_captador_externo() then 'proprios'
 else coalesce((select escopo_registros from public.usuarios where id=auth.uid() and ativo),'proprios') end
$$;
create function app_privado.one_ator_escopo(p_ator uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.usuario_ativo() and (coalesce(p_ator=auth.uid(),false) or
 (app_privado.one_escopo_atual()='equipe' and exists(
 with recursive equipe as (
  select u.id,array[u.id] caminho from public.usuarios u where u.id=auth.uid()
  union all select u.id,e.caminho||u.id from public.usuarios u join equipe e on u.superior_id=e.id where not u.id=any(e.caminho)
 ) select 1 from equipe where id=p_ator)))
$$;
create function app_privado.one_escopo_captacao(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.captacoes c where c.id=p_id and app_privado.acesso_unidade(c.unidade_id) and (
 app_privado.one_escopo_atual() in ('perfil','todos') or
 app_privado.one_ator_escopo(c.captador_id) or app_privado.one_ator_escopo(c.responsavel_contato_id) or
 exists(select 1 from public.agendamentos a where a.captacao_id=c.id and (app_privado.one_ator_escopo(a.agendador_id) or app_privado.one_ator_escopo(a.recepcionista_id) or app_privado.one_ator_escopo(a.profissional_id))) or
 exists(select 1 from public.agenda_recuperacoes r where r.captacao_id=c.id and r.status in ('pendente','em_analise','reabordar') and app_privado.one_ator_escopo(r.supervisor_id))
 ))
$$;
create function app_privado.one_escopo_pessoa(p_pessoa uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.usuario_ativo() and (app_privado.one_escopo_atual()='perfil' or
 exists(select 1 from public.pessoas p where p.id=p_pessoa and app_privado.acesso_unidade(p.unidade_origem_id) and (app_privado.one_escopo_atual()='todos' or app_privado.one_ator_escopo(p.criado_por_id))) or
 exists(select 1 from public.captacoes c where c.pessoa_id=p_pessoa and app_privado.one_escopo_captacao(c.id)))
$$;
create function app_privado.one_escopo_responsavel(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.usuario_ativo() and (app_privado.one_escopo_atual()='perfil' or
 exists(select 1 from public.responsaveis r where r.id=p_id and app_privado.acesso_unidade(r.unidade_origem_id) and (app_privado.one_escopo_atual()='todos' or app_privado.one_ator_escopo(r.criado_por_id))) or
 exists(select 1 from public.pessoas_responsaveis pr where pr.responsavel_id=p_id and pr.ativo and app_privado.one_escopo_pessoa(pr.pessoa_id)))
$$;
create function app_privado.one_leitura_operacional()
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.tem_permissao('captacao.visualizar') or app_privado.tem_permissao('agendamentos.visualizar') or app_privado.tem_permissao('contatos.visualizar') or app_privado.tem_permissao('recepcao.visualizar') or app_privado.tem_permissao('atendimentos.visualizar') or app_privado.tem_permissao('atendimentos.editar')
$$;
-- Apply scope to the existing access helper used by both agenda RPCs and RLS.
create or replace function app_privado.acesso_captacao(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.one_escopo_captacao(p_id) and app_privado.one_leitura_operacional()
 and exists(select 1 from public.captacoes c where c.id=p_id and (
 app_privado.gestao() or
 (app_privado.one_equipe_captacao() and (app_privado.tem_permissao('agendamentos.visualizar') or app_privado.tem_permissao('contatos.visualizar'))) or
 (app_privado.tem_permissao('captacao.visualizar') and (c.captador_id=auth.uid() or app_privado.tem_permissao('contatos.editar'))) or
 ((app_privado.tem_permissao('recepcao.visualizar') or app_privado.tem_permissao('atendimentos.editar')) and exists(select 1 from public.agendamentos a where a.captacao_id=c.id))
 ))
$$;
create or replace function app_privado.one_equipe_pessoa(p_pessoa uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.one_equipe_captacao() and app_privado.one_leitura_operacional() and exists(select 1 from public.captacoes c where c.pessoa_id=p_pessoa and app_privado.one_escopo_captacao(c.id))
$$;
create or replace function app_privado.one_acesso_solicitacao(p_captacao uuid,p_usuario uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select app_privado.tem_permissao('captacao.visualizar') and app_privado.one_escopo_captacao(p_captacao)
 and exists(select 1 from public.captacoes c where c.id=p_captacao and (app_privado.one_equipe_captacao() or (c.captador_id=auth.uid() and p_usuario=auth.uid())))
$$;
create policy one_escopo_ler on public.captacoes as restrictive for select to authenticated
 using (app_privado.one_escopo_captacao(id) and (select app_privado.one_leitura_operacional()));
create policy one_escopo_editar on public.captacoes as restrictive for update to authenticated
 using (app_privado.one_escopo_captacao(id) and (select app_privado.tem_permissao('captacao.editar')))
 with check (app_privado.one_escopo_captacao(id) and (select app_privado.tem_permissao('captacao.editar')));
create policy one_correcoes_editar on public.captacoes_solicitacoes_correcao as restrictive for update to authenticated
 using ((select app_privado.tem_permissao('captacao.editar'))) with check ((select app_privado.tem_permissao('captacao.editar')));

create policy one_escopo_ler on public.pessoas as restrictive for select to authenticated using (app_privado.one_escopo_pessoa(id));
create policy one_escopo_editar on public.pessoas as restrictive for update to authenticated using (app_privado.one_escopo_pessoa(id)) with check (app_privado.one_escopo_pessoa(id));

create policy one_escopo_ler on public.pessoas_responsaveis as restrictive for select to authenticated using (app_privado.one_escopo_pessoa(pessoa_id));
create policy one_escopo_editar on public.pessoas_responsaveis as restrictive for update to authenticated using (app_privado.one_escopo_pessoa(pessoa_id)) with check (app_privado.one_escopo_pessoa(pessoa_id));

create policy one_escopo_ler on public.consentimentos as restrictive for select to authenticated using (app_privado.one_escopo_pessoa(pessoa_id));
create policy one_escopo_editar on public.consentimentos as restrictive for update to authenticated using (app_privado.one_escopo_pessoa(pessoa_id)) with check (app_privado.one_escopo_pessoa(pessoa_id));

create policy one_escopo_ler on public.arquivos as restrictive for select to authenticated using (app_privado.one_escopo_pessoa(pessoa_id));
create policy one_escopo_editar on public.arquivos as restrictive for update to authenticated using (app_privado.one_escopo_pessoa(pessoa_id)) with check (app_privado.one_escopo_pessoa(pessoa_id));

create policy one_escopo_ler on public.responsaveis as restrictive for select to authenticated using (app_privado.one_escopo_responsavel(id));
create policy one_escopo_editar on public.responsaveis as restrictive for update to authenticated using (app_privado.one_escopo_responsavel(id)) with check (app_privado.one_escopo_responsavel(id));

create policy one_edicao_pessoa on public.pessoas as restrictive for update to authenticated
 using ((select app_privado.tem_permissao('captacao.editar') or app_privado.tem_permissao('atendimentos.editar') or app_privado.tem_permissao('talentos.editar')))
 with check ((select app_privado.tem_permissao('captacao.editar') or app_privado.tem_permissao('atendimentos.editar') or app_privado.tem_permissao('talentos.editar')));
alter policy one_equipe_pessoa_editar on public.pessoas using (app_privado.one_equipe_pessoa(id) and (select app_privado.tem_permissao('captacao.editar'))) with check (app_privado.one_equipe_pessoa(id) and (select app_privado.tem_permissao('captacao.editar')));
alter policy one_equipe_consentimento_revogar on public.consentimentos using (app_privado.one_equipe_pessoa(pessoa_id) and tipo_consentimento in ('tratamento_dados','comunicacoes') and (select app_privado.tem_permissao('captacao.editar'))) with check (app_privado.one_equipe_pessoa(pessoa_id) and tipo_consentimento in ('tratamento_dados','comunicacoes') and status='revogado' and (select app_privado.tem_permissao('captacao.editar')));

CREATE OR REPLACE FUNCTION app_privado.pessoa_vinculada(p_id uuid, p_edicao boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select app_privado.usuario_ativo() and app_privado.one_escopo_pessoa(p_id) and (
 app_privado.tem_perfil('administrador') or
 exists(select 1 from public.pessoas p where p.id=p_id and app_privado.acesso_unidade(p.unidade_origem_id) and (app_privado.tem_perfil('gestor') or (p.criado_por_id=auth.uid() and (app_privado.tem_permissao('captacao.cadastrar') or app_privado.tem_permissao('talentos.cadastrar') or app_privado.tem_permissao('atendimentos.cadastrar'))))) or
 exists(select 1 from public.captacoes c where c.pessoa_id=p_id and app_privado.acesso_unidade(c.unidade_id) and (
 (c.captador_id=auth.uid() and app_privado.tem_permissao(case when p_edicao then 'captacao.editar' else 'captacao.visualizar' end)) or
 (not p_edicao and app_privado.tem_permissao('contatos.visualizar') and app_privado.tem_permissao('contatos.editar')) or
 (not p_edicao and exists(select 1 from public.agendamentos a where a.captacao_id=c.id) and app_privado.tem_permissao('recepcao.visualizar')) or
 (app_privado.tem_permissao('atendimentos.editar') and exists(select 1 from public.agendamentos a where a.captacao_id=c.id)) or app_privado.tem_perfil('gestor'))) or
 exists(select 1 from public.atendimentos a where a.pessoa_id=p_id and app_privado.acesso_unidade(a.unidade_id) and app_privado.tem_permissao(case when p_edicao then 'atendimentos.editar' else 'atendimentos.visualizar' end) and (a.avaliador_id=auth.uid() or app_privado.gestao())) or
 exists(select 1 from public.talentos t join public.pessoas p on p.id=t.pessoa_id where t.pessoa_id=p_id and app_privado.acesso_unidade(t.unidade_id) and (app_privado.tem_perfil('avaliador') or app_privado.gestao() or (app_privado.tem_perfil('operacional') and p.data_nascimento <= (current_date-interval '18 years')::date)) and app_privado.tem_permissao(case when p_edicao then 'talentos.editar' else 'talentos.visualizar' end))
 )
$function$
;

CREATE OR REPLACE FUNCTION app_privado.acesso_responsavel(p_responsavel uuid, p_edicao boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select app_privado.usuario_ativo() and app_privado.one_escopo_responsavel(p_responsavel) and (app_privado.tem_perfil('administrador') or exists(select 1 from public.responsaveis r where r.id=p_responsavel and app_privado.acesso_unidade(r.unidade_origem_id) and (app_privado.tem_perfil('gestor') or (r.criado_por_id=auth.uid() and (app_privado.tem_permissao('captacao.cadastrar') or app_privado.tem_perfil('avaliador'))))) or exists(select 1 from public.pessoas_responsaveis pr where pr.responsavel_id=p_responsavel and app_privado.acesso_documentos(pr.pessoa_id) and (not p_edicao or app_privado.pessoa_vinculada(pr.pessoa_id,true))))
$function$
;

CREATE OR REPLACE FUNCTION app_privado.one_gestao_salvar(p_usuario uuid, p_dados jsonb, p_novo boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 v_admin boolean; v_escopo text; v_individual jsonb;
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
 v_admin:=exists(select 1 from public.perfis where id=any(v_perfis) and nome='administrador');
 v_escopo:=p_dados->>'escopo_registros';
 v_individual:=p_dados->'permissoes_individuais';
 if v_escopo is not null and v_escopo not in ('perfil','proprios','equipe','todos') then raise exception 'ONE: Escopo de registros inválido.'; end if;
 if v_individual is not null then
  if jsonb_typeof(v_individual)<>'object' then raise exception 'ONE: Permissões individuais inválidas.'; end if;
  if exists(select 1 from jsonb_each(v_individual) e where jsonb_typeof(e.value)<>'boolean' or not app_privado.one_permissao_personalizavel(e.key) or not exists(select 1 from public.permissoes p where p.codigo=e.key and p.ativo)) then raise exception 'ONE: Uma permissão não pode ser personalizada.'; end if;
 end if;
 if v_admin then v_escopo:='perfil';v_individual:='{}'::jsonb; end if;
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
 if v_escopo is not null then update public.usuarios set escopo_registros=v_escopo where id=p_usuario and escopo_registros<>v_escopo; end if;
 if v_individual is not null then
  delete from public.usuarios_permissoes_individuais where usuario_id=p_usuario;
  insert into public.usuarios_permissoes_individuais(usuario_id,permissao_id,permitido)
   select p_usuario,p.id,e.value::boolean from jsonb_each(v_individual) e join public.permissoes p on p.codigo=e.key;
  insert into public.historico(usuario_id,tabela,registro_id,acao,dados_novos)
   values(ator,'usuarios',p_usuario,'UPDATE',jsonb_build_object('evento','Permissões individuais atualizadas','permissoes',v_individual,'escopo',v_escopo));
 end if;
 return p_usuario;
end
$function$
;

-- Only an active, internal supervisor with unit and recovery access can be assigned.
create function app_privado.one_supervisor_elegivel(p_usuario uuid,p_unidade uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_usuario is not null and app_privado.one_permissao_usuario(p_usuario,'agendamentos.recuperar')
 and app_privado.one_permissao_usuario(p_usuario,'agendamentos.visualizar')
 and exists(select 1 from public.usuarios_perfis up join public.perfis p on p.id=up.perfil_id and p.ativo where up.usuario_id=p_usuario and up.ativo and p.nome in ('administrador','gestor','agendador','recepcionista','avaliador','supervisor'))
 and (app_privado.membro_unidade(p_unidade,p_usuario) or exists(select 1 from public.usuarios_perfis up join public.perfis p on p.id=up.perfil_id and p.ativo where up.usuario_id=p_usuario and up.ativo and p.nome='administrador'))
$$;

CREATE OR REPLACE FUNCTION app_privado.agenda_acao(p_captacao uuid, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ator uuid:=auth.uid(); c public.captacoes%rowtype; a public.agendamentos%rowtype;
 r public.agenda_recuperacoes%rowtype; m public.agenda_motivos%rowtype;
 obs text:=btrim(coalesce(p_dados->>'observacoes','')); resultado text:=p_dados->>'resultado';
 canal text:=coalesce(p_dados->>'canal','whatsapp'); prox timestamptz; horario timestamptz;
 evento text; etapa text:='agendamento'; ag_id uuid; rec_id uuid;
 designado uuid; profissional uuid; supervisor boolean; pode_contato boolean; pode_agendar boolean; atendimento boolean;
begin
 if ator is null or app_privado.one_captador_externo() or not app_privado.acesso_captacao(p_captacao) or not app_privado.tem_permissao('agendamentos.visualizar') then raise exception 'ONE: Acesso negado.'; end if;
 select * into c from public.captacoes where id=p_captacao and captacao_original_id is null for update;
 if not found then raise exception 'ONE: Use o cadastro original da pessoa.'; end if;
 perform 1 from public.pessoas where id=c.pessoa_id for update;
 supervisor:=app_privado.tem_permissao('agendamentos.recuperar');
 pode_contato:=app_privado.tem_permissao('contatos.cadastrar');
 pode_agendar:=pode_contato and app_privado.tem_permissao('agendamentos.cadastrar');
 atendimento:=app_privado.tem_permissao('recepcao.editar') or app_privado.tem_permissao('agendamentos.editar');
 if length(obs)>2000 then raise exception 'ONE: Observações limitadas a 2.000 caracteres.'; end if;
 if c.status in ('contratado','convertido_em_talento','compareceu') then raise exception 'ONE: O atendimento já avançou para a etapa presencial.'; end if;
 if c.status='encerrado' then raise exception 'ONE: Oportunidade encerrada.'; end if;
 if nullif(p_dados->>'proximo_contato','') is not null then prox:=(p_dados->>'proximo_contato')::timestamptz; if prox<=now() then raise exception 'ONE: Informe uma data futura para o retorno.'; end if; end if;
 if nullif(p_dados->>'motivo_id','') is not null then select * into m from public.agenda_motivos where id=(p_dados->>'motivo_id')::uuid and ativo; end if;
 select * into r from public.agenda_recuperacoes where captacao_id=c.id and status in ('pendente','em_analise','reabordar') for update;
 rec_id:=r.id;
 select * into a from public.agendamentos where captacao_id=c.id and status in ('agendado','confirmado') order by created_at desc limit 1 for update;
 ag_id:=a.id;
 if r.id is not null then
  etapa:='recuperacao';
  if p_acao='assumir' then
   if not supervisor or r.encaminhado_por_id=ator or (r.supervisor_id is not null and r.supervisor_id<>ator and app_privado.one_supervisor_elegivel(r.supervisor_id,c.unidade_id)) then raise exception 'ONE: A recuperação deve ser assumida por outro supervisor autorizado.'; end if;
   update public.agenda_recuperacoes set supervisor_id=ator,status='em_analise',proximo_contato=null where id=r.id;
   evento:='Recuperação assumida pelo supervisor.';
  elsif p_acao in ('contato','agendar','reagendar','resolver','bloquear') and not(supervisor and r.supervisor_id=ator and r.encaminhado_por_id<>ator and r.status<>'pendente') then
   -- É sempre permitido registrar uma solicitação expressa de não contato.
   if not(p_acao='bloquear' and pode_contato) then raise exception 'ONE: Caso encaminhado ao supervisor; aguarde a análise.'; end if;
  end if;
 elsif p_acao in ('assumir','resolver') then raise exception 'ONE: Não há recuperação pendente.'; end if;

 if p_acao='assumir' then
  null; -- Pode analisar internamente um caso indisponível, mas não contatá-lo.
 elsif p_acao='resolver' then
  if not supervisor or obs='' then raise exception 'ONE: Informe a justificativa da resolução.'; end if;
  if resultado='devolver' then
   if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível; não devolva para nova abordagem.'; end if;
   update public.agenda_recuperacoes set status='devolvida',resolucao=obs,resolved_at=now() where id=r.id;
   update public.captacoes set status='aguardando_contato',proximo_contato=prox,responsavel_contato_id=r.encaminhado_por_id where id=c.id;
   evento:='Recuperação devolvida ao agendador. '||obs;
  elsif resultado='reabordar' then
   if prox is null then raise exception 'ONE: Selecione uma data para reabordagem.'; end if;
   if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Não programe retorno de contato indisponível.'; end if;
   update public.agenda_recuperacoes set status='reabordar',proximo_contato=prox,resolucao=obs where id=r.id;
   update public.captacoes set proximo_contato=prox where id=c.id;
   evento:='Reabordagem técnica programada. '||obs;
  elsif resultado='encerrar' then
   update public.agenda_recuperacoes set status='encerrada',resolucao=obs,resolved_at=now(),proximo_contato=null where id=r.id;
   update public.captacoes set status='encerrado',proximo_contato=null where id=c.id;
   evento:='Recuperação encerrada. '||obs;
  else raise exception 'ONE: Resultado inválido.'; end if;
 elsif p_acao in ('agendar','reagendar') then
  if not pode_agendar or (p_acao='reagendar' and not app_privado.tem_permissao('agendamentos.editar')) then raise exception 'ONE: Sem autorização para agendar.'; end if;
  if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível ou bloqueado.'; end if;
  horario:=nullif(p_dados->>'horario','')::timestamptz;
  if horario is null then raise exception 'ONE: Selecione um horário.'; end if;
  profissional:=nullif(p_dados->>'profissional_id','')::uuid;
  if profissional is not null and not (app_privado.membro_unidade(c.unidade_id,profissional) and exists(select 1 from public.usuarios where id=profissional and ativo)) then raise exception 'ONE: Profissional não pertence à unidade.'; end if;
  if a.id is not null then
   if p_acao<>'reagendar' or a.id is distinct from nullif(p_dados->>'agendamento_id','')::uuid then raise exception 'ONE: Já existe um agendamento ativo. Atualize a lista.'; end if;
   if a.data_hora_agendamento=horario then raise exception 'ONE: Escolha um horário diferente.'; end if;
   update public.agendamentos set status='reagendado',motivo_cancelamento=nullif(obs,'') where id=a.id;
  else
   select * into a from public.agendamentos aa where aa.captacao_id=c.id and aa.status in ('nao_compareceu','cancelado','reagendado') and not exists(select 1 from public.agendamentos b where b.reagendamento_anterior_id=aa.id) order by aa.created_at desc limit 1;
  end if;
  insert into public.agendamentos(captacao_id,agendador_id,data_hora_agendamento,status,observacoes,reagendamento_anterior_id,profissional_id)
  values(c.id,ator,horario,'agendado',nullif(obs,''),a.id,profissional) returning id into ag_id;
  update public.captacoes set status=case when a.id is null then 'agendado' else 'reagendado' end,proximo_contato=null,responsavel_contato_id=coalesce(responsavel_contato_id,ator) where id=c.id;
  insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes,etapa_agenda) values(c.id,ator,canal,'agendou',nullif(obs,''),etapa);
  if r.id is not null then update public.agenda_recuperacoes set status='recuperada',resolved_at=now(),proximo_contato=null,resolucao=nullif(obs,'') where id=r.id; end if;
  evento:=case when r.id is not null then 'Agendamento recuperado: ' when a.id is not null then 'Reagendado: ' else 'Agendado: ' end||to_char(horario at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI')||case when obs<>'' then '. '||obs else '' end;
 elsif p_acao in ('confirmar','compareceu','falta','cancelar','contato','bloquear') then
  if p_acao in ('confirmar','compareceu','falta','cancelar') then
   if not atendimento or a.id is null or a.id is distinct from nullif(p_dados->>'agendamento_id','')::uuid then raise exception 'ONE: Agendamento ativo não localizado ou sem autorização.'; end if;
  else
   if not pode_contato then raise exception 'ONE: Sem autorização para registrar contatos.'; end if;
  end if;
  if p_acao='confirmar' then
   if a.status<>'agendado' then raise exception 'ONE: Agendamento já confirmado.'; end if;
   update public.agendamentos set status='confirmado' where id=a.id; evento:='Agendamento confirmado.';
  elsif p_acao='compareceu' then
   if not app_privado.tem_permissao('recepcao.editar') then raise exception 'ONE: Comparecimento deve ser registrado pela recepção ou gestão.'; end if;
   if (a.data_hora_agendamento at time zone 'America/Sao_Paulo')::date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'ONE: Visita ainda não chegou à data prevista.'; end if;
   update public.agendamentos set status='compareceu',data_hora_comparecimento=now(),recepcionista_id=ator where id=a.id;
   update public.captacoes set status='compareceu',proximo_contato=null where id=c.id;
   evento:='Compareceu. Encaminhado para preenchimento da ficha na recepção.';
  else
   if p_acao in ('falta','cancelar','bloquear') or (p_acao='contato' and resultado in ('recusou','numero_invalido')) then
    if p_acao='bloquear' then select * into m from public.agenda_motivos where codigo='nao_contatar'; end if;
    if m.id is null or obs='' then raise exception 'ONE: Selecione o motivo e registre a justificativa.'; end if;
    if p_acao='falta' and a.data_hora_agendamento>now() then raise exception 'ONE: O horário da visita ainda não ocorreu.'; end if;
    if resultado='numero_invalido' and m.destino<>'invalido' then raise exception 'ONE: Selecione o motivo de telefone incorreto.'; end if;
    if a.id is not null then update public.agendamentos set status=case when p_acao='falta' then 'nao_compareceu' else 'cancelado' end,motivo_cancelamento=m.nome||': '||obs where id=a.id; end if;
    if m.destino='bloqueio' then
     insert into public.consentimentos(pessoa_id,tipo_consentimento,versao_termo,data_consentimento,usuario_registro_id,status,metodo_obtencao,referencia_evidencia) values(c.pessoa_id,'comunicacoes','registro-interno-05',now(),ator,'recusado','solicitacao_de_nao_contato',obs);
     update public.captacoes set status='encerrado',proximo_contato=null where id=c.id;
     if r.id is not null then update public.agenda_recuperacoes set status='encerrada',resolved_at=now(),proximo_contato=null,resolucao='Solicitou não receber contatos. '||obs where id=r.id; end if;
     evento:='Bloqueio de novos contatos registrado. '||obs;
    elsif m.destino='invalido' then
     update public.captacoes set status='contato_invalido',proximo_contato=null,telefone_invalidado=(select telefone_normalizado from public.pessoas where id=c.pessoa_id) where id=c.id;
     if r.id is not null then update public.agenda_recuperacoes set status='devolvida',resolved_at=now(),resolucao=obs,proximo_contato=null where id=r.id; end if;
     evento:='Telefone inválido; encaminhar para revisão cadastral. '||obs;
    else
     if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível. Revise o cadastro ou registre solicitação de não contato.'; end if;
     update public.captacoes set status=case when p_acao='falta' then 'nao_compareceu' else 'sem_interesse' end,proximo_contato=null,responsavel_contato_id=coalesce(responsavel_contato_id,ator) where id=c.id;
     if r.id is null then
      select superior_id into designado from public.usuarios where id=ator;
      if designado=ator or not app_privado.one_supervisor_elegivel(designado,c.unidade_id) then designado:=null; end if;
      insert into public.agenda_recuperacoes(captacao_id,encaminhado_por_id,motivo_id,justificativa,supervisor_id) values(c.id,ator,m.id,obs,designado) returning id into rec_id;
      if designado is not null then
       insert into public.notificacoes(usuario_id,titulo,mensagem,tipo,modulo_origem,registro_id)
       values(designado,'Nova recuperação atribuída','Há uma oportunidade aguardando sua análise em Agendamentos → Recuperação.','pendencia','agendamentos',rec_id);
      end if;
      evento:='Encaminhado para recuperação: '||m.nome||'. '||obs||case when designado is not null then ' Superior designado automaticamente.' else ' Aguardando supervisor disponível.' end;
     else
      evento:='Objeção registrada na recuperação: '||m.nome||'. '||obs;
     end if;
    end if;
    if p_acao in ('contato','bloquear') then
     insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes,motivo_agenda_id,etapa_agenda) values(c.id,ator,canal,case when m.destino='invalido' then 'numero_invalido' else 'recusou' end,obs,m.id,etapa);
    end if;
   else
    if p_acao<>'contato' or resultado is null or resultado not in ('nao_respondeu','respondeu','solicitou_retorno','demonstrou_interesse') then raise exception 'ONE: Resultado de contato inválido.'; end if;
    if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível ou bloqueado.'; end if;
    if resultado in ('nao_respondeu','solicitou_retorno') and prox is null then raise exception 'ONE: Informe a data da próxima tentativa.'; end if;
    insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes,proximo_contato,etapa_agenda)
    values(c.id,ator,canal,resultado,nullif(obs,''),prox,etapa);
    update public.captacoes set status=case when a.id is not null or r.id is not null then status when resultado='nao_respondeu' then 'sem_retorno' else 'em_contato' end,responsavel_contato_id=coalesce(responsavel_contato_id,ator),proximo_contato=prox where id=c.id;
    if r.id is not null then update public.agenda_recuperacoes set proximo_contato=prox where id=r.id; end if;
    evento:='Contato: '||case resultado when 'nao_respondeu' then 'Não respondeu' when 'respondeu' then 'Respondeu' when 'solicitou_retorno' then 'Solicitou retorno' else 'Demonstrou interesse' end||case when obs<>'' then '. '||obs else '' end;
   end if;
  end if;
 else raise exception 'ONE: Operação inválida.'; end if;
 insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao,agendamento_id,recuperacao_id) values(c.id,ator,p_acao,evento,ag_id,rec_id);
 return jsonb_build_object('ok',true,'mensagem',evento,'agendamento_id',ag_id,'recuperacao_id',rec_id);
exception when raise_exception then
 if sqlerrm like 'ONE:%' then return jsonb_build_object('ok',false,'mensagem',substr(sqlerrm,6)); end if; raise;
 when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('ok',false,'mensagem','Dados inválidos. Confira os campos.');
 when unique_violation then return jsonb_build_object('ok',false,'mensagem','Outra operação alterou o cadastro. Atualize a lista.');
end $function$
;

CREATE OR REPLACE FUNCTION app_privado.agenda_contato(p_captacao uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pessoas%rowtype; menor boolean; disponivel boolean;
begin
 if auth.uid() is null or app_privado.one_captador_externo() or not app_privado.acesso_captacao(p_captacao) or not app_privado.tem_permissao('contatos.visualizar') then raise exception 'Acesso negado'; end if;
 select pp.* into p from public.captacoes c join public.pessoas pp on pp.id=c.pessoa_id where c.id=p_captacao;
 menor:=p.data_nascimento>((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date;
 disponivel:=app_privado.agenda_contato_disponivel(p.id) and not exists(select 1 from public.agenda_recuperacoes rr where rr.captacao_id=p_captacao and rr.status in ('pendente','em_analise','reabordar') and (rr.status='pendente' or rr.supervisor_id is distinct from auth.uid() or not app_privado.tem_permissao('agendamentos.recuperar')));
 return jsonb_build_object('disponivel',disponivel,'telefone',case when disponivel then p.telefone_normalizado end,'menor',menor);
end $function$
;

revoke all on function app_privado.one_permissao_personalizavel(text),app_privado.one_permissao_usuario(uuid,text),app_privado.one_supervisor_elegivel(uuid,uuid) from public,anon,authenticated;
revoke all on function app_privado.one_minhas_permissoes(),public.one_minhas_permissoes(),app_privado.one_escopo_atual(),app_privado.one_ator_escopo(uuid),app_privado.one_escopo_captacao(uuid),app_privado.one_escopo_pessoa(uuid),app_privado.one_escopo_responsavel(uuid),app_privado.one_leitura_operacional() from public,anon,authenticated;
grant execute on function app_privado.one_minhas_permissoes(),public.one_minhas_permissoes(),app_privado.one_escopo_captacao(uuid),app_privado.one_escopo_pessoa(uuid),app_privado.one_escopo_responsavel(uuid),app_privado.one_leitura_operacional() to authenticated;
commit;
