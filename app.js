import {CONFIG} from './config.js?v=0.4.1';
import * as api from './auth.js?v=0.4.1';
import {renderCaptacao,renderCaptadorDashboard,external,resetCaptacao,renderCaptacaoMobile,openMobileWhatsApp} from './captacao.js?v=0.6.3';
import {renderGestao} from './gestao.js?v=0.6.4';
import {renderAgenda,resetAgenda,agendaAllowed} from './agendamentos.js?v=0.7.2';
import {renderRecepcao,resetRecepcao} from './recepcao.js?v=0.7.2';
import {renderNegociacao,resetNegociacao,openNegociacao} from './negociacao.js?v=0.7.2';
const $=(id)=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node};
const append=(parent,...children)=>{parent.append(...children);return parent};
const button=(text,cls,fn)=>{let b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const headings={dashboard:'Dashboard',captacao:'Captação',agendamentos:'Agendamentos',avaliacoes:'Recepção e avaliações',atendimento:'Atendimento e negociação',contratos:'Contratos',talentos:'Talentos',clientes:'Clientes',booking:'Booking',casting:'Casting',trabalhos:'Trabalhos',agenda:'Agenda',relatorios:'Relatórios',gestao:'Gestão APP',conta:'Minha conta',notificacoes:'Notificações'};
const groups=[
 {label:'',items:[['dashboard','▦',['dashboard.visualizar']]]},
 {label:'Operação',items:[['captacao','＋',['captacao.visualizar','captacao.cadastrar']],['agendamentos','▣',['agendamentos.visualizar']],['avaliacoes','◫',['recepcao.visualizar','atendimentos.visualizar']],['atendimento','◇',['negociacao.visualizar']],['contratos','▤',['talentos.editar']],['talentos','♙',['talentos.visualizar']]]},
 {label:'Comercial',items:[['clientes','▥',['clientes.visualizar']],['booking','◇',['oportunidades.visualizar','trabalhos.visualizar']],['casting','▧',['talentos.visualizar','escalas.visualizar']],['trabalhos','▣',['trabalhos.visualizar']]]},
 {label:'Controle',items:[['agenda','▦',['agendamentos.visualizar','trabalhos.visualizar']],['relatorios','∿',['relatorios.visualizar']]]},
 {label:'Administração',items:[['gestao','⚙',['usuarios.visualizar','configuracoes.visualizar','auditoria.visualizar']]]}
];
const state={profile:null,roles:[],permissions:new Set(),units:[],route:'dashboard',renderId:0,period:'mes',unit:'all',currentUser:null,mobileMode:'full',mobileView:'nova'};
const has=(...p)=>p.some(code=>state.permissions.has(code));
const allowed=(route)=> (route==='agendamentos'||route==='agenda'||route==='avaliacoes'||route==='atendimento')&&state.profile&&external({roles:state.roles})?false:route==='conta'||(route==='notificacoes'&&has('notificacoes.visualizar'))||groups.some(g=>g.items.some(([r,,p])=>r===route&&has(...p)));
function message(node,msg,ok=false){node.hidden=!msg;node.textContent=msg;node.classList.toggle('ok',ok)}
function closeMenu(){document.body.classList.remove('menu-open');$('scrim').hidden=true;$('menuToggle').setAttribute('aria-expanded','false')}
function navigate(route){if(!state.profile)return;if(state.mobileMode!=='full'){render();return;}const fallback=groups.flatMap(g=>g.items).find(([r])=>allowed(r))?.[0]||'conta';const next=allowed(route)?route:fallback;state.route=next;const hash='#'+next;if(location.hash!==hash)history.replaceState(null,'',hash);closeMenu();render()}
async function profile(){
 const user=await api.currentUser();if(user.app_metadata?.one_password_pending===true){showFirstPassword(user);return false}const id=user.id;
 const users=await api.rows('usuarios',{select:'id,nome_completo,email,ativo,escopo_registros',id:'eq.'+id,ativo:'eq.true'});
 if(users.length!==1)throw Error('Conta sem acesso ativo. Solicite a liberação ao administrador.');
 const [links,unitLinks]=await Promise.all([
  api.rows('usuarios_perfis',{select:'perfil_id',usuario_id:'eq.'+id,ativo:'eq.true'}),
  api.rows('usuarios_unidades',{select:'unidade_id',usuario_id:'eq.'+id,ativo:'eq.true'})
 ]);
 if(!links.length)throw Error('Conta sem perfil autorizado.');
 const ids=links.map(x=>x.perfil_id);
 const roles=(await api.rows('perfis',{select:'id,nome,nome_exibicao,tipo_funcional',id:'in.('+ids.join(',')+')',ativo:'eq.true'})).map(r=>({...r,codigo:r.nome,nome:r.tipo_funcional||r.nome}));
 if(!roles.length)throw Error('Conta sem perfil ativo.');
 const permissions=await api.rpc('one_minhas_permissoes');
 if(!Array.isArray(permissions))throw Error('Não foi possível verificar as permissões.');
 const allUnits=roles.some(x=>x.nome==='administrador');
 const unitIds=unitLinks.map(x=>x.unidade_id);
 const units=allUnits||unitIds.length?await api.rows('unidades',{select:'id,nome',ativo:'eq.true',...(allUnits?{}:{id:'in.('+unitIds.join(',')+')'})}):[];
 Object.assign(state,{profile:users[0],currentUser:user,roles,permissions:new Set(permissions),units});return true;
}
function drawNav(){$('mobileModeToggle').hidden=!(state.mobileMode==='full'&&narrowDevice()&&mobileManager());const nav=$('navigation');nav.replaceChildren();for(const g of groups){const items=g.items.filter(([r])=>allowed(r));if(!items.length)continue;if(g.label)nav.append(el('p','nav-group',g.label));for(const [route,icon] of items){const b=button('','nav-button'+(state.route===route?' active':''),()=>navigate(route));if(state.route===route)b.setAttribute('aria-current','page');append(b,el('span','nav-icon',icon),el('span','',headings[route]));nav.append(b)}}}
function header(title,subtitle){return append(el('header','page-heading'),append(el('div'),el('h1','',title),el('p','muted',subtitle)))}
function panel(title,extra){const p=el('section','panel');const h=append(el('div','panel-title'),el('h2','',title));if(extra)h.append(el('span','',extra));p.append(h);return p}
function empty(text){return el('p','empty',text)}
function mountUnitToolbar(node,id=state.renderId){const host=$('unitToolbar');if(!host||state.renderId!==id||!state.profile||state.mobileMode!=='full')return false;host.replaceChildren(node);host.hidden=false;return true}
function clearUnitToolbar(){const host=$('unitToolbar');if(host){host.replaceChildren();host.hidden=true}}
function labelSelect(label,options,value,handler){const wrap=el('div');const lab=el('label','',label);const s=el('select');s.setAttribute('aria-label',label);for(const [key,name] of options){const o=el('option','',name);o.value=key;s.append(o)}s.value=value;s.addEventListener('change',()=>handler(s.value));return append(wrap,lab,s)}
function dateRange(period){
 const tz='America/Sao_Paulo';
 const now=new Date();const local=new Intl.DateTimeFormat('sv-SE',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const [y,m,d]=local.split('-').map(Number);let start=new Date(Date.UTC(y,m-1,d));let end=new Date(start);end.setUTCDate(end.getUTCDate()+1);
 if(period==='semana')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 if(period==='mes')start=new Date(Date.UTC(y,m-1,1));
 if(period==='anterior'){start=new Date(Date.UTC(y,m-2,1));end=new Date(Date.UTC(y,m-1,1))}
 const fmt=x=>x.toISOString().slice(0,10);
 return {start:fmt(start),end:fmt(end)};
}
function bounds(column,range){return {and:'('+column+'.gte.'+range.start+'T00:00:00-03:00,'+column+'.lt.'+range.end+'T00:00:00-03:00)'}}
const units=()=>state.unit==='all'?{}:{unidade_id:'eq.'+state.unit};
const unitForAgenda=()=>state.unit==='all'?{}:{select:'id,captacoes!inner(unidade_id)','captacoes.unidade_id':'eq.'+state.unit};
async function safeCount(table,p){try{return await api.count(table,p)}catch{return null}}
function metric(title,value,sub,icon,route){const b=button('','metric',()=>navigate(route));append(b,append(el('div','metric-title'),el('span','',title),el('span','',icon)),el('strong','value',value===null?'—':String(value)),el('small','',value===null?'Informação indisponível':sub));return b}
function funnelRow(label,n,total){const row=el('div','funnel-row');const labelRow=append(el('div','funnel-label'),el('span','',label),el('strong','',n===null?'—':String(n)));const bar=el('div','funnel-track');const progress=el('progress');progress.max=Math.max(total||0,n||0,1);progress.value=n||0;progress.setAttribute('aria-label',label);bar.append(progress);return append(row,labelRow,bar)}
async function dashboard(root,id){
 const name=state.profile.nome_completo.split(' ')[0];root.append(header('Visão geral','Bem-vindo, '+name+'.'));
 const filters=el('div','filterbar');
 filters.append(labelSelect('Período',[['hoje','Hoje'],['semana','Esta semana'],['mes','Este mês'],['anterior','Mês anterior']],state.period,v=>{state.period=v;render()}));
 const unitControl=append(el('div','unit-control'),labelSelect('Unidade',[['all','Todas as autorizadas'],...state.units.map(x=>[x.id,x.nome])],state.unit,v=>{state.unit=v;render()}),button('Atualizar','secondary',()=>render()));if(!mountUnitToolbar(unitControl,id))filters.append(unitControl);root.append(filters);
 const m=el('div','metrics');root.append(m);
 const p=panel('Carregando indicadores');p.append(empty('Consultando o banco de dados…'));root.append(p);
 const period=dateRange(state.period),u=units(),ag=unitForAgenda();
 const specs=[
  ['captacao.visualizar','Captações','captacoes',{...u,...bounds('data_captacao',period)},'No período','＋','captacao'],
  ['agendamentos.visualizar|recepcao.visualizar','Agendamentos','agendamentos',{...ag,...bounds('data_hora_agendamento',period)},'Data da visita','▣','agendamentos'],
  ['atendimentos.visualizar','Avaliações concluídas','atendimentos',{...u,...bounds('data_hora_inicio',period),data_hora_fim:'not.is.null',tipo_atendimento:'eq.avaliacao'},'No período','◫','avaliacoes'],
  ['talentos.visualizar','Talentos ativos','talentos',{...u,status:'eq.ativo'},'Total atual','♙','talentos'],
  ['trabalhos.visualizar','Trabalhos em andamento','trabalhos',{...u,status:'in.(planejamento,selecao_talentos,confirmacao_equipe,pronto_execucao,em_execucao)'},'Total atual','◇','trabalhos'],
  ['clientes.visualizar','Clientes','clientes',{},'Total autorizado (geral)','▥','clientes']
 ].filter(s=>has(...s[0].split('|')));
 const values=await Promise.all(specs.map(s=>safeCount(s[2],s[3])));
 if(id!==state.renderId)return;
 p.remove();
 specs.forEach((s,i)=>m.append(metric(s[1],values[i],s[4],s[5],s[6])));
 if(!specs.length)m.append(empty('Nenhum indicador operacional disponível para seu perfil.'));
 const grid=el('div','dashboard-grid');
 const left=panel('Fluxo de atividades','Contagens independentes');
 const cap=specs.findIndex(s=>s[2]==='captacoes');
 const agi=specs.findIndex(s=>s[2]==='agendamentos');
 const ava=specs.findIndex(s=>s[2]==='atendimentos');
 const totals=[cap,agi,ava].filter(i=>i>=0&&values[i]!==null).map(i=>values[i]);
 const max=Math.max(...totals,1);
 if(cap>=0)left.append(funnelRow('Captações',values[cap],max));
 if(agi>=0)left.append(funnelRow('Agendamentos',values[agi],max));
 if(ava>=0)left.append(funnelRow('Avaliações concluídas',values[ava],max));
 left.append(el('p','muted','As taxas de conversão serão incluídas com o vínculo completo entre as etapas.'));
 const right=panel('Pendências operacionais');
 const pending=[];
 if(has('captacao.visualizar'))pending.push(['Captações aguardando contato','captacoes',{...u,status:'in.(nova_captacao,aguardando_contato)'},'captacao']);
 if(has('agendamentos.visualizar','recepcao.visualizar'))pending.push(['Agendamentos sem confirmação','agendamentos',{...ag,status:'eq.agendado'},'agendamentos']);
 if(has('atendimentos.visualizar'))pending.push(['Avaliações em aberto','atendimentos',{...u,tipo_atendimento:'eq.avaliacao',data_hora_fim:'is.null'},'avaliacoes']);
 const pendingCounts=await Promise.all(pending.map(x=>safeCount(x[1],x[2])));
 if(id!==state.renderId)return;
 pending.forEach((x,i)=>right.append(append(el('div','list-row'),button(x[0],'',()=>navigate(x[3])),el('span','status-pill',pendingCounts[i]===null?'—':String(pendingCounts[i])))));
 if(!pending.length)right.append(empty('Nenhuma pendência disponível para seu perfil.'));
 append(grid,left,right);root.append(grid);
 const agenda=panel('Agenda de hoje');
 if(has('agendamentos.visualizar','recepcao.visualizar')){
 try{
  const today=await api.rows('agendamentos',{select:'id,data_hora_agendamento,status'+(state.unit==='all'?'':',captacoes!inner(unidade_id)'),...(state.unit==='all'?{}:{'captacoes.unidade_id':'eq.'+state.unit}),...bounds('data_hora_agendamento',dateRange('hoje')),status:'in.(agendado,confirmado)',order:'data_hora_agendamento.asc',limit:'20'});
  if(id!==state.renderId)return;
  today.forEach(a=>agenda.append(append(el('div','list-row'),el('strong','',new Date(a.data_hora_agendamento).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})),el('span','',a.status==='confirmado'?'Agendamento confirmado':'Agendamento previsto'))));
  if(!today.length)agenda.append(empty('Nenhum agendamento previsto para hoje.'));
 }catch{agenda.append(empty('Não foi possível consultar a agenda.'))}
 }else agenda.append(empty('Seu perfil não tem acesso à agenda de agendamentos.'));
 if(id===state.renderId)root.append(agenda);
}
function account(root){
 root.append(header('Minha conta','Gerencie seu acesso.'));
 const detail=panel('Perfil');const dl=el('dl','profile-details');
 for(const [name,value] of [['Nome completo',state.profile.nome_completo],['Usuário',state.currentUser.email?.split('@')[0]||'—'],['Perfis',state.roles.map(x=>x.nome_exibicao||x.codigo||x.nome).join(', ')],['Unidades',state.units.map(x=>x.nome).join(', ')||'—']])append(dl,el('dt','',name),el('dd','',value));
 detail.append(dl);root.append(detail);
 const p=panel('Alterar senha');const form=el('form','account-form');const fields=[];
 for(const [i,label,autocomplete] of [[0,'Senha atual','current-password'],[1,'Nova senha','new-password'],[2,'Confirmar nova senha','new-password']]){const input=el('input');input.type='password';input.required=true;input.autocomplete=autocomplete;input.id='pw'+i;const l=el('label','',label);l.htmlFor=input.id;if(i>0){input.minLength=6;input.maxLength=72;}append(form,l,input);fields.push(input)}
 const messageNode=el('div','message');messageNode.hidden=true;messageNode.role='status';const saveButton=el('button','primary','Atualizar senha');saveButton.type='submit';append(form,messageNode,saveButton);
 form.addEventListener('submit',async e=>{e.preventDefault();if(fields[1].value!==fields[2].value){message(messageNode,'As novas senhas não coincidem.');return}if(fields[1].value.length<6){message(messageNode,'Use pelo menos 6 caracteres.');return}saveButton.disabled=true;try{await api.changePassword(state.currentUser.email.split('@')[0],fields[0].value,fields[1].value);form.reset();message(messageNode,'Senha atualizada.',true)}catch{message(messageNode,'Não foi possível atualizar a senha. Confira a senha atual ou procure o administrador.')}finally{saveButton.disabled=false}});
 p.append(form);root.append(p);
}
async function notifications(root,id){root.append(header('Notificações','Avisos direcionados à sua conta'));const p=panel('Últimas notificações');root.append(p);try{const rows=await api.rows('notificacoes',{select:'titulo,mensagem,lida,created_at',usuario_id:'eq.'+state.profile.id,order:'created_at.desc',limit:'30'});if(id!==state.renderId)return;rows.forEach(n=>{const row=append(el('div','list-row'),append(el('div'),el('strong','',n.titulo),el('small','',n.mensagem)),el('span','status-pill',n.lida?'Lida':'Nova'));p.append(row)});if(!rows.length)p.append(empty('Você não tem notificações.'))}catch{p.append(empty('Não foi possível consultar as notificações.'))}}
function future(root,route){root.append(header(headings[route],'Módulo em preparação'));const p=panel(headings[route]);p.append(empty('A estrutura de acesso está pronta. As operações deste módulo serão desenvolvidas na próxima etapa específica.'));p.append(button('Voltar ao início','secondary',()=>navigate('dashboard')));root.append(p)}
// Mobile mode is a UI preference; authorization is still enforced by the database.
const narrowDevice=()=>matchMedia('(max-width:1024px) and (pointer:coarse)').matches||(typeof navigator!=='undefined'&&navigator.userAgentData?.mobile===true);
const mobileCanCapture=()=>has('captacao.cadastrar')&&has('captacao.visualizar');
const mobileManager=()=>state.roles.some(r=>['administrador','gestor'].includes(r.nome))&&mobileCanCapture();
function selectMobileMode(mode){
 state.mobileMode=mode;state.mobileView='nova';
 document.body.classList.toggle('one-mobile',mode!=='full');closeMenu();
 if(mode==='full'){navigate('dashboard');return}
 state.route='captacao';render();
}
function goMobile(view){if(state.mobileMode!=='capture')return;if(view==='locais'&&mobileManager()){selectMobileMode('full');navigate('captacao');return}state.mobileView=view;render();window.scrollTo(0,0)}
function mobileShell(root,context){
 $('breadcrumb').textContent='Captação';$('mobileBack').hidden=!mobileManager()||state.mobileMode==='choice';$('mobileLogout').hidden=false;
 const nav=$('mobileNavigation');nav.replaceChildren();nav.hidden=state.mobileMode!=='capture';
 if(state.mobileMode==='choice'){
  const choice=append(el('section','mobile-mode-choice'),el('h1','','Como deseja acessar?'),el('p','muted','Olá, '+state.profile.nome_completo.split(' ')[0]+'.'));
  const cap=button('','mobile-mode-button',()=>selectMobileMode('capture'));
  append(cap,el('strong','','Captação'),el('span','','Modo simplificado para o trabalho em campo'));
  const full=button('','mobile-mode-button secondary',()=>selectMobileMode('full'));
  append(full,el('strong','','Sistema completo'),el('span','','Todas as funcionalidades autorizadas'));
  choice.append(cap,full);root.append(choice);return;
 }
 const notice=el('div','message mobile-wa-notice');notice.hidden=true;notice.setAttribute('role','status');root.append(notice);
 const defs=[['nova','Nova captação','user-plus'],['minhas','Minhas captações','users'],['whatsapp','WhatsApp','message'],['resultados','Meus resultados','chart']];
 const shapes={
  'user-plus':'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M19 8v6 M16 11h6',
  users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.15a4 4 0 0 1 0 7.7',
  message:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 1 1 21 11.5z M8 8c1 5 4 7 8 8',
  chart:'M3 3v18h18 M7 15v2 M12 10v7 M17 5v12'
 };
 for(const [key,label,icon] of defs){
  if(key==='nova'&&!has('captacao.cadastrar'))continue;
  if(key!=='nova'&&!has('captacao.visualizar'))continue;
  const b=button('','mobile-nav-button'+(key===state.mobileView?' active':'')+(key==='whatsapp'?' mobile-nav-wa':''),()=>{if(key==='whatsapp')openMobileWhatsApp(context,{notice,button:b});else goMobile(key)});
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',shapes[icon]);svg.append(path);
  b.append(svg,el('span','',label));if(key===state.mobileView)b.setAttribute('aria-current','page');nav.append(b);
 }
 renderCaptacaoMobile(root,context,state.mobileView,goMobile).catch(()=>{if(context.active())root.append(empty('Não foi possível carregar a captação.'))});
}
function render(){const id=++state.renderId;clearUnitToolbar();const root=$('content');root.replaceChildren();$('breadcrumb').textContent=headings[state.route];drawNav();const context={profile:state.profile,roles:state.roles,permissions:state.permissions,units:state.units,mountUnitToolbar:node=>mountUnitToolbar(node,id),active:()=>id===state.renderId&&!!state.profile};document.body.classList.toggle('one-agenda',state.mobileMode==='full'&&(state.route==='agendamentos'||state.route==='agenda')&&agendaAllowed(context));if(state.mobileMode!=='full'){mobileShell(root,context);return} $('mobileNavigation').hidden=true;$('mobileBack').hidden=true;$('mobileLogout').hidden=true;if(state.route==='captacao')renderCaptacao(root,context).catch(()=>{if(context.active())root.append(empty('Falha ao carregar a captação.'))});else if(state.route==='agendamentos'||(state.route==='agenda'&&agendaAllowed(context)))renderAgenda(root,context,state.route==='agenda'?'calendario':'fila').catch(()=>{if(context.active())root.append(empty('Não foi possível carregar agendamentos.'))});else if(state.route==='avaliacoes')renderRecepcao(root,context,(route,visit,unidade)=>{if(visit)openNegociacao(visit,unidade);navigate(route)}).catch(()=>{if(context.active())root.append(empty('Falha ao carregar a recepção.'))});else if(state.route==='atendimento')renderNegociacao(root,context).catch(()=>{if(context.active())root.append(empty('Falha ao carregar o atendimento comercial.'))});else if(state.route==='dashboard'&&external(context))renderCaptadorDashboard(root,context,navigate).catch(()=>{if(context.active())root.append(empty('Falha ao carregar os resultados.'))});else if(state.route==='dashboard')dashboard(root,id).catch(()=>{if(id===state.renderId)root.append(empty('Falha na atualização. Tente novamente.'))});else if(state.route==='conta')account(root);else if(state.route==='gestao')renderGestao(root,context,navigate).catch(()=>{if(context.active())root.append(empty('Falha ao carregar Gestão APP.'))});else if(state.route==='notificacoes')notifications(root,id);else future(root,state.route)}
function showApp(){ $('firstPasswordForm').hidden=true;$('loginForm').hidden=false; $('loginScreen').hidden=true;$('appScreen').hidden=false;const initials=state.profile.nome_completo.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();$('accountButton').textContent=initials;$('notificationButton').hidden=!has('notificacoes.visualizar');if(narrowDevice()&&mobileCanCapture()&&(external(state)||mobileManager()))selectMobileMode(external(state)?'capture':'choice');else{state.mobileMode='full';document.body.classList.remove('one-mobile');navigate(location.hash.slice(1)||(external(state)&&has('captacao.visualizar')?'captacao':'dashboard'))}}
function reset(msg=''){ clearUnitToolbar();$('firstPasswordForm').hidden=true;$('firstPasswordForm').reset();$('loginForm').hidden=false;$('loginHeading').textContent='Bem-vindo.';$('loginIntro').textContent='Entre com seu usuário e sua senha para continuar.';message($('firstPasswordMessage'),'');state.mobileMode='full';state.mobileView='nova';document.body.classList.remove('one-mobile','one-agenda');$('mobileNavigation').hidden=true;$('mobileNavigation').replaceChildren();resetCaptacao();resetAgenda();resetRecepcao();resetNegociacao();state.renderId++;state.profile=null;state.roles=[];state.permissions.clear();state.currentUser=null;state.units=[];state.unit='all';$('content').replaceChildren();$('navigation').replaceChildren();$('appScreen').hidden=true;$('loginScreen').hidden=false;$('password').value='';message($('loginMessage'),msg);closeMenu();history.replaceState(null,'',location.pathname+location.search)}
function showFirstPassword(user){
 reset();$('username').value=user.email?.split('@')[0]||'';
 $('loginHeading').textContent='Defina sua senha pessoal';
 $('loginIntro').textContent='Para continuar, substitua a senha temporária por uma senha de sua escolha, com pelo menos 6 caracteres. Pode usar apenas números ou letras, se preferir.';
 $('loginForm').hidden=true;$('firstPasswordForm').hidden=false;$('initialCurrent').focus();
}
$('firstPasswordForm').addEventListener('submit',async e=>{
 e.preventDefault();const current=$('initialCurrent').value,next=$('initialNew').value,confirm=$('initialConfirm').value,submit=$('firstPasswordButton'),msg=$('firstPasswordMessage');
 if(next.length<6){message(msg,'Use pelo menos 6 caracteres.');return}
 if(next!==confirm){message(msg,'As novas senhas não coincidem.');return}
 if(current===next){message(msg,'Escolha uma senha diferente da temporária.');return}
 submit.disabled=true;message(msg,'');
 try{
  await api.manageUser({acao:'trocar_senha_inicial',senha_atual:current,senha:next});
  await api.logout();reset();message($('loginMessage'),'Senha pessoal definida. Entre com a nova senha.',true);$('password').focus();
 }catch(err){message(msg,err.message||'Não foi possível alterar a senha. Tente novamente.')}
 finally{submit.disabled=false}
});
$('firstPasswordLogout').addEventListener('click',async()=>{await api.logout();reset()});
function connectStatus(){const online=navigator.onLine;$('connection').textContent=online?'● Online':'● Offline';$('connection').classList.toggle('offline',!online);if(!online&&!state.profile)message($('loginMessage'),'Conecte-se à internet para entrar.')}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const submit=$('loginButton');submit.disabled=true;message($('loginMessage'),'');try{await api.login($('username').value,$('password').value,$('remember').checked);if(await profile())showApp();$('password').value=''}catch(e){await api.logout();reset(e instanceof TypeError?'Não foi possível conectar. Verifique a internet.':(e.message||'Não foi possível entrar.'))}finally{submit.disabled=false}});
$('togglePassword').addEventListener('click',()=>{const pass=$('password');const show=pass.type==='password';pass.type=show?'text':'password';$('togglePassword').textContent=show?'Ocultar':'Mostrar';$('togglePassword').setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha')});
$('forgot').addEventListener('click',()=>message($('loginMessage'),'Solicite a redefinição da senha ao administrador da agência.'));
$('logout').addEventListener('click',async()=>{reset();await api.logout()});
$('mobileLogout').addEventListener('click',async()=>{reset();await api.logout()});
$('mobileBack').addEventListener('click',()=>selectMobileMode('choice'));
$('mobileModeToggle').addEventListener('click',()=>{if(narrowDevice()&&mobileManager())selectMobileMode('choice')});
$('sideAccount').addEventListener('click',()=>navigate('conta'));$('accountButton').addEventListener('click',()=>navigate('conta'));$('notificationButton').addEventListener('click',()=>navigate('notificacoes'));$('scrim').addEventListener('click',closeMenu);
$('menuToggle').addEventListener('click',()=>{if(matchMedia('(max-width:900px)').matches){const open=document.body.classList.toggle('menu-open');$('scrim').hidden=!open;$('menuToggle').setAttribute('aria-expanded',String(open))}else document.body.classList.toggle('side-collapsed')});
window.addEventListener('hashchange',()=>{if(state.profile)navigate(location.hash.slice(1))});window.addEventListener('online',connectStatus);window.addEventListener('offline',connectStatus);
window.addEventListener('storage',event=>{if(event.key==='one.auth.v1'&&event.newValue===null&&(state.profile||!$('firstPasswordForm').hidden)){api.clearSession();reset('Sessão encerrada.')}})
let checking=false;
async function revalidate(){if(!state.profile||checking)return;checking=true;try{const fingerprint=()=>[[...state.permissions].sort().join(','),state.units.map(x=>x.id).sort().join(','),state.roles.map(x=>[x.id,x.nome,x.nome_exibicao].join(':')).sort().join(','),state.profile.escopo_registros].join('|');const before=fingerprint();if(!await profile())return;const after=fingerprint();if(state.mobileMode!=='full'&&(!mobileCanCapture()||(!external(state)&&!mobileManager())))selectMobileMode('full');else if(!allowed(state.route))navigate('dashboard');else if(before!==after){state.unit='all';render()}else drawNav()}catch(e){if(navigator.onLine){await api.logout();reset('Sua sessão precisa ser validada novamente.')}}finally{checking=false}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){revalidate();if(state.mobileMode==='capture'&&state.mobileView==='resultados')render()}});setInterval(revalidate,60000);
connectStatus();
(async()=>{if(api.restoreSession()){try{if(await profile())showApp()}catch{await api.logout();reset('Entre novamente para continuar.')}}if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})})();





