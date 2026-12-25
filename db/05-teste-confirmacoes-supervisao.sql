-- Teste transacional; executar dentro de BEGIN/ROLLBACK. Nenhum cadastro real alterado.
do $test$
declare un uuid; loc uuid; u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid(); u4 uuid:=gen_random_uuid(); pp uuid; ci uuid; ids uuid[]:=array[]::uuid[]; v jsonb; dt timestamptz; m uuid; aid uuid; i int; n int;
begin
 select id into un from public.unidades where ativo limit 1;
 select id into loc from public.locais_captacao where unidade_id=un and ativo limit 1;
 if loc is null then raise exception 'Sem local ativo para teste'; end if;
 insert into auth.users(id,email) values(u1,'qa-'||u1||'@app-one.invalid'),(u2,'qa-'||u2||'@app-one.invalid'),(u3,'qa-'||u3||'@app-one.invalid'),(u4,'qa-'||u4||'@app-one.invalid');
 insert into public.usuarios(id,nome_completo,email) values(u1,'QA Agendador A','qa-'||u1||'@app-one.invalid'),(u2,'QA Agendador B','qa-'||u2||'@app-one.invalid'),(u3,'QA Gestor','qa-'||u3||'@app-one.invalid'),(u4,'QA Superior','qa-'||u4||'@app-one.invalid');
 insert into public.usuarios_perfis(usuario_id,perfil_id) select u1,id from public.perfis where nome='agendador' union all select u2,id from public.perfis where nome='agendador' union all select u3,id from public.perfis where nome='gestor' union all select u4,id from public.perfis where nome='gestor';
 insert into public.usuarios_perfis(usuario_id,perfil_id) select u3,id from public.perfis where nome='recepcionista' on conflict do nothing;
 insert into public.usuarios_unidades(usuario_id,unidade_id) values(u1,un),(u2,un),(u3,un),(u4,un);
 update public.usuarios set superior_id=u3 where id in (u1,u2);
 update public.usuarios set superior_id=u4 where id=u3;
 update public.agenda_configuracoes set dias=array[0,1,2,3,4,5,6]::smallint[],inicio='09:00',fim='18:00',duracao=30,capacidade=2 where unidade_id=un;
 for i in 1..3 loop
  insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id) values('QA carteira '||i,'1995-01-01','15990002'||lpad(i::text,3,'0'),un,u1) returning id into pp;
  insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id) values(pp,un,u1,loc) returning id into ci; ids:=array_append(ids,ci);
 end loop;
 dt:=((now() at time zone 'America/Sao_Paulo')::date+28+time '10:00') at time zone 'America/Sao_Paulo';
 perform set_config('request.jwt.claim.sub',u1::text,true);
 v:=public.agenda_acao(ids[1],'reservar','{}'); if not(v->>'ok')::boolean then raise exception 'Reserva A %',v; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[1],'reservar','{}'); if (v->>'ok')::boolean then raise exception 'Reserva concorrente permitida'; end if;
 perform set_config('request.jwt.claim.sub',u1::text,true);
 v:=public.agenda_acao(ids[1],'primeiro_contato','{"canal":"whatsapp"}'); if not(v->>'ok')::boolean then raise exception 'Primeiro contato %',v; end if;
 if not exists(select 1 from public.captacoes where id=ids[1] and agenda_fila='aguardando' and responsavel_contato_id=u1) then raise exception 'Fila aguardando incorreta'; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[1],'primeiro_contato','{"canal":"telefone"}'); if (v->>'ok')::boolean then raise exception 'Contato de outro operador permitido'; end if;
 execute 'set local role authenticated'; select count(*) into n from public.captacoes where id=ids[1]; execute 'reset role';
 if n<>0 then raise exception 'RLS expôs carteira privada'; end if;
 v:=public.agenda_acao(ids[2],'primeiro_contato','{"canal":"telefone"}'); if not(v->>'ok')::boolean then raise exception 'Contato B %',v; end if;
 perform set_config('request.jwt.claim.sub',u3::text,true);
 execute 'set local role authenticated'; select count(*) into n from public.captacoes where id=any(ids[1:2]); execute 'reset role';
 if n<>2 then raise exception 'Gestor não vê ambas carteiras'; end if;
 perform set_config('request.jwt.claim.sub',u1::text,true);
 v:=public.agenda_acao(ids[1],'contato',jsonb_build_object('resultado','solicitou_retorno','proximo_contato',dt,'canal','whatsapp'));
 if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[1] and agenda_fila='retornos') then raise exception 'Programar retorno %',v; end if;
 select id into m from public.agenda_motivos where codigo='custos';
 v:=public.agenda_acao(ids[1],'contato',jsonb_build_object('resultado','recusou','motivo_id',m,'observacoes','QA recusa'));
 if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[1] and agenda_fila='recuperacao') then raise exception 'Recusa %',v; end if;
 v:=public.agenda_acao(ids[1],'assumir','{}'); if (v->>'ok')::boolean then raise exception 'Agendador assumiu recusa'; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 execute 'set local role authenticated'; select count(*) into n from public.captacoes where id=ids[1]; execute 'reset role'; if n<>1 then raise exception 'Recuperação invisível'; end if;
 perform set_config('request.jwt.claim.sub',u3::text,true);
 v:=public.agenda_acao(ids[1],'resolver',jsonb_build_object('resultado','devolver','proximo_contato',dt,'observacoes','QA orientar','responsavel_id',u2));
 if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[1] and agenda_fila='retornos' and responsavel_contato_id=u2) then raise exception 'Devolver %',v; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[1],'agendar',jsonb_build_object('horario',dt)); if not(v->>'ok')::boolean then raise exception 'Agendar %',v; end if;
 select id into aid from public.agendamentos where captacao_id=ids[1] and status='agendado';
 perform set_config('request.jwt.claim.sub',u3::text,true);
 v:=public.agenda_acao(ids[1],'compareceu',jsonb_build_object('agendamento_id',aid));
 if (v->>'ok')::boolean or coalesce(v->>'mensagem','') not like '%Confirme a presença%' then raise exception 'Agenda aceitou chegada sem confirmação: %',v; end if;
 begin
  v:=public.recepcao_acao(un,'chegada',aid,'{}');
  raise exception 'Recepção aceitou chegada sem confirmação: %',v;
 exception when raise_exception then
  if sqlerrm not like 'ONE: Confirme a presença%' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[1],'confirmar',jsonb_build_object('agendamento_id',aid)); if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[1] and agenda_fila='agendados') then raise exception 'Confirmar %',v; end if;
 if not exists(select 1 from public.agendamentos where id=aid and status='confirmado') then raise exception 'Presença não confirmada'; end if;
 perform set_config('request.jwt.claim.sub',u3::text,true);
 v:=public.agenda_acao(ids[1],'compareceu',jsonb_build_object('agendamento_id',aid));
 if (v->>'ok')::boolean or coalesce(v->>'mensagem','') not like '%data prevista%' then raise exception 'Confirmação não avançou para verificação de data: %',v; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[2],'agendar',jsonb_build_object('horario',dt)); if not(v->>'ok')::boolean then raise exception 'Segunda vaga %',v; end if;
 v:=public.agenda_acao(ids[2],'bloquear','{"observacoes":"QA pediu não contatar"}'); if not(v->>'ok')::boolean then raise exception 'Bloqueio %',v; end if;
 perform set_config('request.jwt.claim.sub',u3::text,true);
 v:=public.agenda_acao(ids[2],'resolver','{"resultado":"encerrar","observacoes":"QA arquivar"}'); if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[2] and agenda_fila='arquivadas') then raise exception 'Arquivar %',v; end if;
 v:=public.agenda_acao(ids[2],'reativar',jsonb_build_object('responsavel_id',u1,'proximo_contato',dt,'observacoes','QA não deve reativar'));
 if (v->>'ok')::boolean then raise exception 'Contato bloqueado reativado'; end if;
 -- Chegada confirmada na data prevista (somente dados de teste).
 if (now() at time zone 'America/Sao_Paulo')::time<time '22:30' then
  update public.agenda_configuracoes set inicio='00:00',fim='23:59' where unidade_id=un;
  update public.agendamentos set data_hora_agendamento=date_trunc('hour',now())+interval '1 hour' where id=aid;
  v:=public.agenda_acao(ids[1],'compareceu',jsonb_build_object('agendamento_id',aid));
  if not(v->>'ok')::boolean or not exists(select 1 from public.agendamentos where id=aid and status='compareceu') then raise exception 'Chegada confirmada %',v; end if;
 end if;
 -- Gestor também registra e trata a recuperação originada por ele mesmo.
 v:=public.agenda_acao(ids[3],'primeiro_contato','{"canal":"whatsapp"}');
 if not(v->>'ok')::boolean then raise exception 'Primeiro contato do gestor %',v; end if;
 v:=public.agenda_acao(ids[3],'contato',jsonb_build_object('resultado','recusou','motivo_id',m,'observacoes','QA recusa do gestor'));
 if not(v->>'ok')::boolean or not exists(select 1 from public.agenda_recuperacoes where captacao_id=ids[3] and encaminhado_por_id=u3 and supervisor_id=u4) then raise exception 'Recusa do gestor %',v; end if;
 v:=public.agenda_acao(ids[3],'assumir','{}');
 if not(v->>'ok')::boolean or not exists(select 1 from public.agenda_recuperacoes where captacao_id=ids[3] and encaminhado_por_id=u3 and supervisor_id=u3 and status='em_analise') then raise exception 'Gestor não conseguiu assumir próprio caso %',v; end if;
 v:=public.agenda_acao(ids[3],'resolver','{"resultado":"encerrar","observacoes":"QA encerrar próprio caso"}');
 if not(v->>'ok')::boolean or not exists(select 1 from public.captacoes where id=ids[3] and agenda_fila='arquivadas') then raise exception 'Gestor não conseguiu resolver próprio caso %',v; end if;
 perform set_config('request.jwt.claim.sub','',true);
end $test$;
