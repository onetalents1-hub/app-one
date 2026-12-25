-- v0.7.1: permite auto-recuperação para usuários com permissão de recuperação.
-- Remove somente a antiga restrição de identidade; preserva os registros e a autorização por função.
alter table public.agenda_recuperacoes drop constraint if exists agenda_recuperacoes_check;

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
 designado uuid; destinatario uuid; profissional uuid; supervisor boolean; pode_contato boolean; pode_agendar boolean; atendimento boolean;
begin
 if ator is null or app_privado.one_captador_externo() or not app_privado.agenda_pode_ver(p_captacao) or not app_privado.tem_permissao('agendamentos.visualizar') then raise exception 'ONE: Acesso negado.'; end if;
 select * into c from public.captacoes where id=p_captacao and captacao_original_id is null for update;
 if not found then raise exception 'ONE: Use o cadastro original da pessoa.'; end if;
 if not app_privado.agenda_pode_ver(c.id) or (c.agenda_fila in ('aguardando','retornos') and c.responsavel_contato_id is not null and c.responsavel_contato_id<>ator and not app_privado.tem_permissao('agendamentos.recuperar')) then raise exception 'ONE: Esta oportunidade pertence a outro responsável.'; end if;
 perform 1 from public.pessoas where id=c.pessoa_id for update;
 supervisor:=app_privado.tem_permissao('agendamentos.recuperar');
 pode_contato:=app_privado.tem_permissao('contatos.cadastrar');
 pode_agendar:=pode_contato and app_privado.tem_permissao('agendamentos.cadastrar');
 atendimento:=app_privado.tem_permissao('recepcao.editar') or app_privado.tem_permissao('agendamentos.editar');
 if length(obs)>2000 then raise exception 'ONE: Observações limitadas a 2.000 caracteres.'; end if;
 if c.status in ('contratado','convertido_em_talento','compareceu') then raise exception 'ONE: O atendimento já avançou para a etapa presencial.'; end if;
 if c.status='encerrado' and p_acao<>'reativar' then raise exception 'ONE: Oportunidade encerrada.'; end if;
 if nullif(p_dados->>'proximo_contato','') is not null then prox:=(p_dados->>'proximo_contato')::timestamptz; if prox<=now() then raise exception 'ONE: Informe uma data futura para o retorno.'; end if; end if;
 if p_acao='reservar' then
  if not pode_contato or c.agenda_fila<>'novas' then raise exception 'ONE: A captação não está mais na fila de novas.'; end if;
  if c.agenda_reserva_id is not null and c.agenda_reserva_id<>ator and c.agenda_reserva_ate>now() then raise exception 'ONE: Outra pessoa está atendendo esta captação. Escolha outro nome.'; end if;
  update public.captacoes set agenda_reserva_id=ator,agenda_reserva_ate=now()+interval '10 minutes' where id=c.id;
  return jsonb_build_object('ok',true,'mensagem','Reserva de 10 minutos.');
 end if;
 if p_acao='liberar_reserva' then
  update public.captacoes set agenda_reserva_id=null,agenda_reserva_ate=null where id=c.id and agenda_reserva_id=ator;
  return jsonb_build_object('ok',true);
 end if;
 if c.agenda_fila='novas' and c.agenda_reserva_id is not null and c.agenda_reserva_id<>ator and c.agenda_reserva_ate>now() then raise exception 'ONE: Outra pessoa está atendendo esta captação.'; end if;
 if p_acao='primeiro_contato' then
  if not pode_contato or c.agenda_fila<>'novas' or canal not in ('whatsapp','telefone','email') then raise exception 'ONE: Primeiro contato não está disponível.'; end if;
  if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível ou bloqueado.'; end if;
  insert into public.contatos(captacao_id,usuario_id,canal,resultado,etapa_agenda) values(c.id,ator,canal,'nao_respondeu','agendamento');
  update public.captacoes set status='sem_retorno',responsavel_contato_id=ator,proximo_contato=null,agenda_reserva_id=null,agenda_reserva_ate=null where id=c.id;
  insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao) values(c.id,ator,'primeiro_contato','Primeiro contato via '||canal||'. Aguardando retorno.');
  return jsonb_build_object('ok',true,'mensagem','Primeiro contato registrado. Aguardando retorno.');
 end if;
 if p_acao in ('transferir','reativar') then
  if not supervisor or (p_acao='transferir' and c.agenda_fila not in ('aguardando','retornos')) or (p_acao='reativar' and c.agenda_fila<>'arquivadas') then raise exception 'ONE: Operação reservada à gestão na fila apropriada.'; end if;
  destinatario:=nullif(p_dados->>'responsavel_id','')::uuid;
  if not app_privado.agenda_agendador_elegivel(destinatario,c.unidade_id) or obs='' then raise exception 'ONE: Informe responsável autorizado da unidade e orientação.'; end if;
  if p_acao='reativar' then
   if prox is null or not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Informe retorno futuro e valide o contato. Bloqueios continuam valendo.'; end if;
   update public.captacoes set status='aguardando_contato',proximo_contato=prox,responsavel_contato_id=destinatario where id=c.id;
   evento:='Oportunidade reativada. '||obs;
  else
   update public.captacoes set responsavel_contato_id=destinatario where id=c.id;
   evento:='Responsabilidade transferida para '||(select nome_completo from public.usuarios where id=destinatario)||'. '||obs;
  end if;
  insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao) values(c.id,ator,p_acao,evento);
  return jsonb_build_object('ok',true,'mensagem',evento);
 end if;
 if nullif(p_dados->>'motivo_id','') is not null then select * into m from public.agenda_motivos where id=(p_dados->>'motivo_id')::uuid and ativo; end if;
 select * into r from public.agenda_recuperacoes where captacao_id=c.id and status in ('pendente','em_analise','reabordar') for update;
 rec_id:=r.id;
 select * into a from public.agendamentos where captacao_id=c.id and status in ('agendado','confirmado') order by created_at desc limit 1 for update;
 ag_id:=a.id;
 if r.id is not null then
  etapa:='recuperacao';
  if p_acao='assumir' then
   if not supervisor or (r.encaminhado_por_id<>ator and r.supervisor_id is not null and r.supervisor_id<>ator and app_privado.one_supervisor_elegivel(r.supervisor_id,c.unidade_id)) then raise exception 'ONE: A recuperação deve ser assumida por um supervisor autorizado.'; end if;
   update public.agenda_recuperacoes set supervisor_id=ator,status='em_analise',proximo_contato=null where id=r.id;
   evento:='Recuperação assumida pelo supervisor.';
  elsif p_acao='resolver' and supervisor and (r.encaminhado_por_id=ator or r.supervisor_id=ator or not app_privado.one_supervisor_elegivel(r.supervisor_id,c.unidade_id)) then
   update public.agenda_recuperacoes set supervisor_id=ator where id=r.id;
  elsif p_acao in ('contato','agendar','reagendar','resolver','bloquear') and not(supervisor and r.supervisor_id=ator and r.status<>'pendente') then
   -- É sempre permitido registrar uma solicitação expressa de não contato.
   if not(p_acao='bloquear' and pode_contato) then raise exception 'ONE: Caso encaminhado ao supervisor; aguarde a análise.'; end if;
  end if;
 elsif p_acao in ('assumir','resolver') then raise exception 'ONE: Não há recuperação pendente.'; end if;
 if c.agenda_fila='recuperacao' and not supervisor and p_acao<>'bloquear' then raise exception 'ONE: Caso reservado à gestão.'; end if;
 if c.agenda_fila='recuperacao' and r.id is null then raise exception 'ONE: Caso histórico sem encaminhamento; solicite revisão da administração.'; end if;

 if p_acao='assumir' then
  null; -- Pode analisar internamente um caso indisponível, mas não contatá-lo.
 elsif p_acao='resolver' then
  if not supervisor or obs='' then raise exception 'ONE: Informe a justificativa da resolução.'; end if;
  if resultado='devolver' then
   if prox is null then raise exception 'ONE: Informe data e horário do retorno orientado.'; end if;
   destinatario:=coalesce(nullif(p_dados->>'responsavel_id','')::uuid,c.responsavel_contato_id,r.encaminhado_por_id);
   if not app_privado.agenda_agendador_elegivel(destinatario,c.unidade_id) then raise exception 'ONE: Selecione um agendador autorizado.'; end if;
   if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível; não devolva para nova abordagem.'; end if;
   update public.agenda_recuperacoes set status='devolvida',resolucao=obs,resolved_at=now() where id=r.id;
   update public.captacoes set status='aguardando_contato',proximo_contato=prox,responsavel_contato_id=destinatario where id=c.id;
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
  if c.agenda_fila='novas' then raise exception 'ONE: Registre o primeiro contato antes de agendar.'; end if;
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
   if a.status<>'confirmado' then raise exception 'ONE: Confirme a presença antes de registrar a chegada.'; end if;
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
     update public.captacoes set status='sem_interesse',proximo_contato=null,responsavel_contato_id=coalesce(responsavel_contato_id,ator),agenda_reserva_id=null,agenda_reserva_ate=null where id=c.id;
    elsif m.destino='invalido' then
     update public.captacoes set status='contato_invalido',proximo_contato=null,telefone_invalidado=(select telefone_normalizado from public.pessoas where id=c.pessoa_id),responsavel_contato_id=coalesce(responsavel_contato_id,ator),agenda_reserva_id=null,agenda_reserva_ate=null where id=c.id;
    else
     update public.captacoes set status=case when p_acao='falta' then 'nao_compareceu' else 'sem_interesse' end,proximo_contato=null,responsavel_contato_id=coalesce(responsavel_contato_id,ator),agenda_reserva_id=null,agenda_reserva_ate=null where id=c.id;
    end if;
    if r.id is null then
     select superior_id into designado from public.usuarios where id=ator;
     if designado=ator or not app_privado.one_supervisor_elegivel(designado,c.unidade_id) then designado:=null; end if;
     insert into public.agenda_recuperacoes(captacao_id,encaminhado_por_id,motivo_id,justificativa,supervisor_id) values(c.id,ator,m.id,obs,designado) returning id into rec_id;
     if designado is not null then
      insert into public.notificacoes(usuario_id,titulo,mensagem,tipo,modulo_origem,registro_id) values(designado,'Nova recuperação atribuída','Há uma oportunidade aguardando sua análise em Agendamentos → Recuperação.','pendencia','agendamentos',rec_id);
     end if;
    else
     update public.agenda_recuperacoes set proximo_contato=null where id=r.id;
    end if;
    evento:=case when m.destino='bloqueio' then 'Bloqueio de novos contatos. Encaminhado para ciência da gestão: ' when m.destino='invalido' then 'Telefone inválido. Encaminhado para revisão da gestão: ' else 'Encaminhado para recuperação: ' end||m.nome||'. '||obs;
    if p_acao in ('contato','bloquear') then
     insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes,motivo_agenda_id,etapa_agenda) values(c.id,ator,canal,case when m.destino='invalido' then 'numero_invalido' else 'recusou' end,obs,m.id,etapa);
    end if;
   else
    if c.agenda_fila='novas' then raise exception 'ONE: Registre o primeiro contato pelos botões de canal.'; end if;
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
end $function$;

-- Check-in de visita marcada exige confirmação; chegada avulsa e abertura de ficha já chegada permanecem.
CREATE OR REPLACE FUNCTION app_privado.recepcao_acao(p_unidade uuid, p_acao text, p_id uuid DEFAULT NULL::uuid, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ator uuid:=auth.uid(); v app_privado.recepcao_visitas%rowtype; a public.agendamentos%rowtype; c public.captacoes%rowtype; p public.pessoas%rowtype;
 u public.unidades%rowtype; nome_ text; tel text; nasc date; local_ uuid; prof uuid; tok text; payload jsonb;
 menor boolean; motivo_ text; resultado_ text; prox timestamptz; m uuid; rid uuid;
 editar boolean; avaliar boolean; ag_ uuid;
begin
 if not app_privado.recepcao_permite(p_unidade) then raise exception 'ONE: Acesso negado.'; end if;
 editar:=app_privado.tem_permissao('recepcao.editar');
 avaliar:=app_privado.tem_permissao('atendimentos.editar');
 if p_acao in ('chegada','avulso') then
  if not editar or (p_acao='avulso' and not app_privado.tem_permissao('recepcao.cadastrar')) then raise exception 'ONE: Sem autorização para registrar chegada.'; end if;
  if p_acao='chegada' then
   select aa.* into a from public.agendamentos aa join public.captacoes cc on cc.id=aa.captacao_id where aa.id=p_id and cc.unidade_id=p_unidade and app_privado.one_escopo_captacao(cc.id);
   if found and a.status='agendado' then raise exception 'ONE: Confirme a presença em Agendamentos antes de registrar a chegada.'; end if;
   if not found or a.status not in ('confirmado','compareceu') or (a.data_hora_agendamento at time zone 'America/Sao_Paulo')::date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'ONE: Agendamento indisponível para check-in.'; end if;
   select * into c from public.captacoes where id=a.captacao_id for update;
   select * into a from public.agendamentos where id=a.id for update;
   if a.status not in ('confirmado','compareceu') or c.status in ('contratado','convertido_em_talento','encerrado') then raise exception 'ONE: Visita já encerrada ou alterada.'; end if;
   if exists(select 1 from public.atendimentos where agendamento_id=a.id) then raise exception 'ONE: Atendimento anterior já registrado.'; end if;
   select * into p from public.pessoas where id=c.pessoa_id and ativo;
  else
   nome_:=btrim(coalesce(p_dados->>'nome',''));tel:=btrim(coalesce(p_dados->>'telefone',''));nasc:=(p_dados->>'nascimento')::date;
   if length(nome_) not between 3 and 160 or length(tel)>30 or app_privado.one_normalizar_telefone(tel)!~'^[1-9][0-9]{9,10}$' or nasc is null or nasc>current_date or nasc<current_date-interval '120 years' then raise exception 'ONE: Informe nome, nascimento e telefone válidos.'; end if;
   perform pg_advisory_xact_lock(hashtextextended(app_privado.one_normalizar_nome(nome_)||nasc::text||app_privado.one_normalizar_telefone(tel),606));
   select * into p from public.pessoas where app_privado.one_normalizar_nome(nome_completo)=app_privado.one_normalizar_nome(nome_) and data_nascimento=nasc and app_privado.one_normalizar_telefone(telefone)=app_privado.one_normalizar_telefone(tel);
   if found then
    if not p.ativo or not app_privado.one_escopo_pessoa(p.id) then raise exception 'ONE: Solicite à gestão a conferência do cadastro.'; end if;
   else
    insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id) values(nome_,nasc,tel,p_unidade,ator) returning * into p;
   end if;
   select * into c from public.captacoes where pessoa_id=p.id and unidade_id=p_unidade and captacao_original_id is null for update;
   if found then
    if not app_privado.one_escopo_captacao(c.id) then raise exception 'ONE: Solicite à gestão a conferência do cadastro.'; end if;
    if exists(select 1 from public.agendamentos where captacao_id=c.id and status in ('agendado','confirmado')) then raise exception 'ONE: Já existe visita agendada. Abra o agendamento na data correspondente.'; end if;
   else
    select * into u from public.unidades where id=p_unidade and ativo;
    perform pg_advisory_xact_lock(hashtextextended(p_unidade::text,606));
    select id into local_ from public.locais_captacao where unidade_id=p_unidade and nome_local='Recepção da agência' and ativo limit 1;
    if local_ is null then
     insert into public.locais_captacao(unidade_id,nome_local,tipo_local,cidade,estado) values(p_unidade,'Recepção da agência','outro',u.cidade,u.estado) returning id into local_;
    end if;
    insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id,origem) values(p.id,p_unidade,ator,local_,'recepcao') returning * into c;
   end if;
  end if;
  if p.id is null then raise exception 'ONE: Cadastro não está ativo.'; end if;
  if exists(select 1 from app_privado.recepcao_visitas where pessoa_id=p.id and unidade_id=p_unidade and status<>'concluido') then raise exception 'ONE: Já existe uma recepção aberta para este candidato.'; end if;
  if a.id is not null and a.status<>'compareceu' then update public.agendamentos set status='compareceu',data_hora_comparecimento=now(),recepcionista_id=ator where id=a.id returning * into a; end if;
  if c.status not in ('contratado','convertido_em_talento','encerrado') then update public.captacoes set status='compareceu',proximo_contato=null where id=c.id; end if;
  update public.agenda_recuperacoes set status='recuperada',resolved_at=now(),proximo_contato=null,resolucao='Compareceu à agência.' where captacao_id=c.id and status in ('pendente','em_analise','reabordar');
  insert into app_privado.recepcao_visitas(pessoa_id,unidade_id,captacao_id,agendamento_id,chegada,recepcionista_id,profissional_id)
  values(p.id,p_unidade,c.id,a.id,coalesce(a.data_hora_comparecimento,now()),coalesce(a.recepcionista_id,ator),a.profissional_id) returning * into v;
  insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao,agendamento_id) values(c.id,ator,'recepcao','Chegada registrada na recepção.',a.id);
 else
  select * into v from app_privado.recepcao_visitas where id=p_id and unidade_id=p_unidade for update;
  if not found or not app_privado.recepcao_escopo(v) then raise exception 'ONE: Acesso negado.'; end if;
  if v.status='concluido' then raise exception 'ONE: Atendimento concluído; consulte o histórico.'; end if;
  select * into p from public.pessoas where id=v.pessoa_id;
  menor:=p.data_nascimento>((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date;
  if p_acao in ('rascunho','validar','link','revogar','encaminhar') then
   if not editar or v.status='em_atendimento' then raise exception 'ONE: Ação reservada à recepção antes do atendimento.'; end if;
   if p_acao='link' then
    if v.status not in ('recepcionado','preenchendo_ficha') then raise exception 'ONE: Ficha já recebida ou validada.'; end if;
    tok:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
    update app_privado.recepcao_visitas set token_hash=sha256(convert_to(tok,'UTF8')),token_expira=now()+interval '2 hours',status='preenchendo_ficha',updated_at=now() where id=v.id;
   elsif p_acao='revogar' then
    update app_privado.recepcao_visitas set token_hash=null,token_expira=null,updated_at=now() where id=v.id;
   elsif p_acao in ('rascunho','validar') then
    if v.status='aguardando_atendimento' then raise exception 'ONE: Ficha já validada.'; end if;
    payload:=app_privado.recepcao_limpar(p_dados->'ficha');
    if p_acao='validar' and menor and (coalesce(payload->>'responsavel_nome','')='' or coalesce(payload->>'responsavel_parentesco','')='' or app_privado.one_normalizar_telefone(coalesce(payload->>'responsavel_telefone',''))!~'^[1-9][0-9]{9,10}$' or coalesce((p_dados->>'responsavel_conferido')::boolean,false)=false) then
     raise exception 'ONE: Confira nome, parentesco e telefone do responsável legal antes de encaminhar o menor.';
    end if;
    update app_privado.recepcao_visitas set ficha=payload,status=case when p_acao='validar' then 'aguardando_atendimento' else 'preenchendo_ficha' end,
    ficha_origem=coalesce(ficha_origem,'recepcao'), ficha_enviada_em=coalesce(ficha_enviada_em,now()),
    ficha_validada_em=case when p_acao='validar' then now() end,ficha_validada_por=case when p_acao='validar' then ator end,
    responsavel_conferido=case when p_acao='validar' and menor then true else false end,token_hash=null,token_expira=null,updated_at=now() where id=v.id;
   elsif p_acao='encaminhar' then
    if v.status<>'aguardando_atendimento' then raise exception 'ONE: Valide a ficha antes do encaminhamento.'; end if;
    prof:=(p_dados->>'profissional_id')::uuid;
    if prof is null or not app_privado.one_permissao_usuario(prof,'atendimentos.cadastrar') or not app_privado.one_permissao_usuario(prof,'atendimentos.editar') or not (app_privado.membro_unidade(p_unidade,prof) or (prof=ator and app_privado.tem_perfil('administrador'))) then raise exception 'ONE: Profissional não autorizado nesta unidade.'; end if;
    update app_privado.recepcao_visitas set profissional_id=prof,updated_at=now() where id=v.id;
    -- O profissional selecionado inicia o atendimento na própria conta.
   end if;
  elsif p_acao='desistir_recepcao' then
   if not editar or v.status='em_atendimento' then raise exception 'ONE: Desistência antes do atendimento deve ser registrada pela recepção.'; end if;
   motivo_:=btrim(coalesce(p_dados->>'justificativa',''));
   if motivo_='' or length(motivo_)>2000 then raise exception 'ONE: Informe a justificativa da desistência.'; end if;
   resultado_:=case when coalesce((p_dados->>'nao_contatar')::boolean,false) then 'nao_contatar' else 'desistencia' end;
   update app_privado.recepcao_visitas set status='concluido',resultado=resultado_,justificativa=motivo_,token_hash=null,token_expira=null,updated_at=now() where id=v.id;
   if resultado_='nao_contatar' then
    insert into public.consentimentos(pessoa_id,tipo_consentimento,versao_termo,data_consentimento,usuario_registro_id,status,metodo_obtencao,referencia_evidencia) values(v.pessoa_id,'comunicacoes','registro-interno-06',now(),ator,'recusado','solicitacao_de_nao_contato',motivo_);
    update public.agenda_recuperacoes set status='encerrada',resolved_at=now(),proximo_contato=null,resolucao='Solicitou não receber contatos.' where captacao_id=v.captacao_id and status in ('pendente','em_analise','reabordar');
    update public.captacoes set status='encerrado',proximo_contato=null where id=v.captacao_id and status not in ('contratado','convertido_em_talento');
   end if;
   insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao,agendamento_id) values(v.captacao_id,ator,'desistencia_recepcao','Desistência registrada na recepção.',v.agendamento_id);
  elsif p_acao='iniciar' then
   if not avaliar or not app_privado.tem_permissao('atendimentos.cadastrar') or v.status<>'aguardando_atendimento' or v.profissional_id is distinct from ator then raise exception 'ONE: Somente o profissional encaminhado pode iniciar o atendimento.'; end if;
   insert into public.atendimentos(agendamento_id,captacao_id,pessoa_id,unidade_id,avaliador_id,tipo_atendimento) values(v.agendamento_id,v.captacao_id,v.pessoa_id,p_unidade,ator,'avaliacao') returning id into rid;
   update app_privado.recepcao_visitas set status='em_atendimento',atendimento_id=rid,updated_at=now() where id=v.id;
  elsif p_acao in ('avaliar','concluir') then
   if not avaliar or v.status<>'em_atendimento' or v.profissional_id is distinct from ator then raise exception 'ONE: Atendimento reservado ao profissional responsável.'; end if;
   payload:=app_privado.recepcao_limpar(p_dados->'produtor',true);
   if p_acao='avaliar' then update app_privado.recepcao_visitas set produtor=payload,updated_at=now() where id=v.id;
   else
    resultado_:=p_dados->>'resultado'; motivo_:=btrim(coalesce(p_dados->>'justificativa','')); prox:=nullif(p_dados->>'proximo_contato','')::timestamptz;
    if resultado_ not in ('fechamento','retorno','desistencia','nao_contatar') or resultado_ is null or length(motivo_)>2000 then raise exception 'ONE: Resultado inválido.'; end if;
    if resultado_<>'fechamento' and motivo_='' then raise exception 'ONE: Registre a justificativa.'; end if;
    if resultado_='retorno' and (prox is null or prox<=now()) then raise exception 'ONE: Informe uma data futura para retorno.'; end if;
    if resultado_<>'retorno' then prox:=null; end if;
    update public.atendimentos set data_hora_fim=now(),resultado=case resultado_ when 'fechamento' then 'aprovado_para_cadastro' when 'retorno' then 'aguardando_retorno' else 'desistencia' end,observacoes=nullif(motivo_,'') where id=v.atendimento_id;
    update app_privado.recepcao_visitas set status='concluido',produtor=payload,resultado=resultado_,justificativa=nullif(motivo_,''),proximo_contato=prox,updated_at=now() where id=v.id;
    if resultado_='nao_contatar' then
     insert into public.consentimentos(pessoa_id,tipo_consentimento,versao_termo,data_consentimento,usuario_registro_id,status,metodo_obtencao,referencia_evidencia) values(v.pessoa_id,'comunicacoes','registro-interno-06',now(),ator,'recusado','solicitacao_de_nao_contato',motivo_);
     update public.agenda_recuperacoes set status='encerrada',resolved_at=now(),proximo_contato=null,resolucao='Solicitou não receber contatos.' where captacao_id=v.captacao_id and status in ('pendente','em_analise','reabordar');
     update public.captacoes set status='encerrado',proximo_contato=null where id=v.captacao_id and status not in ('contratado','convertido_em_talento');
    elsif resultado_='retorno' then
     -- Retorno presencial/comercial registrado para o módulo seguinte, não altera um contrato.
     update public.captacoes set proximo_contato=prox where id=v.captacao_id and status='compareceu';
    end if;
    insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao,agendamento_id) values(v.captacao_id,ator,'avaliacao_concluida','Avaliação concluída: '||resultado_,v.agendamento_id);
   end if;
  else raise exception 'ONE: Operação inválida.'; end if;
 end if;
 insert into app_privado.recepcao_eventos(visita_id,usuario_id,acao) values(v.id,ator,p_acao);
 return jsonb_build_object('ok',true,'id',v.id,'token',tok);
end $function$;
