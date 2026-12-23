import {CONFIG} from './config.js?v=0.3.0';
import * as api from './auth.js?v=0.3.0';
import {renderCaptacao,renderCaptadorDashboard,external,resetCaptacao} from './captacao.js?v=0.3.0';
import {renderAgenda,resetAgenda,agendaAllowed} from './agendamentos.js?v=0.3.0';
const $=(id)=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node};
const append=(parent,...children)=>{parent.append(...children);return parent};
const button=(text,cls,fn)=>{let b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const headings={dashboard:'Dashboard',captacao:'Captação',agendamentos:'Agendamentos',avaliacoes:'Avaliações',contratos:'Contratos',talentos:'Talentos',clientes:'Clientes',booking:'Booking',casting:'Casting',trabalhos:'Trabalhos',agenda:'Agenda',relatorios:'Relatórios',gestao:'Gestão APP',conta:'Minha conta',notificacoes:'Notificações'};
const groups=[
 {label:'',items:[['dashboard','▦',['dashboard.visualizar']]]},
 {label:'Operação',items:[['captacao','＋',['captacao.visualizar','captacao.cadastrar']],['agendamentos','▣',['agendamentos.visualizar','recepcao.visualizar','contatos.visualizar']],['avaliacoes','◫',['atendimentos.visualizar']],['contratos','▤',['talentos.editar']],['talentos','♙',['talentos.visualizar']]]},
 {label:'Comercial',items:[['clientes','▥',['clientes.visualizar']],['booking','◇',['oportunidades.visualizar','trabalhos.visualizar']],['casting','▧',['talentos.visualizar','escalas.visualizar']],['trabalhos','▣',['trabalhos.visualizar']]]},
 {label:'Controle',items:[['agenda','▦',['agendamentos.visualizar','recepcao.visualizar','trabalhos.visualizar']],['relatorios','∿',['relatorios.visualizar']]]},
 {label:'Administração',items:[['gestao','⚙',['usuarios.visualizar','configuracoes.visualizar']]]}
];
const state={profile:null,roles:[],permissions:new Set(),units:[],route:'dashboard',renderId:0,period:'mes',unit:'all',currentUser:null};
const has=(...p)=>p.some(code=>state.permissions.has(code));
const allowed=(route)=> (route==='agendamentos'||route==='agenda')&&state.profile&&external({roles:state.roles})?false:route==='conta'||(route==='notificacoes'&&has('notificacoes.visualizar'))||groups.some(g=>g.items.some(([r,,p])=>r===route&&has(...p)));
function message(node,msg,ok=false){node.hidden=!msg;node.textContent=msg;node.classList.toggle('ok',ok)}
function closeMenu(){document.body.classList.remove('menu-open');$('scrim').hidden=true;$('menuToggle').setAttribute('aria-expanded','false')}
function navigate(route){if(!state.profile)return;const fallback=groups.flatMap(g=>g.items).find(([r])=>allowed(r))?.[0]||'conta';const next=allowed(route)?route:fallback;state.route=next;const hash='#'+next;if(location.hash!==hash)history.replaceState(null,'',hash);closeMenu();render()}
async function profile(){
 const user=await api.currentUser();const id=user.id;
 const users=await api.rows('usuarios',{select:'id,nome_completo,email,ativo',id:'eq.'+id,ativo:'eq.true'});
 if(users.length!==1)throw Error('Conta sem acesso ativo. Solicite a liberação ao administrador.');
 const [links,unitLinks]=await Promise.all([
  api.rows('usuarios_perfis',{select:'perfil_id',usuario_id:'eq.'+id,ativo:'eq.true'}),
  api.rows('usuarios_unidades',{select:'unidade_id',usuario_id:'eq.'+id,ativo:'eq.true'})
 ]);
 if(!links.length)throw Error('Conta sem perfil autorizado.');
 const ids=links.map(x=>x.perfil_id);
 const roles=await api.rows('perfis',{select:'id,nome',id:'in.('+ids.join(',')+')',ativo:'eq.true'});
 if(!roles.length)throw Error('Conta sem perfil ativo.');
 const bindings=await api.rows('perfis_permissoes',{select:'permissao_id',perfil_id:'in.('+roles.map(x=>x.id).join(',')+')',ativo:'eq.true'});
 const permissionIds=[...new Set(bindings.map(x=>x.permissao_id))];
 const permissions=permissionIds.length?await api.rows('permissoes',{select:'codigo',id:'in.('+permissionIds.join(',')+')',ativo:'eq.true'}):[];
 if(!permissions.length)throw Error('Conta sem permissões.');
 const allUnits=roles.some(x=>x.nome==='administrador');
 const unitIds=unitLinks.map(x=>x.unidade_id);
 const units=allUnits||unitIds.length?await api.rows('unidades',{select:'id,nome',ativo:'eq.true',...(allUnits?{}:{id:'in.('+unitIds.join(',')+')'})}):[];
 Object.assign(state,{profile:users[0],currentUser:user,roles,permissions:new Set(permissions.map(x=>x.codigo)),units});
}
function drawNav(){const nav=$('navigation');nav.replaceChildren();for(const g of groups){const items=g.items.filter(([r])=>allowed(r));if(!items.length)continue;if(g.label)nav.append(el('p','nav-group',g.label));for(const [route,icon] of items){const b=button('','nav-button'+(state.route===route?' active':''),()=>navigate(route));if(state.route===route)b.setAttribute('aria-current','page');append(b,el('span','nav-icon',icon),el('span','',headings[route]));nav.append(b)}}}
function header(title,subtitle){return append(el('header','page-heading'),append(el('div'),el('h1','',title),el('p','muted',subtitle)))}
function panel(title,extra){const p=el('section','panel');const h=append(el('div','panel-title'),el('h2','',title));if(extra)h.append(el('span','',extra));p.append(h);return p}
function empty(text){return el('p','empty',text)}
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
 filters.append(labelSelect('Unidade',[['all','Todas as autorizadas'],...state.units.map(x=>[x.id,x.nome])],state.unit,v=>{state.unit=v;render()}));
 filters.append(button('Atualizar','secondary',()=>render()));root.append(filters);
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
 for(const [name,value] of [['Nome completo',state.profile.nome_completo],['Usuário',state.currentUser.email?.split('@')[0]||'—'],['Perfis',state.roles.map(x=>x.nome).join(', ')],['Unidades',state.units.map(x=>x.nome).join(', ')||'—']])append(dl,el('dt','',name),el('dd','',value));
 detail.append(dl);root.append(detail);
 const p=panel('Alterar senha');const form=el('form','account-form');const fields=[];
 for(const [i,label,autocomplete] of [[0,'Senha atual','current-password'],[1,'Nova senha','new-password'],[2,'Confirmar nova senha','new-password']]){const input=el('input');input.type='password';input.required=true;input.autocomplete=autocomplete;input.id='pw'+i;const l=el('label','',label);l.htmlFor=input.id;if(i>0)input.minLength=12;append(form,l,input);fields.push(input)}
 const messageNode=el('div','message');messageNode.hidden=true;messageNode.role='status';const saveButton=el('button','primary','Atualizar senha');saveButton.type='submit';append(form,messageNode,saveButton);
 form.addEventListener('submit',async e=>{e.preventDefault();if(fields[1].value!==fields[2].value){message(messageNode,'As novas senhas não coincidem.');return}if(fields[1].value.length<12){message(messageNode,'Use pelo menos 12 caracteres.');return}saveButton.disabled=true;try{await api.changePassword(state.currentUser.email.split('@')[0],fields[0].value,fields[1].value);form.reset();message(messageNode,'Senha atualizada.',true)}catch{message(messageNode,'Não foi possível atualizar a senha. Confira a senha atual ou procure o administrador.')}finally{saveButton.disabled=false}});
 p.append(form);root.append(p);
}
async function management(root,id){
 root.append(header('Gestão APP','Usuários e permissões'));
 const p=panel('Usuários cadastrados');root.append(p);
 if(!has('usuarios.visualizar')){p.append(empty('Seu perfil não possui autorização de consulta aos usuários.'));return}
 try{const people=await api.rows('usuarios',{select:'nome_completo,email,ativo',order:'nome_completo.asc',limit:'100'});if(id!==state.renderId)return;
 const wrap=el('div','table-wrap');const table=el('table','user-table');const thead=el('thead');const tr=el('tr');['Nome','Usuário','Status'].forEach(t=>tr.append(el('th','',t)));thead.append(tr);table.append(thead);const tbody=el('tbody');people.forEach(u=>{const row=el('tr');row.append(el('td','',u.nome_completo),el('td','',u.email.split('@')[0]),append(el('td'),el('span','status-pill'+(u.ativo?' active-pill':''),u.ativo?'Ativo':'Inativo')));tbody.append(row)});append(table,tbody);append(wrap,table);p.append(wrap);if(!people.length)p.append(empty('Nenhum usuário cadastrado.'))}
 catch{p.append(empty('Consulta indisponível.'))}
 p.append(el('p','notice','Nesta versão, criação de contas, redefinição de senha e alteração de permissões são administradas pelo Supabase. A interface completa será ativada após a validação da autenticação.'));
}
async function notifications(root,id){root.append(header('Notificações','Avisos direcionados à sua conta'));const p=panel('Últimas notificações');root.append(p);try{const rows=await api.rows('notificacoes',{select:'titulo,mensagem,lida,created_at',usuario_id:'eq.'+state.profile.id,order:'created_at.desc',limit:'30'});if(id!==state.renderId)return;rows.forEach(n=>{const row=append(el('div','list-row'),append(el('div'),el('strong','',n.titulo),el('small','',n.mensagem)),el('span','status-pill',n.lida?'Lida':'Nova'));p.append(row)});if(!rows.length)p.append(empty('Você não tem notificações.'))}catch{p.append(empty('Não foi possível consultar as notificações.'))}}
function future(root,route){root.append(header(headings[route],'Módulo em preparação'));const p=panel(headings[route]);p.append(empty('A estrutura de acesso está pronta. As operações deste módulo serão desenvolvidas na próxima etapa específica.'));p.append(button('Voltar ao início','secondary',()=>navigate('dashboard')));root.append(p)}
function render(){const id=++state.renderId;const root=$('content');root.replaceChildren();$('breadcrumb').textContent=headings[state.route];drawNav();const context={profile:state.profile,roles:state.roles,permissions:state.permissions,units:state.units,active:()=>id===state.renderId&&!!state.profile};if(state.route==='captacao')renderCaptacao(root,context).catch(()=>{if(context.active())root.append(empty('Falha ao carregar a captação.'))});else if(state.route==='agendamentos'||(state.route==='agenda'&&agendaAllowed(context)))renderAgenda(root,context,state.route==='agenda'?'calendario':'fila').catch(()=>{if(context.active())root.append(empty('Não foi possível carregar agendamentos.'))});else if(state.route==='dashboard'&&external(context))renderCaptadorDashboard(root,context,navigate).catch(()=>{if(context.active())root.append(empty('Falha ao carregar os resultados.'))});else if(state.route==='dashboard')dashboard(root,id).catch(()=>{if(id===state.renderId)root.append(empty('Falha na atualização. Tente novamente.'))});else if(state.route==='conta')account(root);else if(state.route==='gestao')management(root,id);else if(state.route==='notificacoes')notifications(root,id);else future(root,state.route)}
function showApp(){ $('loginScreen').hidden=true;$('appScreen').hidden=false;const initials=state.profile.nome_completo.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();$('accountButton').textContent=initials;$('notificationButton').hidden=!has('notificacoes.visualizar');navigate(location.hash.slice(1)||'dashboard')}
function reset(msg=''){resetCaptacao();resetAgenda();state.renderId++;state.profile=null;state.roles=[];state.permissions.clear();state.currentUser=null;state.units=[];state.unit='all';$('content').replaceChildren();$('navigation').replaceChildren();$('appScreen').hidden=true;$('loginScreen').hidden=false;$('password').value='';message($('loginMessage'),msg);closeMenu();history.replaceState(null,'',location.pathname+location.search)}
function connectStatus(){const online=navigator.onLine;$('connection').textContent=online?'● Online':'● Offline';$('connection').classList.toggle('offline',!online);if(!online&&!state.profile)message($('loginMessage'),'Conecte-se à internet para entrar.')}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const submit=$('loginButton');submit.disabled=true;message($('loginMessage'),'');try{await api.login($('username').value,$('password').value,$('remember').checked);await profile();$('password').value='';showApp()}catch(e){await api.logout();reset(e instanceof TypeError?'Não foi possível conectar. Verifique a internet.':(e.message||'Não foi possível entrar.'))}finally{submit.disabled=false}});
$('togglePassword').addEventListener('click',()=>{const pass=$('password');const show=pass.type==='password';pass.type=show?'text':'password';$('togglePassword').textContent=show?'Ocultar':'Mostrar';$('togglePassword').setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha')});
$('forgot').addEventListener('click',()=>message($('loginMessage'),'Solicite a redefinição da senha ao administrador da agência.'));
$('logout').addEventListener('click',async()=>{reset();await api.logout()});
$('sideAccount').addEventListener('click',()=>navigate('conta'));$('accountButton').addEventListener('click',()=>navigate('conta'));$('notificationButton').addEventListener('click',()=>navigate('notificacoes'));$('scrim').addEventListener('click',closeMenu);
$('menuToggle').addEventListener('click',()=>{if(matchMedia('(max-width:900px)').matches){const open=document.body.classList.toggle('menu-open');$('scrim').hidden=!open;$('menuToggle').setAttribute('aria-expanded',String(open))}else document.body.classList.toggle('side-collapsed')});
window.addEventListener('hashchange',()=>{if(state.profile)navigate(location.hash.slice(1))});window.addEventListener('online',connectStatus);window.addEventListener('offline',connectStatus);
window.addEventListener('storage',event=>{if(event.key==='one.auth.v1'&&event.newValue===null&&state.profile){api.clearSession();reset('Sessão encerrada.')}})
let checking=false;
async function revalidate(){if(!state.profile||checking)return;checking=true;try{const before=[...state.permissions].sort().join(',')+'|'+state.units.map(x=>x.id).sort().join(',');await profile();const after=[...state.permissions].sort().join(',')+'|'+state.units.map(x=>x.id).sort().join(',');if(!allowed(state.route))navigate('dashboard');else if(before!==after){state.unit='all';render()}else drawNav()}catch(e){if(navigator.onLine){await api.logout();reset('Sua sessão precisa ser validada novamente.')}}finally{checking=false}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')revalidate()});setInterval(revalidate,60000);
connectStatus();
(async()=>{if(api.restoreSession()){try{await profile();showApp()}catch{await api.logout();reset('Entre novamente para continuar.')}}if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})})();


