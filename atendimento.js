import * as api from './auth.js?v=0.4.1';
import {el,add,button,field,localDay,age,isMinor,labelStatus} from './ficha-form.js?v=0.4.2';
import {renderReceiptDetail} from './recepcao.js?v=0.8.0';
import {renderCommercialDetail,statuses} from './negociacao.js?v=0.8.0';

export const QUEUES=[
 ['espera','Aguardando atendimento','gray'],
 ['atendendo','Em atendimento','yellow'],
 ['retornos','Retornos pendentes','yellow'],
 ['fechamentos','Fechamentos','green'],
 ['nao_fechados','Não fechados','red']
];
export function queueOf(s){
 if(['compareceu','recepcionado','preenchendo_ficha','ficha_recebida','aguardando_atendimento','aguardando'].includes(s))return 'espera';
 if(s==='em_atendimento')return 'atendendo';
 if(['aguardando_decisao','aguardando_responsavel','em_negociacao','reabordagem','retorno'].includes(s))return 'retornos';
 if(s==='fechado')return 'fechamentos';
 return 'nao_fechados';
}
export const statusLabel=s=>({compareceu:'Chegou · ficha a preencher',recepcionado:'Ficha a preencher',preenchendo_ficha:'Ficha em preenchimento',ficha_recebida:'Conferir ficha recebida',aguardando_atendimento:'Ficha validada · pronto para atender',retorno:'Retorno de avaliação anterior',fechado:'Fechamento registrado',recuperacao:'Aguardando recuperação',em_recuperacao:'Em recuperação',encerrado:'Arquivado / encerrado',nao_contatar:'Não contatar'}[s]||statuses[s]||labelStatus(s));
const has=(c,...p)=>p.some(x=>c.permissions.has(x));
const fmt=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'—';
const money=v=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const key=v=>v.id||v.agendamento_id;
const msg=(text,ok=false)=>{const n=el('p','message'+(ok?' ok':''),text);n.role='status';return n};
let owner='',unit='',selected=null,activeQueue='espera';
export function resetAtendimento(){owner=unit='';selected=null;activeQueue='espera'}
export function openAtendimento(id,unidade){selected=id;if(unidade)unit=unidade}
export async function renderAtendimento(root,ctx,navigate=()=>{}){
 if(!has(ctx,'recepcao.visualizar','atendimentos.visualizar','negociacao.visualizar'))return;
 if(owner!==ctx.profile.id){const id=selected,u=unit;resetAtendimento();selected=id;unit=u;owner=ctx.profile.id}
 if(!ctx.units.some(x=>x.id===unit))unit=ctx.units[0]?.id||'';
 if(!unit){root.append(msg('Nenhuma unidade autorizada.'));return}
 let from=localDay().slice(0,7)+'-01',to=localDay(),query='',person='',sub='',page=0,seq=0,detailSeq=0,dirty=false,loading=false;
 const live=()=>ctx.active()&&root.isConnected;
 const edit=has(ctx,'recepcao.editar'),commercial=has(ctx,'negociacao.visualizar');
 const unified=(acao,id,dados={})=>api.rpc('atendimento_unificado_acao',{p_unidade:unit,p_acao:acao,p_id:id,p_dados:dados});
 const rec=(acao,id,dados={})=>api.rpc('recepcao_acao',{p_unidade:unit,p_acao:acao,p_id:id,p_dados:dados});
 const neg=(acao,id,dados={})=>api.rpc('negociacao_acao',{p_unidade:unit,p_acao:acao,p_id:id,p_dados:dados});
 const discard=()=>!dirty||confirm('Há informações ainda não salvas. Deseja sair sem salvar?');
 async function load(saved=''){
  if(!live())return;const gen=++seq;detailSeq++;dirty=false;loading=true;
  root.replaceChildren(add(el('header','page-heading one-at-heading'),add(el('div'),el('h1','','Atendimento'),el('p','muted','Da chegada do candidato ao fechamento.'))));
  const u=field('Unidade',{options:ctx.units.map(x=>[x.id,x.nome]),value:unit});
  const toolbar=add(el('div','unit-control'),u.wrap,button('Atualizar','secondary',()=>{if(discard())load()}));
  if(!ctx.mountUnitToolbar?.(toolbar))root.append(add(el('div','filterbar'),toolbar));
  u.node.addEventListener('change',()=>{if(!discard()){u.node.value=unit;return}unit=u.node.value;selected=null;page=0;person='';sub='';load()});
  const notice=msg('Consultando atendimentos…');root.append(notice);
  let data,catalog=[];
  try{
   data=await api.rpc('atendimento_unificado_lista',{p_unidade:unit,p_inicio:from,p_fim:to});
   if(commercial)catalog=await api.rpc('negociacao_catalogo');
  }catch(e){if(live()&&gen===seq){notice.textContent=e.message||'Não foi possível consultar os atendimentos.';loading=false}return}
  if(!live()||gen!==seq)return;notice.remove();loading=false;if(saved)root.append(msg(saved,true));
  const current=data.find(v=>key(v)===selected||v.agendamento_id===selected);
  if(current){selected=key(current);activeQueue=queueOf(current.status)}else selected=null;
  const panel=el('section','panel one-at-panel'),tabs=el('div','ag-kpis one-at-tabs');
  const controls=el('div','actions one-at-actions'),walkHost=el('div');
  if(edit&&has(ctx,'recepcao.cadastrar'))controls.append(button('+ Receber sem agendamento','primary',()=>walkIn()));
  if(has(ctx,'agendamentos.visualizar'))controls.append(button('Ir para agendamentos','secondary',()=>{if(discard())navigate('agendamentos')}));
  panel.append(tabs,controls,walkHost);
  const workspace=el('div','one-at-workspace'),listPane=el('section','one-at-list'),list=el('div','one-at-records'),listTitle=el('h2','cap-panel-title'),pagination=el('div','actions one-at-pages'),details=el('section','one-at-detail');
  listPane.append(listTitle,list,pagination);workspace.append(listPane,details);panel.append(workspace);
  const filters=el('details','ag-filter-bottom one-at-filters');filters.append(el('summary','','Filtros e período do histórico'));
  const search=field('Nome do candidato',{value:query}),prof=field('Profissional',{options:[['','Todos'],...new Map(data.filter(v=>v.profissional_id&&v.profissional).map(v=>[v.profissional_id,v.profissional])).entries()],value:person}),
   subfield=field('Situação',{options:[['','Todas'],...new Set(data.map(x=>x.status))].map(s=>Array.isArray(s)?s:[s,statusLabel(s)]),value:sub}),
   ini=field('Histórico desde',{type:'date',value:from}),end=field('Até',{type:'date',value:to});
  filters.append(add(el('div','filterbar'),search.wrap,prof.wrap,subfield.wrap,ini.wrap,end.wrap,button('Aplicar período','secondary',()=>{if(!discard())return;if(!ini.node.value||!end.node.value||ini.node.value>end.node.value){filters.append(msg('Confira o período.'));return}from=ini.node.value;to=end.node.value;load()})),el('p','cap-help','O período limita os casos encerrados. Pendências de qualquer data permanecem na fila.'));
  panel.append(filters);root.append(panel);
  const filtered=()=>data.filter(v=>(!query||v.nome.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))&&(!person||v.profissional_id===person)&&(!sub||v.status===sub));
  function drawTabs(){
   tabs.replaceChildren();const rows=filtered();
   for(const [k,label,color] of QUEUES){const b=button('','ag-kpi one-at-tab one-at-'+color+(activeQueue===k?' ag-kpi-active':''),()=>{if(k===activeQueue||!discard())return;dirty=false;activeQueue=k;selected=null;page=0;drawTabs();drawList();clearDetail()});
    b.setAttribute('aria-pressed',String(activeQueue===k));b.append(el('span','',label),el('strong','',rows.filter(v=>queueOf(v.status)===k).length));tabs.append(b)}
  }
  function rowsForQueue(){return filtered().filter(v=>queueOf(v.status)===activeQueue).sort((a,b)=>{
   if(activeQueue==='espera')return String(a.chegada||a.horario).localeCompare(String(b.chegada||b.horario));
   if(activeQueue==='retornos')return String(a.proximo_contato||'9999').localeCompare(String(b.proximo_contato||'9999'));
   return String(b.chegada||b.horario).localeCompare(String(a.chegada||a.horario));
  })}
  function drawList(){
   list.replaceChildren();pagination.replaceChildren();
   const rows=rowsForQueue();page=Math.min(page,Math.max(0,Math.ceil(rows.length/30)-1));
   listTitle.textContent=QUEUES.find(x=>x[0]===activeQueue)[1]+' ('+rows.length+')';
   if(!rows.length)list.append(el('p','empty','Nenhum candidato nesta fila.'));
   for(const v of rows.slice(page*30,(page+1)*30)){
    const b=button('','one-at-row'+(key(v)===selected?' one-at-selected':''),()=>{if(key(v)===selected){workspace.className='one-at-workspace one-at-focus';return}if(!discard())return;selected=key(v);dirty=false;drawList();showDetail(v)});
    b.setAttribute('aria-pressed',String(key(v)===selected));b.append(el('strong','',v.nome),el('span','one-at-state',statusLabel(v.status)),el('small','',v.proximo_contato?'Retorno: '+fmt(v.proximo_contato):'Chegada: '+fmt(v.chegada||v.horario)),...(v.profissional?[el('small','',v.profissional)]:[]));list.append(b);
   }
   if(rows.length>30){const prev=button('‹ Anterior','secondary',()=>{page--;drawList()}),next=button('Próxima ›','secondary',()=>{page++;drawList()});prev.disabled=page===0;next.disabled=(page+1)*30>=rows.length;pagination.append(prev,el('span','muted',(page+1)+' / '+Math.ceil(rows.length/30)),next)}
  }
  function clearDetail(){detailSeq++;dirty=false;workspace.className='one-at-workspace';details.replaceChildren(add(el('div','ag-empty-detail'),el('h3','','Selecione um candidato'),el('p','muted','Abra um nome para continuar o atendimento.')))}
  for(const [f,fn] of [[search,()=>{query=search.node.value.trim()}],[prof,()=>{person=prof.node.value}],[subfield,()=>{sub=subfield.node.value}]])f.node.addEventListener(f===search?'input':'change',()=>{fn();page=0;drawTabs();drawList()});
  async function run(host,action,id,dados={},after,via=rec){
   if(host.dataset.busy)return;host.dataset.busy='1';const controls=[...host.querySelectorAll('button,input,textarea,select')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);
   const m=msg('Salvando…');host.append(m);
   try{const r=await via(action,id,dados);if(!r?.ok)throw Error('Não foi possível salvar.');if(!live())return;dirty=false;
    if(after){m.remove();after(r)}else{selected=r.id||id;await load('Registro salvo.')}
   }catch(e){if(host.isConnected)m.textContent=e.message||'Não foi possível salvar.'}
   finally{delete host.dataset.busy;controls.forEach(([n,old])=>n.disabled=old)}
  }
  function walkIn(){
   if(!discard())return;dirty=false;walkHost.replaceChildren();
   const name=field('Nome completo',{required:true,maxLength:160}),birth=field('Nascimento',{type:'date',required:true}),tel=field('Telefone / WhatsApp',{type:'tel',required:true,maxLength:30});birth.node.max=localDay();
   const f=el('form','rec-form panel'),b=el('button','primary','Confirmar chegada');b.type='submit';
   f.append(el('h2','cap-panel-title','Receber candidato sem agendamento'),add(el('div','cap-fields'),name.wrap,birth.wrap,tel.wrap),add(el('div','actions'),b,button('Cancelar','secondary',()=>walkHost.replaceChildren())));
   f.addEventListener('submit',ev=>{ev.preventDefault();run(f,'avulso',null,{nome:name.node.value,nascimento:birth.node.value,telefone:tel.node.value})});walkHost.append(f);
  }
  async function showDetail(v){
   const ds=++detailSeq;workspace.className='one-at-workspace one-at-focus';dirty=false;
   details.replaceChildren(button('‹ Voltar à lista','secondary one-at-back',()=>{if(!discard())return;selected=null;drawList();clearDetail()}),
    add(el('div','cap-record-head one-at-detail-heading'),add(el('div'),el('h2','',v.nome),el('p','muted',(age(v.nascimento)??'—')+' anos'+(isMinor(v.nascimento)?' · Menor de idade':''))),el('span','status-pill',statusLabel(v.status))),
    el('p','cap-help','Chegada: '+fmt(v.chegada||v.horario)+(v.profissional?' · '+v.profissional:'')+(v.supervisor?' · Supervisor: '+v.supervisor:'')));
   if(v.proximo_contato)details.append(el('p','cap-note','Próximo contato: '+fmt(v.proximo_contato)));
   if(v.total_aceito!=null)details.append(el('p','cap-note','Valor aceito: '+money(v.total_aceito)));
   const host=el('div','one-at-detail-body');details.append(host);
   host.addEventListener('input',()=>{dirty=true});host.addEventListener('change',()=>{dirty=true});
   if(v.tipo==='chegada'){
    if(edit)host.append(button('Abrir ficha','primary',()=>run(host,'abrir_ficha',v.agendamento_id,{},null,unified)));
    else host.append(el('p','notice','Aguarde um profissional autorizado a abrir a ficha.'));
   }else if(v.tipo==='comercial'){
    await renderCommercialDetail(host,v,catalog.filter(x=>x.ativo),{ctx,rpc:neg,live:()=>live()&&ds===detailSeq,onSaved:async id=>{selected=id;await load('Registro salvo.')},saveMeasures:async(id,produtor)=>{const r=await unified('medidas',id,{produtor});if(!r.ok)throw Error('Não foi possível salvar.')}});
   }else{
    const n=msg('Carregando ficha…');host.append(n);
    try{const r=await unified('ficha',v.id);if(!live()||ds!==detailSeq||!host.isConnected)return;n.remove();
     renderReceiptDetail(host,r.visita,{ctx,edit,team:r.profissionais||[],run,navigate,unified:true,assume:v.pode_assumir?(box,id)=>run(box,'assumir',id,{},null,unified):null});
    }catch(e){if(host.isConnected)n.textContent=e.message||'Não foi possível consultar a ficha.'}
   }
  }
  drawTabs();drawList();if(current){const rows=rowsForQueue(),idx=rows.findIndex(x=>key(x)===selected);if(idx>=0){page=Math.floor(idx/30);drawList()}showDetail(current)}else clearDetail();
 }
 await load();
}
