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
 get textContent(){return this._children.map(x=>x.textContent).join('')}
 set textContent(s){this.replaceChildren(new T(s))}
 append(...children){for(let c of children){if(typeof c==='string')c=new T(c);c.parentNode=this;this._children.push(c)}}
 replaceChildren(...children){for(const c of this._children)c.parentNode=null;this._children=[];this.append(...children)}
 setAttribute(k,v){this.attributes[k]=String(v)}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
 async fire(k){for(const fn of this.listeners[k]||[])await fn({preventDefault(){}});await new Promise(r=>setTimeout(r,0))}
 querySelectorAll(s){const tags=s.split(',').map(t=>t.trim().toUpperCase());return descend(this).filter(x=>tags.includes(x.tagName))}
 querySelector(s){if(s.startsWith('.'))return descend(this).find(x=>x.className.split(' ').includes(s.slice(1)))||null;return this.querySelectorAll(s)[0]||null}
 reportValidity(){return true}
 scrollIntoView(){} focus(){}
 reset(){for(const n of this.querySelectorAll('input,select,textarea')){n.value=n.tagName==='SELECT'?(n._children[0]?.value||''):'';n.checked=false}}
 remove(){if(this.parentNode){const p=this.parentNode;p._children=p._children.filter(x=>x!==this);this.parentNode=null}}
}
function descend(n){return n._children.flatMap(x=>x instanceof N?[x,...descend(x)]:[])}
const root=new N('main');globalThis.document={createElement:t=>new N(t)};
const user='fake-user',unit='fake-unit',local='fake-local',cap='fake-cap';
const loc={id:local,unidade_id:unit,nome_local:'Local fictício',identificacao_unidade:'Centro',cidade:'Sorocaba',estado:'SP',tipo_local:'evento',ativo:true};
const exportSample={nome_completo:'Talento fictício',idade:20,telefone:'15999999990',local_nome:'Local fictício',observacoes:'Contato inicial',tipo:'primeira'};
let exported=[exportSample,{...exportSample,nome_completo:'Menor fictício',idade:15,telefone:'15999999991',responsavel:'Responsável fictício',tipo:'reabordagem'}];
let reply='cadastrado';const payloads=[];const requests=[];
let teamRows=[{id:cap,pessoa_id:'fake-person',captador_id:user,data_captacao:'2026-12-23T12:00:00Z',status:'agendado',pessoa:{id:'fake-person',nome_completo:'Talento fictício',data_nascimento:'2000-01-01',telefone:'15999999990',ativo:true,consentimentos:[]},local:loc}];
let deletionPreview={resultado:'previsao',permitido:true,bloqueios:[],tipo:'primeira',status:'agendado',excluir_pessoa:true,contagens:{captacoes:2,reabordagens:1,contatos:1,agendamentos:2},confirmacao:'fake-token'};
let deletionChange=false;
globalThis.fetch=async(url,o)=>{
 const path=new URL(url).pathname;const body=o.body?JSON.parse(o.body):null;requests.push([path,o.method,body]);
 if(path.includes('/auth/v1/token'))return Response.json({access_token:'teste',refresh_token:'teste-refresh',expires_in:3600});
 if(path.endsWith('/locais_captacao'))return Response.json(o.method==='POST'?[{...loc,...body}]:[loc]);
 if(path.endsWith('/registrar_captacao')){payloads.push(body.p_dados);return Response.json({resultado:reply,reabordagem_disponivel:true,captacao_id:cap})}
 if(path.endsWith('/excluir_captacao')){
  if(body.p_acao==='prever')return Response.json(deletionPreview);
  if(deletionChange){deletionChange=false;deletionPreview={...deletionPreview,contagens:{...deletionPreview.contagens,contatos:2},confirmacao:'updated-token'};return Response.json({...deletionPreview,resultado:'alterado'});}
  assert.equal(body.p_confirmacao,deletionPreview.confirmacao);
  teamRows=[];return Response.json({resultado:'excluido'});
 }
 if(path.endsWith('/desktop_captacao'))return Response.json({resumo:{total:teamRows.length,reabordagens:0,agendamentos:teamRows.length,comparecimentos:0,fechamentos:0,contratos:0,nao_contatadas:0,aguardando:0,responderam:teamRows.length},equipe:[{captador_id:user,nome:'Captadora fictícia',total:teamRows.length,agendamentos:teamRows.length,comparecimentos:0,fechamentos:0}],locais:[{local_captacao_id:local,nome:'Local fictício',total:teamRows.length,agendamentos:teamRows.length,comparecimentos:0,fechamentos:0}],quantidade:teamRows.length,registros:teamRows.map(r=>({id:r.id,situacao:'agendado',tentou:true}))});
 if(path.endsWith('/desktop_historico_captacao'))return Response.json({eventos:[{data:'2026-12-23T12:00:00Z',tipo:'contato',situacao:'respondeu',motivo:'Teste'}]});
 if(path.endsWith('/captacoes'))return Response.json(teamRows);
 if(path.endsWith('/consultar_equipe'))return Response.json([{id:user,nome_completo:'Captadora fictícia'}]);
 if(path.endsWith('/mobile_resultados'))return Response.json({total:3,reabordagens:1,tentativas:2,contatos:1,agendamentos:1,comparecimentos:0,avaliacoes:0,fechamentos:0,contratos:0,situacoes:{nao_abordado:1,aguardando_resposta:1,agendado:1}});
 if(path.endsWith('/mobile_situacoes'))return Response.json([{captacao_id:cap,situacao:'agendado',whatsapp_solicitado:false}]);
 if(path.endsWith('/mobile_whatsapp_lista'))return Response.json({registros:[{...exportSample,captacao_id:cap}],omitidos:0});
 if(path.endsWith('/mobile_whatsapp_registrar'))return Response.json({registrados:body.p_ids.length});
 if(path.endsWith('/lista_whatsapp_captacoes'))return Response.json({registros:exported,omitidos:1});
 if(path.endsWith('/minhas_captacoes'))return Response.json([{captacao_id:cap,nome_completo:'Talento fictício',idade:20,telefone:'15999999990',data_captacao:'2026-12-23T12:00:00Z',status:'agendado',tipo:'primeira',local_nome:'Local fictício'}]);
 if(path.endsWith('/resumo_minhas_captacoes'))return Response.json({primeiras:1,reabordagens:0,agendados:1,compareceram:0,contratados:0,conversao_contratos:0});
 if(path.endsWith('/captacoes_solicitacoes_correcao'))return Response.json([{id:'fake-correction'}]);
 return Response.json([]);
};
const api=await import('../auth.js?v=0.4.1');const mod=await import('../captacao.js?v=0.6.3');await api.login('teste','ficticia',false);
const context={profile:{id:user,nome_completo:'Captadora fictícia'},permissions:new Set(['captacao.visualizar','captacao.cadastrar']),units:[{id:unit,nome:'Sorocaba'}],roles:[{nome:'captador'}],active:()=>true};
const find=(predicate)=>descend(root).find(predicate);
const input=name=>find(n=>n.name===name);
const button=label=>find(n=>n.tagName==='BUTTON'&&n.textContent===label);
const form=()=>find(n=>n.tagName==='FORM');
const fill=(name,v)=>input(name).value=v;
async function makeData(date){
 fill('local',local);await input('local').fire('change');fill('nome','Talento fictício');fill('nascimento',date);await input('nascimento').fire('input');fill('telefone','15999999990');
}
await mod.renderCaptacao(root,context,'nova');
for(const name of ['autorizacao','versao_termo','metodo_obtencao','referencia_evidencia'])assert.equal(input(name),undefined);
assert.equal(input('telefone').inputMode,'numeric');
fill('telefone','1');await input('telefone').fire('input');assert.equal(input('telefone').value,'(1');
fill('telefone','(15');await input('telefone').fire('input');assert.equal(input('telefone').value,'(15');
fill('telefone','+55 (15) 99999-9990');await input('telefone').fire('input');assert.equal(input('telefone').value,'(15) 99999-9990');
fill('telefone','15999999990');await input('telefone').fire('blur');assert.equal(input('telefone').value,'(15) 99999-9990');
await makeData('2000-01-01');
fill('telefone','(15) 123');await input('telefone').fire('input');const count=payloads.length;await form().fire('submit');assert.equal(payloads.length,count);
fill('telefone','(15) 12345-67890');await input('telefone').fire('input');await form().fire('submit');assert.equal(payloads.length,count);
await makeData('2015-01-01');
assert.equal(input('responsavel').required,true);
fill('responsavel','Responsável fictício');fill('parentesco','mae');fill('telefone_responsavel','+55 (15) 99999-9991');await input('telefone_responsavel').fire('input');
assert.equal(input('telefone_responsavel').value,'(15) 99999-9991');
await form().fire('submit');
assert.equal(payloads.at(-1).telefone_responsavel,'15999999991');
for(const prop of ['autorizacao','versao_termo','metodo_obtencao','referencia_evidencia'])assert(!Object.hasOwn(payloads.at(-1),prop));
assert.equal(payloads.at(-1).nome_responsavel,'Responsável fictício');
assert.equal(input('local').value,local);
assert(root.textContent.includes('Captação salva com sucesso'));
await makeData('2000-01-01');assert.equal(input('responsavel').disabled,true);reply='duplicidade_exata';await form().fire('submit');
assert(button('Registrar reabordagem'));reply='reabordagem_registrada';await button('Registrar reabordagem').fire('click');
assert.equal(payloads.at(-1).acao,'reabordar');
await makeData('2000-01-01');reply='possivel_duplicidade';await form().fire('submit');
reply='telefone_repetido';await button('Confirmar pessoa diferente').fire('click');
reply='cadastrado';await button('Confirmar telefone compartilhado').fire('click');
assert(payloads.at(-1).confirmar_duplicidade&&payloads.at(-1).confirmar_telefone_repetido);
await mod.renderCaptacao(root,context,'minhas');
assert(root.textContent.includes('Talento fictício'));
assert.equal(find(n=>n.tagName==='A').textContent,'(15) 99999-9990');
assert.equal(find(n=>n.tagName==='A').href,'https://wa.me/5515999999990');
assert(!button('Locais'));assert(!button('Carteira da equipe'));
assert(!requests.some(([p])=>p.endsWith('/lista_whatsapp_captacoes')));
let opened='';window.location={assign:url=>{opened=url}};
await button('Enviar lista pelo WhatsApp').fire('click');
assert(opened.startsWith('https://wa.me/?text='));
assert(decodeURIComponent(opened).includes('enviando 1 captação'));
assert(requests.some(([p,,b])=>p.endsWith('/mobile_whatsapp_lista')&&b.p_dia===mod.today()));
assert(!input('lista_whatsapp'));
await button('Ver detalhes').fire('click');
await button('Ver histórico').fire('click');
assert(root.textContent.includes('Motivo: Teste'));
await button('Solicitar correção').fire('click');const correction=find(n=>n.tagName==='TEXTAREA');correction.value='Corrigir nome de teste';
await find(n=>n.className==='cap-inline-form').fire('submit');
assert(requests.some(([path,method,body])=>path.endsWith('/captacoes_solicitacoes_correcao')&&method==='POST'&&body.captacao_id===cap));
assert(button('Meus resultados'));
await mod.renderCaptacao(root,context,'resultados');assert(root.textContent.includes('Pessoas captadas3'));assert(!button('Visão geral'));assert(!button('Carteira da equipe'));
const adm={...context,roles:[{nome:'administrador'}],permissions:new Set([...context.permissions,'captacao.editar'])};
await mod.renderCaptacao(root,{...adm,roles:[{nome:'gestor'}]},'equipe');await button('Ver detalhes').fire('click');assert(!button('Excluir'));
await mod.renderCaptacao(root,adm,'visao');assert(root.textContent.includes('Desempenho da equipe'));assert(root.textContent.includes('Resultados por local'));assert(root.textContent.includes('Pessoas captadas1'));
await mod.renderCaptacao(root,adm,'equipe',{period:'semana',p_captador:user,p_metrica:'agendamentos'});assert(requests.some(([p,,b])=>p.endsWith('/desktop_captacao')&&b.p_captador===user&&b.p_metrica==='agendamentos'));await button('Ver detalhes').fire('click');assert(button('Corrigir cadastro'));assert(button('Excluir'));
await button('Excluir').fire('click');
assert(root.textContent.includes('Contatos realizados'));
assert(root.textContent.includes('Agendamentos'));
assert(root.textContent.includes('A exclusão é permanente'));
assert(button('Excluir definitivamente'));
await button('Cancelar').fire('click');
assert(!button('Excluir definitivamente'));
assert(!requests.some(([path,method,body])=>path.endsWith('/excluir_captacao')&&body.p_acao==='excluir'));
deletionPreview={...deletionPreview,permitido:false,bloqueios:['fechamento']};
await button('Excluir').fire('click');assert(root.textContent.includes('Exclusão bloqueada'));assert(!button('Excluir definitivamente'));
await button('Fechar').fire('click');
deletionPreview={...deletionPreview,permitido:true,bloqueios:[]};
await button('Excluir').fire('click');deletionChange=true;await button('Excluir definitivamente').fire('click');
assert(root.textContent.includes('Os dados vinculados mudaram'));
assert(button('Excluir definitivamente'));
await button('Excluir definitivamente').fire('click');
assert(root.textContent.includes('Captação excluída com sucesso'));
assert(root.textContent.includes('Nenhuma captação encontrada'));
assert(requests.some(([path,method,body])=>path.endsWith('/excluir_captacao')&&body.p_confirmacao==='updated-token'));
await mod.renderCaptacao(root,adm,'locais');assert(button('+ Cadastrar local'));await button('+ Cadastrar local').fire('click');
const setLabel=(label,value)=>{const l=find(n=>n.tagName==='LABEL'&&n.textContent.startsWith(label));l._children.find(x=>x instanceof N).value=value};
setLabel('Nome do estabelecimento','Local teste');setLabel('Tipo','evento');
await form().fire('submit');
assert(requests.some(([path,method,body])=>path.endsWith('/locais_captacao')&&method==='POST'&&body.nome_local==='Local teste'));
console.log('PASS: fluxo simulado de captação de menor, duplicidade, reabordagem, telefone compartilhado, consulta própria, correção e local administrativo.');


root.replaceChildren();await mod.renderCaptacaoMobile(root,context,'nova',()=>{});
assert(root.textContent.includes('Nova captação'));assert(button('Salvar captação'));
root.replaceChildren();await mod.renderCaptacaoMobile(root,context,'minhas',()=>{});
assert(root.textContent.includes('Agendada — aguardando visita'));assert(root.textContent.includes('WhatsApp: ainda não solicitado'));
assert(!button('Excluir'));assert(!input('lista_whatsapp'));
opened='';window.location={assign:url=>{opened=url}};
await button('Enviar WhatsApp').fire('click');
assert(opened.startsWith('https://wa.me/?text='));assert(decodeURIComponent(opened).includes('enviando 1 captação'));
assert(requests.some(([p,,b])=>p.endsWith('/mobile_whatsapp_registrar')&&b.p_ids[0]===cap));
root.replaceChildren();await mod.renderCaptacaoMobile(root,context,'resultados',()=>{});
assert(root.textContent.includes('Pessoas captadas3'));assert(root.textContent.includes('Agendadas1'));assert(root.textContent.includes('Compareceram0'));
assert(root.textContent.includes('Fechamentos0'));assert(root.textContent.includes('Contratos registrados: 0'));
assert(root.textContent.includes('Ainda não contatadas1'));assert(root.textContent.includes('Aguardando resposta1'));assert(root.textContent.includes('Já responderam1'));
for(const removed of ['Evolução das captações','Tentativas de contato','Conversão','Pontos de atenção','Bonificação'])assert(!root.textContent.includes(removed));
assert(!find(n=>n.tagName==='PROGRESS'));
assert(!button('Excluir'));assert(!button('Salvar captação'));
console.log('PASS: DOM simulado mobile — nova captação, carteira, WhatsApp direto e resultados.');

