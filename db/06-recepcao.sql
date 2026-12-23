-- Etapa 06: recepção, ficha e fila de avaliação. Dados pessoais em esquema não exposto.
create table app_privado.recepcao_visitas (
 id uuid primary key default gen_random_uuid(),
 pessoa_id uuid not null references public.pessoas(id),
 unidade_id uuid not null references public.unidades(id),
 captacao_id uuid references public.captacoes(id),
 agendamento_id uuid unique references public.agendamentos(id),
 atendimento_id uuid unique references public.atendimentos(id),
 status text not null default 'recepcionado' check(status in ('recepcionado','preenchendo_ficha','ficha_recebida','aguardando_atendimento','em_atendimento','concluido')),
 chegada timestamptz not null default now(),
 recepcionista_id uuid not null references public.usuarios(id),
 profissional_id uuid references public.usuarios(id),
 ficha jsonb not null default '{}'::jsonb,
 produtor jsonb not null default '{}'::jsonb,
 ficha_origem text check(ficha_origem in ('recepcao','candidato')),
 ficha_enviada_em timestamptz,
 ficha_validada_em timestamptz,
 ficha_validada_por uuid references public.usuarios(id),
 responsavel_conferido boolean not null default false,
 resultado text check(resultado in ('fechamento','retorno','desistencia','nao_contatar')),
 justificativa text,
 proximo_contato timestamptz,
 token_hash bytea unique,
 token_expira timestamptz,
 updated_at timestamptz not null default now(),
 foreign key(captacao_id,pessoa_id,unidade_id) references public.captacoes(id,pessoa_id,unidade_id),
 foreign key(agendamento_id,captacao_id) references public.agendamentos(id,captacao_id)
);
alter table app_privado.recepcao_visitas enable row level security;
revoke all on app_privado.recepcao_visitas from public,anon,authenticated;
create index recepcao_unidade_data_idx on app_privado.recepcao_visitas(unidade_id,chegada);
create unique index recepcao_visita_aberta_idx on app_privado.recepcao_visitas(pessoa_id,unidade_id) where status<>'concluido';

create table app_privado.recepcao_eventos(
 id uuid primary key default gen_random_uuid(),
 visita_id uuid not null references app_privado.recepcao_visitas(id),
 usuario_id uuid references public.usuarios(id),
 acao text not null,
 momento timestamptz not null default now()
);
alter table app_privado.recepcao_eventos enable row level security;
revoke all on app_privado.recepcao_eventos from public,anon,authenticated;
create index recepcao_eventos_visita_idx on app_privado.recepcao_eventos(visita_id,momento);

-- A competência do usuário e o escopo individual continuam sendo verificados em cada RPC.
create function app_privado.recepcao_permite(p_unidade uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select app_privado.acesso_unidade(p_unidade) and not app_privado.one_captador_externo()
 and (app_privado.tem_permissao('recepcao.visualizar') or app_privado.tem_permissao('atendimentos.visualizar'))
$$;
create function app_privado.recepcao_escopo(v app_privado.recepcao_visitas) returns boolean
language sql stable security invoker set search_path='' as $$
 select app_privado.recepcao_permite(v.unidade_id) and (
 app_privado.one_escopo_atual() in ('perfil','todos') or
 app_privado.one_ator_escopo(v.recepcionista_id) or app_privado.one_ator_escopo(v.profissional_id) or
 (v.captacao_id is not null and app_privado.one_escopo_captacao(v.captacao_id)))
$$;
create function app_privado.recepcao_limpar(p jsonb, produtor boolean default false) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare k text; x jsonb; out_ jsonb:='{}'::jsonb; s text;
 keys_ text[]:=case when produtor then array['altura','peso','busto','torax','cintura','quadril','pele','olhos','cabelo','manequim','sapato','cicatriz','observacoes']
 else array['sexo','endereco','numero','bairro','cidade','telefone','celular','email','instagram','pai','profissao_pai','mae','profissao_mae','idioma','qual_idioma','estuda','horario_estudo','trabalha','horario_trabalho','responsavel_nome','responsavel_parentesco','responsavel_telefone'] end;
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>16000 then raise exception 'ONE: Ficha inválida.'; end if;
 for k,x in select key,value from jsonb_each(p) loop
  if not k=any(keys_) or jsonb_typeof(x)<>'string' then raise exception 'ONE: Campo inválido na ficha.'; end if;
  s:=btrim(x#>>'{}');
  if length(s)>(case when k='observacoes' then 2000 else 250 end) then raise exception 'ONE: Campo muito longo.'; end if;
  if k in ('idioma','estuda','trabalha') and s not in ('','Sim','Não') then raise exception 'ONE: Resposta inválida.'; end if;
  if s<>'' then out_:=out_||jsonb_build_object(k,s); end if;
 end loop;
 return out_;
end $$;

create function app_privado.recepcao_lista(p_unidade uuid,p_dia date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare items jsonb; equipe jsonb;
begin
 if not app_privado.recepcao_permite(p_unidade) or p_dia is null then raise exception 'ONE: Acesso negado.'; end if;
 select coalesce(jsonb_agg(j order by horario,id),'[]'::jsonb) into items from (
 select v.id, v.chegada horario, jsonb_build_object(
 'id',v.id,'agendamento_id',v.agendamento_id,'captacao_id',v.captacao_id,'status',v.status,
 'nome',p.nome_completo,'nascimento',p.data_nascimento,'telefone',p.telefone,'chegada',v.chegada,
 'horario',a.data_hora_agendamento,'recepcionista',ur.nome_completo,'profissional_id',v.profissional_id,'profissional',up.nome_completo,
 'ficha',case when app_privado.tem_permissao('recepcao.editar') or app_privado.tem_permissao('atendimentos.visualizar') then v.ficha else '{}'::jsonb end,'produtor',case when app_privado.tem_permissao('atendimentos.visualizar') then v.produtor else '{}'::jsonb end,
 'origem',v.ficha_origem,'responsavel_conferido',v.responsavel_conferido,'resultado',v.resultado,'justificativa',v.justificativa,
 'proximo_contato',v.proximo_contato,'inicio',at.data_hora_inicio,'fim',at.data_hora_fim,
 'token_ativo',coalesce(v.token_expira>now() and v.token_hash is not null,false),
 'eventos',(select coalesce(jsonb_agg(jsonb_build_object('acao',ev.acao,'momento',ev.momento,'usuario',us.nome_completo) order by ev.momento),'[]'::jsonb) from app_privado.recepcao_eventos ev left join public.usuarios us on us.id=ev.usuario_id where ev.visita_id=v.id)
 ) j
 from app_privado.recepcao_visitas v join public.pessoas p on p.id=v.pessoa_id
 left join public.agendamentos a on a.id=v.agendamento_id left join public.usuarios ur on ur.id=v.recepcionista_id
 left join public.usuarios up on up.id=v.profissional_id left join public.atendimentos at on at.id=v.atendimento_id
 where v.unidade_id=p_unidade and app_privado.recepcao_escopo(v)
 and ((v.chegada at time zone 'America/Sao_Paulo')::date=p_dia or (a.data_hora_agendamento at time zone 'America/Sao_Paulo')::date=p_dia or (v.proximo_contato at time zone 'America/Sao_Paulo')::date=p_dia)
 union all
 select a.id,a.data_hora_agendamento,jsonb_build_object('agendamento_id',a.id,'captacao_id',c.id,'nome',p.nome_completo,'nascimento',p.data_nascimento,'telefone',p.telefone,'status',a.status,
 'horario',a.data_hora_agendamento,'chegada',a.data_hora_comparecimento,'profissional_id',a.profissional_id)
 from public.agendamentos a join public.captacoes c on c.id=a.captacao_id join public.pessoas p on p.id=c.pessoa_id
 where c.unidade_id=p_unidade and app_privado.one_escopo_captacao(c.id)
 and (a.data_hora_agendamento at time zone 'America/Sao_Paulo')::date=p_dia
 and not exists(select 1 from app_privado.recepcao_visitas v where v.agendamento_id=a.id)
 ) q;
 select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'nome',u.nome_completo) order by u.nome_completo),'[]'::jsonb) into equipe
 from public.usuarios u where u.ativo and app_privado.one_permissao_usuario(u.id,'atendimentos.cadastrar')
 and app_privado.one_permissao_usuario(u.id,'atendimentos.editar')
 and (app_privado.membro_unidade(p_unidade,u.id) or (u.id=auth.uid() and app_privado.tem_perfil('administrador')));
 return jsonb_build_object('visitas',items,'profissionais',equipe);
end $$;

create function app_privado.recepcao_acao(p_unidade uuid,p_acao text,p_id uuid default null,p_dados jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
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
   if not found or a.status not in ('agendado','confirmado','compareceu') or (a.data_hora_agendamento at time zone 'America/Sao_Paulo')::date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'ONE: Agendamento indisponível para check-in.'; end if;
   select * into c from public.captacoes where id=a.captacao_id for update;
   select * into a from public.agendamentos where id=a.id for update;
   if a.status not in ('agendado','confirmado','compareceu') or c.status in ('contratado','convertido_em_talento','encerrado') then raise exception 'ONE: Visita já encerrada ou alterada.'; end if;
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
end $$;

-- Portador do token imprevisível tem acesso somente à própria ficha, sem leitura dos dados internos.
-- O token é armazenado apenas como hash e consumido no primeiro envio.
create function app_privado.recepcao_candidato(p_token text,p_ficha jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v app_privado.recepcao_visitas%rowtype; p public.pessoas%rowtype; dados jsonb; menor boolean;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'ONE: Link inválido ou expirado.'; end if;
 select * into v from app_privado.recepcao_visitas where token_hash=sha256(convert_to(p_token,'UTF8')) and token_expira>now() and status='preenchendo_ficha' for update;
 if not found then raise exception 'ONE: Link inválido ou expirado. Solicite outro à recepção.'; end if;
 select * into p from public.pessoas where id=v.pessoa_id and ativo;
 if not found then raise exception 'ONE: Link inválido ou expirado.'; end if;
 menor:=p.data_nascimento>((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date;
 if p_ficha is null then return jsonb_build_object('ok',true,'primeiro_nome',split_part(p.nome_completo,' ',1),'menor',menor); end if;
 dados:=app_privado.recepcao_limpar(p_ficha);
 if menor and (coalesce(dados->>'responsavel_nome','')='' or coalesce(dados->>'responsavel_parentesco','')='' or app_privado.one_normalizar_telefone(coalesce(dados->>'responsavel_telefone',''))!~'^[1-9][0-9]{9,10}$') then raise exception 'ONE: Informe os dados do responsável legal.'; end if;
 update app_privado.recepcao_visitas set ficha=dados,status='ficha_recebida',ficha_origem='candidato',ficha_enviada_em=now(),token_hash=null,token_expira=null,updated_at=now() where id=v.id;
 insert into app_privado.recepcao_eventos(visita_id,acao) values(v.id,'envio_candidato');
 return jsonb_build_object('ok',true);
end $$;

revoke all on function app_privado.recepcao_permite(uuid),app_privado.recepcao_escopo(app_privado.recepcao_visitas),app_privado.recepcao_limpar(jsonb,boolean),app_privado.recepcao_lista(uuid,date),app_privado.recepcao_acao(uuid,text,uuid,jsonb),app_privado.recepcao_candidato(text,jsonb) from public,anon,authenticated;
grant execute on function app_privado.recepcao_lista(uuid,date),app_privado.recepcao_acao(uuid,text,uuid,jsonb) to authenticated;
grant usage on schema app_privado to anon;
grant execute on function app_privado.recepcao_candidato(text,jsonb) to anon;
create function public.recepcao_lista(p_unidade uuid,p_dia date) returns jsonb language sql stable security invoker set search_path='' as $$select app_privado.recepcao_lista(p_unidade,p_dia)$$;
create function public.recepcao_acao(p_unidade uuid,p_acao text,p_id uuid default null,p_dados jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select app_privado.recepcao_acao(p_unidade,p_acao,p_id,p_dados)$$;
create function public.recepcao_candidato(p_token text,p_ficha jsonb default null) returns jsonb language sql security invoker set search_path='' as $$select app_privado.recepcao_candidato(p_token,p_ficha)$$;
revoke all on function public.recepcao_lista(uuid,date),public.recepcao_acao(uuid,text,uuid,jsonb),public.recepcao_candidato(text,jsonb) from public,anon,authenticated;
grant execute on function public.recepcao_lista(uuid,date),public.recepcao_acao(uuid,text,uuid,jsonb) to authenticated;
grant execute on function public.recepcao_candidato(text,jsonb) to anon;
