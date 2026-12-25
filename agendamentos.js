import * as api from './auth.js?v=0.4.1';
import {age,today,external,formatPhone} from './captacao.js?v=0.4.1';
const TZ='America/Sao_Paulo';
const STATUS={nova_captacao:'Nova captação',aguardando_contato:'Aguardando contato',em_contato:'Em contato',sem_retorno:'Aguardando resposta',agendado:'Agendado',reagendado:'Reagendado',confirmado:'Confirmado',compareceu:'Compareceu',nao_compareceu:'Não compareceu',sem_interesse:'Recusou / desistiu',contato_invalido:'Telefone inválido',encerrado:'Encerrado',contratado:'Contratado',convertido_em_talento:'Convertido em talento',cancelado:'Cancelado'};
const REC={pendente:'Aguardando supervisor',em_analise:'Em recuperação',reabordar:'Reabordagem programada',recuperada:'Recuperado',devolvida:'Devolvido ao agendamento',encerrada:'Encerrado'};
const OPEN=['pendente','em_analise','reabordar'];
const ACTIVE=['agendado','confirmado'];
export const STAGES=[['novas','Novas captações'],['aguardando','Aguardando retorno'],['retornos','Retornos programados'],['agendados','Agendados'],['confirmadas','Presenças confirmadas'],['comparecimentos','Comparecimentos'],['recuperacao','Recuperação de oportunidades'],['arquivadas','Oportunidades arquivadas']];
const stageOf=r=>(['agendado','reagendado'].includes(r.status)||r.agenda_fila==='agendados')&&(r.agendamentos||[]).some(a=>a.status==='confirmado')?'confirmadas':r.agenda_fila??(r.status==='encerrado'?'arquivadas':['sem_interesse','nao_compareceu','contato_invalido'].includes(r.status)?'recuperacao':['agendado','reagendado'].includes(r.status)?'agendados':['compareceu','contratado','convertido_em_talento'].includes(r.status)?null:r.proximo_contato?'retornos':['nova_captacao','aguardando_contato'].includes(r.status)&&!r.responsavel_contato_id?'novas':'aguardando');
const stageLabel=r=>STAGES.find(x=>x[0]===stageOf(r))?.[1]||STATUS[r.status]||'—';
const can=(c,...p)=>p.some(x=>c.permissions.has(x));
export const agendaAllowed=c=>!external(c)&&can(c,'agendamentos.visualizar');
const supervisor=c=>can(c,'agendamentos.recuperar');
const admin=c=>c.roles.some(x=>x.nome==='administrador');
const e=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
const add=(n,...children)=>{n.append(...children);return n};
const btn=(label,cls,fn)=>{const b=e('button',cls,label);b.type='button';b.addEventListener('click',fn);return b};
const panel=(name)=>add(e('section','panel ag-panel'),e('h2','cap-panel-title',name));
const pill=(s,rec=false)=>e('span','status-pill '+(['compareceu','confirmado','recuperada'].includes(s)?'active-pill':OPEN.includes(s)||s==='sem_retorno'?'ag-warning':s==='nao_compareceu'||s==='contato_invalido'?'ag-danger':''),(rec?REC:STATUS)[s]||s||'—');
const active=(ctx,root)=>ctx.active()&&root.isConnected;
const fmt=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:TZ,dateStyle:'short',timeStyle:'short'}):'—';
const time=v=>new Date(v).toLocaleTimeString('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'});
export const dayOf=v=>new Intl.DateTimeFormat('sv-SE',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
export function addDays(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function calendarRange(day,mode){
 if(mode==='semana'){const d=new Date(day+'T00:00:00Z');const start=addDays(day,-(d.getUTCDay()+6)%7);return {start,end:addDays(start,7)}}
 if(mode==='mes'){const [y,m]=day.split('-').map(Number);return {start:day.slice(0,7)+'-01',end:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)}}
 return {start:day,end:addDays(day,1)};
}
const dateLabel=d=>new Date(d+'T12:00:00-03:00').toLocaleDateString('pt-BR',{timeZone:TZ,weekday:'short',day:'2-digit',month:'2-digit'});
export const whatsappHref=(phone,message)=>/^55[1-9]\d{9,10}$/.test(phone||'')?'https://wa.me/'+phone+'?text='+encodeURIComponent(message):null;
export function contactMessage(name,minor,appointment,recovery=false){
 const first=String(name||'').trim().split(/\s+/)[0];
 const greeting=minor?'Olá! Tudo bem? Estamos entrando em contato com o responsável por '+first+'.':'Olá, '+first+'! Tudo bem?';
 if(appointment)return greeting+' Aqui é da ONE Talents Agency. Gostaríamos de confirmar sua visita à agência no dia '+fmt(appointment)+'. Podemos confirmar sua presença?';
 if(recovery)return greeting+' Aqui é da ONE Talents Agency. Estou dando continuidade ao seu atendimento e gostaria de esclarecer suas dúvidas sobre a nossa agência. Podemos conversar?';
 return greeting+' Aqui é da ONE Talents Agency. Recebemos seu cadastro em nossa ação de captação e gostaríamos de convidar você para conhecer nossa agência e nossos serviços. Podemos combinar um horário?';
}
function field(label,{type='text',options,value='',required=false,min,maxLength,max,wide=false}={}){
 const wrap=e('div','cap-field'+(wide?' cap-wide':'')),lab=e('label','',label+(required?' *':''));
 const n=e(options?'select':type==='textarea'?'textarea':'input');if(!options&&type!=='textarea')n.type=type;if(type==='textarea')n.rows=3;
 if(options)for(const [v,t] of options){const o=e('option','',t);o.value=v;n.append(o)}
 n.value=value;n.required=required;if(min!==undefined)n.min=min;if(max!==undefined)n.max=max;if(maxLength)n.maxLength=maxLength;
 return {wrap:add(wrap,add(lab,n)),input:n};
}
const val=f=>f.input.value.trim();
const msg=(text,ok=false)=>{const m=e('p','message'+(ok?' ok':''),text);m.role='status';return m};
function feedback(m,text,ok=false){m.hidden=!text;m.textContent=text;m.className='message'+(ok?' ok':'')}
const activeRec=row=>(row.recuperacoes||[]).find(r=>OPEN.includes(r.status));
const currentAppointment=row=>(row.agendamentos||[]).find(a=>ACTIVE.includes(a.status));
const attendedAppointment=row=>(row.agendamentos||[]).filter(a=>a.status==='compareceu').sort((a,b)=>String(b.data_hora_comparecimento||b.data_hora_agendamento||'').localeCompare(String(a.data_hora_comparecimento||a.data_hora_agendamento||'')))[0];
const localName=r=>[r.local?.nome_local,r.local?.identificacao_unidade,r.local?.cidade].filter(Boolean).join(' — ');
const selection='id,agenda_fila,agenda_reserva_id,agenda_reserva_ate,pessoa_id,unidade_id,captador_id,responsavel_contato_id,status,data_captacao,proximo_contato,observacoes,local_captacao_id,pessoa:pessoas!captacoes_pessoa_id_fkey!inner(id,nome_completo,data_nascimento),local:locais_captacao!captacoes_local_captacao_id_unidade_id_fkey(nome_local,identificacao_unidade,cidade),agendamentos!agendamentos_captacao_id_fkey(id,status,data_hora_agendamento,data_hora_comparecimento,duracao_minutos,profissional_id,agendador_id,motivo_cancelamento,observacoes,created_at),recuperacoes:agenda_recuperacoes(id,status,motivo_id,justificativa,encaminhado_por_id,supervisor_id,proximo_contato,created_at,resolucao,resolved_at)';
async function getAll(table,params){let out=[];for(let offset=0;;offset+=500){const r=await api.rows(table,{...params,limit:'500',offset:String(offset)});out.push(...r);if(r.length<500)return out}}
function selectUnit(c,value){return field('Unidade',{options:c.units.map(u=>[u.id,u.nome]),value})}
let state={user:null,view:'fila',unit:'',date:'',mode:'dia',detail:null};
export function resetAgenda(){state={user:null,view:'fila',unit:'',date:'',mode:'dia',detail:null}}
export async function renderAgenda(root,c,initial='fila'){
 if(!agendaAllowed(c)){root.append(e('p','empty','Área reservada à equipe interna de agendamentos.'));return}
 if(state.user!==c.profile.id){resetAgenda();state.user=c.profile.id;state.view=initial;state.unit=c.units[0]?.id||'';state.date=today()}
 state.view=initial;
 if(!c.units.some(u=>u.id===state.unit))state.unit=c.units[0]?.id||'';
 if(!state.unit){root.append(e('p','empty','Nenhuma unidade vinculada. Consulte a administração.'));return}
 const defs=[['fila','Central de contatos'],['calendario','Calendário'],...(admin(c)?[['config','Configurações']]:[])];
 if(!defs.some(x=>x[0]===state.view))state.view='fila';
 root.replaceChildren(add(e('header','page-heading'),add(e('div'),e('h1','','Agendamentos'),e('p','muted','Carregando central…'))));
 const [reasons,team,locals]=await Promise.all([
  api.rows('agenda_motivos',{select:'id,codigo,nome,destino,ativo',order:'nome.asc'}),
  api.rpc('consultar_equipe').catch(()=>[]),
  api.rows('locais_captacao',{select:'id,unidade_id,nome_local,identificacao_unidade,cidade',order:'nome_local.asc'}).catch(()=>[])
 ]);
 if(!active(c,root))return;
 const env={c,reasons,team:Array.isArray(team)?team:[],locals,root,names:new Map((Array.isArray(team)?team:[]).map(u=>[u.id,u.nome_completo]))};
 const personName=id=>env.names.get(id)||(id===c.profile.id?c.profile.nome_completo:id?'Colaborador vinculado':'Não atribuído');
 env.personName=personName;
 let seq=0,stage='novas';
 async function show(view=state.view){env.release?.();env.release=null;const s=++seq;state.view=view;state.detail=null;root.replaceChildren(add(e('header','page-heading'),add(e('div'),e('h1','','Agendamentos'),e('p','muted','Contatos, agenda de visitas e recuperação de oportunidades.'))));
  const tabs=e('nav','cap-tabs');for(const [k,t] of defs){const b=btn(t,'cap-tab'+(k===view?' active':''),()=>show(k));if(k===view)b.setAttribute('aria-current','page');tabs.append(b)}root.append(tabs);
  const body=e('div','ag-body ag-modern');root.append(body);env.live=()=>active(c,root)&&seq===s;env.refresh=()=>renderAgenda(root,c,view);env.getStage=()=>stage;env.setStage=v=>{stage=v};
  const unit=selectUnit(c,state.unit);unit.input.addEventListener('change',()=>{state.unit=val(unit);show(view)});const toolbar=add(e('div','unit-control'),unit.wrap,btn('Atualizar','secondary',()=>show(view)));if(!c.mountUnitToolbar?.(toolbar))body.append(toolbar);
  try{if(view==='fila')await queue(body,env);else if(view==='config')await settings(body,env);else await calendar(body,env)}
  catch{if(env.live())body.append(msg('Não foi possível carregar os dados. Verifique a conexão e suas permissões.'),btn('Tentar novamente','secondary',()=>show(view)))}
 }
 await show();
}
export function queueParams({unit,stage='novas',filter='',page=0,search='',captador='',responsavel='',local='',inicio='',fim='',sort='antigos',pageSize=30}){
 if(!STAGES.some(x=>x[0]===stage))throw Error('Fila inválida.');
 const params={select:selection,agenda_fila:'eq.'+(stage==='confirmadas'?'agendados':stage),order:sort==='retornos'||stage==='retornos'?'proximo_contato.asc.nullslast,data_captacao.asc,id.asc':sort==='recentes'?'data_captacao.desc,id.desc':'data_captacao.asc,id.asc',limit:String(pageSize+1),offset:String(page*pageSize),unidade_id:'eq.'+unit,captacao_original_id:'is.null'};
 if(['agendados','confirmadas','comparecimentos'].includes(stage)){
  params.select=params.select.replace('agendamentos!agendamentos_captacao_id_fkey(','agendamentos!agendamentos_captacao_id_fkey!inner(');
  params['agendamentos.status']=stage==='comparecimentos'?'eq.compareceu':stage==='confirmadas'?'eq.confirmado':'eq.agendado';
  if(stage==='comparecimentos')delete params.agenda_fila;
  else if(filter&&filter!=='confirmado')params.status='eq.'+filter;
 }else if(filter)params.status='eq.'+filter;
 if(captador)params.captador_id='eq.'+captador;if(responsavel)params.responsavel_contato_id='eq.'+responsavel;if(local)params.local_captacao_id='eq.'+local;
 if(inicio&&fim&&inicio>fim)throw Error('Período inválido.');
 if(inicio||fim)params.and='('+[inicio?'data_captacao.gte.'+inicio+'T00:00:00-03:00':'',fim?'data_captacao.lt.'+addDays(fim,1)+'T00:00:00-03:00':''].filter(Boolean).join(',')+')';
 const raw=String(search).trim(),q=raw.replace(/[%*(),"\\]/g,' ').trim();
 if(q){if(/^[\d+().\s-]+$/.test(raw)){let digits=raw.replace(/\D/g,'');if([12,13].includes(digits.length)&&digits.startsWith('55'))digits=digits.slice(2);if(digits)params['pessoa.telefone']='ilike.*'+digits+'*'}else params['pessoa.nome_completo']='ilike.*'+q+'*'}
 return params;
}
const navBtn=(label,fn)=>btn(label,'secondary ag-compact-btn',fn);
async function queue(body,env){
 const {c,reasons,personName}=env;
 let stage=env.getStage();const p=panel('Fila de atendimento');p.className+=' ag-queue-panel';body.append(p);
 const top=e('div','ag-queue-top');const metrics=e('div','ag-kpis');top.append(metrics);p.append(top);
 const search=field(can(c,'contatos.visualizar')?'Nome ou telefone':'Nome',{maxLength:100}),status=field('Status',{options:[['','Todos desta fila'],...Object.entries(STATUS)],value:''}),
 captador=field('Captador',{options:[['','Todos'],...env.team.map(x=>[x.id,x.nome_completo])]}),
 resp=field('Responsável pelo contato',{options:[['','Todos'],...env.team.map(x=>[x.id,x.nome_completo])]}),
 local=field('Local de captação',{options:[['','Todos'],...env.locals.filter(l=>l.unidade_id===state.unit).map(l=>[l.id,[l.nome_local,l.identificacao_unidade,l.cidade].filter(Boolean).join(' — ')])]}),
 inicio=field('Captação a partir de',{type:'date'}),fim=field('Captação até',{type:'date'}),
 sort=field('Ordenar por',{options:[['antigos','Mais antigos primeiro'],['recentes','Mais recentes primeiro'],['retornos','Data de retorno']],value:'antigos'});
 const form=e('form','ag-search-form'),submit=e('button','primary','Buscar');submit.type='submit';
 const advanced=add(e('details','ag-advanced'),e('summary','','Mais filtros'),add(e('div','ag-advanced-fields'),captador.wrap,resp.wrap,local.wrap,inicio.wrap,fim.wrap,sort.wrap));
 const clear=navBtn('Limpar filtros',()=>{search.input.value='';status.input.value='';captador.input.value='';resp.input.value='';local.input.value='';inicio.input.value='';fim.input.value='';sort.input.value='antigos';applied=makeFilter();resetSelection();load(0);refreshMetrics()});
 form.append(add(e('div','ag-search-row'),search.wrap,status.wrap,submit),advanced,clear);
 const workspace=e('div','ag-workspace'),listPane=e('section','ag-list-pane'),listTitle=e('div','ag-list-heading'),countLabel=e('p','muted',''),list=e('div','ag-lead-list'),pager=e('div','ag-page-nav');listPane.append(listTitle,list,pager);listTitle.append(e('h3','','Pessoas captadas'),countLabel);
 const detailPane=e('section','ag-detail-pane'),detailNav=e('div','ag-detail-nav'),detailHost=e('div','ag-detail-host');detailPane.append(detailNav,detailHost);workspace.append(listPane,detailPane);p.append(workspace);const filterPanel=add(e('section','ag-filter-bottom'),e('h3','','Filtros da fila'),form);p.append(filterPanel);
 let request=0,metricRequest=0,page=0,hasNext=false,items=[],selected=null,selectedIndex=-1,selectedHistoryOnly=false,loading=false,hiddenList=false,applied={filter:'',search:'',captador:'',responsavel:'',local:'',inicio:'',fim:'',sort:'antigos'};
 const alive=()=>p.isConnected&&c.active();
 const makeFilter=()=>({filter:val(status),search:can(c,'contatos.visualizar')||!/^[\d+().\s-]+$/.test(val(search))?val(search):'',captador:val(captador),responsavel:val(resp),local:val(local),inicio:val(inicio),fim:val(fim),sort:val(sort)});
 const keyOf=x=>x.id;
 const rowOf=x=>x;
 const setFocus=on=>{hiddenList=on;workspace.className='ag-workspace'+(on?' ag-contact-focus':'');};
 function clearDetail(){detailNav.replaceChildren();detailHost.replaceChildren(add(e('div','ag-empty-detail'),e('h3','','Selecione uma pessoa'),e('p','muted','Clique em um nome da fila para visualizar o atendimento.')))}
 clearDetail();
 function releaseSelected(){const old=selected;if(old&&!selectedHistoryOnly&&stageOf(old)==='novas'&&can(c,'contatos.cadastrar'))api.rpc('agenda_acao',{p_captacao:old.id,p_acao:'liberar_reserva',p_dados:{}}).catch(()=>{});}
 env.release=releaseSelected;
 function resetSelection(){releaseSelected();selected=null;selectedIndex=-1;selectedHistoryOnly=false;setFocus(false);clearDetail()}
 function nav(){detailNav.replaceChildren();if(!selected)return;
  const back=navBtn('‹ Voltar à lista',()=>setFocus(false));back.className+=' ag-back-list';
  const prev=navBtn('‹ Anterior',()=>move(-1)),next=navBtn('Próximo contato ›',()=>move(1));
  prev.disabled=loading||(selectedIndex<=0&&page===0);
  next.disabled=loading||(selectedIndex>=items.length-1&&!hasNext)||(!items.length&&!hasNext);
  detailNav.append(back,e('span','ag-position',selectedIndex>=0?(selectedIndex+1)+' de '+items.length+' nesta página':'Fora do filtro atual'),prev,next);
 }
 function move(dir){if(loading)return;if(selectedIndex<0&&dir>0&&items.length){openItem(items[0],0);return}
  const i=selectedIndex+dir;if(i>=0&&i<items.length){openItem(items[i],i);return}
  if(dir>0&&hasNext)load(page+1,{edge:'first'});else if(dir<0&&page>0)load(page-1,{edge:'last'});
 }
 function itemButton(x,i){
  const row=rowOf(x),r=activeRec(row)||(stage==='arquivadas'?(row.recuperacoes||[]).filter(r=>r.status==='encerrada').sort((a,b)=>String(b.resolved_at||'').localeCompare(String(a.resolved_at||'')))[0]:null),historyOnly=stage==='comparecimentos',a=historyOnly?attendedAppointment(row):currentAppointment(row),person=row.pessoa;
  const b=btn('','ag-lead-row'+(selected&&keyOf(selected)===keyOf(x)?' ag-lead-current':''),()=>openItem(x,i));b.setAttribute('aria-label','Abrir atendimento de '+person.nome_completo);b.setAttribute('aria-pressed',String(!!selected&&keyOf(selected)===keyOf(x)));
  const initials=String(person.nome_completo).trim().split(/\s+/).slice(0,2).map(n=>n[0]||'').join('').toUpperCase();
  const years=age(person.data_nascimento),subtitle=[years===null?'':years+' anos',localName(row)].filter(Boolean).join(' · ');
  const main=add(e('div','ag-lead-main'),e('strong','',person.nome_completo),e('small','',subtitle||'Captação'));
  const next=row.proximo_contato||r?.proximo_contato;
  if(a)main.append(e('small','ag-lead-visit',historyOnly?'Chegada: '+fmt(a.data_hora_comparecimento):'Visita: '+fmt(a.data_hora_agendamento)));
  else if(next&&!historyOnly)main.append(e('small',new Date(next)<=new Date()?'ag-lead-overdue':'','Retorno: '+fmt(next)));
  if(r&&['recuperacao','arquivadas'].includes(stage))main.append(e('small','','Motivo: '+(reasons.find(m=>m.id===r.motivo_id)?.nome||'Registrado')));
  if(row.responsavel_contato_id&&stage!=='novas')main.append(e('small','','Responsável: '+personName(row.responsavel_contato_id)));
  if(stage==='novas'&&row.agenda_reserva_id&&row.agenda_reserva_id!==c.profile.id&&new Date(row.agenda_reserva_ate)>new Date())main.append(e('small','','Em atendimento por '+personName(row.agenda_reserva_id)));
  b.append(e('span','ag-avatar',initials||'—'),main,add(e('div','ag-lead-state'),pill(historyOnly?'compareceu':r?.status||a?.status||row.status,!historyOnly&&!!r),e('span','ag-lead-arrow','›')));
  return b;
 }
 function paintList(){list.replaceChildren();items.forEach((x,i)=>list.append(itemButton(x,i)));
  if(!items.length)list.append(e('p','empty','Nenhuma oportunidade nesta fila.'));
  countLabel.textContent=items.length+' nesta página'+(hasNext?' · mais resultados':'');pager.replaceChildren();
  const prev=navBtn('‹ Anterior',()=>load(page-1,{clear:true})),next=navBtn('Próxima ›',()=>load(page+1,{clear:true}));prev.disabled=page===0||loading;next.disabled=!hasNext||loading;
  pager.append(prev,e('span','muted','Página '+(page+1)),next);nav();
 }
 async function openItem(x,i,{focus=true}={}){
  if(!alive()||loading||!rowOf(x)?.pessoa)return;
  if(selected&&selected.id!==x.id)releaseSelected();selected=x;selectedIndex=i;selectedHistoryOnly=stage==='comparecimentos';setFocus(focus||hiddenList);paintList();detailHost.replaceChildren();
  const row=rowOf(x),rec=activeRec(row)||(stage==='arquivadas'?(row.recuperacoes||[]).filter(r=>r.status==='encerrada').sort((a,b)=>String(b.resolved_at||'').localeCompare(String(a.resolved_at||'')))[0]:null),historyOnly=stage==='comparecimentos',appt=historyOnly?attendedAppointment(row):currentAppointment(row);
  // The selected card is independent of the queue; refreshing or filtering never starts a conversation.
  const card=record(row,env,historyOnly?null:rec,appt,historyOnly);card.className+=' ag-selected-record';detailHost.append(card);
  if(['recuperacao','arquivadas'].includes(stage)&&rec){card.append(e('p','ag-recovery-reason','Motivo: '+(reasons.find(y=>y.id===rec.motivo_id)?.nome||'Registrado')+' — '+rec.justificativa),e('p','cap-help','Encaminhado por '+personName(rec.encaminhado_por_id)+' · Supervisor: '+personName(rec.supervisor_id)));if(rec.resolucao)card.append(e('p','cap-note','Resultado: '+rec.resolucao))}
  await detail(card,row,env,async()=>{await refreshMetrics();await load(page,{keep:true})},historyOnly?null:rec?.id||null,historyOnly);
 }
 async function load(target=0,{keep=false,clear=false,edge=null}={}){
  if(target<0||!alive())return;
  const token=++request;loading=true;nav();list.replaceChildren(e('p','empty','Consultando…'));if(clear)resetSelection();
  let params;try{params=queueParams({stage,unit:state.unit,...applied,page:target})}catch(err){loading=false;list.replaceChildren(msg(err.message));nav();return}
  try{
   const raw=await api.rows('captacoes',params);
   if(!alive()||token!==request)return;
   page=target;hasNext=raw.length>30;items=raw.slice(0,30).filter(x=>rowOf(x)?.pessoa);
   if(!items.length&&page>0&&keep){loading=false;await load(page-1,{keep:true});return}
   loading=false;paintList();
   if(edge&&items.length){await openItem(items[edge==='last'?items.length-1:0],edge==='last'?items.length-1:0);return}
   if(keep&&selected){const i=items.findIndex(x=>keyOf(x)===keyOf(selected));if(i>=0)await openItem(items[i],i,{focus:hiddenList});else resetSelection();}
  }catch{if(!alive()||token!==request)return;loading=false;list.replaceChildren(msg('Não foi possível consultar a fila.'),btn('Tentar novamente','secondary',()=>load(target,{keep,clear,edge})));nav()}
 }
 function updateStatus(){const subset={novas:['nova_captacao','aguardando_contato'],aguardando:['aguardando_contato','em_contato','sem_retorno'],retornos:['aguardando_contato','em_contato','sem_retorno'],agendados:['agendado','reagendado'],confirmadas:['confirmado'],comparecimentos:['compareceu'],recuperacao:['sem_interesse','nao_compareceu','contato_invalido'],arquivadas:['encerrado']}[stage]||[];status.input.replaceChildren();for(const [v,t] of [['','Todos desta fila'],...subset.map(k=>[k,STATUS[k]])]){const o=e('option','',t);o.value=v;status.input.append(o)}status.input.value=''}
 function applyStage(v){stage=v;env.setStage(v);updateStatus();search.input.value='';captador.input.value='';resp.input.value='';local.input.value='';inicio.input.value='';fim.input.value='';sort.input.value='antigos';applied=makeFilter();resetSelection();refreshMetrics();return load(0)}
 const metricButtons=STAGES.map(([key,label])=>{const count=e('strong','','—');const b=btn('','ag-kpi',()=>applyStage(key));b.setAttribute('aria-label','Abrir '+label);b.append(e('span','',label),count);metrics.append(b);return {key,count,b}});
 async function refreshMetrics(){
  const id=++metricRequest;
  metricButtons.forEach(({b,key})=>{b.className='ag-kpi'+(stage===key?' ag-kpi-active':'');b.setAttribute('aria-pressed',String(stage===key))});
  const all=await Promise.all(metricButtons.map(async item=>{try{
   const params=queueParams({stage:item.key,unit:state.unit});delete params.limit;delete params.offset;delete params.order;params.select=['agendados','confirmadas','comparecimentos'].includes(item.key)?'id,agendamentos!agendamentos_captacao_id_fkey!inner(id)':'id';
   return await api.count('captacoes',params)
  }catch{return null}}));
  if(alive()&&id===metricRequest)metricButtons.forEach(({count},i)=>{count.textContent=all[i]===null?'—':String(all[i])});
 }
 status.input.addEventListener('change',()=>{applied=makeFilter();resetSelection();load(0);refreshMetrics()});
 form.addEventListener('submit',ev=>{ev.preventDefault();applied=makeFilter();resetSelection();load(0);refreshMetrics()});
 updateStatus();refreshMetrics();await load();
}
function record(row,env,rec,appt,historyOnly=false){
 const card=e('article','cap-record ag-record');
 const who=row.pessoa,years=age(who.data_nascimento);
 card.append(add(e('div','cap-record-head'),add(e('div'),e('h3','',who.nome_completo),e('p','muted',[years===null?'Idade não informada':years+' anos',localName(row)].filter(Boolean).join(' · '))),historyOnly?pill('compareceu'):rec?pill(rec.status,true):pill(appt?.status||row.status)));
 card.append(e('p','cap-help','Captação: '+fmt(row.data_captacao)+' · Captador: '+env.personName(row.captador_id)),e('p','cap-help','Responsável pelo contato: '+env.personName(row.responsavel_contato_id)));
 if(appt)card.append(e('p','cap-scheduled','Visita: '+fmt(appt.data_hora_agendamento)+' · '+appt.duracao_minutos+' min'+(appt.profissional_id?' · '+env.personName(appt.profissional_id):'')));
 if(historyOnly&&appt)card.append(e('p','cap-scheduled','Chegada registrada: '+fmt(appt.data_hora_comparecimento)));
 if(!historyOnly&&row.proximo_contato)card.append(e('p','ag-due'+(new Date(row.proximo_contato)<=new Date()?' ag-overdue':''),'Próximo contato: '+fmt(row.proximo_contato)));
 return card;
}
async function detail(card,row,env,reload,recoveryId=null,historyOnly=false){
 const already=card.querySelector('.ag-detail');if(already){already.remove();return}
 const {c,reasons,personName}=env,box=e('section','ag-detail');card.append(box);box.append(e('p','empty','Consultando atendimento…'));
 let data=row,contact,events=[],contacts=[],reservationOK=true;
 if(!historyOnly&&stageOf(row)==='novas'&&can(c,'contatos.cadastrar')){try{const lease=await api.rpc('agenda_acao',{p_captacao:row.id,p_acao:'reservar',p_dados:{}});reservationOK=!!lease?.ok;if(!box.isConnected){if(reservationOK)api.rpc('agenda_acao',{p_captacao:row.id,p_acao:'liberar_reserva',p_dados:{}}).catch(()=>{});return}}catch{reservationOK=false}}
 try{
  const [fresh,ct,ev,ctHistory]=await Promise.all([
   api.rows('captacoes',{select:selection,id:'eq.'+row.id,limit:'1'}),
   !historyOnly&&can(c,'contatos.visualizar')?api.rpc('agenda_contato',{p_captacao:row.id}).catch(()=>null):null,
   api.rows('agenda_eventos',{select:'id,tipo,descricao,usuario_id,created_at',captacao_id:'eq.'+row.id,order:'created_at.desc,id.desc',limit:'100'}),
   can(c,'contatos.visualizar')?api.rows('contatos',{select:'id,data_contato,canal,resultado,observacoes,proximo_contato,usuario_id,etapa_agenda,motivo_agenda_id',captacao_id:'eq.'+row.id,order:'data_contato.desc',limit:'100'}):[]
  ]);
  if(!box.isConnected)return;if(!fresh[0]?.pessoa)throw Error();data=fresh[0];contact=ct;events=ev;contacts=ctHistory;
 }catch{if(box.isConnected)box.replaceChildren(msg('Não foi possível abrir o histórico.'));return}
 const stage=historyOnly?'comparecimentos':stageOf(data),rec=historyOnly?null:activeRec(data),appt=historyOnly?attendedAppointment(data):currentAppointment(data),owned=rec&&rec.status!=='pendente'&&rec.supervisor_id===c.profile.id&&supervisor(c),canWork=can(c,'contatos.cadastrar')&&reservationOK&&(stage==='recuperacao'?owned:!['aguardando','retornos'].includes(stage)||supervisor(c)||!data.responsavel_contato_id||data.responsavel_contato_id===c.profile.id),finished=historyOnly||['compareceu','encerrado','contratado','convertido_em_talento'].includes(data.status);
 const feedbackNode=msg('');feedbackNode.hidden=true;box.replaceChildren(feedbackNode);if(!reservationOK)box.append(e('p','notice','Esta captação está reservada a outro atendimento ou a reserva não pôde ser confirmada. Atualize a fila antes de contatar.'));
 const guidance=(data.recuperacoes||[]).filter(r=>r.status==='devolvida'&&r.resolucao).sort((a,b)=>String(b.resolved_at||'').localeCompare(String(a.resolved_at||'')))[0];if(stage==='retornos'&&guidance)box.append(add(e('div','ag-guidance'),e('strong','','Orientação da gestão'),e('p','cap-note',guidance.resolucao)));
 if(card.className.includes('ag-selected-record')){
  const selectedRec=recoveryId?(data.recuperacoes||[]).find(r=>r.id===recoveryId):rec;
  const freshCard=record(data,env,selectedRec,appt,historyOnly);
  if(selectedRec&&selectedRec!==rec){freshCard.append(e('p','ag-recovery-reason','Motivo: '+(reasons.find(y=>y.id===selectedRec.motivo_id)?.nome||'Registrado')+' — '+selectedRec.justificativa),e('p','cap-help','Encaminhado por '+personName(selectedRec.encaminhado_por_id)+' · Supervisor: '+personName(selectedRec.supervisor_id)));if(selectedRec.resolucao)freshCard.append(e('p','cap-note','Resultado: '+selectedRec.resolucao))}
  card.replaceChildren(...freshCard.children,box);
 }
 const actions=e('div','ag-actions ag-primary-actions'),more=e('details','ag-more'),otherActions=e('div','ag-actions');
 more.append(e('summary','','Mais ações'),otherActions);
 let busy=false;
 async function run(action,values={}){
  if(busy)return;busy=true;const controls=[...box.querySelectorAll('button,input,select,textarea')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);feedback(feedbackNode,'Salvando…');
  try{const result=await api.rpc('agenda_acao',{p_captacao:data.id,p_acao:action,p_dados:values});if(!result?.ok){feedback(feedbackNode,result?.mensagem||'Não foi possível salvar.');return}
   if(box.isConnected){feedback(feedbackNode,result.mensagem,true);await reload()}
  }catch{if(box.isConnected)feedback(feedbackNode,'Não foi possível confirmar a operação. Atualize a lista antes de repetir.')}
  finally{busy=false;controls.forEach(([n,old])=>n.disabled=old)}
 }
 function editor(title,fields,submitFn){const old=box.querySelector('.ag-edit');if(old)old.remove();const f=e('form','cap-inline-form ag-edit');const grid=e('div','cap-fields');grid.append(...fields.map(x=>x.wrap));const save=e('button','primary','Salvar');save.type='submit';f.append(e('h3','',title),grid,add(e('div','actions'),save,btn('Cancelar','secondary',()=>f.remove())));box.insertBefore(f,box.querySelector('.ag-history'));f.addEventListener('submit',ev=>{ev.preventDefault();submitFn()});f.scrollIntoView({block:'nearest'});return f}
 const note=()=>field('Justificativa / observações',{type:'textarea',maxLength:2000,wide:true,required:true});
 if(contact?.disponivel&&canWork&&!finished&&whatsappHref(contact.telefone,'')){
  const m=field('Mensagem',{type:'textarea',value:contactMessage(data.pessoa.nome_completo,contact.menor,appt?.data_hora_agendamento,!!rec||['aguardando','retornos'].includes(stage)).replace('Aqui é da ONE Talents Agency.','Aqui é '+c.profile.nome_completo.split(' ')[0]+', da ONE Talents Agency.'),wide:true});
  const go=e('a','cap-wa-button ag-wa-open','Abrir WhatsApp');go.href=whatsappHref(contact.telefone,val(m));go.target='_blank';go.rel='noopener noreferrer';m.input.addEventListener('input',()=>go.href=whatsappHref(contact.telefone,val(m)));
  const copyState=e('p','cap-help','');copyState.role='status';
  const copy=async text=>{try{await navigator.clipboard.writeText(text);copyState.textContent='Copiado.'}catch{copyState.textContent='Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.'}};
  const tel=e('span','ag-phone',formatPhone(contact.telefone));
  const edit=add(e('details','ag-wa-edit'),e('summary','','Editar mensagem'),m.wrap,btn('Copiar mensagem','secondary ag-compact-btn',()=>copy(val(m))));
  const form=add(e('div','ag-whatsapp'),add(e('div','ag-wa-header'),add(e('div'),e('strong','','WhatsApp'),tel),btn('Copiar número','secondary ag-compact-btn',()=>copy(contact.telefone))),...(contact.menor?[e('p','cap-help','Contato com responsável legal.')]:[]),go,edit,copyState);
  box.append(form);
 }else if(!finished&&can(c,'contatos.visualizar'))box.append(e('p','notice',rec&&!owned?'Caso encaminhado: o contato fica reservado ao supervisor designado.':'Contato indisponível ou bloqueado. Não faça nova abordagem sem validar o cadastro.'));
 if(!historyOnly||(appt?.status==='compareceu'&&c.openAtendimento&&can(c,'recepcao.visualizar','atendimentos.visualizar','negociacao.visualizar')))box.append(actions);
 const channelField=()=>field('Canal',{options:[['whatsapp','WhatsApp'],['telefone','Telefone'],['email','E-mail']],value:'whatsapp'});
 const dateField=()=>field('Data e horário do retorno',{type:'datetime-local',required:true});
 const ownerField=()=>field('Responsável',{options:[['','Selecionar'],...env.team.map(x=>[x.id,x.nome_completo])],value:data.responsavel_contato_id||rec?.encaminhado_por_id||'',required:true});
 function transfer(reactivate=false){const who=ownerField(),obs=note(),next=dateField();editor(reactivate?'Reativar oportunidade':'Transferir responsabilidade',reactivate?[who,next,obs]:[who,obs],()=>run(reactivate?'reativar':'transferir',{responsavel_id:val(who),observacoes:val(obs),proximo_contato:reactivate?val(next)+'-03:00':null}))}
 if(stage==='arquivadas'&&supervisor(c)){if(contact?.reativavel)actions.append(btn('Reativar oportunidade','secondary',()=>transfer(true)));else box.append(e('p','notice','Contato arquivado e indisponível para reativação. Respeite eventuais bloqueios de comunicação.'))}
 if(rec&&!finished){
  box.append(e('p','cap-note','Recuperação: '+(reasons.find(m=>m.id===rec.motivo_id)?.nome||'Motivo registrado')+' — '+rec.justificativa));
  box.append(e('p','cap-help','Encaminhado por: '+personName(rec.encaminhado_por_id)));if(rec.supervisor_id)box.append(e('p','cap-help','Superior designado: '+personName(rec.supervisor_id)));
  if(!supervisor(c))box.append(e('p','notice','Somente visualização. Aguarde a orientação da gestão.'));
  if(supervisor(c)){
   if(!owned)actions.append(btn('Assumir contato','primary',()=>run('assumir')));
   actions.append(btn('Devolver com orientação','secondary',()=>{const who=ownerField(),next=dateField(),obs=note();editor('Devolver para retornos programados',[who,next,obs],()=>run('resolver',{resultado:'devolver',responsavel_id:val(who),proximo_contato:val(next)+'-03:00',observacoes:val(obs)}))}),
    btn('Arquivar oportunidade','secondary',()=>{const obs=note();editor('Encerrar o ciclo de atendimento',[obs],()=>run('resolver',{resultado:'encerrar',observacoes:val(obs)}))}));
  }
 }
 function programReturn(){const next=dateField(),channel=channelField(),obs=field('Observação (opcional)',{type:'textarea',maxLength:2000,wide:true});editor('Programar retorno',[next,channel,obs],()=>run('contato',{resultado:'solicitou_retorno',canal:val(channel),proximo_contato:val(next)+'-03:00',observacoes:val(obs)}))}
 function refuse(){const reason=field('Motivo',{options:[['','Selecionar'],...reasons.filter(m=>m.ativo).map(m=>[m.id,m.nome])],required:true}),channel=channelField(),obs=note();editor('Registrar recusa',[reason,channel,obs],()=>run('contato',{resultado:reasons.find(m=>m.id===val(reason))?.destino==='invalido'?'numero_invalido':'recusou',canal:val(channel),motivo_id:val(reason),observacoes:val(obs)}))}
 if(stage==='novas'&&canWork&&!finished){
  if(contact?.disponivel)for(const [channel,label] of [['whatsapp','WhatsApp'],['telefone','telefone'],['email','e-mail']])actions.append(btn('Registrar contato via '+label,'secondary ag-first-action',()=>run('primeiro_contato',{canal:channel})));
  else actions.append(btn('Encaminhar contato indisponível à gestão','secondary',refuse));
 }
 if(canWork&&!finished&&stage!=='novas'){
  if(['aguardando','retornos'].includes(stage)||owned){actions.append(btn('Programar retorno','secondary ag-return-action',programReturn),btn('Registrar recusa','secondary ag-refuse-action',refuse));}
  if(contact?.disponivel&&can(c,'agendamentos.cadastrar')&&(!appt||can(c,'agendamentos.editar')))actions.append(btn(appt?'Reagendar': 'Agendar visita','primary',()=>{
   const channel=field('Canal do agendamento',{options:[['whatsapp','WhatsApp'],['telefone','Telefone'],['email','E-mail'],['presencial','Presencial'],['outro','Outro']],value:'whatsapp'}),date=field('Data',{type:'date',required:true,min:today(),value:today()}),slot=field('Horário',{options:[['','Selecione a data']],required:true}),prof=field('Profissional que receberá',{options:[['','Definir depois'],...env.team.map(u=>[u.id,u.nome_completo])],value:appt?.profissional_id||''}),noteField=field('Observações',{type:'textarea',wide:true,maxLength:2000});
   const f=editor(appt?'Novo horário (histórico preservado)':'Agendar visita',[date,slot,prof,channel,noteField],()=>{if(slot.input.disabled||!val(slot)){feedback(feedbackNode,'Selecione um horário disponível antes de salvar.');return}return run(appt?'reagendar':'agendar',{agendamento_id:appt?.id||null,horario:val(slot),canal:val(channel),profissional_id:val(prof)||null,observacoes:val(noteField)})});let request=0;
   async function slots(){const s=++request;slot.input.replaceChildren();slot.input.disabled=true;try{const available=await api.rpc('agenda_horarios',{p_unidade:data.unidade_id,p_dia:val(date)});if(!f.isConnected||s!==request)return;const valid=(available||[]).filter(x=>!x.bloqueado&&!x.passado&&x.ocupados<x.capacidade&&x.inicio!==appt?.data_hora_agendamento);for(const [v,t] of [['',valid.length?'Escolha um horário':'Nenhum horário disponível'],...valid.map(x=>[x.inicio,x.hora+' — '+(x.capacidade-x.ocupados)+' vaga(s)'])]){const o=e('option','',t);o.value=v;slot.input.append(o)}}catch{const o=e('option','','Não foi possível consultar');o.value='';slot.input.append(o)}finally{if(s===request)slot.input.disabled=false}}
   date.input.addEventListener('change',slots);slots();
  }));
 }
 if(supervisor(c)&&['aguardando','retornos'].includes(stage))actions.append(btn('Transferir responsabilidade','secondary',()=>transfer(false)));
 if(can(c,'contatos.cadastrar')&&!finished&&['agendados','confirmadas'].includes(stage))otherActions.append(btn('Não deseja novos contatos','secondary',()=>{const obs=note();editor('Bloquear novas abordagens',[obs],()=>run('bloquear',{observacoes:val(obs)}))}));
 if(appt?.status==='compareceu'&&c.openAtendimento&&can(c,'recepcao.visualizar','atendimentos.visualizar','negociacao.visualizar'))actions.append(btn('Abrir atendimento','primary',()=>c.openAtendimento(appt.id,data.unidade_id)));
 if(appt&&!finished&&can(c,'agendamentos.editar','recepcao.editar')){
  if(appt.status==='agendado')actions.append(btn('Confirmar presença','secondary',()=>run('confirmar',{agendamento_id:appt.id})));
  if(appt.status==='confirmado'&&state.view==='fila'&&env.getStage?.()==='confirmadas'&&can(c,'recepcao.editar'))actions.append(btn('Registrar chegada','primary',()=>run('compareceu',{agendamento_id:appt.id})));
  for(const [action,label] of [['falta','Não compareceu'],['cancelar','Cancelou / desistiu']])otherActions.append(btn(label,'secondary',()=>{const reason=field('Motivo',{options:[['','Selecionar'],...reasons.filter(m=>m.ativo).map(m=>[m.id,m.nome])],required:true,value:action==='falta'?(reasons.find(m=>m.codigo==='ausencia')?.id||''):''}),obs=note();editor(label,[reason,obs],()=>run(action,{agendamento_id:appt.id,motivo_id:val(reason),observacoes:val(obs)}))}));
 }
 if(otherActions.children.length)box.append(more);
 const history=add(e('details','ag-history'),e('summary','','Histórico individual ('+events.length+' ações)'),e('p','cap-help','Captação inicial: '+fmt(data.data_captacao)+' · '+personName(data.captador_id)));
 if(data.observacoes)history.append(e('p','cap-note',data.observacoes));
 if(events.length)for(const ev of events)history.append(add(e('div','ag-event'),e('strong','',fmt(ev.created_at)+' · '+personName(ev.usuario_id)),e('p','cap-note',ev.descricao)));
 else history.append(e('p','muted','Nenhuma ação de agendamento registrada.'));
 if(contacts.length){const d=e('details','ag-log');d.append(e('summary','','Tentativas de contato ('+contacts.length+')'));for(const ct of contacts)d.append(add(e('div','ag-event'),e('strong','',fmt(ct.data_contato)+' · '+personName(ct.usuario_id)),e('p','cap-note',ct.canal+' · '+({nao_respondeu:'Aguardando resposta',respondeu:'Respondeu',solicitou_retorno:'Solicitou retorno',demonstrou_interesse:'Demonstrou interesse',agendou:'Agendou',recusou:'Recusou',numero_invalido:'Telefone incorreto'})[ct.resultado]+(ct.observacoes?' — '+ct.observacoes:'')),...(ct.proximo_contato?[e('p','cap-help','Retorno: '+fmt(ct.proximo_contato))]:[])));history.append(d)}
 const appointments=e('details','ag-log');appointments.append(e('summary','','Histórico de horários ('+(data.agendamentos||[]).length+')'));for(const a of (data.agendamentos||[]).slice().sort((x,y)=>y.created_at.localeCompare(x.created_at)))appointments.append(add(e('div','ag-event'),e('strong','',fmt(a.data_hora_agendamento)),pill(a.status),...(a.data_hora_comparecimento?[e('p','cap-help','Chegada registrada: '+fmt(a.data_hora_comparecimento))]:[]),...(a.motivo_cancelamento?[e('p','cap-note',a.motivo_cancelamento)]:[])));history.append(appointments);box.append(history);
}
async function calendar(body,env){
 const p=panel('Calendário de visitas');body.append(p);
 const date=field('Data de referência',{type:'date',value:state.date,required:true}),mode=field('Visualização',{options:[['dia','Dia'],['semana','Semana'],['mes','Mês']],value:state.mode});
 const bar=add(e('div','ag-calendar-nav'),btn('‹ Anterior','secondary',()=>move(-1)),date.wrap,btn('Próximo ›','secondary',()=>move(1)),mode.wrap,btn('Hoje','secondary',()=>{state.date=today();date.input.value=state.date;load()}));
 const contents=e('div','ag-calendar');p.append(bar,contents);
 function move(n){let d=state.date;if(state.mode==='mes'){const [y,m]=d.split('-').map(Number);d=new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,10)}else d=addDays(d,n*(state.mode==='semana'?7:1));state.date=d;date.input.value=d;load()}
 date.input.addEventListener('change',()=>{if(val(date)){state.date=val(date);load()}});
 mode.input.addEventListener('change',()=>{state.mode=val(mode);load()});
 let req=0;
 async function load(){const token=++req;contents.replaceChildren(e('p','empty','Consultando agenda…'));const r=calendarRange(state.date,state.mode);
  try{
   const [appointments,slots]=await Promise.all([
    getAll('agendamentos',{select:'id,captacao_id,data_hora_agendamento,status,duracao_minutos,agendador_id,profissional_id,motivo_cancelamento,captacao:captacoes!agendamentos_captacao_id_fkey!inner('+selection+')','captacao.unidade_id':'eq.'+state.unit,and:'(data_hora_agendamento.gte.'+r.start+'T00:00:00-03:00,data_hora_agendamento.lt.'+r.end+'T00:00:00-03:00)',order:'data_hora_agendamento.asc,id.asc'}),
    state.mode==='dia'?api.rpc('agenda_horarios',{p_unidade:state.unit,p_dia:state.date}):[]
   ]);
   if(!contents.isConnected||req!==token)return;contents.replaceChildren();
   const rows=appointments.filter(a=>a.captacao?.pessoa);
   const stats=e('div','ag-calendar-stats');
   for(const [label,count] of [['Visitas previstas',rows.filter(a=>ACTIVE.includes(a.status)).length],['Confirmadas',rows.filter(a=>a.status==='confirmado').length],['Compareceram',rows.filter(a=>a.status==='compareceu').length]])stats.append(add(e('div','ag-calendar-stat'),e('strong','',count),e('span','',label)));
   contents.append(stats);
   if(state.mode!=='dia'){
    const grid=e('div','ag-calendar-grid'+(state.mode==='mes'?' ag-month':''));
    for(const label of ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'])grid.append(e('div','ag-weekday',label));
    if(state.mode==='mes'){const offset=(new Date(r.start+'T00:00:00Z').getUTCDay()+6)%7;for(let i=0;i<offset;i++)grid.append(e('div','ag-calendar-blank'))}
    for(let d=r.start;d<r.end;d=addDays(d,1)){
     const dayRows=rows.filter(a=>dayOf(a.data_hora_agendamento)===d),activeRows=dayRows.filter(a=>ACTIVE.includes(a.status));
     const b=btn('','ag-day'+(d===today()?' ag-today':''),()=>{state.date=d;state.mode='dia';date.input.value=d;mode.input.value='dia';load()});
     b.append(e('strong','',dateLabel(d)),e('span','muted',activeRows.length+' visita(s) prevista(s)'));
     if(dayRows.length-activeRows.length)b.append(e('small','',dayRows.length-activeRows.length+' registro(s) encerrado(s)'));
     if(state.mode==='semana')for(const a of activeRows)b.append(e('span','ag-day-name',time(a.data_hora_agendamento)+' · '+a.captacao.pessoa.nome_completo));
     grid.append(b);
    }contents.append(grid);return;
   }
   if(!slots.length)contents.append(e('p','notice','Nenhum horário de atendimento configurado para esta data.'));
   const rendered=new Set();
   const renderAppointment=(a,container)=>{
    const recordNode=e('article','cap-record ag-calendar-visit');recordNode.append(add(e('div','cap-record-head'),add(e('div'),e('h3','',a.captacao.pessoa.nome_completo),e('p','cap-help',time(a.data_hora_agendamento)+' · '+a.duracao_minutos+' min · '+env.personName(a.profissional_id))),pill(a.status)));
    if(a.motivo_cancelamento)recordNode.append(e('p','cap-note',a.motivo_cancelamento));recordNode.append(btn('Abrir atendimento','secondary',()=>detail(recordNode,a.captacao,env,load)));container.append(recordNode);rendered.add(a.id);
   };
   for(const s of slots){
    const group=add(e('section','ag-slot'),add(e('div','ag-slot-time'),e('strong','',s.hora),e('span','muted',s.ocupados+'/'+s.capacidade+' ocupados')));
    const detailBox=e('div','ag-slot-body');const label=s.bloqueado?'Bloqueado':s.passado?'Horário passado':s.ocupados>=s.capacidade?'Lotado':'Disponível';
    detailBox.append(e('span','status-pill '+(s.bloqueado||s.ocupados>=s.capacidade?'ag-warning':!s.passado?'active-pill':''),label));
    for(const a of rows.filter(a=>time(a.data_hora_agendamento)===s.hora))renderAppointment(a,detailBox);
    if(!rows.some(a=>time(a.data_hora_agendamento)===s.hora))detailBox.append(e('p','cap-help','Nenhuma visita neste horário.'));
    group.append(detailBox);contents.append(group);
   }
   const others=rows.filter(a=>!rendered.has(a.id));
   if(others.length){const old=add(e('div','cap-records'),e('h3','','Registros em outros horários'));for(const a of others)renderAppointment(a,old);contents.append(old)}
   if(!rows.length&&!slots.length)contents.append(e('p','empty','Nenhum agendamento para esta data.'));
  }catch{if(contents.isConnected&&req===token)contents.replaceChildren(msg('Não foi possível consultar o calendário.'),btn('Tentar novamente','secondary',load))}
 }
 await load();
}
async function settings(body,env){
 const p=panel('Configuração da unidade'),blockPanel=panel('Bloqueios de agenda'),reasonsPanel=panel('Motivos de recusa e desistência');body.append(add(e('div','ag-config-grid'),p,blockPanel,reasonsPanel));
 const [configs,blocks]=await Promise.all([
  api.rows('agenda_configuracoes',{select:'*',unidade_id:'eq.'+state.unit,limit:'1'}),
  api.rows('agenda_bloqueios',{select:'id,inicio,fim,motivo,ativo',unidade_id:'eq.'+state.unit,ativo:'eq.true',order:'inicio.asc'})
 ]);
 if(!p.isConnected)return;
 const cfg=configs[0]||{dias:[1,2,3,4,5],inicio:'09:00',fim:'18:00',duracao:30,capacidade:1};
 const form=e('form','cap-form'),daySet=e('fieldset','cap-guardian');daySet.append(e('legend','','Dias de atendimento'));
 const checks=[];for(const [i,d] of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].entries()){const label=e('label','ag-day-check',d),input=e('input');input.type='checkbox';input.checked=cfg.dias.includes(i);label.prepend(input);checks.push(input);daySet.append(label)}
 const start=field('Início',{type:'time',value:cfg.inicio.slice(0,5),required:true}),end=field('Fim',{type:'time',value:cfg.fim.slice(0,5),required:true}),duration=field('Duração por atendimento',{options:[15,30,45,60,90,120].map(x=>[String(x),x+' minutos']),value:String(cfg.duracao)}),capacity=field('Capacidade por horário',{type:'number',value:String(cfg.capacidade),min:1,max:50,required:true});
 const save=e('button','primary','Salvar configuração');save.type='submit';const m=msg('');m.hidden=true;form.append(daySet,add(e('div','cap-fields'),start.wrap,end.wrap,duration.wrap,capacity.wrap),m,save);p.append(e('p','cap-help','Capacidade simultânea. Alterações valem para novos agendamentos; não cancelam visitas existentes.'),form);
 form.addEventListener('submit',async ev=>{ev.preventDefault();const dias=checks.flatMap((x,i)=>x.checked?[i]:[]);if(!dias.length||val(start)>=val(end)){feedback(m,'Informe ao menos um dia e um intervalo válido.');return}
  save.disabled=true;const data={dias,inicio:val(start),fim:val(end),duracao:Number(val(duration)),capacidade:Number(val(capacity))};
  try{const out=configs.length?await api.updateRows('agenda_configuracoes',{unidade_id:'eq.'+state.unit},data):await api.insertRow('agenda_configuracoes',{...data,unidade_id:state.unit});if(!out?.length)throw Error();feedback(m,'Configuração atualizada.',true)}catch{feedback(m,'Não foi possível salvar. Confira os horários e a capacidade.')}finally{save.disabled=false}
 });
 const bForm=e('form','cap-form'),from=field('Bloquear a partir de',{type:'datetime-local',required:true}),to=field('Bloquear até',{type:'datetime-local',required:true}),why=field('Motivo / feriado / recesso',{required:true,maxLength:200,wide:true}),bm=msg('');bm.hidden=true;const bs=e('button','primary','Adicionar bloqueio');bs.type='submit';
 bForm.append(add(e('div','cap-fields'),from.wrap,to.wrap,why.wrap),bm,bs);blockPanel.append(e('p','cap-help','O bloqueio impede novos agendamentos no intervalo. Visitas já marcadas devem ser avaliadas e reagendadas pela equipe.'),bForm);
 bForm.addEventListener('submit',async ev=>{ev.preventDefault();if(val(to)<=val(from)){feedback(bm,'Fim deve ser posterior ao início.');return}bs.disabled=true;try{const r=await api.insertRow('agenda_bloqueios',{unidade_id:state.unit,inicio:val(from)+'-03:00',fim:val(to)+'-03:00',motivo:val(why)});if(!r?.length)throw Error();await env.refresh()}catch{feedback(bm,'Não foi possível criar o bloqueio.')}finally{bs.disabled=false}});
 for(const b of blocks){const item=add(e('div','cap-record'),e('strong','',b.motivo),e('p','cap-help',fmt(b.inicio)+' até '+fmt(b.fim)));const remove=btn('Desativar bloqueio','secondary',async()=>{remove.disabled=true;try{const r=await api.updateRows('agenda_bloqueios',{id:'eq.'+b.id},{ativo:false});if(!r?.length)throw Error();await env.refresh()}catch{item.append(msg('Não foi possível desativar.'));remove.disabled=false}});item.append(remove);blockPanel.append(item)}
 if(!blocks.length)blockPanel.append(e('p','empty','Nenhum bloqueio ativo.'));
 const rForm=e('form','cap-form'),name=field('Novo motivo',{required:true,maxLength:100}),rm=msg('');rm.hidden=true;const rs=e('button','primary','Cadastrar motivo');rs.type='submit';rForm.append(name.wrap,rm,rs);reasonsPanel.append(rForm);
 rForm.addEventListener('submit',async ev=>{ev.preventDefault();rs.disabled=true;try{const code='personalizado_'+crypto.randomUUID().replace(/-/g,'');const r=await api.insertRow('agenda_motivos',{codigo:code,nome:val(name),destino:'recuperacao'});if(!r?.length)throw Error();await env.refresh()}catch{feedback(rm,'Não foi possível cadastrar o motivo.')}finally{rs.disabled=false}});
 for(const reason of env.reasons){const item=add(e('div','list-row'),e('span','',reason.nome),pill(reason.ativo?'Ativo':'Inativo'));if(reason.codigo!=='nao_contatar'){const toggle=btn(reason.ativo?'Desativar':'Reativar','secondary',async()=>{toggle.disabled=true;try{const r=await api.updateRows('agenda_motivos',{id:'eq.'+reason.id},{ativo:!reason.ativo});if(!r?.length)throw Error();await env.refresh()}catch{item.append(msg('Alteração indisponível.'));toggle.disabled=false}});item.append(toggle)}reasonsPanel.append(item)}
}

