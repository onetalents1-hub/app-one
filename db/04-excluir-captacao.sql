-- Administrative deletion: preview the complete affected operational scope,
-- revalidate it in the same transaction as deletion, keep only a non-PII audit.
-- Formalized/closed processes and documents/consents are deliberately protected.
create or replace function app_privado.one_excluir_captacao(
 p_captacao uuid, p_acao text, p_confirmacao text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 ator uuid:=auth.uid();
 c public.captacoes%rowtype;
 caps uuid[]; agendas uuid[]; recus uuid[]; atends uuid[]; visitas uuid[];
 propos uuid[]; contatos_ uuid[]; correcoes uuid[]; ev_agenda uuid[]; ev_rec uuid[]; ev_neg uuid[];
 vinculos uuid[]:=array[]::uuid[]; resps uuid[]:=array[]::uuid[]; alvos uuid[];
 remover_pessoa boolean:=false; tem_outros boolean; bloqueios text[]:=array[]::text[];
 contagens jsonb; previsao jsonb; token text; estado jsonb;
begin
 if ator is null or not app_privado.usuario_ativo() or not app_privado.tem_perfil('administrador')
    or not app_privado.tem_permissao('captacao.editar') then
  raise exception 'ONE: Exclusão disponível somente ao administrador autorizado.' using errcode='42501';
 end if;
 if p_captacao is null or p_acao is null or p_acao not in ('prever','excluir') then
  raise exception 'ONE: Operação inválida.';
 end if;
 -- Serialize with the capture creation/reapproach command. Other writes touching
 -- these records use ordinary FK/row locks; any race/error rolls back the whole RPC.
 if p_acao='excluir' then
  perform pg_advisory_xact_lock(hashtextextended('one_talents_registro_captacao',0));
  select * into c from public.captacoes where id=p_captacao for update;
 else
  select * into c from public.captacoes where id=p_captacao;
 end if;
 if not found then return jsonb_build_object('resultado','nao_encontrado'); end if;
 if not app_privado.one_escopo_captacao(c.id) then
  raise exception 'ONE: Sem acesso à captação.' using errcode='42501';
 end if;
 if p_acao='excluir' then perform 1 from public.pessoas where id=c.pessoa_id for update; end if;
 with recursive cadeia(id) as (
  select c.id union select filho.id from public.captacoes filho join cadeia pai on filho.captacao_original_id=pai.id
 ) select coalesce(array_agg(id order by id),array[]::uuid[]) into caps from cadeia;
 if p_acao='excluir' then perform 1 from public.captacoes where id=any(caps) order by id for update; end if;
 select coalesce(array_agg(id order by id),array[]::uuid[]) into agendas from public.agendamentos where captacao_id=any(caps);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into recus from public.agenda_recuperacoes where captacao_id=any(caps);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into atends from public.atendimentos where captacao_id=any(caps);
 if p_acao='excluir' then
  perform 1 from public.agendamentos where id=any(agendas) order by id for update;
  perform 1 from public.agenda_recuperacoes where id=any(recus) order by id for update;
  perform 1 from public.atendimentos where id=any(atends) order by id for update;
 end if;
 select coalesce(array_agg(id order by id),array[]::uuid[]) into visitas
 from app_privado.recepcao_visitas where captacao_id=any(caps) or agendamento_id=any(agendas) or atendimento_id=any(atends);
 if p_acao='excluir' then
  perform 1 from app_privado.recepcao_visitas where id=any(visitas) order by id for update;
  perform 1 from app_privado.negociacoes where visita_id=any(visitas) order by visita_id for update;
 end if;
 select coalesce(array_agg(id order by id),array[]::uuid[]) into propos from app_privado.negociacao_propostas where visita_id=any(visitas);
 if p_acao='excluir' then perform 1 from app_privado.negociacao_propostas where id=any(propos) order by id for update; end if;
 select coalesce(array_agg(id order by id),array[]::uuid[]) into contatos_ from public.contatos where captacao_id=any(caps);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into correcoes from public.captacoes_solicitacoes_correcao where captacao_id=any(caps);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into ev_agenda from public.agenda_eventos where captacao_id=any(caps) or agendamento_id=any(agendas) or recuperacao_id=any(recus);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into ev_rec from app_privado.recepcao_eventos where visita_id=any(visitas);
 select coalesce(array_agg(id order by id),array[]::uuid[]) into ev_neg from app_privado.negociacao_eventos where visita_id=any(visitas) or proposta_id=any(propos);
 -- Protect any signed/accepted/converted process (including future contracts).
 if exists(select 1 from public.captacoes where id=any(caps) and status in ('contratado','convertido_em_talento'))
    or exists(select 1 from app_privado.negociacoes where visita_id=any(visitas) and status='fechado')
    or exists(select 1 from app_privado.negociacao_propostas where id=any(propos) and status='aceita')
    or exists(select 1 from app_privado.recepcao_visitas where id=any(visitas) and resultado='fechamento') then
  bloqueios:=array_append(bloqueios,'fechamento');
 end if;
 tem_outros:=exists(select 1 from public.captacoes where pessoa_id=c.pessoa_id and not(id=any(caps)))
    or exists(select 1 from app_privado.recepcao_visitas where pessoa_id=c.pessoa_id and not(id=any(visitas)))
    or exists(select 1 from public.atendimentos where pessoa_id=c.pessoa_id and not(id=any(atends)));
 -- A reapproach alone never deletes the underlying person. For an original,
 -- preserve independent workflows and never erase formal documents/opt-outs.
 if c.captacao_original_id is null then
  if exists(select 1 from public.talentos where pessoa_id=c.pessoa_id) then bloqueios:=array_append(bloqueios,'talento'); end if;
  if exists(select 1 from public.arquivos where pessoa_id=c.pessoa_id) then bloqueios:=array_append(bloqueios,'documentos'); end if;
  if exists(select 1 from public.consentimentos where pessoa_id=c.pessoa_id) then bloqueios:=array_append(bloqueios,'autorizacoes_restricoes'); end if;
 end if;
 remover_pessoa:=c.captacao_original_id is null and not tem_outros and cardinality(bloqueios)=0;
 if remover_pessoa then
  select coalesce(array_agg(id order by id),array[]::uuid[]) into vinculos from public.pessoas_responsaveis where pessoa_id=c.pessoa_id;
  if p_acao='excluir' then
    perform 1 from public.responsaveis where id in(select responsavel_id from public.pessoas_responsaveis where pessoa_id=c.pessoa_id) order by id for update;
  end if;
  select coalesce(array_agg(r.id order by r.id),array[]::uuid[]) into resps from public.responsaveis r
  where exists(select 1 from public.pessoas_responsaveis pr where pr.pessoa_id=c.pessoa_id and pr.responsavel_id=r.id)
    and not exists(select 1 from public.pessoas_responsaveis pr where pr.pessoa_id<>c.pessoa_id and pr.responsavel_id=r.id);
 end if;
 alvos:=caps||agendas||recus||atends||visitas||propos||contatos_||correcoes||ev_agenda||ev_rec||ev_neg||vinculos||resps
       ||case when remover_pessoa then array[c.pessoa_id] else array[]::uuid[] end;
 contagens:=jsonb_build_object(
  'captacoes',cardinality(caps),'reabordagens',(select count(*) from public.captacoes where id=any(caps) and captacao_original_id is not null),
  'contatos',cardinality(contatos_),'agendamentos',cardinality(agendas),'recuperacoes',cardinality(recus),
  'recepcoes',cardinality(visitas),'atendimentos',cardinality(atends),'negociacoes',(select count(*) from app_privado.negociacoes where visita_id=any(visitas)),
  'propostas',cardinality(propos),'correcoes',cardinality(correcoes),
  'eventos',cardinality(ev_agenda)+cardinality(ev_rec)+cardinality(ev_neg),'notificacoes',(select count(*) from public.notificacoes where registro_id=any(alvos)),
  'responsaveis',cardinality(resps));
 estado:=jsonb_build_object(
  'captacoes',(select jsonb_agg(jsonb_build_array(id,status,updated_at) order by id) from public.captacoes where id=any(caps)),
  'agendamentos',(select jsonb_agg(jsonb_build_array(id,status,updated_at) order by id) from public.agendamentos where id=any(agendas)),
  'recepcoes',(select jsonb_agg(jsonb_build_array(id,status,resultado,updated_at) order by id) from app_privado.recepcao_visitas where id=any(visitas)),
  'negociacoes',(select jsonb_agg(jsonb_build_array(visita_id,status,atualizado_em) order by visita_id) from app_privado.negociacoes where visita_id=any(visitas)),
  'propostas',(select jsonb_agg(jsonb_build_array(id,status) order by id) from app_privado.negociacao_propostas where id=any(propos)));
 previsao:=jsonb_build_object('resultado','previsao','permitido',cardinality(bloqueios)=0,'bloqueios',to_jsonb(bloqueios),
   'tipo',case when c.captacao_original_id is null then 'primeira' else 'reabordagem' end,
   'status',c.status,'contagens',contagens,'excluir_pessoa',remover_pessoa);
 token:=md5((previsao||jsonb_build_object('alvos',to_jsonb(alvos),'estado',estado))::text);
 previsao:=previsao||jsonb_build_object('confirmacao',token);
 if p_acao='prever' then return previsao; end if;
 if cardinality(bloqueios)>0 then return previsao||jsonb_build_object('resultado','bloqueado'); end if;
 if p_confirmacao is distinct from token then return previsao||jsonb_build_object('resultado','alterado'); end if;
 -- All deletes execute atomically, in dependency order. No destructive direct grants.
 delete from app_privado.negociacao_eventos where id=any(ev_neg);
 delete from app_privado.negociacao_propostas where id=any(propos);
 delete from app_privado.negociacoes where visita_id=any(visitas);
 delete from app_privado.recepcao_eventos where id=any(ev_rec);
 delete from app_privado.recepcao_visitas where id=any(visitas);
 delete from public.agenda_eventos where id=any(ev_agenda);
 delete from public.agenda_recuperacoes where id=any(recus);
 delete from public.atendimentos where id=any(atends);
 delete from public.agendamentos where id=any(agendas);
 delete from public.contatos where id=any(contatos_);
 delete from public.captacoes_solicitacoes_correcao where id=any(correcoes);
 delete from public.captacoes where id=any(caps);
 if remover_pessoa then
  delete from public.pessoas_responsaveis where id=any(vinculos);
  delete from public.responsaveis where id=any(resps);
  delete from public.pessoas where id=c.pessoa_id;
 end if;
 delete from public.notificacoes where registro_id=any(alvos);
 delete from public.historico where registro_id=any(alvos);
 -- Retain only actor, time, target ID and aggregate counts, not the erased personal data.
 insert into public.historico(usuario_id,tabela,registro_id,acao,dados_novos)
 values(ator,'captacoes',p_captacao,'DELETE',jsonb_build_object('exclusao_administrativa',true,'contagens',contagens,'pessoa_excluida',remover_pessoa));
 return jsonb_build_object('resultado','excluido','contagens',contagens,'pessoa_excluida',remover_pessoa);
end $$;
revoke all on function app_privado.one_excluir_captacao(uuid,text,text) from public,anon;
grant execute on function app_privado.one_excluir_captacao(uuid,text,text) to authenticated;
create or replace function public.excluir_captacao(p_captacao uuid,p_acao text,p_confirmacao text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select app_privado.one_excluir_captacao(p_captacao,p_acao,p_confirmacao)
$$;
revoke all on function public.excluir_captacao(uuid,text,text) from public,anon;
grant execute on function public.excluir_captacao(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
