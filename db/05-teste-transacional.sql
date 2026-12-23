begin;
do $test$
declare un uuid; loc uuid; u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); pp uuid; ci uuid; ids uuid[]:=array[]::uuid[]; v jsonb; dt timestamptz; rr uuid; aid uuid; m uuid; i int;
begin
 select id into un from public.unidades where ativo limit 1;
 select id into loc from public.locais_captacao where unidade_id=un and ativo limit 1;
 if loc is null then raise exception 'No active capture location'; end if;
 insert into auth.users(id,email) values(u1,'qa-'||u1||'@app-one.invalid'),(u2,'qa-'||u2||'@app-one.invalid');
 insert into public.usuarios(id,nome_completo,email) values(u1,'QA agendador','qa-'||u1||'@app-one.invalid'),(u2,'QA gestor','qa-'||u2||'@app-one.invalid');
 insert into public.usuarios_perfis(usuario_id,perfil_id) select u1,id from public.perfis where nome='agendador' union all select u2,id from public.perfis where nome='gestor';
 insert into public.usuarios_unidades(usuario_id,unidade_id) values(u1,un),(u2,un);
 update public.agenda_configuracoes set dias=array[0,1,2,3,4,5,6]::smallint[],capacidade=2 where unidade_id=un;
 for i in 1..4 loop
 insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id) values('QA teste '||i,'1995-01-01','15990001'||lpad(i::text,3,'0'),un,u1) returning id into pp;
 insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id) values(pp,un,u1,loc) returning id into ci; ids:=array_append(ids,ci);
 end loop;
 dt:=((now() at time zone 'America/Sao_Paulo')::date+1+time '10:00') at time zone 'America/Sao_Paulo';
 perform set_config('request.jwt.claim.sub',u1::text,true);
 v:=public.agenda_horarios(un,(dt at time zone 'America/Sao_Paulo')::date);
 if jsonb_array_length(v)<1 then raise exception 'No slots'; end if;
 for i in 1..2 loop
 v:=public.agenda_acao(ids[i],'agendar',jsonb_build_object('horario',dt));
 if not(v->>'ok')::boolean then raise exception 'Booking % error: %',i,v; end if;
 end loop;
 v:=public.agenda_acao(ids[3],'agendar',jsonb_build_object('horario',dt));
 if (v->>'ok')::boolean or v->>'mensagem' not like '%lotado%' then raise exception 'Capacity failure: %',v; end if;
 select id into aid from public.agendamentos where captacao_id=ids[1] and status='agendado';
 v:=public.agenda_acao(ids[1],'reagendar',jsonb_build_object('horario',dt+interval '30min','agendamento_id',aid));
 if not(v->>'ok')::boolean or not exists(select 1 from public.agendamentos where captacao_id=ids[1] and reagendamento_anterior_id=aid) then raise exception 'Reschedule failure %',v; end if;
 v:=public.agenda_acao(ids[3],'agendar',jsonb_build_object('horario',dt));
 if not(v->>'ok')::boolean then raise exception 'Freed slot failure %',v; end if;
 select id into m from public.agenda_motivos where codigo='custos';
 v:=public.agenda_acao(ids[4],'contato',jsonb_build_object('resultado','recusou','motivo_id',m,'observacoes','QA recusa'));
 if not(v->>'ok')::boolean then raise exception 'Recovery entry failure %',v; end if;
 v:=public.agenda_acao(ids[4],'assumir','{}');
 if (v->>'ok')::boolean then raise exception 'Agendador self recovery allowed'; end if;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 v:=public.agenda_acao(ids[4],'assumir','{}');if not(v->>'ok')::boolean then raise exception 'Supervisor claim failure %',v; end if;
 v:=public.agenda_acao(ids[4],'agendar',jsonb_build_object('horario',dt+interval '30min'));
 if not(v->>'ok')::boolean or not exists(select 1 from public.agenda_recuperacoes where captacao_id=ids[4] and status='recuperada') then raise exception 'Recovery conversion failure %',v; end if;
 v:=public.agenda_acao(ids[4],'bloquear',jsonb_build_object('observacoes','QA solicitou não receber contatos'));
 if not(v->>'ok')::boolean then raise exception 'Optout failure %',v; end if;
 v:=public.agenda_contato(ids[4]); if (v->>'disponivel')::boolean or v->>'telefone' is not null then raise exception 'Optout contact still available'; end if;
 if not exists(select 1 from public.agenda_eventos where captacao_id=ids[4] and tipo='bloquear') then raise exception 'Audit missing'; end if;
 perform set_config('request.jwt.claim.sub','',true);
end $test$;
rollback;
