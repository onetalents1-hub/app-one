// Lightweight DOM and API contract simulation. No connection or real customer data.
import assert from 'node:assert/strict';
const storage=()=>({m:new Map(),getItem(k){return this.m.get(k)||null},setItem(k,v){this.m.set(k,v)},removeItem(k){this.m.delete(k)}});
globalThis.window={sessionStorage:storage(),localStorage:storage()};
globalThis.sessionStorage=window.sessionStorage;globalThis.localStorage=window.localStorage;
class T {
 constructor(text){this.nodeValue=String(text);this.parentNode=null}
 get textContent(){return this.nodeValue} get isConnected(){return this.parentNode?.isConnected||false}
}
class N{
 constructor(tag){this.tagName=tag.toUpperCase();this._children=[];this.parentNode=null;this.hidden=false;this.disabled=false;this.checked=false;this.value='';this.listeners={};this.className='';this.dataset={};this.name='';this.attributes={}}
 get isConnected(){return this===root||this.parentNode?.isConnected||false}
 get firstChild(){return this._children[0]}
 get lastChild(){return this._children.at(-1)}
 get children(){return this._children.filter(n=>n instanceof N)}
 insertBefore(n,ref){const i=this._children.indexOf(ref);n.parentNode=this;if(i<0)this._children.push(n);else this._children.splice(i,0,n)}
 prepend(n){this.insertBefore(n,this.firstChild)}
 get textContent(){return this._children.map(x=>x.textContent).join('')}
 set textContent(s){this.replaceChildren(new T(s))}
 append(...children){for(let c of children){if(typeof c==='string')c=new T(c);c.parentNode=this;this._children.push(c)}}
 replaceChildren(...children){for(const c of this._children)c.parentNode=null;this._children=[];this.append(...children)}
 setAttribute(k,v){this.attributes[k]=String(v)}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
 async fire(k){for(const fn of this.listeners[k]||[])await fn({preventDefault(){}});await new Promise(r=>setTimeout(r,0))}
 querySelectorAll(s){const tags=s.split(',').map(t=>t.trim().toUpperCase());return descend(this).filter(x=>tags.some(t=>t.startsWith('.')?x.className.toUpperCase().split(' ').includes(t.slice(1)):t===x.tagName))}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 reportValidity(){return true}
 scrollIntoView(){} focus(){}
 reset(){for(const n of this.querySelectorAll('input,select,textarea')){n.value=n.tagName==='SELECT'?(n._children[0]?.value||''):'';n.checked=false}}
 remove(){if(this.parentNode){const p=this.parentNode;p._children=p._children.filter(x=>x!==this);this.parentNode=null}}
}
function descend(n){return n._children.flatMap(x=>x instanceof N?[x,...descend(x)]:[])}
const root=new N('main');globalThis.document={createElement:t=>new N(t)};
const user='qa',unit='unit',cap='capture',sup='second';
const reasons=[{id:'reason',codigo:'custos',nome:'Receio de custos',destino:'recuperacao',ativo:true},{id:'stop',codigo:'nao_contatar',nome:'Solicitou não receber novos contatos',destino:'bloqueio',ativo:true}];
let candidate={id:cap,unidade_id:unit,captador_id:user,status:'nova_captacao',agenda_fila:'novas',data_captacao:'2026-12-23T12:00:00Z',pessoa:{id:'p',nome_completo:'Pessoa Teste',data_nascimento:'2000-01-01',telefone:'15999999990'},local:{nome_local:'Local Teste'},agendamentos:[],recuperacoes:[]};
let rec=null,actions=[],requests=[];const second={...candidate,id:'capture2',pessoa:{id:'p2',nome_completo:'Segunda Pessoa',data_nascimento:null},status:'nova_captacao'};
globalThis.fetch=async(url,o)=>{
 const u=new URL(url),path=u.pathname.split('/').at(-1);requests.push([path,u.searchParams]);const body=o.body?JSON.parse(o.body):null;let data=[];
 const queueRows=()=>[candidate,second].filter(x=>(!u.searchParams.has('agenda_fila')||x.agenda_fila===u.searchParams.get('agenda_fila')?.slice(3))&&(!u.searchParams.has('agendamentos.status')||x.agendamentos.some(a=>a.status===u.searchParams.get('agendamentos.status').slice(3))));
 if(o.method==='HEAD')return new Response(null,{status:200,headers:{'content-range':'0-0/'+(path==='captacoes'?queueRows().length:1)}});
 if(path==='token')data={access_token:'qa',refresh_token:'test',expires_in:3600};
 else if(path==='agenda_motivos')data=reasons;
 else if(path==='consultar_equipe')data=[{id:user,nome_completo:'Administrador Teste'},{id:sup,nome_completo:'Supervisor Teste'}];
 else if(path==='captacoes')data=u.searchParams.get('id')==='eq.capture2'?[second]:u.searchParams.get('id')?[candidate]:queueRows();
 else if(path==='agenda_recuperacoes')data=rec?[{...rec,captacao:candidate}]:[];
 else if(path==='agenda_contato')data={disponivel:candidate.agenda_fila!=='recuperacao'||rec?.status==='em_analise',telefone:'5515999999990',menor:false,reativavel:true};
 else if(path==='agenda_horarios')data=[{hora:'10:00',inicio:'2027-01-04T13:00:00+00:00',capacidade:2,ocupados:0,bloqueado:false,passado:false}];
 else if(path==='agenda_configuracoes')data=[{unidade_id:unit,dias:[1,2,3,4,5],inicio:'09:00:00',fim:'18:00:00',duracao:30,capacidade:2}];
 else if(path==='agenda_acao'){
  actions.push(body);if(body.p_acao==='primeiro_contato'){candidate={...candidate,status:'sem_retorno',agenda_fila:'aguardando',responsavel_contato_id:user}}
  if(body.p_acao==='contato'&&body.p_dados.resultado==='solicitou_retorno'){candidate={...candidate,status:'em_contato',agenda_fila:'retornos',proximo_contato:body.p_dados.proximo_contato}}
  if(body.p_acao==='agendar'){candidate={...candidate,status:'agendado',agenda_fila:'agendados',proximo_contato:null,agendamentos:[{id:'appt',status:'agendado',data_hora_agendamento:body.p_dados.horario,duracao_minutos:30,created_at:'2026-12-23T12:00:00Z'}]}}
  if(body.p_acao==='confirmar'){candidate={...candidate,agendamentos:candidate.agendamentos.map(a=>({...a,status:'confirmado'}))}}
  if(body.p_acao==='compareceu'){candidate={...candidate,status:'compareceu',agenda_fila:null,agendamentos:candidate.agendamentos.map(a=>({...a,status:'compareceu',data_hora_comparecimento:'2027-01-04T13:05:00+00:00'}))}}
  if(body.p_acao==='cancelar'){rec={id:'rec',status:'pendente',motivo_id:'reason',justificativa:body.p_dados.observacoes,encaminhado_por_id:user,supervisor_id:sup};candidate={...candidate,status:'sem_interesse',agenda_fila:'recuperacao',agendamentos:[],recuperacoes:[rec]}}
  if(body.p_acao==='resolver'&&body.p_dados.resultado==='encerrar'){rec={...rec,status:'encerrada',resolucao:body.p_dados.observacoes};candidate={...candidate,status:'encerrado',agenda_fila:'arquivadas',recuperacoes:[rec]}}
  if(body.p_acao==='assumir'){rec={...rec,status:'em_analise',supervisor_id:user};candidate={...candidate,recuperacoes:[rec]}}
  data={ok:true,mensagem:'Teste confirmado'};
 }
 return Response.json(data);
};
const api=await import('../auth.js?v=0.4.1');const mod=await import('../agendamentos.js?v=0.7.3');await api.login('qa','senha-teste');
const context={profile:{id:user,nome_completo:'Administrador Teste'},permissions:new Set(['agendamentos.visualizar','contatos.visualizar','contatos.cadastrar','agendamentos.cadastrar','agendamentos.editar','agendamentos.recuperar','recepcao.editar','captacao.visualizar','configuracoes.visualizar']),units:[{id:unit,nome:'Unidade Teste'}],roles:[{nome:'administrador'}],active:()=>true};
const search=fn=>descend(root).find(fn);
const button=t=>search(n=>n.tagName==='BUTTON'&&n.textContent===t);
const label=t=>search(n=>n.tagName==='LABEL'&&n.textContent.startsWith(t))?.children[0];
const fill=(t,v)=>{const n=label(t);assert(n,'Missing field: '+t);n.value=v};
const stage=async t=>search(n=>n.attributes['aria-label']==='Abrir '+t).fire('click');
const select=async()=>search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste').fire('click');
const save=async()=>{await search(n=>n.tagName==='FORM'&&n.className.includes('ag-edit')).fire('submit');await new Promise(r=>setTimeout(r,10))};
await mod.renderAgenda(root,context);
assert.match(root.textContent,/Pessoa Teste/);assert.match(root.textContent,/Segunda Pessoa/);
assert.equal(search(n=>n.className==='ag-filter-bottom').parentNode.lastChild.className,'ag-filter-bottom');
assert(requests.some(([path,q])=>path==='captacoes'&&q.get('agenda_fila')==='eq.novas'));
await button('Limpar filtros').fire('click');
assert.equal(requests.filter(([path,q])=>path==='captacoes'&&q.has('offset')).at(-1)[1].get('agenda_fila'),'eq.novas');
await select();
assert.match(search(n=>n.tagName==='A'&&n.textContent==='Abrir WhatsApp').href,/^https:\/\/wa.me\//);
assert.equal(search(n=>n.tagName==='A'&&n.textContent==='Abrir WhatsApp').target,'_blank');
assert(!button('Agendar visita'));assert(!button('Registrar contato'));assert(!search(n=>n.textContent==='Mais ações'));
assert(button('Registrar contato via WhatsApp'));assert(button('Registrar contato via telefone'));assert(button('Registrar contato via e-mail'));
await button('Registrar contato via WhatsApp').fire('click');await new Promise(r=>setTimeout(r,10));
assert(actions.some(x=>x.p_acao==='primeiro_contato'&&x.p_dados.canal==='whatsapp'));assert(!search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste'));assert(!search(n=>n.className==='ag-edit'));
await stage('Aguardando retorno');await select();assert(button('Agendar visita'));assert(button('Programar retorno'));assert(button('Registrar recusa'));
await button('Programar retorno').fire('click');fill('Data e horário do retorno','2027-01-04T10:00');await save();
assert(!search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste'));
await stage('Retornos programados');await select();assert.match(root.textContent,/Próximo contato/);
await button('Agendar visita').fire('click');fill('Horário','2027-01-04T13:00:00+00:00');await save();
assert(!search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste'));
await stage('Agendados');await select();assert.match(root.textContent,/Visita:/);assert(button('Reagendar'));assert(button('Confirmar presença'));assert(!button('Registrar chegada'));
await button('Confirmar presença').fire('click');await new Promise(r=>setTimeout(r,10));assert(!search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste'));
await stage('Presenças confirmadas');await select();assert(button('Registrar chegada'));assert(!button('Confirmar presença'));
// Comparecimentos is an independent history, even after closing the in-person visit.
const confirmedCandidate=candidate;
await button('Registrar chegada').fire('click');await new Promise(r=>setTimeout(r,10));assert(!search(n=>n.attributes['aria-label']==='Abrir atendimento de Pessoa Teste'));
assert.match(search(n=>n.attributes['aria-label']==='Abrir Comparecimentos').textContent,/Comparecimentos1/);
await stage('Comparecimentos');const actionCount=actions.length;const reqBefore=requests.length;await select();
assert.match(root.textContent,/Chegada registrada:/);assert.match(root.textContent,/10:05/);
assert(!search(n=>n.tagName==='A'&&n.textContent==='Abrir WhatsApp'));
assert(!search(n=>n.className.includes('ag-primary-actions')));assert(!button('Registrar chegada'));assert(!button('Agendar visita'));assert(!button('Reativar oportunidade'));assert.equal(actions.length,actionCount);
assert(!requests.slice(reqBefore).some(([path])=>path==='agenda_contato'));
candidate={...candidate,status:'contratado'};await button('Atualizar').fire('click');await select();assert.match(root.textContent,/Chegada registrada:/);assert(!search(n=>n.className.includes('ag-primary-actions')));
candidate={...candidate,status:'encerrado',agenda_fila:'arquivadas'};await button('Atualizar').fire('click');await select();assert(!button('Reativar oportunidade'));assert(!search(n=>n.className.includes('ag-primary-actions')));
assert.equal(actions.length,actionCount);
candidate=confirmedCandidate;await stage('Presenças confirmadas');await select();
await button('Cancelou / desistiu').fire('click');fill('Motivo','reason');fill('Justificativa / observações','Objeção fictícia');await save();
await stage('Recuperação de oportunidades');await select();assert.match(root.textContent,/Superior designado/);assert(button('Assumir contato'));assert(button('Devolver com orientação'));assert(button('Arquivar oportunidade'));assert(!search(n=>n.tagName==='A'&&n.textContent==='Abrir WhatsApp'));
await button('Assumir contato').fire('click');await new Promise(r=>setTimeout(r,10));assert(actions.some(x=>x.p_acao==='assumir'));
await button('Arquivar oportunidade').fire('click');fill('Justificativa / observações','Teste');await save();
await stage('Oportunidades arquivadas');await select();assert(button('Reativar oportunidade'));assert(!search(n=>n.tagName==='A'&&n.textContent==='Abrir WhatsApp'));
await button('Atualizar').fire('click');assert(search(n=>n.attributes['aria-label']==='Abrir Oportunidades arquivadas'&&n.attributes['aria-pressed']==='true'));
await mod.renderAgenda(root,context);assert(search(n=>n.attributes['aria-label']==='Abrir Novas captações'&&n.attributes['aria-pressed']==='true'));
await button('Calendário').fire('click');assert.match(root.textContent,/10:00/);
fill('Visualização','mes');await label('Visualização').fire('change');assert(search(n=>n.className.includes('ag-month')));
await button('Configurações').fire('click');assert.equal(label('Capacidade por horário').value,'2');
console.log('PASS: DOM simulado — oito filas, comparecimentos somente leitura, presenças confirmadas, autorrecuperação, primeiro contato, programação, agendamento, recuperação, arquivo, filtros no rodapé e calendário.');
