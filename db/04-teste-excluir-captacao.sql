-- Synthetic fixtures only. No existing data is deleted; every mutation is rolled back.
begin;
do $test$
declare
 un uuid; loc uuid; adm uuid:=gen_random_uuid(); capt uuid:=gen_random_uuid();
 pessoa uuid; guard uuid; cid uuid; reab uuid; a1 uuid; a2 uuid; ats uuid; visita uuid; prop uuid; recu uuid;
 outro uuid; outro_cap uuid; m uuid;
 p jsonb; res jsonb; old_token text; negado boolean:=false;
begin
 select id into un from public.unidades where ativo limit 1;
 select id into loc from public.locais_captacao where unidade_id=un and ativo limit 1;
 if loc is null then raise exception 'QA: local ativo indisponível'; end if;
 insert into auth.users(id,email) values(adm,'qa-'||adm||'@app-one.invalid'),(capt,'qa-'||capt||'@app-one.invalid');
 insert into public.usuarios(id,nome_completo,email) values(adm,'QA administrador','qa-'||adm||'@app-one.invalid'),(capt,'QA captador','qa-'||capt||'@app-one.invalid');
 insert into public.usuarios_perfis(usuario_id,perfil_id) select adm,id from public.perfis where nome='administrador' union all select capt,id from public.perfis where nome='captador';
 insert into public.usuarios_unidades(usuario_id,unidade_id) values(adm,un),(capt,un);
 insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id)
 values('QA exclusao '||gen_random_uuid(), (current_date-interval '15 years')::date,'15900000001',un,adm) returning id into pessoa;
 insert into public.responsaveis(nome_completo,telefone,unidade_origem_id,criado_por_id)
 values('QA responsável','15900000001',un,adm) returning id into guard;
 insert into public.pessoas_responsaveis(pessoa_id,responsavel_id,parentesco,responsavel_principal,responsabilidade_legal)
 values(pessoa,guard,'mae',true,true);
 insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id) values(pessoa,un,capt,loc) returning id into cid;
 insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id,captacao_original_id,origem)
 values(pessoa,un,capt,loc,cid,'reabordagem') returning id into reab;
 insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id)
 values('QA independente '||gen_random_uuid(),'1995-01-01','15900000002',un,adm) returning id into outro;
 insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id) values(outro,un,capt,loc) returning id into outro_cap;
 -- Non-admin cannot preview or use the destructive RPC.
 perform set_config('request.jwt.claim.sub',capt::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',capt,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 begin perform public.excluir_captacao(cid,'prever'); exception when insufficient_privilege then negado:=true; end;
 if not negado then raise exception 'QA: captador acessou exclusão'; end if;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',adm::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 p:=public.excluir_captacao(reab,'prever');
 if (p->>'excluir_pessoa')::boolean or (p->'contagens'->>'captacoes')::int<>1 then raise exception 'QA: escopo de reabordagem'; end if;
 res:=public.excluir_captacao(reab,'excluir',p->>'confirmacao');
 if res->>'resultado'<>'excluido' then raise exception 'QA: reabordagem não excluída %',res; end if;
 execute 'reset role';
 if not exists(select 1 from public.captacoes where id=cid) or not exists(select 1 from public.pessoas where id=pessoa) or exists(select 1 from public.captacoes where id=reab) then raise exception 'QA: exclusão isolada incorreta'; end if;
 -- Create another reapproach, contact, two chained appointments, reception,
 -- attendance, negotiation/proposal/events, recovery, correction and notification.
 perform set_config('request.jwt.claim.sub','',true);perform set_config('request.jwt.claims','{}',true);
 insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id,captacao_original_id,origem)
 values(pessoa,un,capt,loc,cid,'reabordagem') returning id into reab;
 insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes) values(cid,adm,'whatsapp','respondeu','QA contato');
 insert into public.agendamentos(captacao_id,agendador_id,data_hora_agendamento,status) values(cid,adm,now()-interval '1 day','reagendado') returning id into a1;
 insert into public.agendamentos(captacao_id,agendador_id,data_hora_agendamento,status,reagendamento_anterior_id,data_hora_comparecimento)
 values(cid,adm,now(),'compareceu',a1,now()) returning id into a2;
 insert into public.atendimentos(agendamento_id,captacao_id,pessoa_id,unidade_id,avaliador_id) values(a2,cid,pessoa,un,adm) returning id into ats;
 insert into app_privado.recepcao_visitas(pessoa_id,unidade_id,captacao_id,agendamento_id,atendimento_id,status,recepcionista_id,profissional_id,ficha)
 values(pessoa,un,cid,a2,ats,'em_atendimento',adm,adm,'{"cidade":"QA"}') returning id into visita;
 insert into app_privado.recepcao_eventos(visita_id,usuario_id,acao) values(visita,adm,'QA');
 insert into app_privado.negociacoes(visita_id,atendente_id,status) values(visita,adm,'em_negociacao');
 insert into app_privado.negociacao_propostas(visita_id,numero,autor_id,itens,subtotal,desconto,entrada,parcelas,pagamento,observacoes)
 values(visita,1,adm,'[]',100,0,0,1,'QA','QA') returning id into prop;
 insert into app_privado.negociacao_eventos(visita_id,ator_id,acao,detalhe,proposta_id) values(visita,adm,'QA','QA',prop);
 select id into m from public.agenda_motivos where codigo='custos';
 insert into public.agenda_recuperacoes(captacao_id,encaminhado_por_id,motivo_id,justificativa) values(cid,adm,m,'QA') returning id into recu;
 insert into public.agenda_eventos(captacao_id,usuario_id,tipo,descricao,agendamento_id,recuperacao_id) values(cid,adm,'QA','QA',a2,recu);
 insert into public.captacoes_solicitacoes_correcao(captacao_id,solicitado_por_id,descricao) values(cid,capt,'QA correção');
 insert into public.notificacoes(usuario_id,titulo,mensagem,registro_id) values(adm,'QA','QA',recu);
 perform set_config('request.jwt.claim.sub',adm::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 p:=public.excluir_captacao(cid,'prever');
 if not(p->>'permitido')::boolean or not(p->>'excluir_pessoa')::boolean
    or (p->'contagens'->>'captacoes')::int<>2 or (p->'contagens'->>'contatos')::int<>1
    or (p->'contagens'->>'agendamentos')::int<>2 or (p->'contagens'->>'recepcoes')::int<>1
    or (p->'contagens'->>'propostas')::int<>1 or (p->'contagens'->>'responsaveis')::int<>1 then raise exception 'QA: prévia incorreta %',p; end if;
 old_token:=p->>'confirmacao';
 res:=public.excluir_captacao(cid,'excluir','token-incorreto');
 if res->>'resultado'<>'alterado' then raise exception 'QA: confirmação ausente aceita'; end if;
 execute 'reset role';
 insert into public.contatos(captacao_id,usuario_id,canal,resultado) values(cid,adm,'whatsapp','respondeu');
 execute 'set local role authenticated';
 res:=public.excluir_captacao(cid,'excluir',old_token);
 if res->>'resultado'<>'alterado' then raise exception 'QA: alteração concorrente não detectada'; end if;
 execute 'reset role';
 update app_privado.negociacao_propostas set status='aceita' where id=prop;
 execute 'set local role authenticated';
 p:=public.excluir_captacao(cid,'prever');
 if (p->>'permitido')::boolean or not(p->'bloqueios' ? 'fechamento') then raise exception 'QA: fechamento não bloqueado'; end if;
 res:=public.excluir_captacao(cid,'excluir',p->>'confirmacao');
 if res->>'resultado'<>'bloqueado' then raise exception 'QA: contrato não protegido'; end if;
 execute 'reset role';
 update app_privado.negociacao_propostas set status='em_negociacao' where id=prop;
 execute 'set local role authenticated';
 p:=public.excluir_captacao(cid,'prever');
 res:=public.excluir_captacao(cid,'excluir',p->>'confirmacao');
 if res->>'resultado'<>'excluido' or not(res->>'pessoa_excluida')::boolean then raise exception 'QA: falha na exclusão %',res; end if;
 execute 'reset role';
 if exists(select 1 from public.captacoes where id in(cid,reab)) or exists(select 1 from public.pessoas where id=pessoa)
    or exists(select 1 from public.responsaveis where id=guard)
    or exists(select 1 from public.agendamentos where id in(a1,a2))
    or exists(select 1 from public.contatos where captacao_id=cid)
    or exists(select 1 from public.agenda_recuperacoes where id=recu)
    or exists(select 1 from public.agenda_eventos where captacao_id=cid)
    or exists(select 1 from public.atendimentos where id=ats)
    or exists(select 1 from app_privado.recepcao_visitas where id=visita)
    or exists(select 1 from app_privado.recepcao_eventos where visita_id=visita)
    or exists(select 1 from app_privado.negociacoes where visita_id=visita)
    or exists(select 1 from app_privado.negociacao_propostas where id=prop)
    or exists(select 1 from app_privado.negociacao_eventos where visita_id=visita)
    or exists(select 1 from public.captacoes_solicitacoes_correcao where captacao_id=cid)
    or exists(select 1 from public.notificacoes where registro_id=recu)
    or (select count(*) from public.historico where registro_id=cid)<>1
    or not exists(select 1 from public.historico where registro_id=cid and dados_novos->>'exclusao_administrativa'='true')
    or not exists(select 1 from public.captacoes where id=outro_cap) then raise exception 'QA: exclusão incompleta ou dados independentes afetados'; end if;
 if has_function_privilege('anon','public.excluir_captacao(uuid,text,text)','execute') then raise exception 'QA: função exposta para anon'; end if;
end $test$;
rollback;
select 'PASS: escopo ADM, reabordagem isolada, cadeia operacional, confirmação atualizada, trava de fechamento, auditoria mínima e rollback.' as resultado;
