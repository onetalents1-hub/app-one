-- Module 04.1: read-only attribution and temporary WhatsApp handoff.
-- Private append-only log: a request is not a confirmed delivery.
create table if not exists app_privado.mobile_whatsapp_solicitacoes (
 id uuid primary key default gen_random_uuid(),
 captacao_id uuid not null references public.captacoes(id) on delete cascade,
 captador_id uuid not null,
 solicitado_em timestamptz not null default now()
);
alter table app_privado.mobile_whatsapp_solicitacoes enable row level security;
revoke all on app_privado.mobile_whatsapp_solicitacoes from public,anon,authenticated;
create index if not exists one_mobile_whatsapp_captacao_idx on app_privado.mobile_whatsapp_solicitacoes(captacao_id,captador_id);

CREATE OR REPLACE FUNCTION app_privado.one_mobile_whatsapp_lista(p_dia date, p_captacao uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with proprias as (
  select c.id,c.data_captacao,c.observacoes,
   case when c.captacao_original_id is null then 'primeira' else 'reabordagem' end as tipo,
   p.nome_completo, extract(year from age(p_dia,p.data_nascimento))::integer as idade,
   p.telefone, concat_ws(' — ',l.nome_local,nullif(l.identificacao_unidade,'')) as local_nome,
   resp.nome_completo as responsavel,
   (p.ativo and nullif(btrim(p.telefone),'') is not null
     and not exists(select 1 from (select distinct on (co.tipo_consentimento) co.tipo_consentimento,co.status from public.consentimentos co where co.pessoa_id=p.id and co.tipo_consentimento in ('tratamento_dados','comunicacoes') order by co.tipo_consentimento,coalesce(co.data_revogacao,co.data_consentimento,'-infinity'::timestamptz) desc,co.id desc) ultimos where ultimos.status<>'concedido')
     and (p.data_nascimento<=(p_dia-interval '18 years')::date or resp.nome_completo is not null)) as disponivel
  from public.captacoes c
  join public.pessoas p on p.id=c.pessoa_id
  join public.locais_captacao l on l.id=c.local_captacao_id
  left join lateral (
   select r.nome_completo
    from public.pessoas_responsaveis pr join public.responsaveis r on r.id=pr.responsavel_id
    where p.data_nascimento>(p_dia-interval '18 years')::date
      and pr.pessoa_id=p.id and pr.ativo and pr.responsabilidade_legal
      and app_privado.one_normalizar_telefone(r.telefone)=app_privado.one_normalizar_telefone(p.telefone)
    order by pr.responsavel_principal desc,pr.id limit 1
  ) resp on true
  where auth.uid() is not null and app_privado.usuario_ativo() and app_privado.tem_permissao('captacao.visualizar')
    and c.captador_id=auth.uid() and app_privado.acesso_unidade(c.unidade_id)
    and p_dia is not null and p_dia<=(now() at time zone 'America/Sao_Paulo')::date
    and (p_captacao is null or c.id=p_captacao)
    and (p_captacao is not null or not exists(select 1 from app_privado.mobile_whatsapp_solicitacoes w where w.captacao_id=c.id and w.captador_id=auth.uid()))
    and c.data_captacao >= (p_dia::timestamp at time zone 'America/Sao_Paulo')
    and c.data_captacao < ((p_dia+1)::timestamp at time zone 'America/Sao_Paulo')
 )
 select jsonb_build_object('registros',coalesce(jsonb_agg(jsonb_build_object(
  'captacao_id',id,'nome_completo',nome_completo,'idade',idade,'telefone',telefone,'responsavel',responsavel,'local_nome',local_nome,'observacoes',observacoes,'tipo',tipo
 ) order by data_captacao,id) filter(where disponivel),'[]'::jsonb),'omitidos',count(*) filter(where disponivel is not true))
 from proprias
$function$;

create or replace function app_privado.one_mobile_whatsapp_registrar(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n integer; inserted integer;
begin
 if auth.uid() is null or not app_privado.usuario_ativo() or not app_privado.tem_permissao('captacao.visualizar') then raise exception 'ONE: Acesso não autorizado.'; end if;
 if p_ids is null or cardinality(p_ids)=0 or cardinality(p_ids)>200 then raise exception 'ONE: Lista inválida.'; end if;
 select count(distinct x) into n from unnest(p_ids) x;
 if n<>cardinality(p_ids) then raise exception 'ONE: Lista inválida.'; end if;
 insert into app_privado.mobile_whatsapp_solicitacoes(captacao_id,captador_id)
 select c.id,auth.uid() from public.captacoes c where c.id=any(p_ids) and c.captador_id=auth.uid() and app_privado.acesso_unidade(c.unidade_id);
 get diagnostics inserted=row_count;
 if inserted<>n then raise exception 'ONE: Lista não autorizada.'; end if;
 return jsonb_build_object('registrados',inserted);
end $$;

-- Stages of owned records; the original capture is the attribution anchor.
create or replace function app_privado.one_mobile_etapas(p_inicio date,p_fim date,p_ids uuid[] default null)
returns table(captacao_id uuid,primeira boolean,tentou boolean,respondeu boolean,agendou boolean,compareceu boolean,avaliou boolean,fechou boolean,contratou boolean,situacao text,whatsapp_solicitado boolean)
language sql stable security definer set search_path='' as $$
 with base as (
  select c.id,c.captacao_original_id is null as primeira,o.id as original,o.status
  from public.captacoes c join public.captacoes o on o.id=coalesce(c.captacao_original_id,c.id)
  where auth.uid() is not null and app_privado.usuario_ativo() and app_privado.tem_permissao('captacao.visualizar')
   and c.captador_id=auth.uid() and app_privado.acesso_unidade(c.unidade_id)
   and (p_ids is null or c.id=any(p_ids))
   and (p_inicio is null or (c.data_captacao at time zone 'America/Sao_Paulo')::date>=p_inicio)
   and (p_fim is null or (c.data_captacao at time zone 'America/Sao_Paulo')::date<=p_fim)
 ), fatos as (
  select b.*,exists(select 1 from public.contatos ct where ct.captacao_id=b.original) as tentativa,
   exists(select 1 from public.contatos ct where ct.captacao_id=b.original and ct.resultado in ('respondeu','solicitou_retorno','demonstrou_interesse','agendou','recusou')) as resposta,
   exists(select 1 from public.agendamentos a where a.captacao_id=b.original) as agendamento,
   exists(select 1 from public.agendamentos a where a.captacao_id=b.original and (a.status='compareceu' or a.data_hora_comparecimento is not null)) or exists(select 1 from app_privado.recepcao_visitas v where v.captacao_id=b.original) as visita,
   exists(select 1 from public.atendimentos a where a.captacao_id=b.original and a.tipo_atendimento='avaliacao' and a.data_hora_fim is not null) as avaliacao,
   exists(select 1 from app_privado.recepcao_visitas v join app_privado.negociacoes n on n.visita_id=v.id where v.captacao_id=b.original and n.status='fechado') as fechamento,
   (select a.status from public.agendamentos a where a.captacao_id=b.original order by a.created_at desc,a.id desc limit 1) as ag_status,
   (select n.status from app_privado.recepcao_visitas v join app_privado.negociacoes n on n.visita_id=v.id where v.captacao_id=b.original order by n.atualizado_em desc,n.visita_id desc limit 1) as neg_status,
   exists(select 1 from public.agenda_recuperacoes r where r.captacao_id=b.original and r.status in ('pendente','em_analise','reabordar')) as recuperar,
   exists(select 1 from app_privado.mobile_whatsapp_solicitacoes w where w.captacao_id=b.id and w.captador_id=auth.uid()) as solicitado
  from base b
 ), etapas as (
  select f.*, (agendamento or status in ('agendado','reagendado','compareceu','nao_compareceu','contratado','convertido_em_talento') or visita or avaliacao or fechamento) as a,
  (visita or avaliacao or fechamento or status in ('compareceu','contratado','convertido_em_talento')) as v,
  (avaliacao or fechamento) as av, (status='contratado') as ct from fatos f
 )
 select id,primeira,(tentativa or resposta or a),(resposta or a),a,v,av,(fechamento or ct),ct,
  case when ct then 'contrato_registrado' when fechamento then 'fechamento_comercial'
   when neg_status in ('recuperacao','em_recuperacao','reabordagem') then 'reabordagem'
   when neg_status in ('encerrado','nao_contatar') then 'sem_fechamento'
   when neg_status in ('aguardando_decisao','aguardando_responsavel','em_negociacao') then 'em_negociacao'
   when av then 'avaliacao_realizada' when v then 'compareceu'
   when ag_status in ('agendado','confirmado') then 'agendado'
   when status='nao_compareceu' or ag_status='nao_compareceu' then 'nao_compareceu'
   when ag_status='cancelado' then 'cancelado'
   when recuperar then 'reabordagem'
   when status in ('sem_interesse','encerrado','contato_invalido') then status
   when resposta then 'contatado' when tentativa then 'aguardando_resposta' else 'nao_abordado' end,
  solicitado from etapas
$$;
create or replace function app_privado.one_mobile_resultados(p_inicio date,p_fim date) returns jsonb
language sql stable security definer set search_path='' as $$
 with e as (select * from app_privado.one_mobile_etapas(p_inicio,p_fim,null)), s as (
 select count(*) filter(where primeira) as total,count(*) filter(where not primeira) as reabordagens,
 count(*) filter(where primeira and tentou) as tentativas,count(*) filter(where primeira and respondeu) as contatos,
 count(*) filter(where primeira and agendou) as agendamentos,count(*) filter(where primeira and compareceu) as comparecimentos,
 count(*) filter(where primeira and avaliou) as avaliacoes,count(*) filter(where primeira and fechou) as fechamentos,
 count(*) filter(where primeira and contratou) as contratos from e
 ) select to_jsonb(s)||jsonb_build_object('situacoes',(select coalesce(jsonb_object_agg(situacao,n),'{}'::jsonb) from (select situacao,count(*) n from e where primeira group by situacao) q)) from s
$$;
create or replace function public.mobile_resultados(p_inicio date,p_fim date) returns jsonb language sql stable set search_path='' as $$ select app_privado.one_mobile_resultados(p_inicio,p_fim) $$;
create or replace function public.mobile_situacoes(p_ids uuid[]) returns jsonb language sql stable set search_path='' as $$ select coalesce(jsonb_agg(jsonb_build_object('captacao_id',captacao_id,'situacao',situacao,'whatsapp_solicitado',whatsapp_solicitado)),'[]'::jsonb) from app_privado.one_mobile_etapas(null,null,p_ids) where p_ids is not null and cardinality(p_ids)<=100 $$;
create or replace function public.mobile_whatsapp_lista(p_dia date,p_captacao uuid default null) returns jsonb language sql stable set search_path='' as $$ select app_privado.one_mobile_whatsapp_lista(p_dia,p_captacao) $$;
create or replace function public.mobile_whatsapp_registrar(p_ids uuid[]) returns jsonb language sql set search_path='' as $$ select app_privado.one_mobile_whatsapp_registrar(p_ids) $$;
revoke all on function app_privado.one_mobile_whatsapp_lista(date,uuid) from public,anon,authenticated;
grant execute on function app_privado.one_mobile_whatsapp_lista(date,uuid) to authenticated;
revoke all on function app_privado.one_mobile_whatsapp_registrar(uuid[]) from public,anon,authenticated;
grant execute on function app_privado.one_mobile_whatsapp_registrar(uuid[]) to authenticated;
revoke all on function app_privado.one_mobile_etapas(date,date,uuid[]) from public,anon,authenticated;
grant execute on function app_privado.one_mobile_etapas(date,date,uuid[]) to authenticated;
revoke all on function app_privado.one_mobile_resultados(date,date) from public,anon,authenticated;
grant execute on function app_privado.one_mobile_resultados(date,date) to authenticated;
revoke all on function public.mobile_resultados(date,date) from public,anon,authenticated;
grant execute on function public.mobile_resultados(date,date) to authenticated;
revoke all on function public.mobile_situacoes(uuid[]) from public,anon,authenticated;
grant execute on function public.mobile_situacoes(uuid[]) to authenticated;
revoke all on function public.mobile_whatsapp_lista(date,uuid) from public,anon,authenticated;
grant execute on function public.mobile_whatsapp_lista(date,uuid) to authenticated;
revoke all on function public.mobile_whatsapp_registrar(uuid[]) from public,anon,authenticated;
grant execute on function public.mobile_whatsapp_registrar(uuid[]) to authenticated;
