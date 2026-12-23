-- Ajustes de auditoria e de recuperação: indisponibilidade não impede análise interna.
alter table public.captacoes add column telefone_invalidado text;
create or replace function app_privado.agenda_contato_disponivel(p_pessoa uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pessoas p where p.id=p_pessoa and p.ativo
 and coalesce(p.telefone_normalizado,'') ~ '^55[1-9][0-9]{9,10}$'
 and not exists(select 1 from public.captacoes ci where ci.pessoa_id=p.id and ci.status='contato_invalido' and ci.telefone_invalidado=p.telefone_normalizado)
 and not exists(select 1 from (select distinct on (tipo_consentimento) tipo_consentimento,status from public.consentimentos
 where pessoa_id=p.id and tipo_consentimento in ('tratamento_dados','comunicacoes')
 order by tipo_consentimento,coalesce(data_revogacao,data_consentimento,'-infinity'::timestamptz) desc,id desc) ultimo where ultimo.status<>'concedido')
 and (p.data_nascimento<=((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date
 or exists(select 1 from public.pessoas_responsaveis pr join public.responsaveis r on r.id=pr.responsavel_id
 where pr.pessoa_id=p.id and pr.ativo and pr.responsabilidade_legal and app_privado.one_normalizar_telefone(r.telefone)=app_privado.one_normalizar_telefone(p.telefone))))
$$;
create or replace function app_privado.agenda_acao(p_captacao uuid,p_acao text,p_dados jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ator uuid:=auth.uid(); c public.captacoes%rowtype; a public.agendamentos%rowtype;
 r public.agenda_recuperacoes%rowtype; m public.agenda_motivos%rowtype;
 obs text:=btrim(coalesce(p_dados->>'observacoes','')); resultado text:=p_dados->>'resultado';
 canal text:=coalesce(p_dados->>'canal','whatsapp'); prox timestamptz; horario timestamptz;
 evento text; etapa text:='agendamento'; ag_id uuid; rec_id uuid;
 profissional uuid; supervisor boolean; pode_contato boolean; pode_agendar boolean; atendimento boolean;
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
   if not supervisor or r.encaminhado_por_id=ator or (r.supervisor_id is not null and r.supervisor_id<>ator) then raise exception 'ONE: A recuperação deve ser assumida por outro supervisor autorizado.'; end if;
   update public.agenda_recuperacoes set supervisor_id=ator,status='em_analise',proximo_contato=null where id=r.id;
   evento:='Recuperação assumida pelo supervisor.';
  elsif p_acao in ('contato','agendar','reagendar','resolver','bloquear') and not(supervisor and r.supervisor_id=ator and r.encaminhado_por_id<>ator) then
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
  if not pode_agendar then raise exception 'ONE: Sem autorização para agendar.'; end if;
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
   if not app_privado.tem_permissao('recepcao.editar') and not app_privado.gestao() then raise exception 'ONE: Comparecimento deve ser registrado pela recepção ou gestão.'; end if;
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
      insert into public.agenda_recuperacoes(captacao_id,encaminhado_por_id,motivo_id,justificativa) values(c.id,ator,m.id,obs) returning id into rec_id;
      evento:='Encaminhado para recuperação: '||m.nome||'. '||obs;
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
end $$;
