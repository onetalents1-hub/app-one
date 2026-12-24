-- Synthetic fixtures, rolled back. Do not change operational records.
begin;
do $test$
declare
 un uuid; loc uuid; c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid();
 pp uuid; ids uuid[]:=array[]::uuid[]; other_id uuid; cap uuid; i int;
 d date:=(now() at time zone 'America/Sao_Paulo')::date; j jsonb; rejected boolean:=false;
begin
 select id into un from public.unidades where ativo limit 1;
 select id into loc from public.locais_captacao where unidade_id=un and ativo limit 1;
 if loc is null then raise exception 'QA: sem local ativo'; end if;
 insert into auth.users(id,email) values(c1,'qa-'||c1||'@app-one.invalid'),(c2,'qa-'||c2||'@app-one.invalid');
 insert into public.usuarios(id,nome_completo,email) values(c1,'QA Captador 1','qa-'||c1||'@app-one.invalid'),(c2,'QA Captador 2','qa-'||c2||'@app-one.invalid');
 insert into public.usuarios_perfis(usuario_id,perfil_id) select c1,id from public.perfis where nome='captador' union all select c2,id from public.perfis where nome='captador';
 insert into public.usuarios_unidades(usuario_id,unidade_id) values(c1,un),(c2,un);
 for i in 1..4 loop
  insert into public.pessoas(nome_completo,data_nascimento,telefone,unidade_origem_id,criado_por_id)
  values('QA mobile '||gen_random_uuid(),'1995-01-01','1598100'||lpad(i::text,4,'0'),un,c1) returning id into pp;
  insert into public.captacoes(pessoa_id,unidade_id,captador_id,local_captacao_id) values(pp,un,case when i=4 then c2 else c1 end,loc) returning id into cap;
  if i<4 then ids:=array_append(ids,cap);else other_id:=cap;end if;
 end loop;
 insert into public.contatos(captacao_id,usuario_id,canal,resultado) values(ids[2],c2,'whatsapp','nao_respondeu'),(ids[3],c2,'whatsapp','respondeu');
 insert into public.agendamentos(captacao_id,agendador_id,data_hora_agendamento,status) values(ids[3],c2,now()+interval '1 day','agendado');
 perform set_config('request.jwt.claim.sub',c1::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c1,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 j:=public.mobile_resultados(d,d);
 if (j->>'total')::int<>3 or (j->>'tentativas')::int<>2 or (j->>'contatos')::int<>1 or (j->>'agendamentos')::int<>1 then raise exception 'QA resultados incorretos: %',j;end if;
 if (j->'situacoes'->>'nao_abordado')::int<>1 or (j->'situacoes'->>'aguardando_resposta')::int<>1 or (j->'situacoes'->>'agendado')::int<>1 then raise exception 'QA etapas incorretas: %',j;end if;
 j:=public.mobile_situacoes(array[ids[1],other_id]);if jsonb_array_length(j)<>1 or j->0->>'captacao_id'<>ids[1]::text then raise exception 'QA vazamento de escopo';end if;
 j:=public.mobile_whatsapp_lista(d,null);if jsonb_array_length(j->'registros')<>3 then raise exception 'QA lista inicial inválida';end if;
 j:=public.mobile_whatsapp_registrar(array[ids[1]]);if (j->>'registrados')::int<>1 then raise exception 'QA handoff não registrado';end if;
 j:=public.mobile_whatsapp_lista(d,null);if jsonb_array_length(j->'registros')<>2 then raise exception 'QA pendentes incorretos';end if;
 j:=public.mobile_whatsapp_lista(d,ids[1]);if jsonb_array_length(j->'registros')<>1 then raise exception 'QA reenvio individual inválido';end if;
 j:=public.mobile_whatsapp_lista(d,other_id);if jsonb_array_length(j->'registros')<>0 then raise exception 'QA lista de outro captador acessível';end if;
 begin perform public.mobile_whatsapp_registrar(array[other_id]);exception when others then rejected:=true;end;
 if not rejected then raise exception 'QA registro de outro captador permitido';end if;
 rejected:=false;
 begin execute 'delete from app_privado.mobile_whatsapp_solicitacoes where captacao_id='||quote_literal(ids[1]);exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'QA captador pode apagar histórico';end if;
 execute 'reset role';
 if not exists(select 1 from app_privado.mobile_whatsapp_solicitacoes where captacao_id=ids[1]) then raise exception 'QA histórico ausente';end if;
end $test$;
rollback;
