import * as api from './auth.js?v=0.4.1';

const TZ='America/Sao_Paulo';
const STATUS={
 nova_captacao:'Nova captação',aguardando_contato:'Aguardando contato',em_contato:'Em contato',
 sem_retorno:'Sem retorno',agendado:'Agendado',compareceu:'Compareceu',nao_compareceu:'Não compareceu',
 reagendado:'Reagendado',contratado:'Contratado',convertido_em_talento:'Convertido em talento',
 sem_interesse:'Sem interesse',contato_invalido:'Contato inválido',encerrado:'Encerrado'
};
const INTERESSES=[['indefinido','Ainda não definido'],['modelo','Modelo'],['book_fotografico','Book fotográfico'],['trabalhos_eventos','Trabalhos e eventos'],['outro','Outro']];
const TIPOS=[['supermercado','Supermercado'],['shopping','Shopping'],['evento','Evento'],['comercio','Comércio'],['via_publica','Via pública'],['outro','Outros']];
const UFS='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const INTERNAL=new Set(['administrador','gestor','agendador','recepcionista','avaliador','supervisor']);
const can=(c,...codes)=>codes.some(x=>c.permissions.has(x));
export const internal=c=>c.roles.some(r=>INTERNAL.has(r.nome));
export const external=c=>c.roles.some(r=>r.nome==='captador')&&!internal(c);
const admin=c=>c.roles.some(r=>r.nome==='administrador');
const e=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
const add=(n,...children)=>{n.append(...children);return n};
const btn=(text,cls,fn)=>{const b=e('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const panel=(title)=>add(e('section','panel cap-panel'),e('h2','cap-panel-title',title));
const msg=(text,ok=false)=>{const n=e('div','message'+(ok?' ok':''),text);n.setAttribute('role','status');return n};
function statusAt(node,text,ok=false){node.className='message'+(ok?' ok':'');node.textContent=text;node.hidden=!text}
const formatDate=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:TZ,dateStyle:'short',timeStyle:'short'}):'—';
export function today(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function age(date,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today(now))return null;
 const [y,m,d]=date.split('-').map(Number), test=new Date(Date.UTC(y,m-1,d));
 if(test.toISOString().slice(0,10)!==date||y<1900)return null;
 const [Y,M,D]=today(now).split('-').map(Number);
 return Y-y-(M<m||(M===m&&D<d)?1:0);
}
export function periodRange(period,now=new Date()){
 const end=today(now);const [y,m,d]=end.split('-').map(Number);let start=new Date(Date.UTC(y,m-1,d));
 if(period==='semana')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 if(period==='mes')start=new Date(Date.UTC(y,m-1,1));
 if(period==='anterior')return {p_inicio:new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,10),p_fim:new Date(Date.UTC(y,m-1,0)).toISOString().slice(0,10)};
 return {p_inicio:start.toISOString().slice(0,10),p_fim:end};
}
export function normalizePhone(v){const raw=String(v||'').trim();let n=raw.replace(/\D/g,'');if(!raw.startsWith('(')&&[12,13].includes(n.length)&&n.startsWith('55'))n=n.slice(2);return n;}
export function validPhone(v){return /^[1-9]\d{9,10}$/.test(normalizePhone(v));}
export function formatPhone(v){
 const n=normalizePhone(v);if(!n)return '';
 if(n.length<=2)return '('+n;
 const rest=n.slice(2), split=n.length>10?5:4;
 return '('+n.slice(0,2)+') '+rest.slice(0,split)+(rest.length>split?'-'+rest.slice(split):'');
}
function setupPhone(input){
 input.inputMode='numeric';input.autocomplete='tel-national';
 input.pattern=String.raw`\([1-9][0-9]\) [0-9]{4,5}-[0-9]{4}`;
 input.title='Informe o DDD e 8 ou 9 dígitos.';
 input.value=formatPhone(input.value);
 const applyMask=()=>{
  const raw=input.value, caret=input.selectionStart;
  const end=caret===null||caret===undefined||caret===raw.length;
  const originalDigits=raw.replace(/\D/g,'').length;
  const removedPrefix=originalDigits-normalizePhone(raw).length;
  let count=Math.max(0,raw.slice(0,caret??raw.length).replace(/\D/g,'').length-removedPrefix);
  const formatted=formatPhone(raw);input.value=formatted;
  if(typeof input.setSelectionRange==='function'){
   let pos=0;if(end)pos=formatted.length;else while(pos<formatted.length&&count>0){if(/\d/.test(formatted[pos]))count--;pos++}
   input.setSelectionRange(pos,pos);
  }
 };
 for(const event of ['input','change','blur'])input.addEventListener(event,applyMask);
}
export function whatsappUrl(v){let n=normalizePhone(v);if(n.length===10||n.length===11)n='55'+n;return /^\d{10,15}$/.test(n)?'https://wa.me/'+n:null;}
function phoneLink(v){const url=whatsappUrl(v);if(!url)return e('span','muted','Contato indisponível');const label=validPhone(v)?formatPhone(v):String(v);const a=e('a','cap-whatsapp',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Abrir WhatsApp: '+label);return a}
function field(label,{type='text',required=false,value='',max,options,placeholder='',name,wide=false,min,readOnly=false}={}){
 const wrap=e('div','cap-field'+(wide?' cap-wide':''));const n=e(options?'select':type==='textarea'?'textarea':'input');if(!options&&type!=='textarea')n.type=type;
 if(name)n.name=name;n.required=required;n.value=value;n.readOnly=readOnly;n.placeholder=placeholder;if(max)n.maxLength=max;if(min)n.min=min;
 if(options){for(const [v,t] of options){const option=e('option','',t);option.value=v;n.append(option)}n.value=value}
 const lab=e('label','',label+(required?' *':''));lab.append(n);if(type==='textarea')n.rows=3;if(type==='tel')setupPhone(n);
 return {wrap:add(wrap,lab),input:n};
}
const val=x=>x.input.value.trim();
const optionsFrom=locations=>locations.map(l=>[l.id,localName(l)]);
function localName(l){return [l.nome_local,l.identificacao_unidade,l.cidade].filter(Boolean).join(' — ')+(l.ativo===false?' (inativo)':'')}
async function locations(all=false){return api.rows('locais_captacao',{select:'id,unidade_id,nome_local,identificacao_unidade,tipo_local,endereco,cidade,estado,observacoes,ativo',...(all?{}:{ativo:'eq.true'}),order:'nome_local.asc,identificacao_unidade.asc',limit:'1000'})}
let remember={user:null,id:''},subview='',owner=null;
const LOCAL_KEY='one.captacao.local.v1';
function rememberLocal(user,id){remember={user,id};try{sessionStorage.setItem(LOCAL_KEY,JSON.stringify(remember))}catch{}}
function setOwner(user){if(owner===user)return;owner=user;subview='';remember={user,id:''};try{const saved=JSON.parse(sessionStorage.getItem(LOCAL_KEY)||'null');if(saved?.user===user&&typeof saved.id==='string')remember=saved;else sessionStorage.removeItem(LOCAL_KEY)}catch{}}
export function resetCaptacao(){remember={user:null,id:''};subview='';owner=null;try{sessionStorage.removeItem(LOCAL_KEY)}catch{}}
function current(c,node){return c.active()&&node.isConnected}
const labelStatus=s=>STATUS[s]||s||'—';
const typeName=t=>t==='reabordagem'?'Reabordagem':'Primeira captação';
function summaryCards(s){
 const grid=e('div','cap-metrics');
 for(const [label,n] of [['Primeiras captações',s.primeiras],['Reabordagens',s.reabordagens],['Agendados',s.agendados],['Compareceram',s.compareceram],['Contratados',s.contratados],['Conversão',Number(s.conversao_contratos||0).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%']])
 grid.append(add(e('div','cap-metric'),e('span','muted',label),e('strong','',n??'—')));
 return grid;
}
function title(root,text,description){root.append(add(e('header','page-heading'),add(e('div'),e('h1','',text),e('p','muted',description))))}
function showError(node,text='Não foi possível concluir a operação. Verifique a internet e suas permissões.'){statusAt(node,text)}
const captureTabs=c=>[...(can(c,'captacao.cadastrar')?[['nova','+ Nova captação']]:[]),...(can(c,'captacao.visualizar')?[['minhas','Minhas captações'],...(internal(c)?[['equipe','Carteira da equipe']]:[]),['correcoes','Solicitações']]:[]),...(admin(c)?[['locais','Locais']]:[])];
function tabs(root,c,view,go){
 const bar=e('div','cap-tabs');bar.setAttribute('aria-label','Navegação da captação');
 const defs=captureTabs(c);
 for(const [key,label] of defs){const b=btn(label,'cap-tab'+(key===view?' active':''),()=>go(key));if(key===view)b.setAttribute('aria-current','page');bar.append(b)}root.append(bar);return defs.map(x=>x[0]);
}
export async function renderCaptacao(root,c,initial){
 setOwner(c.profile.id)
 const valid=captureTabs(c).map(x=>x[0]);
 let view=initial||subview||(can(c,'captacao.cadastrar')?'nova':'minhas');if(!valid.includes(view))view=valid[0];subview=view;
 function go(v){if(!c.active())return;renderCaptacao(root,c,v).catch(()=>{if(c.active())root.append(msg('Não foi possível carregar a captação.'))})}
 root.replaceChildren();title(root,'Captação','Registre novos talentos e acompanhe a evolução das abordagens.');
 tabs(root,c,view,go);const body=e('div','cap-body');root.append(body);
 try{
 if(view==='nova')await newCapture(body,c,go);
 if(view==='minhas')await myCaptures(body,c);
 if(view==='locais')await manageLocations(body,c);
 if(view==='equipe')await teamCaptures(body,c);
 if(view==='correcoes')await corrections(body,c);
 }catch{if(current(c,body))body.replaceChildren(msg('Não foi possível carregar esta tela. Confira a conexão e tente novamente.'),btn('Tentar novamente','secondary',()=>go(view)))}
}
async function newCapture(root,c,go){
 const p=panel('Novo talento');root.append(p);const loading=e('p','empty','Carregando locais de captação…');p.append(loading);
 const locs=await locations();if(!current(c,root))return;loading.remove();
 if(!locs.length){p.append(msg('Nenhum local ativo disponível. Solicite o cadastro de um local à administração.'));if(admin(c))p.append(btn('Cadastrar local','primary',()=>go('locais')));return}
 const form=e('form','cap-form');const grid=e('div','cap-fields');let remembered=remember.user===c.profile.id&&locs.some(l=>l.id===remember.id)?remember.id:'';
 const local=field('Local da captação',{name:'local',required:true,options:[['','Selecione o local'],...optionsFrom(locs)],value:remembered,wide:true});
 const nome=field('Nome completo',{name:'nome',required:true,max:200,wide:true,placeholder:'Nome da pessoa abordada'});
 const nascimento=field('Data de nascimento',{name:'nascimento',type:'date',required:true,min:'1900-01-01'});nascimento.input.max=today();
 const idade=field('Idade',{name:'idade',readOnly:true,value:'—'});
 const tel=field('Telefone / WhatsApp',{name:'telefone',type:'tel',required:true,placeholder:'(15) 99999-9999',wide:true});
 const responsavel=e('fieldset','cap-guardian cap-wide');responsavel.hidden=true;const legend=e('legend','','Responsável legal');responsavel.append(legend);
 const rg=e('div','cap-fields');const respNome=field('Nome completo do responsável',{name:'responsavel',max:200,wide:true});
 const respVinculo=field('Vínculo',{name:'parentesco',value:'',options:[['','Selecione'],['mae','Mãe'],['pai','Pai'],['outro_responsavel_legal','Outro responsável legal']]});
 const respTel=field('WhatsApp do responsável',{name:'telefone_responsavel',type:'tel',placeholder:'(15) 99999-9999'});
 const respNote=e('p','cap-help cap-wide','O contato e o agendamento do menor devem ser direcionados ao responsável legal.');
 rg.append(respNote,respNome.wrap,respVinculo.wrap,respTel.wrap);responsavel.append(rg);
 const interesse=field('Interesse inicial',{name:'interesse',options:INTERESSES,value:'indefinido',wide:true});
 const obs=field('Observações',{name:'observacoes',type:'textarea',max:2000,wide:true,placeholder:'Somente informações necessárias para a captação'});
 grid.append(local.wrap,nome.wrap,nascimento.wrap,idade.wrap,tel.wrap,responsavel,interesse.wrap,obs.wrap);
 const message=e('div','message');message.hidden=true;message.setAttribute('role','status');const alert=e('div','cap-alert');alert.hidden=true;alert.setAttribute('role','alert');
 const submit=e('button','primary cap-submit','Salvar captação');submit.type='submit';
 const footer=add(e('div','cap-form-footer'),e('small','muted','Captadora: '+c.profile.nome_completo+' · Data e horário automáticos'),submit);
 form.append(grid,e('p','cap-help','Informe à pessoa que os dados serão usados para contato e agendamento pela ONE. Se não desejar ser contatada, não faça o cadastro.'),message,alert,footer);p.append(form);
 function syncAge(){const a=age(val(nascimento));idade.input.value=a===null?'—':String(a)+' anos';const menor=a!==null&&a<18;responsavel.hidden=!menor;for(const f of [respNome,respVinculo,respTel]){f.input.required=menor;f.input.disabled=!menor;if(!menor)f.input.value=''}tel.input.required=!menor;tel.wrap.querySelector('label').firstChild.nodeValue=menor?'WhatsApp do talento (opcional)':'Telefone / WhatsApp *';}
 nascimento.input.addEventListener('input',syncAge);syncAge();
 local.input.addEventListener('change',()=>rememberLocal(c.profile.id,local.input.value));
 let busy=false;function clearAlert(){alert.hidden=true;alert.replaceChildren()}
 form.addEventListener('input',()=>{if(!busy){clearAlert();message.hidden=true}});
 function collect(){
  const a=age(val(nascimento));if(a===null)throw Error('Informe uma data de nascimento válida.');
  const menor=a<18;const phone=normalizePhone(val(tel));const legal=normalizePhone(val(respTel));
  if((!menor||phone)&&!validPhone(val(tel)))throw Error('Informe um telefone com DDD e 8 ou 9 dígitos.');
  if(menor&&!validPhone(val(respTel)))throw Error('Informe um telefone do responsável com DDD e 8 ou 9 dígitos.');
  return {local_captacao_id:val(local),nome_completo:val(nome),data_nascimento:val(nascimento),telefone_talento:phone||null,nome_responsavel:menor?val(respNome):null,parentesco:menor?val(respVinculo):null,telefone_responsavel:menor?legal:null,interesse_inicial:val(interesse),observacoes:val(obs)};
 }
 function prompt(text,label,action){alert.replaceChildren(e('strong','','Atenção'),e('p','',text),add(e('div','actions'),btn(label,'primary',action),btn('Revisar dados','secondary',clearAlert)));alert.hidden=false;alert.scrollIntoView({block:'nearest',behavior:'smooth'})}
 async function save(data,action='nova'){
  if(busy||!current(c,root))return;
  busy=true;const controls=[...form.querySelectorAll('input,select,textarea,button')].map(n=>[n,n.disabled]);for(const [n] of controls)n.disabled=true;clearAlert();statusAt(message,'Verificando cadastro…');
  let reply;try{reply=await api.rpc('registrar_captacao',{p_dados:{...data,acao:action}})}
  catch{if(current(c,root))showError(message,'Não foi possível confirmar a gravação. Consulte Minhas captações antes de tentar novamente.');return}
  finally{busy=false;for(const [n,wasDisabled] of controls)n.disabled=wasDisabled}
  if(!current(c,root))return;message.hidden=true;
  switch(reply?.resultado){
   case 'cadastrado':case 'reabordagem_registrada':
    rememberLocal(c.profile.id,data.local_captacao_id);form.reset();local.input.value=remember.id;syncAge();statusAt(message,reply.resultado==='cadastrado'?'Captação salva com sucesso.':'Reabordagem registrada. O histórico anterior foi preservado.',true);message.scrollIntoView({block:'nearest'});break;
   case 'duplicidade_exata':
    if(reply.reabordagem_disponivel)prompt('Esta pessoa já está cadastrada. Não será criado outro cadastro. Você pode registrar uma nova abordagem.', 'Registrar reabordagem',()=>save(data,'reabordar'));
    else statusAt(message,'Pessoa já cadastrada. Solicite a conferência da equipe interna.');break;
   case 'possivel_duplicidade':prompt('Há um cadastro com dados semelhantes. Confira nome, nascimento e telefone. Confirme somente se for uma pessoa diferente.','Confirmar pessoa diferente',()=>save({...data,confirmar_duplicidade:true},action));break;
   case 'telefone_repetido':prompt('Este telefone já aparece em outro cadastro. Pode ser um contato familiar compartilhado. Confirme se está correto.','Confirmar telefone compartilhado',()=>save({...data,confirmar_telefone_repetido:true},action));break;
   case 'encaminhar_equipe':statusAt(message,'Cadastro existente precisa de conferência da equipe interna. Nenhuma alteração foi realizada.');break;
   default:statusAt(message,'O cadastro não foi confirmado. Consulte Minhas captações antes de repetir.');
  }
 }
 form.addEventListener('submit',event=>{event.preventDefault();if(busy||!form.reportValidity())return;try{save(collect())}catch(err){showError(message,err.message)}});
}
function captureFilters(locs,{team=false}={}){
 const f=e('form','cap-filters');const start=field('Período',{options:[['hoje','Hoje'],['semana','Esta semana'],['mes','Este mês'],['anterior','Mês anterior'],['personalizado','Personalizado']],value:'mes'});
 const from=field('De',{type:'date',value:periodRange('mes').p_inicio});const to=field('Até',{type:'date',value:today()});
 const search=field('Buscar nome',{max:200,placeholder:'Nome do talento'});const local=field('Local',{options:[['','Todos os locais'],...optionsFrom(locs)],value:''});
 const status=field('Status',{options:[['','Todos os status'],...Object.entries(STATUS)],value:''});
 const tipo=field('Tipo',{options:[['','Todas'],['primeira','Primeira captação'],['reabordagem','Reabordagem']],value:''});
 const submit=e('button','primary','Buscar');submit.type='submit';from.wrap.hidden=to.wrap.hidden=true;
 start.input.addEventListener('change',()=>{const custom=start.input.value==='personalizado';from.wrap.hidden=to.wrap.hidden=!custom;if(!custom){const r=periodRange(start.input.value);from.input.value=r.p_inicio;to.input.value=r.p_fim}});
 f.append(start.wrap,from.wrap,to.wrap,search.wrap,local.wrap,status.wrap,tipo.wrap,submit);
 return {form:f,values:()=>{const range=start.input.value==='personalizado'?{p_inicio:val(from),p_fim:val(to)}:periodRange(start.input.value);if(!range.p_inicio||!range.p_fim||range.p_inicio>range.p_fim)throw Error('Selecione um período válido.');return {...range,p_local:val(local)||null,p_status:val(status)||null,p_busca:val(search)||null,p_tipo:val(tipo)||null}}};
}
function captureCard(row){
 const card=e('article','cap-record');const name=add(e('div'),e('h3','',row.nome_completo),e('p','muted',row.idade===null||row.idade===undefined?'Idade não informada':row.idade+' anos'));
 const pill=e('span','status-pill '+(['compareceu','contratado','convertido_em_talento'].includes(row.status)?'active-pill':''),labelStatus(row.status));
 card.append(add(e('div','cap-record-head'),name,pill),add(e('div','cap-record-info'),e('span','',typeName(row.tipo)),e('span','',row.local_nome||'Local não informado'),e('span','',formatDate(row.data_captacao))));
 const contact=add(e('div','cap-contact'),e('span','muted',row.contato_responsavel?'WhatsApp do responsável':'WhatsApp'),phoneLink(row.telefone));card.append(contact);
 if(row.data_agendamento)card.append(e('p','cap-scheduled','Agendamento: '+formatDate(row.data_agendamento)));
 return card;
}
function paginator(root,page,hasMore,change){const nav=e('div','cap-pagination');const prev=btn('Anterior','secondary',()=>change(page-1));prev.disabled=page===0;const next=btn('Próxima','secondary',()=>change(page+1));next.disabled=!hasMore;nav.append(prev,e('span','muted','Página '+(page+1)),next);root.append(nav)}

// The message follows the team's existing format; no contact is selected or sent automatically.
export function formatCaptureList(rows){
 const clean=v=>String(v??'').trim();
 return rows.map(row=>{
  const note=clean(row.observacoes);
  const obs=row.tipo==='reabordagem'?[ 'Reabordagem',note ].filter(Boolean).join(' — '):note;
  return [
   ['Nome',clean(row.nome_completo)],
   ['Idade',clean(row.idade)],
   ['Telefone',validPhone(row.telefone)?formatPhone(row.telefone):clean(row.telefone)],
   ['Responsável',clean(row.responsavel)],
   ['Local',clean(row.local_nome)],
   ['Obs',obs]
  ].map(([label,value])=>'*'+label+':*'+(value?' '+value:'')).join('\n');
 }).join('\n\n');
}
export function whatsappListUrl(text){
 if(!text)return null;
 const url='https://wa.me/?text='+encodeURIComponent(text);
 // Avoid truncating messages or relying on very long URLs across browsers and apps.
 return url.length<=6000?url:null;
}
function whatsappExport(root,c){
 const outer=e('div','cap-export');
 const area=e('section','cap-export-preview');area.hidden=true;
 let seq=0;
 const toggle=btn('Enviar lista pelo WhatsApp','cap-wa-button',()=>{
  if(!area.hidden){++seq;area.hidden=true;area.replaceChildren();toggle.setAttribute('aria-expanded','false');return;}
  area.hidden=false;toggle.setAttribute('aria-expanded','true');
  const date=field('Data da lista',{type:'date',name:'data_lista_whatsapp',required:true,value:today(),wide:false});
  date.input.max=today();
  const result=e('div','cap-export-result');result.setAttribute('aria-live','polite');
  const refresh=btn('Gerar lista','secondary',load);
  const dateRow=add(e('div','cap-export-date'),date.wrap,refresh);
  area.replaceChildren(e('h3','','Lista diária de captação'),dateRow,result);
  async function load(){
   const request=++seq;const day=val(date);result.replaceChildren();
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>today()){result.append(msg('Selecione uma data válida.'));return;}
   refresh.disabled=true;result.append(e('p','cap-help','Montando lista…'));
   try{
    const data=await api.rpc('lista_whatsapp_captacoes',{p_dia:day});
    if(!current(c,root)||request!==seq||area.hidden)return;
    if(!Array.isArray(data?.registros))throw Error('Lista inválida');
    const rows=data.registros;const omitted=Number(data.omitidos)||0;
    result.replaceChildren();
    if(omitted)result.append(e('p','cap-help',omitted+' registro(s) indisponível(is) para compartilhamento.'));
    if(!rows.length){result.append(e('p','empty','Nenhuma captação disponível nesta data.'));return;}
    const message=formatCaptureList(rows);
    result.append(e('strong','',rows.length+' registro(s) na lista'),e('p','cap-help','Confira os dados e selecione somente o grupo interno autorizado no WhatsApp.'));
    const preview=field('Mensagem pronta',{type:'textarea',name:'lista_whatsapp',readOnly:true,value:message,wide:true});
    preview.input.rows=10;preview.input.spellcheck=false;result.append(preview.wrap);
    const feedback=e('div','message');feedback.hidden=true;feedback.setAttribute('role','status');
    const copy=btn('Copiar lista','secondary',async()=>{
     try{if(!navigator.clipboard?.writeText)throw Error('Sem clipboard');await navigator.clipboard.writeText(message);statusAt(feedback,'Lista copiada. Cole no grupo do WhatsApp.',true)}
     catch{preview.input.focus();preview.input.select?.();statusAt(feedback,'Selecione e copie o texto com Ctrl+C (ou mantenha pressionado no celular).');}
    });
    const actions=e('div','cap-export-actions');const url=whatsappListUrl(message);
    if(url){const link=e('a','cap-wa-button','Abrir WhatsApp');link.href=url;link.target='_blank';link.rel='noopener noreferrer';actions.append(link,copy);}
    else{
     if(typeof navigator.share==='function')actions.append(btn('Compartilhar lista','cap-wa-button',async()=>{try{await navigator.share({text:message})}catch(err){if(err?.name!=='AbortError')statusAt(feedback,'Não foi possível compartilhar. Copie a lista e cole no grupo.')}}));
     actions.append(copy);const link=e('a','secondary cap-wa-link','Abrir WhatsApp Web');link.href='https://web.whatsapp.com/';link.target='_blank';link.rel='noopener noreferrer';actions.append(link);
     result.append(e('p','cap-help','Lista extensa: compartilhe pelo celular ou copie o texto completo e cole no grupo.'));
    }
    result.append(actions,feedback);
   }catch{if(current(c,root)&&request===seq&&!area.hidden)result.replaceChildren(msg('Não foi possível preparar a lista. Tente gerar novamente.'))}
   finally{if(request===seq)refresh.disabled=false;}
  }
  date.input.addEventListener('change',load);
  return load();
 });
 toggle.setAttribute('aria-expanded','false');
 outer.append(toggle,area);return outer;
}

async function myCaptures(root,c){
 const p=panel('Minhas captações');root.append(p);const locs=await locations(true);if(!current(c,root))return;
 const filter=captureFilters(locs);const summary=e('div');const list=e('div','cap-records');p.append(whatsappExport(root,c),filter.form,summary,list);
 let seq=0,page=0;let filters;
 async function load(n=0){
  const request=++seq;try{filters=filter.values()}catch(err){list.replaceChildren(msg(err.message));return}page=n;
  list.replaceChildren(e('p','empty','Consultando…'));summary.replaceChildren();
  try{
   const [s,rows]=await Promise.all([api.rpc('resumo_minhas_captacoes',{p_inicio:filters.p_inicio,p_fim:filters.p_fim,p_local:filters.p_local}),api.rpc('minhas_captacoes',{...filters,p_limite:51,p_offset:n*50})]);
   if(!current(c,root)||request!==seq)return;
   summary.replaceChildren(summaryCards(s),e('p','cap-help','Indicadores do período e local selecionados, considerando a evolução posterior das primeiras captações.'));
   list.replaceChildren();for(const row of rows.slice(0,50)){
    const card=captureCard(row);card.append(btn('Solicitar correção','secondary',()=>requestCorrection(card,c,row.captacao_id)));list.append(card);
   }
   if(!rows.length)list.append(e('p','empty','Nenhuma captação encontrada.'));
   paginator(list,page,rows.length>50,load);
  }catch{if(current(c,root)&&request===seq)list.replaceChildren(msg('Não foi possível consultar suas captações.'),btn('Tentar novamente','secondary',()=>load(n)))}
 }
 filter.form.addEventListener('submit',ev=>{ev.preventDefault();load(0)});await load();
}
function requestCorrection(card,c,id){
 if(card.querySelector('form'))return;const form=e('form','cap-inline-form');const reason=field('Qual dado precisa de correção?',{type:'textarea',required:true,max:2000,wide:true});reason.input.minLength=3;
 const message=e('div','message');message.hidden=true;const b=e('button','primary','Enviar solicitação');b.type='submit';
 form.append(reason.wrap,message,add(e('div','actions'),b,btn('Cancelar','secondary',()=>form.remove())));card.append(form);reason.input.focus();
 form.addEventListener('submit',async ev=>{ev.preventDefault();if(b.disabled)return;b.disabled=true;try{const result=await api.insertRow('captacoes_solicitacoes_correcao',{captacao_id:id,solicitado_por_id:c.profile.id,descricao:val(reason)});if(!result?.length)throw Error('Sem confirmação');if(current(c,card))form.replaceChildren(msg('Solicitação enviada à equipe interna.',true))}catch{if(current(c,card))showError(message)}finally{b.disabled=false}});
}

async function manageLocations(root,c){
 if(!admin(c))return;
 const p=panel('Locais de captação');root.append(p);
 const editor=e('div');const records=e('div','cap-records');p.append(editor,records);
 let busy=false,editing=null;
 function edit(row=null){
  editing=row;editor.replaceChildren();
  const form=e('form','cap-form cap-location-form');const grid=e('div','cap-fields');
  const unit=field('Unidade da agência',{options:[['','Selecione'],...c.units.map(u=>[u.id,u.nome])],required:true,value:row?.unidade_id||(c.units.length===1?c.units[0].id:'')});unit.input.disabled=!!row;
  const name=field('Nome do estabelecimento',{required:true,max:200,value:row?.nome_local||'',placeholder:'Ex.: Tauste'});
  const branch=field('Identificação da unidade',{max:200,value:row?.identificacao_unidade||'',placeholder:'Ex.: Campolim'});
  const type=field('Tipo',{options:[['','Selecione'],...TIPOS],required:true,value:row?.tipo_local||''});
  const city=field('Cidade',{required:true,value:row?.cidade||'Sorocaba',max:100});
  const uf=field('Estado',{options:UFS.map(x=>[x,x]),required:true,value:row?.estado||'SP'});
  const address=field('Endereço',{value:row?.endereco||'',max:300,wide:true});
  const obs=field('Observações',{type:'textarea',value:row?.observacoes||'',max:2000,wide:true});
  const active=e('input');active.type='checkbox';active.checked=row?.ativo??true;
  grid.append(unit.wrap,name.wrap,branch.wrap,type.wrap,city.wrap,uf.wrap,address.wrap,obs.wrap);
  const message=e('div','message');message.hidden=true;const submit=e('button','primary',row?'Atualizar local':'Salvar local');submit.type='submit';
  form.append(e('h3','',row?'Editar local':'Cadastrar local'),grid,add(e('label','cap-check'),active,e('span','','Local ativo para captação')),message,add(e('div','actions'),submit,btn('Cancelar','secondary',()=>{editing=null;showAdd()})));
  editor.append(form);
  form.addEventListener('submit',async ev=>{
   ev.preventDefault();if(busy)return;busy=true;submit.disabled=true;
   const body={nome_local:val(name),identificacao_unidade:val(branch)||null,tipo_local:val(type),cidade:val(city),estado:val(uf),endereco:val(address)||null,observacoes:val(obs)||null,ativo:active.checked};
   try{
    const result=row?await api.updateRows('locais_captacao',{id:'eq.'+row.id},body):await api.insertRow('locais_captacao',{...body,unidade_id:val(unit)});
    if(!result?.length)throw Error('Sem confirmação');
    if(current(c,root)){editing=null;showAdd();editor.append(msg('Local salvo com sucesso.',true));await load()}
   }catch{if(current(c,root))showError(message,'Não foi possível salvar o local. Confira os campos e as permissões.')}
   finally{busy=false;submit.disabled=false}
  });
 }
 function showAdd(){editor.replaceChildren(btn('+ Cadastrar local','primary',()=>edit()))}
 async function load(){
  records.replaceChildren(e('p','empty','Consultando locais…'));
  try{
   const rows=await locations(true);if(!current(c,root))return;records.replaceChildren();
   for(const l of rows){const card=e('article','cap-record');card.append(add(e('div','cap-record-head'),add(e('div'),e('h3','',localName(l)),e('p','muted',TIPOS.find(t=>t[0]===l.tipo_local)?.[1]||l.tipo_local)),e('span','status-pill'+(l.ativo?' active-pill':''),l.ativo?'Ativo':'Inativo')),e('p','cap-help',[l.endereco,l.estado].filter(Boolean).join(' · ')),btn('Editar local','secondary',()=>{if(!busy){edit(l);editor.scrollIntoView({block:'start'})}}));records.append(card)}
   if(!rows.length)records.append(e('p','empty','Nenhum local cadastrado. Cadastre o primeiro para liberar a captação.'));
  }catch{if(current(c,root))records.replaceChildren(msg('Não foi possível consultar os locais.'),btn('Atualizar','secondary',load))}
 }
 showAdd();await load();
}
export function contactAvailable(person){
 const entries=person?.consentimentos||[];
 const latest={};for(const item of entries){
  const key=item.tipo_consentimento,v=Date.parse(item.data_revogacao||item.data_consentimento||'1970-01-01'),old=latest[key];
  if(!old||v>old.v||(v===old.v&&item.id>old.id))latest[key]={v,id:item.id,status:item.status};
 }
 return person?.ativo===true&&['tratamento_dados','comunicacoes'].every(k=>!latest[k]||latest[k].status==='concedido');
}
async function teamCaptures(root,c){
 if(!internal(c))return;const p=panel('Carteira da equipe');root.append(p);
 const [locs,equipe]=await Promise.all([locations(true),api.rpc('consultar_equipe').catch(()=>[])]);
 if(!current(c,root))return;
 const map=new Map(equipe.map(u=>[u.id,u.nome_completo]));const filter=captureFilters(locs,{team:true});const list=e('div','cap-records');const feedback=e('div','message');feedback.hidden=true;feedback.setAttribute('role','status');p.append(filter.form,feedback,list);
 let seq=0;
 async function load(page=0){
  let f;try{f=filter.values()}catch(err){list.replaceChildren(msg(err.message));return}
  const request=++seq;list.replaceChildren(e('p','empty','Consultando carteira…'));
  const before=new Date(f.p_fim+'T00:00:00Z');before.setUTCDate(before.getUTCDate()+1);
  const params={
   select:'id,pessoa_id,captador_id,captacao_original_id,data_captacao,status,interesse_inicial,observacoes,pessoa:pessoas!captacoes_pessoa_id_fkey!inner(id,nome_completo,data_nascimento,telefone,ativo,consentimentos!consentimentos_pessoa_id_fkey(id,tipo_consentimento,status,data_consentimento,data_revogacao)),local:locais_captacao!captacoes_local_captacao_id_unidade_id_fkey(nome_local,identificacao_unidade,cidade)',
   and:'(data_captacao.gte.'+f.p_inicio+'T00:00:00-03:00,data_captacao.lt.'+before.toISOString().slice(0,10)+'T00:00:00-03:00)',
   order:'data_captacao.desc,id.desc',limit:'51',offset:String(page*50),
   ...(f.p_local?{local_captacao_id:'eq.'+f.p_local}:{}),
   ...(f.p_status?{status:'eq.'+f.p_status}:{}),
   ...(f.p_tipo?{captacao_original_id:f.p_tipo==='primeira'?'is.null':'not.is.null'}:{})
  };
  if(f.p_busca){const q=f.p_busca.replace(/[%*(),\"\\]/g,' ').trim();if(q)params['pessoa.nome_completo']='ilike.*'+q+'*'}
  try{
   const rows=await api.rows('captacoes',params);
   const originals=[...new Set(rows.slice(0,50).map(row=>row.captacao_original_id).filter(Boolean))];
   const originalStatuses=originals.length?new Map((await api.rows('captacoes',{select:'id,status',id:'in.('+originals.join(',')+')'})).map(r=>[r.id,r.status])):new Map();
   if(!current(c,root)||seq!==request)return;list.replaceChildren();
   for(const row of rows.slice(0,50)){
    const person=row.pessoa; if(!person)continue;
    const a=age(person.data_nascimento),available=contactAvailable(person);const card=captureCard({nome_completo:person.nome_completo,idade:a,status:row.status,telefone:available?person.telefone:null,contato_responsavel:a!==null&&a<18,tipo:row.captacao_original_id?'reabordagem':'primeira',local_nome:row.local?localName(row.local):'',data_captacao:row.data_captacao});
    card.append(e('p','cap-help','Captadora: '+(map.get(row.captador_id)||'Colaborador vinculado')+' · Interesse: '+(INTERESSES.find(t=>t[0]===row.interesse_inicial)?.[1]||'Não informado')));
    if(row.observacoes)card.append(e('p','cap-note',row.observacoes));
    if(row.captacao_original_id&&originalStatuses.has(row.captacao_original_id))card.append(e('p','cap-help','Cadastro original: '+labelStatus(originalStatuses.get(row.captacao_original_id))));
    if(!available)card.append(e('p','cap-help','Contato indisponível: cadastro inativo ou restrição registrada. Consulte a administração.'));
    if(can(c,'captacao.editar')){
     const actions=e('div','actions');if(can(c,'agendamentos.visualizar')){const a=e('a','secondary cap-wa-link','Abrir agendamentos');a.href='#agendamentos';actions.append(a);}
     if(a!==null&&a>=18)actions.append(btn('Corrigir cadastro','secondary',()=>editPerson(card,c,person,()=>load(page))));
     else actions.append(btn('Solicitar correção','secondary',()=>requestCorrection(card,c,row.id)));
     if(admin(c))actions.append(btn('Excluir','cap-delete-button',()=>deleteCapture(card,c,row,async text=>{
      if(!current(c,root))return;statusAt(feedback,text,true);await load(0);
     })));
     card.append(actions);
    }
    list.append(card);
   }
   if(!rows.length)list.append(e('p','empty','Nenhuma captação encontrada.'));
   paginator(list,page,rows.length>50,load);
  }catch{if(current(c,root)&&request===seq)list.replaceChildren(msg('Não foi possível consultar a carteira.'),btn('Tentar novamente','secondary',()=>load(page)))}
 }
 filter.form.addEventListener('submit',ev=>{ev.preventDefault();load()});await load();
}

const DELETE_COUNTS=[
 ['captacoes','Registros de captação'],['reabordagens','Reabordagens (incluídas nos registros acima)'],
 ['contatos','Contatos realizados'],['agendamentos','Agendamentos'],['recuperacoes','Recuperações'],
 ['recepcoes','Recepções / fichas'],['atendimentos','Atendimentos'],['negociacoes','Negociações'],
 ['propostas','Propostas'],['correcoes','Solicitações de correção'],['eventos','Eventos vinculados'],
 ['notificacoes','Notificações'],['responsaveis','Responsáveis sem outros vínculos']
];
const DELETE_BLOCKS={
 fechamento:'Há fechamento, proposta aceita ou conversão em talento.',
 talento:'A pessoa já possui registro de talento.',
 documentos:'Existem documentos ou arquivos associados à pessoa.',
 autorizacoes_restricoes:'Existem autorizações ou restrições de contato registradas.'
};
async function deleteCapture(card,c,row,after){
 if(!admin(c)||!can(c,'captacao.editar')||card.querySelector('.cap-delete-preview'))return;
 const pane=e('section','cap-delete-preview');pane.setAttribute('aria-label','Confirmação de exclusão');card.append(pane);
 let busy=false;
 function cancel(){if(!busy)pane.remove();}
 function loading(){pane.replaceChildren(e('h3','','Excluir captação'),e('p','cap-help','Consultando os registros vinculados…'),btn('Cancelar','secondary',cancel));}
 function fail(text){pane.replaceChildren(e('h3','','Excluir captação'),msg(text),add(e('div','actions'),btn('Consultar novamente','secondary',load),btn('Cancelar','secondary',cancel)));}
 function paint(info,notice=''){
  pane.replaceChildren(e('h3','','Excluir captação definitivamente'));
  if(notice)pane.append(msg(notice));
  if(!info||!['previsao','alterado','bloqueado'].includes(info.resultado)||!info.contagens){fail('Não foi possível identificar os registros vinculados.');return;}
  pane.append(e('p','cap-delete-intro',info.tipo==='reabordagem'
   ?'Somente esta reabordagem e seus registros vinculados serão excluídos. A captação original será preservada.'
   :'A captação original e todas as reabordagens e registros vinculados serão excluídos.'));
  pane.append(e('p','cap-help','Status atual: '+labelStatus(info.status)));
  const counts=e('dl','cap-delete-counts');
  for(const [key,label] of DELETE_COUNTS){
   const n=Number(info.contagens[key])||0;
   if(key==='captacoes'||key==='contatos'||key==='agendamentos'||n>0)counts.append(e('dt','',label),e('dd','',n));
  }
  pane.append(counts,e('p','cap-help',info.excluir_pessoa?'O cadastro da pessoa também será removido.':'O cadastro da pessoa será preservado caso tenha outros vínculos ou seja uma reabordagem.'));
  if(!info.permitido){
   pane.append(e('strong','','Exclusão bloqueada'));
   for(const code of info.bloqueios||[])pane.append(e('p','cap-delete-intro',DELETE_BLOCKS[code]||'Há um vínculo protegido.'));
   pane.append(e('p','cap-help','Trate esses registros no módulo correspondente antes de excluir.'),btn('Fechar','secondary',cancel));return;
  }
  pane.append(e('p','cap-delete-intro','A exclusão é permanente. Não será possível desfazer. Será mantido apenas o registro administrativo da operação.'));
  const exit=btn('Cancelar','secondary',cancel);
  const confirm=btn('Excluir definitivamente','cap-delete-confirm',async()=>{
   if(busy||!current(c,pane))return;busy=true;confirm.disabled=exit.disabled=true;
   const status=e('p','cap-help','Excluindo os registros vinculados…');pane.append(status);
   try{
    const result=await api.rpc('excluir_captacao',{p_captacao:row.id,p_acao:'excluir',p_confirmacao:info.confirmacao});
    if(!current(c,pane))return;
    if(result?.resultado==='excluido'){await after('Captação excluída com sucesso. Os registros vinculados foram removidos.');}
    else if(result?.resultado==='alterado')paint(result,'Os dados vinculados mudaram. Revise a lista e confirme novamente.');
    else if(result?.resultado==='bloqueado')paint(result,'A exclusão foi interrompida para proteger registros vinculados.');
    else if(result?.resultado==='nao_encontrado'){await after('O registro não está mais disponível. A carteira foi atualizada.');}
    else fail('Não foi possível confirmar a exclusão. Consulte novamente antes de tentar.');
   }catch{if(current(c,pane))fail('Não foi possível confirmar a exclusão. Consulte novamente antes de tentar.');}
   finally{busy=false;confirm.disabled=exit.disabled=false;}
  });
  pane.append(add(e('div','actions'),exit,confirm));pane.scrollIntoView({block:'nearest',behavior:'smooth'});
 }
 async function load(){
  if(busy||!current(c,pane))return;busy=true;loading();
  try{
   const info=await api.rpc('excluir_captacao',{p_captacao:row.id,p_acao:'prever'});
   if(!current(c,pane))return;
   if(info?.resultado==='nao_encontrado'){await after('O registro não está mais disponível. A carteira foi atualizada.');return;}
   paint(info);
  }catch{if(current(c,pane))fail('Não foi possível consultar a exclusão. Confira sua permissão e tente novamente.');}
  finally{busy=false;}
 }
 await load();
}

function inlineEditor(card,c,fields,action,after){
 if(card.querySelector('form'))return;const form=e('form','cap-inline-form');const grid=e('div','cap-fields');grid.append(...fields.map(f=>f.wrap));
 const message=e('div','message');message.hidden=true;const b=e('button','primary','Salvar');b.type='submit';form.append(grid,message,add(e('div','actions'),b,btn('Cancelar','secondary',()=>form.remove())));card.append(form);
 form.addEventListener('submit',async ev=>{ev.preventDefault();if(b.disabled)return;b.disabled=true;try{const result=await action();if(!result?.length)throw Error('Sem confirmação');if(current(c,card))await after()}catch{if(current(c,card))showError(message,'Não foi possível confirmar a alteração. Confira a permissão e os dados.')}finally{b.disabled=false}});
}
function editPerson(card,c,p,after){
 const name=field('Nome completo',{required:true,max:200,value:p.nome_completo,wide:true});
 const phone=field('Telefone / WhatsApp',{type:'tel',required:true,value:p.telefone||'',wide:true});
 inlineEditor(card,c,[name,phone],()=>{const n=normalizePhone(val(phone));if(!validPhone(val(phone)))throw Error('Telefone inválido');return api.updateRows('pessoas',{id:'eq.'+p.id},{nome_completo:val(name),telefone:n})},after);
}
async function corrections(root,c){
 const p=panel(internal(c)?'Solicitações de correção':'Minhas solicitações');root.append(p);
 const list=e('div','cap-records');p.append(list);let seq=0;
 async function load(page=0){
  const request=++seq;list.replaceChildren(e('p','empty','Consultando solicitações…'));
  try{
   const rows=await api.rows('captacoes_solicitacoes_correcao',{select:'id,captacao_id,solicitado_por_id,descricao,status,resposta,created_at,resolvido_em',order:'created_at.desc,id.desc',limit:'51',offset:String(page*50)});
   if(!current(c,root)||seq!==request)return;list.replaceChildren();
   for(const row of rows.slice(0,50)){
    const card=e('article','cap-record');card.append(add(e('div','cap-record-head'),e('h3','','Correção cadastral'),e('span','status-pill'+(row.status==='resolvida'?' active-pill':''),({pendente:'Pendente',resolvida:'Resolvida',recusada:'Recusada'})[row.status]||row.status)),e('p','cap-help',formatDate(row.created_at)),e('p','cap-note',row.descricao));
    if(row.resposta)card.append(e('p','cap-note','Retorno: '+row.resposta));
    if(internal(c)){
     const link=btn('Ver cadastro','secondary',async()=>{try{
      const data=await api.rows('captacoes',{select:'id,pessoa:pessoas!captacoes_pessoa_id_fkey(nome_completo,data_nascimento),status',id:'eq.'+row.captacao_id,limit:'1'});
      if(current(c,card)&&!card.querySelector('.cap-linked'))card.append(e('p','cap-linked',data[0]?.pessoa?.nome_completo?data[0].pessoa.nome_completo+' · '+labelStatus(data[0].status):'Cadastro não disponível.'));
     }catch{if(current(c,card))card.append(msg('Cadastro indisponível.'))}});
     card.append(link);
     if(row.status==='pendente'&&can(c,'captacao.editar'))card.append(btn('Responder solicitação','secondary',()=>{
      const status=field('Resultado',{options:[['resolvida','Resolvida'],['recusada','Recusada']],value:'resolvida',required:true});
      const resposta=field('Resposta',{type:'textarea',required:true,max:2000,wide:true});
      inlineEditor(card,c,[status,resposta],()=>api.updateRows('captacoes_solicitacoes_correcao',{id:'eq.'+row.id,status:'eq.pendente'},{status:val(status),resposta:val(resposta),resolvido_em:new Date().toISOString()}),()=>load(page))
     }));
    }
    list.append(card);
   }
   if(!rows.length)list.append(e('p','empty','Nenhuma solicitação registrada.'));
   paginator(list,page,rows.length>50,load)
  }catch{if(current(c,root)&&request===seq)list.replaceChildren(msg('Não foi possível consultar as solicitações.'),btn('Tentar novamente','secondary',()=>load(page)))}
 }
 await load();
}
export async function renderCaptadorDashboard(root,c,navigate){
 setOwner(c.profile.id)
 title(root,'Visão geral','Bem-vindo, '+c.profile.nome_completo.split(' ')[0]+'.');
 const buttons=e('div','cap-shortcuts');if(can(c,'captacao.cadastrar'))buttons.append(btn('+ Nova captação','primary',()=>{subview='nova';navigate('captacao')}));
 if(can(c,'captacao.visualizar'))buttons.append(btn('Minhas captações','secondary',()=>{subview='minhas';navigate('captacao')}));root.append(buttons);
 if(!can(c,'captacao.visualizar'))return;
 const p=panel('Meus resultados');root.append(p);
 const period=field('Período',{options:[['hoje','Hoje'],['semana','Esta semana'],['mes','Este mês'],['anterior','Mês anterior']],value:'mes'});const body=e('div');p.append(period.wrap,body);
 let seq=0;async function load(){const id=++seq;body.replaceChildren(e('p','empty','Consultando…'));try{const data=await api.rpc('resumo_minhas_captacoes',{...periodRange(val(period)),p_local:null});if(current(c,root)&&id===seq)body.replaceChildren(summaryCards(data))}catch{if(current(c,root)&&id===seq)body.replaceChildren(msg('Não foi possível consultar os indicadores.'))}}
 period.input.addEventListener('change',load);await load();
}


// Module 04.1 — focused mobile workflow, using the same authenticated capture RPCs.
const MOBILE_SITUACOES={
 nao_abordado:'Ainda não abordada',aguardando_resposta:'Aguardando resposta',contatado:'Contato realizado',
 agendado:'Agendada — aguardando visita',compareceu:'Compareceu — avaliação pendente',avaliacao_realizada:'Avaliação realizada',
 em_negociacao:'Em negociação',fechamento_comercial:'Fechamento comercial',contrato_registrado:'Contrato registrado',
 nao_compareceu:'Não compareceu',cancelado:'Agendamento cancelado',sem_interesse:'Sem interesse',contato_invalido:'Contato inválido',
 encerrado:'Encerrada',reabordagem:'Recuperação / reabordagem',sem_fechamento:'Sem fechamento'
};
export function mobileWhatsAppMessage(name,rows){
 return '*'+String(name||'Captador').trim()+' enviando '+rows.length+' '+(rows.length===1?'captação':'captações')+'.*\n\n'+formatCaptureList(rows);
}
export function mobileWhatsAppBatch(name,rows){
 let selected=[],url=null;
 for(const row of rows){
  const next=[...selected,row], candidate=whatsappListUrl(mobileWhatsAppMessage(name,next));
  if(!candidate)break;
  selected=next;url=candidate;
 }
 return {selected,url};
}
export function mobileStatusLabel(status){return MOBILE_SITUACOES[status]||'Situação indisponível'}
export async function openMobileWhatsApp(c,{row=null,notice,button}={}){
 if(button?.disabled)return;
 if(button)button.disabled=true;
 const tell=(t,ok=false)=>{if(c.active()&&notice?.isConnected)statusAt(notice,t,ok)};
 tell('Preparando mensagem…');
 try{
  const day=row?today(new Date(row.data_captacao)):today();
  const data=await api.rpc('mobile_whatsapp_lista',{p_dia:day,p_captacao:row?.captacao_id||null});
  if(!c.active())return;
  if(!Array.isArray(data?.registros))throw Error('Lista indisponível.');
  if(!data.registros.length){tell(row?'Este cadastro não está disponível para compartilhamento.':'Nenhuma captação de hoje pendente de encaminhamento.');return}
  const {selected,url}=mobileWhatsAppBatch(c.profile.nome_completo,data.registros);
  if(!url){tell('Esta mensagem é extensa demais para abrir pelo link do WhatsApp. Solicite auxílio ao gestor.');return}
  const result=await api.rpc('mobile_whatsapp_registrar',{p_ids:selected.map(r=>r.captacao_id)});
  if(!c.active())return;
  if(result?.registrados!==selected.length)throw Error('Registro não confirmado.');
  const remaining=data.registros.length-selected.length;
  tell(remaining?selected.length+' captações encaminhadas para abrir no WhatsApp. Restam '+remaining+'; toque novamente para o próximo lote.':selected.length+' '+(selected.length===1?'captação preparada':'captações preparadas')+' para o WhatsApp.',true);
  // Navigate in the same tab: mobile popup blockers do not require a second tap.
  // A handoff is logged, not a confirmed WhatsApp delivery.
  window.location.assign(url);
 }catch{tell('Não foi possível preparar ou registrar a lista. Confira a conexão e tente novamente.')}
 finally{if(button)button.disabled=false}
}

export async function renderCaptacaoMobile(root,c,view,go){
 setOwner(c.profile.id);
 const headings={nova:'Nova captação',minhas:'Minhas captações',resultados:'Meus resultados'};
 const h=e('header','mobile-page-heading');
 h.append(e('h1','',headings[view]||headings.nova));root.append(h);
 const body=e('div','mobile-cap-body');root.append(body);
 try{
  if(view==='nova'&&can(c,'captacao.cadastrar'))await newCapture(body,c,go);
  else if(view==='minhas'&&can(c,'captacao.visualizar'))await mobileMyCaptures(body,c);
  else if(view==='resultados'&&can(c,'captacao.visualizar'))await mobileResults(body,c);
  else body.append(msg('Seu perfil não tem permissão para acessar esta tela.'));
 }catch{if(current(c,body))body.replaceChildren(msg('Não foi possível carregar esta tela. Verifique a conexão.'),btn('Tentar novamente','secondary',()=>go(view)))}
}
function mobilePeriod(defaultValue='hoje'){
 const form=e('form','mobile-period');const period=field('Período',{options:[['hoje','Hoje'],['semana','Esta semana'],['mes','Este mês'],['anterior','Mês anterior'],['personalizado','Personalizado']],value:defaultValue});
 const from=field('De',{type:'date',value:periodRange(defaultValue).p_inicio});
 const to=field('Até',{type:'date',value:today()});
 const dates=add(e('div','mobile-range'),from.wrap,to.wrap);dates.hidden=true;
 const apply=e('button','secondary','Aplicar período');apply.type='submit';apply.hidden=true;
 form.append(period.wrap,dates,apply);
 const handlers=[];
 period.input.addEventListener('change',()=>{const custom=val(period)==='personalizado';dates.hidden=apply.hidden=!custom;if(!custom)handlers.forEach(f=>f())});
 form.addEventListener('submit',ev=>{ev.preventDefault();handlers.forEach(f=>f())});
 return {form,onChange:f=>handlers.push(f),range:()=>{const r=val(period)==='personalizado'?{p_inicio:val(from),p_fim:val(to)}:periodRange(val(period));if(!r.p_inicio||!r.p_fim||r.p_inicio>r.p_fim)throw Error('Selecione um período válido.');return r}};
}
async function mobileMyCaptures(root,c){
 const filter=mobilePeriod(), list=e('div','mobile-records'), totals=e('div','mobile-summary-line');
 root.append(filter.form,totals,list);
 let seq=0;
 async function load(page=0){
  let r;try{r=filter.range()}catch(err){list.replaceChildren(msg(err.message));return}
  const request=++seq;list.replaceChildren(e('p','empty','Consultando suas captações…'));totals.replaceChildren();
  try{
   const [s,rows]=await Promise.all([api.rpc('resumo_minhas_captacoes',{...r,p_local:null}),api.rpc('minhas_captacoes',{...r,p_local:null,p_status:null,p_busca:null,p_tipo:null,p_limite:51,p_offset:page*50})]);
   if(!current(c,root)||seq!==request)return;
   const shown=rows.slice(0,50);
   let situations=null;
   if(shown.length)try{situations=await api.rpc('mobile_situacoes',{p_ids:shown.map(a=>a.captacao_id)})}catch{}
   if(!current(c,root)||seq!==request)return;
   const byId=new Map((Array.isArray(situations)?situations:[]).map(x=>[x.captacao_id,x]));
   totals.append(e('strong','',Number(s.primeiras||0)+Number(s.reabordagens||0)),e('span','muted',' captações no período'));
   list.replaceChildren();
   for(const row of shown){
    const info=byId.get(row.captacao_id), card=e('article','mobile-record');
    const status=info?mobileStatusLabel(info.situacao):labelStatus(row.status);
    const cardName=add(e('div','mobile-record-title'),e('h3','',row.nome_completo),e('span','muted',row.idade==null?'Idade não informada':row.idade+' anos'));
    const badge=e('span','mobile-stage'+(['fechamento_comercial','contrato_registrado'].includes(info?.situacao)?' positive':info?.situacao==='nao_abordado'?' attention':''),status);
    card.append(cardName,badge,e('p','mobile-record-details',[row.local_nome,formatDate(row.data_captacao),typeName(row.tipo)].filter(Boolean).join(' · ')));
    if(row.telefone)card.append(e('p','mobile-record-details',(row.contato_responsavel?'Responsável: ':'Telefone: ')+formatPhone(row.telefone)));
    if(row.data_agendamento)card.append(e('p','mobile-record-details','Agendamento: '+formatDate(row.data_agendamento)));
    const notice=e('div','message');notice.hidden=true;notice.setAttribute('role','status');
    const share=btn(info?.whatsapp_solicitado?'Reenviar WhatsApp':'Enviar WhatsApp','mobile-wa-small',()=>openMobileWhatsApp(c,{row,notice,button:share}));
    const correction=btn('Solicitar correção','secondary',()=>requestCorrection(card,c,row.captacao_id));
    if(info)card.append(e('p','mobile-handoff',info.whatsapp_solicitado?'WhatsApp: encaminhamento solicitado':'WhatsApp: ainda não solicitado'));
    card.append(add(e('div','mobile-record-actions'),correction,share),notice);list.append(card);
   }
   if(!shown.length)list.append(e('p','empty','Nenhuma captação neste período.'));
   if(rows.length>50||page>0)paginator(list,page,rows.length>50,load);
  }catch{if(current(c,root)&&seq===request)list.replaceChildren(msg('Não foi possível consultar suas captações.'),btn('Tentar novamente','secondary',()=>load(page)))}
 }
 filter.onChange(()=>load());await load();
}
const stages=[['Pessoas captadas','total'],['Tentativas de contato','tentativas'],['Contatos realizados','contatos'],['Agendamentos','agendamentos'],['Comparecimentos','comparecimentos'],['Avaliações realizadas','avaliacoes'],['Fechamentos comerciais','fechamentos'],['Contratos registrados','contratos']];
const pending=[['Ainda não abordadas','nao_abordado'],['Aguardando resposta','aguardando_resposta'],['Contatadas — sem agendamento','contatado'],['Agendadas — aguardando visita','agendado'],['Não compareceram','nao_compareceu'],['Cancelaram','cancelado'],['Sem interesse','sem_interesse'],['Contato inválido','contato_invalido'],['Recuperação / reabordagem','reabordagem'],['Compareceram — avaliação pendente','compareceu'],['Avaliadas — sem fechamento','avaliacao_realizada'],['Em negociação','em_negociacao'],['Encerradas','encerrado'],['Sem fechamento','sem_fechamento']];
async function mobileResults(root,c){
 const filter=mobilePeriod('semana'),body=e('div','mobile-results');
 root.append(filter.form,body);
 let seq=0;
 async function load(){
  let r;try{r=filter.range()}catch(err){body.replaceChildren(msg(err.message));return}
  const request=++seq;body.replaceChildren(e('p','empty','Consultando seus resultados…'));
  try{
   const s=await api.rpc('mobile_resultados',r);
   if(!current(c,root)||request!==seq)return;
   if(!s||typeof s.total!=='number')throw Error('Dados indisponíveis');
   const number=k=>Number(s[k]||0);
   const percent=s.total?(100*number('fechamentos')/s.total).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—';
   const hero=e('section','mobile-results-hero');
   hero.append(e('p','','Pessoas captadas'),e('strong','mobile-results-total',s.total),e('small','',number('reabordagens')+' reabordagens no período'));
   const metrics=e('div','mobile-results-metrics');
   for(const [label,value] of [['Fechamentos',number('fechamentos')],['Conversão',percent],['Contratos registrados',number('contratos')]])metrics.append(add(e('div'),e('strong','',value),e('span','',label)));
   hero.append(metrics);
   const funnel=panel('Evolução das captações');
   for(const [label,key] of stages){
    const progress=e('progress');progress.max=Math.max(s.total,number(key),1);progress.value=number(key);progress.setAttribute('aria-label',label);
    funnel.append(add(e('div','mobile-funnel-row'),add(e('div','mobile-funnel-label'),e('span','',label),e('strong','',number(key))),progress));
   }
   const attention=panel('Pontos de atenção');
   for(const [label,key] of pending)attention.append(add(e('div','mobile-attention-row'+(['nao_abordado','aguardando_resposta','nao_compareceu'].includes(key)?' priority':'')),e('span','',label),e('strong','',Number(s.situacoes?.[key]||0))));
   body.replaceChildren(hero,funnel,attention,e('p','cap-help','Os resultados seguem a data da primeira captação, mesmo quando a evolução acontece depois. Reabordagens são mostradas separadamente, sem duplicar pessoas. Fechamento comercial não equivale à formalização do contrato.'));
  }catch{if(current(c,root)&&seq===request)body.replaceChildren(msg('Não foi possível consultar seus resultados.'),btn('Tentar novamente','secondary',load))}
 }
 filter.onChange(load);await load();
}
