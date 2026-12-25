import * as api from './auth.js?v=0.4.1';
import {el,add,button,field,formFields,localDay,isMinor,age,labelStatus,LABEL_RESULT} from './ficha-form.js?v=0.4.2';
const can=(ctx,...p)=>p.some(x=>ctx.permissions.has(x));
const fmt=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'—';
const time=v=>v?new Date(v).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}):'—';
const message=(text,ok=false)=>{const n=el('p','message'+(ok?' ok':''),text);n.role='status';return n};
const pane=title=>add(el('section','panel'),el('h2','cap-panel-title',title));
const toLocal=v=>v?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(v)).replace(' ','T'):'';
let unit='',day='',owner='',expanded=null;
export function resetRecepcao(){unit=day=owner='';expanded=null}
export async function renderRecepcao(root,ctx,navigate){
 if(!can(ctx,'recepcao.visualizar','atendimentos.visualizar'))return;
 if(owner!==ctx.profile.id){resetRecepcao();owner=ctx.profile.id;day=localDay()}
 if(!ctx.units.some(u=>u.id===unit))unit=ctx.units[0]?.id||'';
 if(!unit){root.append(message('Nenhuma unidade autorizada.'));return}
 let seq=0;
 const edit=can(ctx,'recepcao.editar'), start=can(ctx,'atendimentos.editar','atendimentos.cadastrar');
 const live=()=>ctx.active()&&root.isConnected;
 async function load(){
  const generation=++seq;root.replaceChildren(add(el('header','page-heading'),add(el('div'),el('h1','','Recepção e avaliações'),el('p','muted','Chegadas, fichas e encaminhamentos do dia.'))));
  const un=field('Unidade',{options:ctx.units.map(u=>[u.id,u.nome]),value:unit}),dt=field('Data',{type:'date',value:day,required:true});
  un.node.addEventListener('change',()=>{unit=un.node.value;expanded=null;load()});dt.node.addEventListener('change',()=>{if(dt.node.value){day=dt.node.value;expanded=null;load()}});
  const unitControl=add(el('div','unit-control'),un.wrap,button('Atualizar','secondary',load));const filters=add(el('div','filterbar'),dt.wrap);if(!ctx.mountUnitToolbar?.(unitControl))filters.append(unitControl);root.append(filters);
  const note=message('Consultando a recepção…');root.append(note);
  let data;
  try{data=await api.rpc('recepcao_lista',{p_unidade:unit,p_dia:day})}catch(e){if(live()&&generation===seq){note.textContent=e.message||'Não foi possível consultar a recepção.'}return}
  if(!live()||generation!==seq)return;note.remove();
  const visits=data.visitas||[],team=data.profissionais||[];
  const metrics=el('div','cap-metrics');
  for(const [title,count] of [['Agendados',visits.filter(v=>v.agendamento_id&&!['cancelado','reagendado','nao_compareceu'].includes(v.status)).length],['Presentes',visits.filter(v=>v.chegada).length],['Aguardando',visits.filter(v=>['recepcionado','preenchendo_ficha','ficha_recebida','aguardando_atendimento'].includes(v.status)).length],['Em atendimento',visits.filter(v=>v.status==='em_atendimento').length]])metrics.append(add(el('div','cap-metric'),el('span','muted',title),el('strong','',count)));
  root.append(metrics);
  const actions=el('div','actions');
  if(edit&&can(ctx,'recepcao.cadastrar')&&day===localDay())actions.append(button('Receber sem agendamento','primary',()=>walkIn(actions)));
  if(can(ctx,'agendamentos.visualizar'))actions.append(button('Agendamentos / faltas / remarcações','secondary',()=>navigate('agendamentos')));
  root.append(actions);
  async function run(host,action,id,dados={},after){
   if(host.dataset.busy)return;host.dataset.busy='1';
   const controls=[...host.querySelectorAll('button,input,select,textarea')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);
   const m=message('Salvando…');host.append(m);
   try{const result=await api.rpc('recepcao_acao',{p_unidade:unit,p_acao:action,p_id:id||null,p_dados:dados});if(!result?.ok)throw Error('Não foi possível salvar.');if(!live())return;
    if(after){m.remove();after(result)}else{expanded=result.id||id;await load()}
   }catch(e){if(host.isConnected){m.textContent=e.message||'Falha na solicitação. Atualize antes de repetir.'}}
   finally{delete host.dataset.busy;controls.forEach(([n,old])=>n.disabled=old)}
  }
  function walkIn(host){
   if(root.querySelector('.rec-walkin'))return;
   const name=field('Nome completo',{required:true,maxLength:160}),birth=field('Nascimento',{type:'date',required:true}),tel=field('Telefone / WhatsApp',{type:'tel',required:true,maxLength:30});birth.node.max=localDay();
   const f=add(el('form','panel rec-walkin'),el('h2','','Receber candidato sem agendamento'),el('p','muted','Se nome, nascimento e telefone coincidirem, o cadastro existente será reutilizado.'),add(el('div','cap-fields'),name.wrap,birth.wrap,tel.wrap));
   const save=el('button','primary','Confirmar chegada');save.type='submit';f.append(add(el('div','actions'),save,button('Cancelar','secondary',()=>f.remove())));
   f.addEventListener('submit',ev=>{ev.preventDefault();run(f,'avulso',null,{nome:name.node.value,nascimento:birth.node.value,telefone:tel.node.value})});host.after(f);
  }
  const p=pane('Agenda e recepção'),search=field('Buscar por nome ou telefone'),status=field('Status',{options:[['','Todos'],...['agendado','confirmado','compareceu','recepcionado','preenchendo_ficha','ficha_recebida','aguardando_atendimento','em_atendimento','concluido','nao_compareceu','cancelado','reagendado'].map(s=>[s,labelStatus(s)])]});p.append(add(el('div','filterbar'),search.wrap,status.wrap));
  const list=el('div','cap-records');p.append(list);root.append(p);
  function showList(){list.replaceChildren();const q=search.node.value.trim().toLowerCase();const rows=visits.filter(v=>(!status.node.value||v.status===status.node.value)&&(!q||v.nome.toLowerCase().includes(q)||String(v.telefone).includes(q)));
   if(!rows.length)list.append(el('p','empty','Nenhum candidato encontrado.'));
   for(const v of rows){
    const card=el('article','cap-record'),id=v.id||v.agendamento_id;
    card.append(add(el('div','cap-record-head'),add(el('div'),el('h3','',v.nome),el('p','muted',(v.horario?'Agendado '+time(v.horario):'Sem agendamento')+' · '+age(v.nascimento)+' anos'+(isMinor(v.nascimento)?' · Menor de idade':''))),el('span','status-pill',labelStatus(v.status))));
    card.append(el('p','cap-help','Chegada: '+fmt(v.chegada)+(v.profissional?' · Profissional: '+v.profissional:'')));
    if(!v.id){
     if(edit&&['confirmado','compareceu'].includes(v.status)&&day<=localDay())card.append(button('Confirmar chegada / abrir ficha','primary',()=>run(card,'chegada',v.agendamento_id)));
     if(v.status==='agendado')card.append(el('p','notice','Aguardando confirmação de presença em Agendamentos.'));
    }else{
     const b=button(expanded===id?'Fechar ficha':'Abrir ficha','secondary',()=>{expanded=expanded===id?null:id;showList()});card.append(b);
     if(expanded===id)renderReceiptDetail(card,v,{ctx,edit,team,run,navigate:(r,id)=>navigate(r,id,unit)});
    }
    list.append(card);
   }
  }

  search.node.addEventListener('input',showList);status.node.addEventListener('change',showList);showList();
 }
 await load();
}


export function renderReceiptDetail(card,v,{ctx,edit,team,run,navigate,unified=false,assume}){
   const box=el('section','ag-detail');card.append(box);
   box.append(el('p','cap-help','Nascimento: '+(v.nascimento||'').split('-').reverse().join('/')+' · Telefone cadastrado: '+(v.telefone||'—')+' · Recepção: '+v.recepcionista));
   const stage=v.status, canEdit=!v.bloqueado&&edit&&['recepcionado','preenchendo_ficha','ficha_recebida'].includes(stage), own=v.profissional_id===ctx.profile.id,canEval=can(ctx,'atendimentos.editar')&&own&&stage==='em_atendimento';
   if(unified&&stage==='aguardando_atendimento'&&assume)box.append(button('Assumir e iniciar atendimento','primary',()=>assume(box,v.id)));
   if(v.origem)box.append(el('p','muted','Preenchimento: '+(v.origem==='candidato'?'Candidato / responsável':'Recepção')));
   if(canEdit){
    const linkArea=el('div','rec-link'),displayLink=result=>{
     const url=new URL('ficha.html',location.href);url.hash=result.token;
     const a=el('a','secondary','Abrir ficha em nova aba');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
     const input=field('Link individual (válido por 2 horas)',{value:url.href});input.node.readOnly=true;
     linkArea.replaceChildren(message('Link gerado. Entregue somente ao candidato ou responsável. O link deixa de funcionar após envio, revogação ou expiração.',true),input.wrap,add(el('div','actions'),button('Copiar link','primary',async()=>{try{await navigator.clipboard.writeText(url.href);linkArea.append(message('Link copiado.',true))}catch{input.node.select();linkArea.append(message('Copie o endereço selecionado.'))}}),a,button('Revogar link','secondary',()=>run(box,'revogar',v.id))));
    };
    if(stage!=='ficha_recebida')box.append(add(el('div','actions'),button(v.token_ativo?'Gerar novo link (invalida anterior)':'Gerar link para candidato','secondary',()=>run(box,'link',v.id,{},displayLink)),...(v.token_ativo?[button('Revogar link ativo','secondary',()=>run(box,'revogar',v.id))]:[])),linkArea);
   }
   const form=el('form','rec-form'),ff=formFields({celular:v.telefone,...(v.ficha||{})},isMinor(v.nascimento),false,!canEdit);form.append(ff.container);
   let ck;
   if(isMinor(v.nascimento)){
    ck=el('input');ck.type='checkbox';ck.checked=!!v.responsavel_conferido;ck.disabled=!canEdit;form.append(add(el('label','check'),ck,el('span','','Conferi a identificação e o vínculo do responsável legal. Este registro não substitui a autorização aplicável.')));
   }
   if(canEdit){
    const save=el('button','primary','Validar ficha e liberar atendimento');save.type='submit';
    form.append(add(el('div','actions'),button('Salvar rascunho','secondary',()=>run(box,'rascunho',v.id,{ficha:ff.values()})),save));
    form.addEventListener('submit',ev=>{ev.preventDefault();if(ck&&!ck.checked){form.append(message('Confirme os dados do responsável antes de liberar.'));return}run(box,'validar',v.id,{ficha:ff.values(),responsavel_conferido:!!ck?.checked})});
   }
   if(unified&&!canEdit)box.append(add(el('details','rec-history'),el('summary','','Dados da ficha'),form));else box.append(form);
   if(edit&&['recepcionado','preenchendo_ficha','ficha_recebida','aguardando_atendimento'].includes(stage)){
    const desist=button('Registrar desistência na recepção','secondary',()=>{
     if(box.querySelector('.rec-desist'))return;
     const f=el('form','cap-inline-form rec-desist'),why=field('Justificativa',{type:'textarea',required:true,maxLength:2000}),ck=el('input');ck.type='checkbox';
     const save=el('button','primary','Confirmar desistência');save.type='submit';f.append(why.wrap,add(el('label','check'),ck,el('span','','Solicitou não receber novos contatos')),add(el('div','actions'),save,button('Cancelar','secondary',()=>f.remove())));
     f.addEventListener('submit',ev=>{ev.preventDefault();run(box,'desistir_recepcao',v.id,{justificativa:why.node.value,nao_contatar:ck.checked})});desist.after(f);
    });box.append(desist);
   }
   if(stage==='aguardando_atendimento'){
    if(edit&&!unified){const f=field('Encaminhar para',{options:[['','Selecione o profissional'],...team.map(t=>[t.id,t.nome])],value:v.profissional_id});box.append(add(el('div','filterbar'),f.wrap,button('Encaminhar','primary',()=>{if(!f.node.value){box.append(message('Selecione o profissional.'));return}run(box,'encaminhar',v.id,{profissional_id:f.node.value})})))}
    if(unified){
     if(!assume&&v.profissional)box.append(el('p','muted','Encaminhado a '+v.profissional+'.'));
     if(edit){const f=field('Encaminhar (opcional)',{options:[['','Selecione o profissional'],...team.map(t=>[t.id,t.nome])],value:v.profissional_id});box.append(add(el('details','rec-history'),el('summary','','Encaminhar a outro profissional'),add(el('div','filterbar'),f.wrap,button('Encaminhar','secondary',()=>{if(f.node.value)run(box,'encaminhar',v.id,{profissional_id:f.node.value})}))));}
    }else if(own&&can(ctx,'negociacao.editar'))box.append(button('Abrir atendimento comercial','primary',()=>navigate('atendimento',v.id)));
    else if(own&&can(ctx,'atendimentos.editar')&&can(ctx,'atendimentos.cadastrar'))box.append(button('Iniciar meu atendimento','primary',()=>run(box,'iniciar',v.id)));
   }
   if(stage==='em_atendimento'||stage==='concluido'){
    box.append(el('p','cap-help','Início: '+fmt(v.inicio)+' · Término: '+fmt(v.fim)));
    if(can(ctx,'atendimentos.visualizar')){
     const pf=formFields(v.produtor||{},false,true,!canEval||can(ctx,'negociacao.editar')),f=add(el('form','rec-form'),pf.container);box.append(f);
     if(canEval&&can(ctx,'negociacao.editar')&&!unified){box.append(button('Continuar atendimento comercial','primary',()=>navigate('atendimento',v.id)))}
     else if(canEval&&!can(ctx,'negociacao.editar')){
      const result=field('Resultado',{options:[['','Selecione'],...Object.entries(LABEL_RESULT)],required:true}),why=field('Justificativa / observações',{type:'textarea',maxLength:2000}),next=field('Próximo contato',{type:'datetime-local'});
      result.node.addEventListener('change',()=>{why.node.required=!!result.node.value&&result.node.value!=='fechamento';next.node.required=result.node.value==='retorno';next.wrap.hidden=result.node.value!=='retorno'});next.wrap.hidden=true;
      const finish=el('button','primary','Concluir atendimento');finish.type='submit';
      f.append(add(el('div','cap-fields'),result.wrap,why.wrap,next.wrap),add(el('div','actions'),button('Salvar anotações','secondary',()=>run(box,'avaliar',v.id,{produtor:pf.values()})),finish));
      f.addEventListener('submit',ev=>{ev.preventDefault();if(!confirm('Concluir o atendimento? O resultado ficará registrado no histórico.'))return;run(box,'concluir',v.id,{produtor:pf.values(),resultado:result.node.value,justificativa:why.node.value,proximo_contato:result.node.value==='retorno'&&next.node.value?next.node.value+'-03:00':null})});
     }
    }
    if(stage==='concluido')box.append(el('p','cap-note',LABEL_RESULT[v.resultado]||v.resultado||'Concluído'),...(v.justificativa?[el('p','cap-note',v.justificativa)]:[]),...(v.proximo_contato?[el('p','cap-note','Próximo contato: '+fmt(v.proximo_contato))]:[]));
   }
   const hist=add(el('details','rec-history'),el('summary','','Histórico da recepção'));
   for(const event of v.eventos||[])hist.append(el('p','cap-help',fmt(event.momento)+' · '+({chegada:'Chegada',avulso:'Chegada sem agendamento',rascunho:'Rascunho salvo',validar:'Ficha validada',link:'Link criado',revogar:'Link revogado',envio_candidato:'Ficha enviada pelo candidato',encaminhar:'Encaminhado',iniciar:'Início do atendimento',avaliar:'Anotações atualizadas',desistir_recepcao:'Desistência na recepção',concluir:'Conclusão'}[event.acao]||event.acao)+' · '+(event.usuario||'Candidato / responsável')));
   box.append(hist);
  }
