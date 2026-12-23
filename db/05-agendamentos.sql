-- Etapa 05: agenda da agência, recuperação e trilha de atendimento.
-- Mantém as tabelas de pessoas, captações, contatos e agendamentos da etapa 02.
create table public.agenda_configuracoes (
 unidade_id uuid primary key references public.unidades(id),
 dias smallint[] not null default array[1,2,3,4,5]::smallint[],
 inicio time not null default '09:00', fim time not null default '18:00',
 duracao integer not null default 30 check (duracao in (15,30,45,60,90,120)),
 capacidade integer not null default 1 check (capacidade between 1 and 50),
 check (inicio < fim and cardinality(dias)>0 and dias <@ array[0,1,2,3,4,5,6]::smallint[] and extract(epoch from fim-inicio)>=duracao*60)
);
insert into public.agenda_configuracoes(unidade_id) select id from public.unidades on conflict do nothing;
create table public.agenda_bloqueios (
 id uuid primary key default gen_random_uuid(), unidade_id uuid not null references public.unidades(id),
 inicio timestamptz not null, fim timestamptz not null check(fim>inicio),
 motivo text not null check(length(btrim(motivo)) between 1 and 200),
 criado_por_id uuid not null default auth.uid() references public.usuarios(id),
 ativo boolean not null default true, created_at timestamptz not null default now()
);
create table public.agenda_motivos (
 id uuid primary key default gen_random_uuid(), codigo text not null unique, nome text not null check(length(btrim(nome)) between 1 and 100),
 destino text not null default 'recuperacao' check(destino in ('recuperacao','invalido','bloqueio')),
 ativo boolean not null default true, check((codigo='nao_contatar')=(destino='bloqueio'))
);
insert into public.agenda_motivos(codigo,nome,destino) values
 ('tempo','Falta de tempo','recuperacao'),('transporte','Dificuldade de transporte','recuperacao'),
 ('desconfianca','Desconfiança sobre a agência','recuperacao'),('custos','Receio de custos','recuperacao'),
 ('proposta','Não entendeu a proposta','recuperacao'),('responsavel','Falta de autorização do responsável','recuperacao'),
 ('ausencia','Não compareceu','recuperacao'),('desinteresse','Perdeu o interesse','recuperacao'),
 ('telefone','Telefone incorreto','invalido'),('outro','Outro motivo','recuperacao'),
 ('nao_contatar','Solicitou não receber novos contatos','bloqueio');
alter table public.captacoes add column proximo_contato timestamptz;
alter table public.agendamentos add column duracao_minutos integer not null default 30 check(duracao_minutos between 1 and 120),
 add column profissional_id uuid references public.usuarios(id);
alter table public.contatos add column motivo_agenda_id uuid references public.agenda_motivos(id),
 add column etapa_agenda text check(etapa_agenda in ('agendamento','recuperacao'));
create unique index agenda_um_ativo on public.agendamentos(captacao_id) where status in ('agendado','confirmado');
create index agenda_por_horario on public.agendamentos(data_hora_agendamento) where status in ('agendado','confirmado','compareceu','nao_compareceu');
create index agenda_bloqueios_unidade on public.agenda_bloqueios(unidade_id,inicio,fim) where ativo;
create table public.agenda_recuperacoes (
 id uuid primary key default gen_random_uuid(), captacao_id uuid not null references public.captacoes(id),
 encaminhado_por_id uuid not null references public.usuarios(id),
 motivo_id uuid not null references public.agenda_motivos(id), justificativa text not null check(length(btrim(justificativa)) between 1 and 2000),
 supervisor_id uuid references public.usuarios(id), status text not null default 'pendente'
 check(status in ('pendente','em_analise','reabordar','recuperada','devolvida','encerrada')),
 proximo_contato timestamptz, resolucao text, created_at timestamptz not null default now(), resolved_at timestamptz,
 check(supervisor_id is null or supervisor_id<>encaminhado_por_id)
);
create unique index agenda_uma_recuperacao on public.agenda_recuperacoes(captacao_id) where status in ('pendente','em_analise','reabordar');
create index agenda_recuperacoes_captacao on public.agenda_recuperacoes(captacao_id,created_at desc);
create table public.agenda_eventos (
 id uuid primary key default gen_random_uuid(), captacao_id uuid not null references public.captacoes(id),
 usuario_id uuid not null references public.usuarios(id), tipo text not null,
 descricao text not null, agendamento_id uuid references public.agendamentos(id),
 recuperacao_id uuid references public.agenda_recuperacoes(id), created_at timestamptz not null default now()
);
create index agenda_eventos_captacao on public.agenda_eventos(captacao_id,created_at desc);
insert into public.permissoes(modulo,codigo,descricao) values('agendamentos','agendamentos.recuperar','Analisar e recuperar oportunidades de agendamento');
insert into public.perfis_permissoes(perfil_id,permissao_id)
 select p.id,m.id from public.perfis p cross join public.permissoes m where p.nome in ('administrador','gestor') and m.codigo='agendamentos.recuperar';

-- RLS: somente equipe interna autorizada, sempre dentro da unidade.
alter table public.agenda_configuracoes enable row level security;
alter table public.agenda_bloqueios enable row level security;
alter table public.agenda_motivos enable row level security;
alter table public.agenda_recuperacoes enable row level security;
alter table public.agenda_eventos enable row level security;
revoke all on public.agenda_configuracoes,public.agenda_bloqueios,public.agenda_motivos,public.agenda_recuperacoes,public.agenda_eventos from public,anon,authenticated;
grant select on public.agenda_configuracoes,public.agenda_bloqueios,public.agenda_motivos,public.agenda_recuperacoes,public.agenda_eventos to authenticated;
grant insert,update on public.agenda_configuracoes,public.agenda_bloqueios,public.agenda_motivos to authenticated;
create policy agenda_config_read on public.agenda_configuracoes for select to authenticated using(app_privado.acesso_unidade(unidade_id) and not (select app_privado.one_captador_externo()) and (select app_privado.tem_permissao('agendamentos.visualizar')));
create policy agenda_config_admin_insert on public.agenda_configuracoes for insert to authenticated with check((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id));
create policy agenda_config_admin_update on public.agenda_configuracoes for update to authenticated using((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id)) with check((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id));
create policy agenda_blocks_read on public.agenda_bloqueios for select to authenticated using(app_privado.acesso_unidade(unidade_id) and not (select app_privado.one_captador_externo()) and (select app_privado.tem_permissao('agendamentos.visualizar')));
create policy agenda_blocks_admin_insert on public.agenda_bloqueios for insert to authenticated with check((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id) and criado_por_id=(select auth.uid()));
create policy agenda_blocks_admin_update on public.agenda_bloqueios for update to authenticated using((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id)) with check((select app_privado.tem_perfil('administrador')) and app_privado.acesso_unidade(unidade_id));
create policy agenda_reasons_read on public.agenda_motivos for select to authenticated using(not (select app_privado.one_captador_externo()) and (select app_privado.tem_permissao('agendamentos.visualizar')));
create policy agenda_reasons_admin_insert on public.agenda_motivos for insert to authenticated with check((select app_privado.tem_perfil('administrador')) and codigo<>'nao_contatar' and destino='recuperacao');
create policy agenda_reasons_admin_update on public.agenda_motivos for update to authenticated using((select app_privado.tem_perfil('administrador')) and codigo<>'nao_contatar') with check((select app_privado.tem_perfil('administrador')) and codigo<>'nao_contatar' and destino<>'bloqueio');
create policy agenda_recovery_read on public.agenda_recuperacoes for select to authenticated using(not (select app_privado.one_captador_externo()) and app_privado.acesso_captacao(captacao_id) and ((select app_privado.tem_permissao('contatos.visualizar')) or (select app_privado.tem_permissao('agendamentos.recuperar'))));
create policy agenda_events_read on public.agenda_eventos for select to authenticated using(not (select app_privado.one_captador_externo()) and app_privado.acesso_captacao(captacao_id) and (select app_privado.tem_permissao('agendamentos.visualizar')));

-- Disponibilidade do contato: respeita bloqueios de comunicações já registrados.
-- Para menor, telefone deve coincidir com o de responsável legal ativo.
create function app_privado.agenda_contato_disponivel(p_pessoa uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pessoas p where p.id=p_pessoa and p.ativo
 and coalesce(p.telefone_normalizado,'') ~ '^55[1-9][0-9]{9,10}$'
 and not exists(select 1 from (select distinct on (tipo_consentimento) tipo_consentimento,status from public.consentimentos
 where pessoa_id=p.id and tipo_consentimento in ('tratamento_dados','comunicacoes')
 order by tipo_consentimento,coalesce(data_revogacao,data_consentimento,'-infinity'::timestamptz) desc,id desc) ultimo where ultimo.status<>'concedido')
 and (p.data_nascimento<=((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date
 or exists(select 1 from public.pessoas_responsaveis pr join public.responsaveis r on r.id=pr.responsavel_id
 where pr.pessoa_id=p.id and pr.ativo and pr.responsabilidade_legal and app_privado.one_normalizar_telefone(r.telefone)=app_privado.one_normalizar_telefone(p.telefone))))
$$;
revoke all on function app_privado.agenda_contato_disponivel(uuid) from public,anon,authenticated;

-- Usa lock por unidade para que dois agendadores não excedam a capacidade simultaneamente.
create function app_privado.agenda_validar_horario() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.captacoes%rowtype; cfg public.agenda_configuracoes%rowtype; local_ timestamp; fim_ timestamptz; ocupacao integer;
begin
 if new.status not in ('agendado','confirmado') then return new; end if;
 if TG_OP='UPDATE' and new.data_hora_agendamento=old.data_hora_agendamento and new.captacao_id=old.captacao_id and new.duracao_minutos=old.duracao_minutos and old.status in ('agendado','confirmado') then return new; end if;
 select * into c from public.captacoes where id=new.captacao_id;
 if c.captacao_original_id is not null then raise exception 'ONE: Agende pela captação original.'; end if;
 if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato indisponível ou bloqueado.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c.unidade_id::text,507));
 select * into cfg from public.agenda_configuracoes where unidade_id=c.unidade_id;
 if not found then raise exception 'ONE: Configure a agenda da unidade primeiro.'; end if;
 local_ := new.data_hora_agendamento at time zone 'America/Sao_Paulo';
 new.duracao_minutos := cfg.duracao;
 fim_ := new.data_hora_agendamento + make_interval(mins=>cfg.duracao);
 if new.data_hora_agendamento < now() or not extract(dow from local_)::smallint=any(cfg.dias)
 or local_::time<cfg.inicio or local_::time+make_interval(mins=>cfg.duracao)>cfg.fim
 or (fim_ at time zone 'America/Sao_Paulo')::date<>local_::date
 or mod(extract(epoch from(local_::time-cfg.inicio))::integer,cfg.duracao*60)<>0 then
 raise exception 'ONE: Horário fora da disponibilidade da agência.'; end if;
 if exists(select 1 from public.agenda_bloqueios b where b.unidade_id=c.unidade_id and b.ativo and b.inicio<fim_ and b.fim>new.data_hora_agendamento) then raise exception 'ONE: Horário bloqueado.'; end if;
 select count(*) into ocupacao from public.agendamentos a join public.captacoes cc on cc.id=a.captacao_id
 where cc.unidade_id=c.unidade_id and a.id<>new.id and a.status in ('agendado','confirmado','compareceu','nao_compareceu')
 and a.data_hora_agendamento<fim_ and a.data_hora_agendamento+make_interval(mins=>a.duracao_minutos)>new.data_hora_agendamento;
 if ocupacao>=cfg.capacidade then raise exception 'ONE: Horário lotado; selecione outro.'; end if;
 return new;
end $$;
revoke all on function app_privado.agenda_validar_horario() from public,anon,authenticated;
create trigger trg_agenda_validar_horario before insert or update of status,data_hora_agendamento,captacao_id,duracao_minutos on public.agendamentos for each row execute function app_privado.agenda_validar_horario();

-- Retorna apenas capacidade e horários, sem identidade de terceiros.
create function app_privado.agenda_horarios(p_unidade uuid,p_dia date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare cfg public.agenda_configuracoes%rowtype;
begin
 if auth.uid() is null or not app_privado.acesso_unidade(p_unidade) or app_privado.one_captador_externo() or not app_privado.tem_permissao('agendamentos.visualizar') then raise exception 'Acesso negado'; end if;
 select * into cfg from public.agenda_configuracoes where unidade_id=p_unidade;
 if not found or p_dia is null or not extract(dow from p_dia)::smallint=any(cfg.dias) then return '[]'::jsonb; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('hora',to_char(s.local_,'HH24:MI'),'inicio',s.inicio,'capacidade',cfg.capacidade,'ocupados',s.ocupados,'bloqueado',s.bloqueado,'passado',s.inicio<now()) order by s.local_)
 from (select g.local_,g.local_ at time zone 'America/Sao_Paulo' inicio,
 (select count(*) from public.agendamentos a join public.captacoes c on c.id=a.captacao_id where c.unidade_id=p_unidade and a.status in ('agendado','confirmado','compareceu','nao_compareceu') and a.data_hora_agendamento<(g.local_+make_interval(mins=>cfg.duracao)) at time zone 'America/Sao_Paulo' and a.data_hora_agendamento+make_interval(mins=>a.duracao_minutos)>g.local_ at time zone 'America/Sao_Paulo') ocupados,
 exists(select 1 from public.agenda_bloqueios b where b.unidade_id=p_unidade and b.ativo and b.inicio<(g.local_+make_interval(mins=>cfg.duracao)) at time zone 'America/Sao_Paulo' and b.fim>g.local_ at time zone 'America/Sao_Paulo') bloqueado
 from generate_series(p_dia+cfg.inicio,p_dia+cfg.fim-make_interval(mins=>cfg.duracao),make_interval(mins=>cfg.duracao)) g(local_)) s),'[]'::jsonb);
end $$;
revoke all on function app_privado.agenda_horarios(uuid,date) from public,anon;
grant execute on function app_privado.agenda_horarios(uuid,date) to authenticated;
create function public.agenda_horarios(p_unidade uuid,p_dia date) returns jsonb language sql stable security invoker set search_path='' as $$select app_privado.agenda_horarios(p_unidade,p_dia)$$;
revoke all on function public.agenda_horarios(uuid,date) from public,anon;
grant execute on function public.agenda_horarios(uuid,date) to authenticated;

-- Consulta restrita do telefone, incluindo validacao de responsável e restrições.
create function app_privado.agenda_contato(p_captacao uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.pessoas%rowtype; menor boolean; disponivel boolean;
begin
 if auth.uid() is null or app_privado.one_captador_externo() or not app_privado.acesso_captacao(p_captacao) or not app_privado.tem_permissao('contatos.visualizar') then raise exception 'Acesso negado'; end if;
 select pp.* into p from public.captacoes c join public.pessoas pp on pp.id=c.pessoa_id where c.id=p_captacao;
 menor:=p.data_nascimento>((now() at time zone 'America/Sao_Paulo')::date-interval '18 years')::date;
 disponivel:=app_privado.agenda_contato_disponivel(p.id) and not exists(select 1 from public.agenda_recuperacoes rr where rr.captacao_id=p_captacao and rr.status in ('pendente','em_analise','reabordar') and (rr.supervisor_id is distinct from auth.uid() or not app_privado.tem_permissao('agendamentos.recuperar')));
 return jsonb_build_object('disponivel',disponivel,'telefone',case when disponivel then p.telefone_normalizado end,'menor',menor);
end $$;
revoke all on function app_privado.agenda_contato(uuid) from public,anon;
grant execute on function app_privado.agenda_contato(uuid) to authenticated;
create function public.agenda_contato(p_captacao uuid) returns jsonb language sql stable security invoker set search_path='' as $$select app_privado.agenda_contato(p_captacao)$$;
revoke all on function public.agenda_contato(uuid) from public,anon;
grant execute on function public.agenda_contato(uuid) to authenticated;

-- Operações atômicas. Função privilegiada fica no schema privado, com
-- autorização explícita por perfil, permissão, unidade, captura e transição.
create function app_privado.agenda_acao(p_captacao uuid,p_acao text,p_dados jsonb default '{}'::jsonb) returns jsonb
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
  if not app_privado.agenda_contato_disponivel(c.pessoa_id) then raise exception 'ONE: Contato bloqueado ou indisponível; encaminhe à administração.'; end if;
 elsif p_acao='resolver' then
  if not supervisor or obs='' then raise exception 'ONE: Informe a justificativa da resolução.'; end if;
  if resultado='devolver' then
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
     update public.captacoes set status='contato_invalido',proximo_contato=null where id=c.id;
     if r.id is not null then update public.agenda_recuperacoes set status='devolvida',resolved_at=now(),resolucao=obs,proximo_contato=null where id=r.id; end if;
     evento:='Telefone inválido; encaminhar para revisão cadastral. '||obs;
    else
     update public.captacoes set status=case when p_acao='falta' then 'nao_compareceu' else 'sem_interesse' end,proximo_contato=null,responsavel_contato_id=coalesce(responsavel_contato_id,ator) where id=c.id;
     if r.id is null then
      insert into public.agenda_recuperacoes(captacao_id,encaminhado_por_id,motivo_id,justificativa) values(c.id,ator,m.id,obs) returning id into rec_id;
      evento:='Encaminhado para recuperação: '||m.nome||'. '||obs;
     else
      evento:='Objeção registrada na recuperação: '||m.nome||'. '||obs;
     end if;
    end if;
    insert into public.contatos(captacao_id,usuario_id,canal,resultado,observacoes,motivo_agenda_id,etapa_agenda)
    values(c.id,ator,canal,case when m.destino='invalido' then 'numero_invalido' else 'recusou' end,obs,m.id,etapa);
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
revoke all on function app_privado.agenda_acao(uuid,text,jsonb) from public,anon;
grant execute on function app_privado.agenda_acao(uuid,text,jsonb) to authenticated;
create function public.agenda_acao(p_captacao uuid,p_acao text,p_dados jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select app_privado.agenda_acao(p_captacao,p_acao,p_dados)$$;
revoke all on function public.agenda_acao(uuid,text,jsonb) from public,anon;
grant execute on function public.agenda_acao(uuid,text,jsonb) to authenticated;

-- As escritas operacionais passam pela operação atômica; UI de captação continua
-- autorizada a corrigir informações cadastrais, não a simular uma visita.
revoke insert,update,delete on public.agendamentos, public.contatos from authenticated,anon;
create function app_privado.agenda_proteger_status_captacao() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('authenticated','anon') and (new.status is distinct from old.status or new.proximo_contato is distinct from old.proximo_contato or new.responsavel_contato_id is distinct from old.responsavel_contato_id) then
  raise exception 'ONE: Registre a mudança de status pelo módulo de agendamentos.';
 end if;
 return new;
end $$;
revoke all on function app_privado.agenda_proteger_status_captacao() from public,anon,authenticated;
create trigger trg_agenda_proteger_status before update on public.captacoes for each row execute function app_privado.agenda_proteger_status_captacao();
-- Configuração e bloqueios compartilham a trava dos agendamentos.
create function app_privado.agenda_travar_config() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.unidade_id::text,507));return new;
end $$;
revoke all on function app_privado.agenda_travar_config() from public,anon,authenticated;
create trigger trg_agenda_config_lock before insert or update on public.agenda_configuracoes for each row execute function app_privado.agenda_travar_config();
create trigger trg_agenda_bloqueios_lock before insert or update on public.agenda_bloqueios for each row execute function app_privado.agenda_travar_config();
