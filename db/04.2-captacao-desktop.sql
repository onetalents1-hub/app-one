-- Desktop: team-only, scoped indicators and paginated IDs; no personal contact payload.
create or replace function app_privado.one_desktop_captacao(
 p_inicio date,p_fim date,p_local uuid default null,p_captador uuid default null,
 p_busca text default null,p_status text default null,p_tipo text default null,
 p_metrica text default null,p_limite integer default 50,p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not app_privado.usuario_ativo() or not app_privado.tem_permissao('captacao.visualizar') or not app_privado.one_equipe_captacao() then
  raise exception 'ONE: Acesso não autorizado.';
 end if;
 if p_inicio is null or p_fim is null or p_inicio>p_fim or p_limite is null or p_limite<1 or p_limite>51 or p_offset is null or p_offset<0 then
  raise exception 'ONE: Filtros inválidos.';
 end if;
 with base as (
  select c.id,c.captador_id,c.local_captacao_id,c.data_captacao,c.pessoa_id,
   c.captacao_original_id is null as primeira,o.id as original,o.status,
   c.status as status_registro
  from public.captacoes c join public.captacoes o on o.id=coalesce(c.captacao_original_id,c.id)
  where app_privado.acesso_captacao(c.id) and app_privado.one_escopo_captacao(c.id)
    and c.data_captacao >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
    and c.data_captacao < ((p_fim+1)::timestamp at time zone 'America/Sao_Paulo')
    and (p_local is null or c.local_captacao_id=p_local)
    and (p_captador is null or c.captador_id=p_captador)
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
   exists(select 1 from app_privado.mobile_whatsapp_solicitacoes w where w.captacao_id=b.id and w.captador_id=b.captador_id) as solicitado
  from base b
 ), etapas as (
  select f.*, (agendamento or status in ('agendado','reagendado','compareceu','nao_compareceu','contratado','convertido_em_talento') or visita or avaliacao or fechamento) as a,
  (visita or avaliacao or fechamento or status in ('compareceu','contratado','convertido_em_talento')) as v,
  (avaliacao or fechamento) as av, (status='contratado') as ct from fatos f
 )

 , indicadores as (
 select *, (tentativa or resposta or a) as tentou, (resposta or a) as respondeu,
  (fechamento or ct) as fechou,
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
   when resposta then 'contatado' when tentativa then 'aguardando_resposta' else 'nao_abordado' end as situacao
 from etapas
 ), numeros as (
 select count(*) filter(where primeira) total,count(*) filter(where not primeira) reabordagens,
 count(*) filter(where primeira and a) agendamentos,count(*) filter(where primeira and v) comparecimentos,
 count(*) filter(where primeira and fechou) fechamentos,count(*) filter(where primeira and ct) contratos,
 count(*) filter(where primeira and situacao='nao_abordado') nao_contatadas,
 count(*) filter(where primeira and situacao='aguardando_resposta') aguardando,
 count(*) filter(where primeira and respondeu) responderam
 from indicadores
 ), equipe as (
 select i.captador_id,coalesce(u.nome_completo,'Colaborador vinculado') nome,
 count(*) filter(where primeira) total,count(*) filter(where not primeira) reabordagens,
 count(*) filter(where primeira and a) agendamentos,count(*) filter(where primeira and v) comparecimentos,
 count(*) filter(where primeira and fechou) fechamentos
 from indicadores i left join public.usuarios u on u.id=i.captador_id group by i.captador_id,u.nome_completo
 ), locais as (
 select i.local_captacao_id,concat_ws(' — ',l.nome_local,nullif(l.identificacao_unidade,''),l.cidade) nome,
 count(*) filter(where primeira) total,count(*) filter(where not primeira) reabordagens,
 count(*) filter(where primeira and a) agendamentos,count(*) filter(where primeira and v) comparecimentos,
 count(*) filter(where primeira and fechou) fechamentos
 from indicadores i join public.locais_captacao l on l.id=i.local_captacao_id group by i.local_captacao_id,l.nome_local,l.identificacao_unidade,l.cidade
 ), filtrados as (
 select i.* from indicadores i join public.pessoas p on p.id=i.pessoa_id
 where (p_status is null or p_status=i.situacao)
 and (p_tipo is null or (p_tipo='primeira' and primeira) or (p_tipo='reabordagem' and not primeira))
 and (p_metrica is null or (primeira and (p_metrica='total' or
  (p_metrica='agendamentos' and a) or (p_metrica='comparecimentos' and v) or
  (p_metrica='fechamentos' and fechou) or (p_metrica='contratos' and ct) or
  (p_metrica='nao_contatadas' and situacao='nao_abordado') or
  (p_metrica='aguardando' and situacao='aguardando_resposta') or
  (p_metrica='responderam' and respondeu))))
 and (nullif(btrim(p_busca),'') is null or strpos(lower(p.nome_completo),lower(btrim(p_busca)))>0 or (
  length(regexp_replace(p_busca,'[^0-9]','','g'))>=3 and p.ativo
  and not exists(select 1 from (select distinct on(co.tipo_consentimento) co.tipo_consentimento,co.status from public.consentimentos co where co.pessoa_id=p.id and co.tipo_consentimento in ('tratamento_dados','comunicacoes') order by co.tipo_consentimento,coalesce(co.data_revogacao,co.data_consentimento,'-infinity'::timestamptz) desc,co.id desc) ultimos where ultimos.status<>'concedido')
  and strpos(regexp_replace(coalesce(p.telefone,''),'[^0-9]','','g'),regexp_replace(p_busca,'[^0-9]','','g'))>0))
 ), pagina as (
 select id,situacao,solicitado, data_captacao, original, status_registro, tentou,respondeu
 from filtrados order by data_captacao desc,id desc limit p_limite offset p_offset
 )
 select jsonb_build_object('resumo',(select to_jsonb(n) from numeros n),
 'equipe',(select coalesce(jsonb_agg(to_jsonb(e) order by e.total desc,e.nome),'[]'::jsonb) from equipe e),
 'locais',(select coalesce(jsonb_agg(to_jsonb(l) order by l.total desc,l.nome),'[]'::jsonb) from locais l),
 'quantidade',(select count(*) from filtrados),
 'registros',(select coalesce(jsonb_agg(to_jsonb(p) order by p.data_captacao desc,p.id desc),'[]'::jsonb) from pagina p)) into result;
 return result;
end $$;
create or replace function public.desktop_captacao(p_inicio date,p_fim date,p_local uuid default null,p_captador uuid default null,p_busca text default null,p_status text default null,p_tipo text default null,p_metrica text default null,p_limite integer default 50,p_offset integer default 0)
returns jsonb language sql stable set search_path='' as $$ select app_privado.one_desktop_captacao(p_inicio,p_fim,p_local,p_captador,p_busca,p_status,p_tipo,p_metrica,p_limite,p_offset) $$;
revoke all on function app_privado.one_desktop_captacao(date,date,uuid,uuid,text,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function app_privado.one_desktop_captacao(date,date,uuid,uuid,text,text,text,text,integer,integer) to authenticated;
revoke all on function public.desktop_captacao(date,date,uuid,uuid,text,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.desktop_captacao(date,date,uuid,uuid,text,text,text,text,integer,integer) to authenticated;

-- Read-only history, limited to operational events and configured reason labels.
create or replace function app_privado.one_desktop_historico(p_captacao uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with base as (
 select c.id,coalesce(c.captacao_original_id,c.id) original,c.data_captacao,c.status
 from public.captacoes c
 where c.id=p_captacao and auth.uid() is not null and app_privado.usuario_ativo()
 and app_privado.tem_permissao('captacao.visualizar')
 and ((c.captador_id=auth.uid() and app_privado.acesso_unidade(c.unidade_id))
 or (app_privado.one_equipe_captacao() and app_privado.acesso_captacao(c.id) and app_privado.one_escopo_captacao(c.id)))
 ), eventos as (
 select b.data_captacao data,'captação' tipo,b.status situacao,null::text motivo from base b
 union all select ct.data_contato,'contato',ct.resultado,m.nome from base b join public.contatos ct on ct.captacao_id=b.original left join public.agenda_motivos m on m.id=ct.motivo_agenda_id
 union all select a.data_hora_agendamento,'agendamento',a.status,null from base b join public.agendamentos a on a.captacao_id=b.original
 union all select a.data_hora_comparecimento,'comparecimento','compareceu',null from base b join public.agendamentos a on a.captacao_id=b.original where a.data_hora_comparecimento is not null
 union all select v.chegada,'recepção',v.status,null from base b join app_privado.recepcao_visitas v on v.captacao_id=b.original
 union all select n.atualizado_em,'negociação',n.status,null from base b join app_privado.recepcao_visitas v on v.captacao_id=b.original join app_privado.negociacoes n on n.visita_id=v.id
 union all select r.created_at,'recuperação',r.status,m.nome from base b join public.agenda_recuperacoes r on r.captacao_id=b.original left join public.agenda_motivos m on m.id=r.motivo_id
 )
 select case when exists(select 1 from base) then jsonb_build_object('eventos',coalesce((select jsonb_agg(to_jsonb(x) order by x.data desc) from (select * from eventos order by data desc limit 200)x),'[]'::jsonb)) else null end
$$;
create or replace function public.desktop_historico_captacao(p_captacao uuid) returns jsonb language sql stable set search_path='' as $$ select app_privado.one_desktop_historico(p_captacao) $$;
revoke all on function app_privado.one_desktop_historico(uuid) from public,anon,authenticated;
grant execute on function app_privado.one_desktop_historico(uuid) to authenticated;
revoke all on function public.desktop_historico_captacao(uuid) from public,anon,authenticated;
grant execute on function public.desktop_historico_captacao(uuid) to authenticated;
