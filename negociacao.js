import * as api from './auth.js?v=0.4.1';
import {el,add,button,field,formFields,localDay,age,isMinor} from './ficha-form.js?v=0.4.2';
export const statuses={aguardando:'Aguardando atendimento',em_atendimento:'Em atendimento',aguardando_decisao:'Aguardando decisão',aguardando_responsavel:'Aguardando responsável',em_negociacao:'Proposta em negociação',recuperacao:'Aguardando supervisor',em_recuperacao:'Em recuperação',reabordagem:'Reabordagem futura',fechado:'Fechamento realizado',encerrado:'Encerrado',nao_contatar:'Não contatar'};
const labels={em_negociacao:'Em negociação',substituida:'Substituída',nao_aceita:'Não aceita',aceita:'Aceita'};
const actions={abrir:'Atendimento iniciado',notas:'Anotações salvas',proposta:'Proposta registrada',recusar_proposta:'Proposta recusada',resultado:'Resultado registrado',assumir:'Supervisor assumiu'};
const results={...Object.fromEntries(['fechado','aguardando_decisao','aguardando_responsavel','em_negociacao'].map(k=>[k,statuses[k]])),nao_fechou_valor:'Não fechou — valor',nao_fechou_interesse:'Não fechou — falta de interesse',nao_fechou_outros:'Não fechou — outros motivos',interrompido:'Atendimento interrompido',nao_contatar:'Solicitou não receber contatos'};
const money=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v)||0);
const fmt=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'—';
const status=s=>statuses[s]||s;
const msg=(s,ok=false)=>{const n=el('p','message'+(ok?' ok':''),s);n.role='status';return n};
const panel=s=>add(el('section','panel'),el('h2','cap-panel-title',s));
const can=(ctx,p)=>ctx.permissions.has(p);
const closed=s=>['fechado','encerrado','nao_contatar'].includes(s);
const numeric=(s,v,min=0,step='.01')=>{const f=field(s,{type:'number',value:String(v??''),required:true});f.node.min=min;f.node.step=step;return f};
const check=s=>{const i=el('input');i.type='checkbox';return {node:i,wrap:add(el('label','check'),i,el('span','',s))}};
const toLocal=v=>v?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(v)).replace(' ','T'):'';
export function proposalTotals(items,discount){const cents=items.reduce((a,i)=>a+Math.round(Number(i.valor_unitario)*100)*Number(i.quantidade),0);return {subtotal:cents/100,total:(cents-Math.round(Number(discount)*100))/100}}
let owner='',unit='',focus=null;
export function resetNegociacao(){owner=unit='';focus=null}
export function openNegociacao(id,selectedUnit){focus=id;if(selectedUnit)unit=selectedUnit}
export async function renderNegociacao(root,ctx){
 if(!can(ctx,'negociacao.visualizar'))return;
 if(owner!==ctx.profile.id){const selected=focus,selectedUnit=unit;resetNegociacao();focus=selected;unit=selectedUnit;owner=ctx.profile.id}
 if(!ctx.units.some(u=>u.id===unit))unit=ctx.units[0]?.id||'';
 if(!unit){root.append(msg('Nenhuma unidade autorizada.'));return}
 let from=localDay().slice(0,7)+'-01',to=localDay(),filter='',query='',personFilter='',seq=0;
 const live=()=>ctx.active()&&root.isConnected;
 const rpc=(acao,id=null,dados={})=>api.rpc('negociacao_acao',{p_unidade:unit,p_acao:acao,p_id:id,p_dados:dados});
 async function load(saved=''){
  if(!live())return;
  const gen=++seq;
  root.replaceChildren(add(el('header','page-heading'),add(el('div'),el('h1','','Atendimento e negociação'),el('p','muted','Atenda os candidatos liberados, registre propostas e acompanhe os retornos.'))));
  const u=field('Unidade',{options:ctx.units.map(x=>[x.id,x.nome]),value:unit}),ini=field('Fechamentos desde',{type:'date',value:from}),end=field('Até',{type:'date',value:to});
  u.node.addEventListener('change',()=>{unit=u.node.value;focus=null;load()});
  ini.node.addEventListener('change',()=>{if(ini.node.value){from=ini.node.value;load()}});
  end.node.addEventListener('change',()=>{if(end.node.value){to=end.node.value;load()}});
  const unitControl=add(el('div','unit-control'),u.wrap,button('Atualizar','secondary',()=>load()));const filters=add(el('div','filterbar'),ini.wrap,end.wrap);if(!ctx.mountUnitToolbar?.(unitControl))filters.append(unitControl);root.append(filters);
  const wait=msg('Consultando atendimentos…');root.append(wait);
  let data,catalog;
  try{[data,catalog]=await Promise.all([rpc('lista',null,{inicio:from,fim:to}),api.rpc('negociacao_catalogo')])}catch(e){if(live()&&gen===seq)wait.textContent=e.message;return}
  if(!live()||gen!==seq)return;wait.remove();if(saved)root.append(msg(saved,true));
  const metrics=el('div','cap-metrics');
  function drawMetrics(){
   metrics.replaceChildren();const scoped=data.filter(v=>!personFilter||v.profissional_id===personFilter);
   const period=scoped.filter(v=>v.inicio&&localDay(new Date(v.inicio))>=from&&localDay(new Date(v.inicio))<=to);
   const wins=period.filter(v=>v.status==='fechado');
   for(const [k,val] of [['Aguardando',scoped.filter(v=>v.status==='aguardando').length],['Em atendimento',scoped.filter(v=>v.status==='em_atendimento').length],['Em acompanhamento',scoped.filter(v=>!closed(v.status)&&!['aguardando','em_atendimento'].includes(v.status)).length],['Atendimentos no período',period.length],['Fechamentos no período',wins.length],['Encerrados sem fechamento',period.filter(v=>['encerrado','nao_contatar'].includes(v.status)).length],['Conversão no período',period.length?(100*wins.length/period.length).toFixed(1)+'%':'—'],['Ticket médio contratado',wins.length?money(wins.reduce((s,v)=>s+Number(v.total_aceito),0)/wins.length):'—']])metrics.append(add(el('div','cap-metric'),el('span','muted',k),el('strong','',val)));
  }
  drawMetrics();root.append(metrics,el('p','muted cap-help','Pendências de qualquer data permanecem na fila. Indicadores consideram os atendimentos iniciados no período selecionado.'));
  const p=panel('Fila e histórico'),search=field('Buscar candidato',{value:query}),st=field('Situação',{options:[['','Todas'],...Object.entries(statuses)],value:filter});
  const people=[...new Map(data.filter(v=>v.profissional_id).map(v=>[v.profissional_id,v.profissional])).entries()];
  const prof=field('Profissional',{options:[['','Todos'],...people],value:personFilter});
  p.append(add(el('div','filterbar'),search.wrap,st.wrap,prof.wrap));const list=el('div','cap-records');p.append(list);root.append(p);
  const activeCatalog=catalog.filter(x=>x.ativo);
  function draw(){
   list.replaceChildren();
   const shown=data.filter(v=>(!filter||filter===v.status)&&(!personFilter||personFilter===v.profissional_id)&&v.nome.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
   if(!shown.length)list.append(el('p','empty','Nenhum candidato nesta seleção.'));
   for(const v of shown){
    const card=el('article','cap-record');
    card.append(add(el('div','cap-record-head'),add(el('div'),el('h3','',v.nome),el('p','muted',age(v.nascimento)+' anos · '+(v.profissional||'Não encaminhado')+(v.supervisor?' · Supervisor: '+v.supervisor:''))),el('span','status-pill',status(v.status))));
    card.append(el('p','cap-help','Chegada: '+fmt(v.chegada)+(v.proximo_contato?' · Retorno: '+fmt(v.proximo_contato):'')+(v.total_aceito!=null?' · Valor aceito: '+money(v.total_aceito):'')));
    const details=el('div','ag-detail');details.hidden=focus!==v.id;
    card.append(button(focus===v.id?'Fechar detalhes':'Abrir atendimento','secondary',()=>{focus=focus===v.id?null:v.id;draw()}),details);list.append(card);
    if(focus===v.id)renderCommercialDetail(details,v,activeCatalog,{ctx,rpc,live,onSaved:async id=>{focus=id;await load('Registro salvo.')}});
   }
  }
  search.node.addEventListener('input',()=>{query=search.node.value;draw()});st.node.addEventListener('change',()=>{filter=st.node.value;draw()});prof.node.addEventListener('change',()=>{personFilter=prof.node.value;drawMetrics();draw()});draw();
 }
 await load();
}

export async function renderCommercialDetail(host,summary,catalog,{ctx,rpc,live,onSaved,saveMeasures}){
  host.append(msg('Carregando ficha e negociação…'));
  let v;try{v=await rpc('detalhe',summary.id)}catch(e){if(host.isConnected)host.replaceChildren(msg(e.message));return}
  if(!host.isConnected||!live())return;host.replaceChildren();
  const own=v.profissional_id===ctx.profile.id,supervisor=can(ctx,'negociacao.recuperar'),assigned=v.supervisor_id===ctx.profile.id;
  const mayEdit=v.aberta&&((own&&can(ctx,'negociacao.editar')&&['em_atendimento','aguardando_decisao','aguardando_responsavel','em_negociacao'].includes(v.status))||(supervisor&&assigned&&['em_recuperacao','reabordagem'].includes(v.status)));
  async function save(form,acao,dados={}){
   if(form.dataset.busy)return;form.dataset.busy='1';
   const all=[...form.querySelectorAll('button,input,textarea,select')].map(n=>[n,n.disabled]);for(const [n] of all)n.disabled=true;
   const n=msg('Salvando…');form.append(n);
   try{const r=await rpc(acao,v.id,dados);if(!r?.ok)throw Error('Não foi possível salvar.');if(live())await onSaved(v.id);}catch(e){if(form.isConnected)n.textContent=e.message||'Falha ao salvar.'}finally{delete form.dataset.busy;for(const [node,disabled] of all)node.disabled=disabled}
  }
  host.append(el('p','cap-help','Captação: '+(v.local||'—')+' · Captador: '+(v.captador||'—')+' · Agendamento: '+fmt(v.horario)));
  if(v.bloqueado)host.append(msg('Contato indisponível ou bloqueado. Não realizar nova abordagem.'));
  else if(v.telefone)host.append(el('p','cap-help',(isMinor(v.nascimento)?'Contato do responsável: ':'Telefone: ')+v.telefone));
  if(v.motivo)host.append(el('p','cap-note',v.motivo));
  const ficha=add(el('details','rec-history'),el('summary','','Ficha de avaliação e dados do candidato'),formFields(v.ficha||{},isMinor(v.nascimento),false,true).container);
  if(isMinor(v.nascimento))ficha.append(el('p','muted',v.responsavel_conferido?'Responsável conferido na recepção.':'Responsável ainda não conferido.'));
  host.append(ficha);
  const contatos=add(el('details','rec-history'),el('summary','','Histórico de contatos'));
  for(const c of v.contatos||[])contatos.append(el('p','cap-help',fmt(c.data)+' · '+c.canal+' · '+c.resultado+(c.observacoes?' · '+c.observacoes:'')));
  if(!v.contatos?.length)contatos.append(el('p','muted','Sem contatos registrados.'));host.append(contatos);
  if(!v.aberta&&own&&can(ctx,'negociacao.editar'))host.append(button('Iniciar atendimento comercial','primary',()=>save(host,'abrir')));
  if(v.status==='recuperacao'&&supervisor&&!own&&(!v.supervisor_id||assigned))host.append(button('Assumir recuperação','primary',()=>save(host,'assumir')));
  if(v.aberta){
   const note=field('Serviços apresentados, interesses, objeções e observações',{type:'textarea',value:v.notas||'',maxLength:4000});note.node.disabled=!mayEdit;
   const notes=panel('Anotações comerciais'),form=el('form','rec-form');form.append(note.wrap);
   const pf=formFields(v.produtor||{},false,true,!(mayEdit&&v.status==='em_atendimento'));
   const produc=add(el('details','rec-history'),el('summary','','Medidas e anotações do produtor'),pf.container);form.append(produc);
   if(mayEdit){const b=el('button','secondary','Salvar anotações');b.type='submit';form.append(b);form.addEventListener('submit',ev=>{ev.preventDefault();save(form,'notas',{notas:note.node.value,...(v.status==='em_atendimento'?{produtor:pf.values()}: {})})})}
   notes.append(form);host.append(notes);
   const proposals=panel('Histórico de propostas');
   for(const pr of v.propostas||[]){
    const card=add(el('div','cap-record'),add(el('div','cap-record-head'),add(el('div'),el('strong','','Proposta '+String(pr.numero).padStart(3,'0')),el('p','muted',fmt(pr.criado_em)+' · '+pr.autor)),el('span','status-pill',labels[pr.status]||pr.status)));
    for(const i of pr.itens||[])card.append(el('p','cap-help',i.quantidade+' × '+i.nome+' · '+money(i.valor_unitario)+' = '+money(i.total)));
    card.append(el('p','cap-help','Subtotal '+money(pr.subtotal)+' · Desconto '+money(pr.desconto)),el('strong','',money(pr.total)),el('p','cap-help','Entrada: '+money(pr.entrada)+' · Parcelas: '+pr.parcelas+' · '+pr.pagamento));
    if(pr.observacoes)card.append(el('p','cap-help',pr.observacoes));
    if(mayEdit&&pr.status==='em_negociacao'){
     const reject=field('Motivo da recusa',{type:'textarea',required:true,maxLength:2000}),f=el('form','rec-form'),b=el('button','secondary','Registrar recusa');b.type='submit';f.append(reject.wrap,b);f.addEventListener('submit',ev=>{ev.preventDefault();save(f,'recusar_proposta',{proposta_id:pr.id,justificativa:reject.node.value})});card.append(add(el('details','rec-history'),el('summary','','Registrar recusa da proposta'),f));
    }
    proposals.append(card);
   }
   if(!v.propostas?.length)proposals.append(el('p','empty','Nenhuma proposta registrada.'));
   host.append(proposals);
   if(mayEdit&&!((v.status!=='em_atendimento')&&v.bloqueado))host.append(proposalForm(catalog,save));
   if(mayEdit){
    const outcomes={...results,...(assigned?{reabordagem:'Programar reabordagem futura',encerrado:'Encerrar após análise'}:{})};
    const result=field('Resultado do atendimento',{options:[['','Selecione'],...Object.entries(outcomes)],required:true});
    const why=field('Justificativa / observações',{type:'textarea',maxLength:2000}),next=field('Próximo contato',{type:'datetime-local',value:toLocal(v.proximo_contato)});
    const accepted=field('Proposta aceita',{options:[['','Selecione'],...(v.propostas||[]).filter(p=>p.status==='em_negociacao').map(p=>[p.id,'Proposta '+String(p.numero).padStart(3,'0')+' · '+money(p.total)])]});
    const guardian=check('Responsável legal presente e de acordo com o fechamento (contrato ainda será formalizado).');
    const form=el('form','rec-form'),b=el('button','primary','Registrar resultado');b.type='submit';
    const sync=()=>{const r=result.node.value,follow=['aguardando_decisao','aguardando_responsavel','em_negociacao','reabordagem'].includes(r);why.node.required=r!==''&&r!=='fechado';next.node.required=follow;next.wrap.hidden=!follow;accepted.node.required=r==='fechado';accepted.wrap.hidden=r!=='fechado';guardian.wrap.hidden=r!=='fechado'||!isMinor(v.nascimento);guardian.node.required=!guardian.wrap.hidden};
    result.node.addEventListener('change',sync);sync();
    form.append(result.wrap,why.wrap,next.wrap,accepted.wrap,guardian.wrap,b);
    form.addEventListener('submit',ev=>{ev.preventDefault();const r=result.node.value;if(!confirm(r==='fechado'?'Confirmar fechamento comercial? O contrato ainda deverá ser formalizado.':'Registrar este resultado no histórico?'))return;save(form,'resultado',{resultado:r,justificativa:why.node.value,proximo_contato:next.wrap.hidden?null:next.node.value+'-03:00',proposta_id:accepted.wrap.hidden?null:accepted.node.value,responsavel_presente:guardian.node.checked})});
    host.append(add(panel('Resultado e continuidade'),form));
   }
   if(v.status==='fechado'){
    host.append(msg('Fechamento registrado. Encaminhamento para o módulo de contratos; nenhum contrato foi emitido.',true));
    if(saveMeasures&&((own&&can(ctx,'negociacao.editar'))||(assigned&&supervisor))){
     const pf=formFields(v.produtor||{},false,true,false),f=el('form','rec-form'),b=el('button','primary','Salvar medidas opcionais');b.type='submit';
     f.append(pf.container,b);f.addEventListener('submit',async ev=>{ev.preventDefault();if(b.disabled)return;b.disabled=true;try{await saveMeasures(v.id,pf.values());if(live())await onSaved(v.id)}catch(e){f.append(msg(e.message||'Não foi possível salvar.'))}finally{b.disabled=false}});
     host.append(add(el('details','rec-history'),el('summary','','Complementar medidas após fechamento (opcional)'),f));
    }
   }
   const history=add(el('details','rec-history'),el('summary','','Histórico da negociação'));
   for(const ev of v.eventos||[])history.append(el('p','cap-help',fmt(ev.momento)+' · '+ev.ator+' · '+(actions[ev.acao]||ev.acao)+(ev.detalhe?' · '+ev.detalhe:'')));
   host.append(history);
  }
 }

function proposalForm(catalog,save){
 const p=panel('Nova proposta'),form=el('form','rec-form'),items=el('div','cap-records');
 const choice=field('Serviço do catálogo',{options:[['','Serviço personalizado'],...catalog.map(x=>[x.id,(x.categoria?x.categoria+' · ':'')+x.nome])]}),addBtn=button('Adicionar serviço','secondary',()=>{const selected=catalog.find(x=>x.id===choice.node.value);addItem(selected)});
 const discount=numeric('Desconto (R$)',0),entry=numeric('Entrada (R$)',0),installments=numeric('Quantidade de parcelas',1,1,'1');
 installments.node.max=120;
 const payment=field('Forma / condição de pagamento',{required:true,maxLength:250}),obs=field('Observações da proposta',{type:'textarea',maxLength:2000});
 const preview=el('p','cap-note'),lines=[];
 function values(){return lines.map(x=>({servico_id:x.service||null,nome:x.name.node.value,quantidade:Number(x.qty.node.value),valor_unitario:Number(x.price.node.value)}))}
 function update(){const t=proposalTotals(values(),discount.node.value);preview.textContent='Subtotal: '+money(t.subtotal)+' · Total negociado: '+money(t.total)}
 function addItem(s){const row=el('div','cap-record'),name=field('Serviço',{value:s?.nome,required:true,maxLength:160}),qty=numeric('Quantidade',1,1,'1'),price=numeric('Valor unitário (R$)',s?.valor_referencia??'',0),line={name,qty,price,service:s?.id};name.node.readOnly=!!s;qty.node.max=10000;price.node.max=999999999;
  for(const f of [qty,price])f.node.addEventListener('input',update);
  row.append(add(el('div','cap-fields'),name.wrap,qty.wrap,price.wrap),button('Remover serviço','secondary',()=>{lines.splice(lines.indexOf(line),1);row.remove();update()}));lines.push(line);items.append(row);update();
 }
 discount.node.addEventListener('input',update);
 const b=el('button','primary','Salvar proposta');b.type='submit';
 form.append(add(el('div','filterbar'),choice.wrap,addBtn),items,add(el('div','cap-fields'),discount.wrap,entry.wrap,installments.wrap,payment.wrap),obs.wrap,preview,b);
 form.addEventListener('submit',ev=>{ev.preventDefault();if(!lines.length){form.append(msg('Adicione pelo menos um serviço.'));return}
  const total=proposalTotals(values(),discount.node.value).total;if(total<0||Number(entry.node.value)>total){form.append(msg('Confira o desconto e a entrada.'));return}
  save(form,'proposta',{itens:values(),desconto:Number(discount.node.value),entrada:Number(entry.node.value),parcelas:Number(installments.node.value),pagamento:payment.node.value,observacoes:obs.node.value});
 });
 p.append(form);update();return p;
}
export async function renderCatalogo(root,ctx){
 const list=panel('Catálogo de serviços'),formHost=el('div');root.append(list,formHost);
 const canEdit=can(ctx,'configuracoes.editar'),canCreate=can(ctx,'configuracoes.cadastrar');
 let data=await api.rpc('negociacao_catalogo');
 if(!ctx.active()||!root.isConnected)return;
 const search=field('Buscar serviço'),records=el('div','cap-records');list.append(add(el('div','filterbar'),search.wrap,...(canCreate?[button('+ Novo serviço','primary',()=>edit())]:[])),records);
 function draw(){
  records.replaceChildren();const q=search.node.value.toLowerCase();
  for(const s of data.filter(s=>[s.nome,s.categoria,s.descricao].some(v=>String(v||'').toLowerCase().includes(q)))){
   const row=add(el('article','cap-record'),add(el('div','cap-record-head'),add(el('div'),el('h3','',s.nome),el('p','muted',s.categoria||'Sem categoria')),el('span','status-pill',s.ativo?'Ativo':'Inativo')));
   if(s.descricao)row.append(el('p','cap-help',s.descricao));row.append(el('p','cap-help',s.valor_referencia===null?'Preço livre, sem referência':'Referência: '+money(s.valor_referencia)));
   if(canEdit)row.append(button('Editar serviço','secondary',()=>edit(s)));records.append(row);
  }
  if(!records.children.length)records.append(el('p','empty','Nenhum serviço encontrado.'));
 }
 function edit(s={}){
  const nm=field('Nome do serviço',{value:s.nome,required:true,maxLength:160}),cat=field('Categoria',{value:s.categoria,maxLength:120}),desc=field('Descrição',{value:s.descricao,type:'textarea',maxLength:2000}),val=numeric('Valor de referência (R$)',s.valor_referencia??'');
  val.node.required=false;val.node.max=999999999;
  const active=check('Serviço ativo no catálogo');active.node.checked=s.ativo!==false;
  const f=el('form','rec-form'),b=el('button','primary','Salvar serviço');b.type='submit';
  f.append(add(el('div','cap-fields'),nm.wrap,cat.wrap,val.wrap),desc.wrap,active.wrap,add(el('div','actions'),b,button('Cancelar','secondary',()=>formHost.replaceChildren())));
  f.addEventListener('submit',async ev=>{ev.preventDefault();if(b.disabled)return;b.disabled=true;try{
   const payload={id:s.id||null,nome:nm.node.value,categoria:cat.node.value,descricao:desc.node.value,valor_referencia:val.node.value===''?null:Number(val.node.value),ativo:active.node.checked};
   data=await api.rpc('negociacao_catalogo',{p_dados:payload});if(!ctx.active()||!formHost.isConnected)return;formHost.replaceChildren(msg('Serviço salvo.',true));draw();
  }catch(e){f.append(msg(e.message))}finally{b.disabled=false}});
  formHost.replaceChildren(add(panel(s.id?'Editar serviço':'Novo serviço'),f));formHost.scrollIntoView({block:'nearest'});
 }
 search.node.addEventListener('input',draw);draw();
}

