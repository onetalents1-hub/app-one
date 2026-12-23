import * as api from './auth.js?v=0.4.1';
import {age,today,external,formatPhone} from './captacao.js?v=0.4.1';
const TZ='America/Sao_Paulo';
const STATUS={nova_captacao:'Nova captação',aguardando_contato:'Aguardando contato',em_contato:'Em contato',sem_retorno:'Aguardando resposta',agendado:'Agendado',reagendado:'Reagendado',confirmado:'Confirmado',compareceu:'Compareceu',nao_compareceu:'Não compareceu',sem_interesse:'Recusou / desistiu',contato_invalido:'Telefone inválido',encerrado:'Encerrado',contratado:'Contratado',convertido_em_talento:'Convertido em talento',cancelado:'Cancelado'};
const REC={pendente:'Aguardando supervisor',em_analise:'Em recuperação',reabordar:'Reabordagem programada',recuperada:'Recuperado',devolvida:'Devolvido ao agendamento',encerrada:'Encerrado'};
const OPEN=['pendente','em_analise','reabordar'];
const ACTIVE=['agendado','confirmado'];
const QUEUE=['nova_captacao','aguardando_contato','em_contato','sem_retorno','agendado','reagendado','nao_compareceu','sem_interesse','contato_invalido'];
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
const localName=r=>[r.local?.nome_local,r.local?.identificacao_unidade,r.local?.cidade].filter(Boolean).join(' — ');
const selection='id,pessoa_id,unidade_id,captador_id,responsavel_contato_id,status,data_captacao,proximo_contato,observacoes,local_captacao_id,pessoa:pessoas!captacoes_pessoa_id_fkey!inner(id,nome_completo,data_nascimento,telefone),local:locais_captacao!captacoes_local_captacao_id_unidade_id_fkey(nome_local,identificacao_unidade,cidade),agendamentos!agendamentos_captacao_id_fkey(id,status,data_hora_agendamento,duracao_minutos,profissional_id,agendador_id,motivo_cancelamento,observacoes,created_at),recuperacoes:agenda_recuperacoes(id,status,motivo_id,justificativa,encaminhado_por_id,supervisor_id,proximo_contato,created_at,resolucao,resolved_at)';
async function getAll(table,params){let out=[];for(let offset=0;;offset+=500){const r=await api.rows(table,{...params,limit:'500',offset:String(offset)});out.push(...r);if(r.length<500)return out}}
function selectUnit(c,value){return field('Unidade',{options:c.units.map(u=>[u.id,u.nome]),value,required:true})}
let state={user:null,view:'fila',unit:'',date:'',mode:'dia',detail:null};
export function resetAgenda(){state={user:null,view:'fila',unit:'',date:'',mode:'dia',detail:null}}
export async function renderAgenda(root,c,initial='fila'){
 if(!agendaAllowed(c)){root.append(e('p','empty','Área reservada à equipe interna de agendamentos.'));return}
 if(state.user!==c.profile.id){resetAgenda();state.user=c.profile.id;state.view=initial;state.unit=c.units[0]?.id||'';state.date=today()}
 if(initial==='calendario')state.view='calendario';
 if(!c.units.some(u=>u.id===state.unit))state.unit=c.units[0]?.id||'';
 if(!state.unit){root.append(e('p','empty','Nenhuma unidade vinculada. Consulte a administração.'));return}
 const defs=[['fila','Central de contatos'],['calendario','Calendário'],...(supervisor(c)?[['recuperacao','Recuperação']]:[]),...(admin(c)?[['config','Configurações']]:[])];
 if(!defs.some(x=>x[0]===state.view))state.view='fila';
 const [reasons,team,locals]=await Promise.all([
  api.rows('agenda_motivos',{select:'id,codigo,nome,destino,ativo',order:'nome.asc'}),
  api.rpc('consultar_equipe').catch(()=>[]),
  api.rows('locais_captacao',{select:'id,unidade_id,nome_local,identificacao_unidade,cidade',order:'nome_local.asc'}).catch(()=>[])
 ]);
 if(!active(c,root))return;
 const env={c,reasons,team:Array.isArray(team)?team:[],locals,root,names:new Map((Array.isArray(team)?team:[]).map(u=>[u.id,u.nome_completo]))};
 const personName=id=>env.names.get(id)||(id===c.profile.id?c.profile.nome_completo:id?'Colaborador vinculado':'Não atribuído');
 env.personName=personName;
 let seq=0;
 async function show(view=state.view){const s=++seq;state.view=view;state.detail=null;root.replaceChildren(add(e('header','page-heading'),add(e('div'),e('h1','','Agendamentos'),e('p','muted','Contatos, agenda de visitas e recuperação de oportunidades.'))));
  const tabs=e('nav','cap-tabs');for(const [k,t] of defs){const b=btn(t,'cap-tab'+(k===view?' active':''),()=>show(k));if(k===view)b.setAttribute('aria-current','page');tabs.append(b)}root.append(tabs);
  const body=e('div','ag-body');root.append(body);env.live=()=>active(c,root)&&seq===s;env.refresh=()=>show(view);
  const unit=selectUnit(c,state.unit);unit.input.addEventListener('change',()=>{state.unit=val(unit);show(view)});body.append(add(e('div','filterbar'),unit.wrap,btn('Atualizar','secondary',()=>show(view))));
  try{if(view==='fila')await queue(body,env,false);else if(view==='recuperacao')await queue(body,env,true);else if(view==='config')await settings(body,env);else await calendar(body,env)}
  catch{if(env.live())body.append(msg('Não foi possível carregar os dados. Verifique a conexão e suas permissões.'),btn('Tentar novamente','secondary',()=>show(view)))}
 }
 await show();
}
async function queue(body,env,recovery){
 const {c,reasons,personName}=env;const p=panel(recovery?'Fila do supervisor':'Fila de atendimento');body.append(p);
 if(!recovery){
  const metrics=e('div','cap-metrics');p.append(metrics);
  const u={unidade_id:'eq.'+state.unit,captacao_original_id:'is.null'};
  Promise.all([api.count('captacoes',{...u,status:'in.(nova_captacao,aguardando_contato)'}),api.count('captacoes',{...u,status:'in.(em_contato,sem_retorno)'}),api.count('agendamentos',{select:'id,captacoes!inner(unidade_id)','captacoes.unidade_id':'eq.'+state.unit,and:'(data_hora_agendamento.gte.'+today()+'T00:00:00-03:00,data_hora_agendamento.lt.'+addDays(today(),1)+'T00:00:00-03:00)',status:'in.(agendado,confirmado)'})]).then(v=>{if(metrics.isConnected)for(let i=0;i<v.length;i++)metrics.append(add(e('div','cap-metric'),e('span','muted',['Aguardando contato','Em contato / sem resposta','Visitas hoje'][i]),e('strong','',v[i])))}).catch(()=>{if(metrics.isConnected)metrics.append(e('p','muted','Indicadores indisponíveis.'))});
 }
 const search=field('Nome ou telefone',{maxLength:100}),status=field('Status',{options:recovery?[['abertos','Em recuperação'],['','Todos'],...Object.entries(REC)]:[['abertos','Em atendimento'],['','Todos'],...Object.entries(STATUS)],value:'abertos'}),
 captador=field('Captador',{options:[['','Todos'],...env.team.map(x=>[x.id,x.nome_completo])]}),
 resp=field(recovery?'Supervisor':'Responsável pelo contato',{options:[['','Todos'],...env.team.map(x=>[x.id,x.nome_completo])]}),
 local=field('Local de captação',{options:[['','Todos'],...env.locals.filter(l=>l.unidade_id===state.unit).map(l=>[l.id,[l.nome_local,l.identificacao_unidade,l.cidade].filter(Boolean).join(' — ')])]}),
 inicio=field('Captação a partir de',{type:'date'}),fim=field('Captação até',{type:'date'});
 const form=e('form','cap-filters'),submit=e('button','primary','Filtrar');submit.type='submit';form.append(search.wrap,status.wrap,captador.wrap,resp.wrap,local.wrap,inicio.wrap,fim.wrap,submit);
 const list=e('div','cap-records');p.append(form,list);
 let request=0;
 async function load(page=0){
  const token=++request;list.replaceChildren(e('p','empty','Consultando…'));
  const prefix=recovery?'captacao.':'';
  const params={select:recovery?'id,status,motivo_id,justificativa,encaminhado_por_id,supervisor_id,proximo_contato,created_at,resolucao,resolved_at,captacao:captacoes!inner('+selection+')':selection,order:recovery?'created_at.desc,id.desc':'data_captacao.desc,id.desc',limit:'31',offset:String(page*30),
   [prefix+'unidade_id']:'eq.'+state.unit,[prefix+'captacao_original_id']:'is.null'};
  const s=val(status);if(s)params.status=s==='abertos'?'in.('+ (recovery?OPEN:QUEUE).join(',')+')':'eq.'+s;
  if(val(captador))params[prefix+'captador_id']='eq.'+val(captador);
  if(val(resp))params[recovery?'supervisor_id':'responsavel_contato_id']='eq.'+val(resp);
  if(val(local))params[prefix+'local_captacao_id']='eq.'+val(local);
  if(val(inicio)||val(fim)){
   if(val(inicio)&&val(fim)&&val(inicio)>val(fim)){list.replaceChildren(msg('Período inválido.'));return}
   params[prefix+'and']='('+[val(inicio)?'data_captacao.gte.'+val(inicio)+'T00:00:00-03:00':'',val(fim)?'data_captacao.lt.'+addDays(val(fim),1)+'T00:00:00-03:00':''].filter(Boolean).join(',')+')';
  }
  const q=val(search).replace(/[%*(),"\\]/g,' ').trim();if(q){
   if(/^[\d+().\s-]+$/.test(q)){const digits=q.replace(/\D/g,'');if(digits)params[prefix+'pessoa.telefone']='ilike.*'+digits+'*'}
   else params[prefix+'pessoa.nome_completo']='ilike.*'+q+'*';
  }
  try{
   const raw=await api.rows(recovery?'agenda_recuperacoes':'captacoes',params);
   if(!list.isConnected||token!==request)return;
   list.replaceChildren();for(const x of raw.slice(0,30)){const row=recovery?x.captacao:x;if(!row?.pessoa)continue;const rec=recovery?x:activeRec(row),appt=currentAppointment(row);const card=record(row,env,rec,appt);
    if(recovery){card.append(e('p','cap-note','Motivo: '+(reasons.find(y=>y.id===rec.motivo_id)?.nome||'Registrado')+' — '+rec.justificativa),e('p','cap-help','Encaminhado por '+personName(rec.encaminhado_por_id)+' · Supervisor: '+personName(rec.supervisor_id)));if(rec.resolucao)card.append(e('p','cap-note','Resultado: '+rec.resolucao))}
    card.append(btn('Abrir atendimento','secondary',()=>detail(card,row,env,()=>load(page))));
    list.append(card);
   }
   if(!list.children.length)list.append(e('p','empty',recovery?'Nenhum caso encontrado.':'Nenhuma captação encontrada.'));
   list.append(add(e('div','cap-pagination'),btn('Anterior','secondary',()=>load(page-1)),e('span','muted','Página '+(page+1)),btn('Próxima','secondary',()=>load(page+1))));
   const nav=list.lastChild;nav.firstChild.disabled=page===0;nav.lastChild.disabled=raw.length<=30;
  }catch{if(list.isConnected&&token===request)list.replaceChildren(msg('Não foi possível consultar a fila.'),btn('Tentar novamente','secondary',()=>load(page)))}
 }
 form.addEventListener('submit',ev=>{ev.preventDefault();load()});await load();
}
function record(row,env,rec,appt){
 const card=e('article','cap-record ag-record');
 const who=row.pessoa,years=age(who.data_nascimento);
 card.append(add(e('div','cap-record-head'),add(e('div'),e('h3','',who.nome_completo),e('p','muted',[years===null?'Idade não informada':years+' anos',localName(row)].filter(Boolean).join(' · '))),rec?pill(rec.status,true):pill(appt?.status||row.status)));
 card.append(e('p','cap-help','Captação: '+fmt(row.data_captacao)+' · Captador: '+env.personName(row.captador_id)),e('p','cap-help','Responsável pelo contato: '+env.personName(row.responsavel_contato_id)));
 if(appt)card.append(e('p','cap-scheduled','Visita: '+fmt(appt.data_hora_agendamento)+' · '+appt.duracao_minutos+' min'+(appt.profissional_id?' · '+env.personName(appt.profissional_id):'')));
 if(row.proximo_contato)card.append(e('p','ag-due'+(new Date(row.proximo_contato)<=new Date()?' ag-overdue':''),'Próximo contato: '+fmt(row.proximo_contato)));
 return card;
}
async function detail(card,row,env,reload){
 const already=card.querySelector('.ag-detail');if(already){already.remove();return}
 const {c,reasons,personName}=env,box=e('section','ag-detail');card.append(box);box.append(e('p','empty','Consultando atendimento…'));
 let data=row,contact,events=[],contacts=[];
 try{
  const [fresh,ct,ev,ctHistory]=await Promise.all([
   api.rows('captacoes',{select:selection,id:'eq.'+row.id,limit:'1'}),
   can(c,'contatos.visualizar')?api.rpc('agenda_contato',{p_captacao:row.id}).catch(()=>null):null,
   api.rows('agenda_eventos',{select:'id,tipo,descricao,usuario_id,created_at',captacao_id:'eq.'+row.id,order:'created_at.desc,id.desc',limit:'100'}),
   can(c,'contatos.visualizar')?api.rows('contatos',{select:'id,data_contato,canal,resultado,observacoes,proximo_contato,usuario_id,etapa_agenda,motivo_agenda_id',captacao_id:'eq.'+row.id,order:'data_contato.desc',limit:'100'}):[]
  ]);
  if(!box.isConnected)return;if(!fresh[0]?.pessoa)throw Error();data=fresh[0];contact=ct;events=ev;contacts=ctHistory;
 }catch{if(box.isConnected)box.replaceChildren(msg('Não foi possível abrir o histórico.'));return}
 const rec=activeRec(data),appt=currentAppointment(data),owned=rec&&rec.status!=='pendente'&&rec.supervisor_id===c.profile.id&&rec.encaminhado_por_id!==c.profile.id&&supervisor(c),canWork=can(c,'contatos.cadastrar')&&(!rec||owned),finished=['compareceu','encerrado','contratado','convertido_em_talento'].includes(data.status);
 const feedbackNode=msg('');feedbackNode.hidden=true;box.replaceChildren(feedbackNode);
 const actions=e('div','ag-actions');box.append(actions);
 let busy=false;
 async function run(action,values={}){
  if(busy)return;busy=true;const controls=[...box.querySelectorAll('button,input,select,textarea')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);feedback(feedbackNode,'Salvando…');
  try{const result=await api.rpc('agenda_acao',{p_captacao:data.id,p_acao:action,p_dados:values});if(!result?.ok){feedback(feedbackNode,result?.mensagem||'Não foi possível salvar.');return}
   if(box.isConnected){feedback(feedbackNode,result.mensagem,true);await reload()}
  }catch{if(box.isConnected)feedback(feedbackNode,'Não foi possível confirmar a operação. Atualize a lista antes de repetir.')}
  finally{busy=false;controls.forEach(([n,old])=>n.disabled=old)}
 }
 function editor(title,fields,submitFn){const old=box.querySelector('.ag-edit');if(old)old.remove();const f=e('form','cap-inline-form ag-edit');const grid=e('div','cap-fields');grid.append(...fields.map(x=>x.wrap));const save=e('button','primary','Salvar');save.type='submit';f.append(e('h3','',title),grid,add(e('div','actions'),save,btn('Cancelar','secondary',()=>f.remove())));box.insertBefore(f,box.querySelector('.ag-history'));f.addEventListener('submit',ev=>{ev.preventDefault();submitFn()});return f}
 const note=()=>field('Justificativa / observações',{type:'textarea',maxLength:2000,wide:true,required:true});
 if(contact?.disponivel&&canWork&&!finished){
  actions.append(btn('Preparar WhatsApp','cap-wa-button',()=>{
   const existing=box.querySelector('.ag-whatsapp');if(existing){existing.remove();return}
   const m=field('Mensagem (edite antes de abrir)',{type:'textarea',value:contactMessage(data.pessoa.nome_completo,contact.menor,appt?.data_hora_agendamento,!!rec),wide:true});
   const go=e('a','cap-wa-button','Abrir WhatsApp');go.href=whatsappHref(contact.telefone,val(m));go.target='_blank';go.rel='noopener noreferrer';m.input.addEventListener('input',()=>go.href=whatsappHref(contact.telefone,val(m)));
   const form=add(e('div','cap-inline-form ag-whatsapp'),e('p','cap-help',contact.menor?'Contato com responsável legal.':'Telefone: '+formatPhone(contact.telefone)),m.wrap,go,e('p','cap-help','O envio é manual. Após enviar, registre o resultado do contato.'));
   box.insertBefore(form,box.querySelector('.ag-history'));
  }));
 }else if(!finished&&can(c,'contatos.visualizar'))box.append(e('p','notice',rec&&!owned?'Caso encaminhado: o contato fica reservado ao supervisor designado.':'Contato indisponível ou bloqueado. Não faça nova abordagem sem validar o cadastro.'));
 if(rec&&!finished){
  box.append(e('p','cap-note','Recuperação: '+(reasons.find(m=>m.id===rec.motivo_id)?.nome||'Motivo registrado')+' — '+rec.justificativa));
  if(rec.supervisor_id)box.append(e('p','cap-help','Superior designado: '+personName(rec.supervisor_id)));
  if(supervisor(c)&&rec.encaminhado_por_id!==c.profile.id&&(rec.status==='pendente'||(rec.supervisor_id&&rec.supervisor_id!==c.profile.id)))actions.append(btn(!rec.supervisor_id||rec.supervisor_id===c.profile.id?'Assumir recuperação':'Assumir se superior indisponível','primary',()=>run('assumir')));
  if(supervisor(c)&&rec.encaminhado_por_id===c.profile.id)box.append(e('p','cap-help','Aguardando outro supervisor. Quem encaminhou não pode recuperar o próprio caso.'));
  if(owned)actions.append(btn('Resolver recuperação','secondary',()=>{
   const result=field('Resultado',{options:[['devolver','Devolver para agendamento'],['reabordar','Programar nova abordagem'],['encerrar','Encerrar oportunidade']],value:'devolver'}),next=field('Data do retorno',{type:'datetime-local'}),obs=note();
   editor('Resultado da análise',[result,next,obs],()=>run('resolver',{resultado:val(result),proximo_contato:val(next)?val(next)+'-03:00':null,observacoes:val(obs)}));
  }));
 }
 if(canWork&&!finished){
  actions.append(btn('Registrar contato','secondary',()=>{
   const result=field('Resultado',{options:[['respondeu','Respondeu'],['nao_respondeu','Não respondeu'],['solicitou_retorno','Solicitou retorno'],['demonstrou_interesse','Demonstrou interesse'],['recusou','Recusou / desistiu'],['numero_invalido','Telefone incorreto']],value:'respondeu',required:true});
   const channel=field('Canal',{options:[['whatsapp','WhatsApp'],['telefone','Telefone'],['email','E-mail'],['presencial','Presencial'],['outro','Outro']],value:'whatsapp'});
   const reason=field('Motivo',{options:[['','Selecionar'],...reasons.filter(m=>m.ativo).map(m=>[m.id,m.nome])]}),next=field('Próximo contato',{type:'datetime-local'}),obs=field('Observações',{type:'textarea',maxLength:2000,wide:true});
   function sync(){const refuse=['recusou','numero_invalido'].includes(val(result));reason.wrap.hidden=!refuse;reason.input.required=refuse;obs.input.required=refuse;next.input.required=['nao_respondeu','solicitou_retorno'].includes(val(result));if(val(result)==='numero_invalido')reason.input.value=reasons.find(m=>m.destino==='invalido'&&m.ativo)?.id||''}
   result.input.addEventListener('change',sync);editor('Registrar tentativa / resultado',[channel,result,reason,next,obs],()=>run('contato',{canal:val(channel),resultado:val(result),motivo_id:reason.wrap.hidden?null:val(reason),proximo_contato:val(next)?val(next)+'-03:00':null,observacoes:val(obs)}));sync();
  }));
  if(contact?.disponivel&&can(c,'agendamentos.cadastrar')&&(!appt||can(c,'agendamentos.editar')))actions.append(btn(appt?'Reagendar': 'Agendar visita','primary',()=>{
   const channel=field('Canal do agendamento',{options:[['whatsapp','WhatsApp'],['telefone','Telefone'],['email','E-mail'],['presencial','Presencial'],['outro','Outro']],value:'whatsapp'}),date=field('Data',{type:'date',required:true,min:today(),value:today()}),slot=field('Horário',{options:[['','Selecione a data']],required:true}),prof=field('Profissional que receberá',{options:[['','Definir depois'],...env.team.map(u=>[u.id,u.nome_completo])],value:appt?.profissional_id||''}),noteField=field('Observações',{type:'textarea',wide:true,maxLength:2000});
   const f=editor(appt?'Novo horário (histórico preservado)':'Agendar visita',[date,slot,prof,channel,noteField],()=>run(appt?'reagendar':'agendar',{agendamento_id:appt?.id||null,horario:val(slot),canal:val(channel),profissional_id:val(prof)||null,observacoes:val(noteField)}));let request=0;
   async function slots(){const s=++request;slot.input.replaceChildren();slot.input.disabled=true;try{const available=await api.rpc('agenda_horarios',{p_unidade:data.unidade_id,p_dia:val(date)});if(!f.isConnected||s!==request)return;const valid=(available||[]).filter(x=>!x.bloqueado&&!x.passado&&x.ocupados<x.capacidade&&x.inicio!==appt?.data_hora_agendamento);for(const [v,t] of [['',valid.length?'Escolha um horário':'Nenhum horário disponível'],...valid.map(x=>[x.inicio,x.hora+' — '+(x.capacidade-x.ocupados)+' vaga(s)'])]){const o=e('option','',t);o.value=v;slot.input.append(o)}}catch{const o=e('option','','Não foi possível consultar');o.value='';slot.input.append(o)}finally{if(s===request)slot.input.disabled=false}}
   date.input.addEventListener('change',slots);slots();
  }));
 }
 if(can(c,'contatos.cadastrar')&&!finished)actions.append(btn('Não deseja novos contatos','secondary',()=>{const obs=note();editor('Bloquear novas abordagens',[obs],()=>run('bloquear',{observacoes:val(obs)}))}));
 if(appt&&!finished&&can(c,'agendamentos.editar','recepcao.editar')){
  if(appt.status==='agendado')actions.append(btn('Confirmar presença','secondary',()=>run('confirmar',{agendamento_id:appt.id})));
  if(can(c,'recepcao.editar'))actions.append(btn('Registrar chegada','primary',()=>run('compareceu',{agendamento_id:appt.id})));
  for(const [action,label] of [['falta','Não compareceu'],['cancelar','Cancelou / desistiu']])actions.append(btn(label,'secondary',()=>{const reason=field('Motivo',{options:[['','Selecionar'],...reasons.filter(m=>m.ativo).map(m=>[m.id,m.nome])],required:true,value:action==='falta'?(reasons.find(m=>m.codigo==='ausencia')?.id||''):''}),obs=note();editor(label,[reason,obs],()=>run(action,{agendamento_id:appt.id,motivo_id:val(reason),observacoes:val(obs)}))}));
 }
 const history=add(e('div','ag-history'),e('h3','','Histórico individual'),e('p','cap-help','Captação inicial: '+fmt(data.data_captacao)+' · '+personName(data.captador_id)));
 if(data.observacoes)history.append(e('p','cap-note',data.observacoes));
 if(events.length)for(const ev of events)history.append(add(e('div','ag-event'),e('strong','',fmt(ev.created_at)+' · '+personName(ev.usuario_id)),e('p','cap-note',ev.descricao)));
 else history.append(e('p','muted','Nenhuma ação de agendamento registrada.'));
 if(contacts.length){const d=e('details','ag-log');d.append(e('summary','','Tentativas de contato ('+contacts.length+')'));for(const ct of contacts)d.append(add(e('div','ag-event'),e('strong','',fmt(ct.data_contato)+' · '+personName(ct.usuario_id)),e('p','cap-note',ct.canal+' · '+({nao_respondeu:'Não respondeu',respondeu:'Respondeu',solicitou_retorno:'Solicitou retorno',demonstrou_interesse:'Demonstrou interesse',agendou:'Agendou',recusou:'Recusou',numero_invalido:'Telefone incorreto'})[ct.resultado]+(ct.observacoes?' — '+ct.observacoes:'')),...(ct.proximo_contato?[e('p','cap-help','Retorno: '+fmt(ct.proximo_contato))]:[])));history.append(d)}
 const appointments=e('details','ag-log');appointments.append(e('summary','','Histórico de horários ('+(data.agendamentos||[]).length+')'));for(const a of (data.agendamentos||[]).slice().sort((x,y)=>y.created_at.localeCompare(x.created_at)))appointments.append(add(e('div','ag-event'),e('strong','',fmt(a.data_hora_agendamento)),pill(a.status),...(a.motivo_cancelamento?[e('p','cap-note',a.motivo_cancelamento)]:[])));history.append(appointments);box.append(history);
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
   if(state.mode!=='dia'){
    const grid=e('div','ag-calendar-grid'+(state.mode==='mes'?' ag-month':''));for(let d=r.start;d<r.end;d=addDays(d,1)){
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
    const recordNode=record(a.captacao,env,activeRec(a.captacao),null);recordNode.append(add(e('div','cap-record-info'),pill(a.status),e('span','',time(a.data_hora_agendamento)+' · '+a.duracao_minutos+' min'),e('span','','Agendador: '+env.personName(a.agendador_id)),e('span','','Profissional: '+env.personName(a.profissional_id))));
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
 const p=panel('Configuração da unidade'),blockPanel=panel('Bloqueios de agenda'),reasonsPanel=panel('Motivos de recusa e desistência');body.append(p,blockPanel,reasonsPanel);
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
