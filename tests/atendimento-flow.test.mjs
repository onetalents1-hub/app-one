// Lightweight DOM and API contract simulation. No connection or real customer data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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

const user='qa',unit='unit',id='visit',appt='appt',date=new Date().toISOString();
globalThis.confirm=()=>true;
globalThis.location={href:'https://example.test/app-one/#atendimento'};
let row={id:null,agendamento_id:appt,nome:'Candidato Teste',nascimento:'2000-01-01',status:'compareceu',tipo:'chegada',chegada:date,telefone:'15999999990'},actions=[],catalog=[{id:'book',nome:'Book',ativo:true,categoria:'Foto',valor_referencia:500}],detail={ficha:{},produtor:{},eventos:[],contatos:[],propostas:[],aberta:false};
globalThis.fetch=async(url,o)=>{
 const path=new URL(url).pathname.split('/').at(-1),b=o.body?JSON.parse(o.body):null;
 if(path==='token')return Response.json({access_token:'qa',refresh_token:'test',expires_in:3600});
 if(path==='atendimento_unificado_lista')return Response.json([row]);
 if(path==='negociacao_catalogo')return Response.json(catalog);
 if(['atendimento_unificado_acao','recepcao_acao','negociacao_acao'].includes(path)){
  actions.push({path,...b});
  if(b.p_acao==='abrir_ficha')row={...row,id,tipo:'recepcao',status:'recepcionado',recepcionista:'Recepção Teste'};
  if(b.p_acao==='ficha')return Response.json({visita:{...row,...detail},profissionais:[]});
  if(b.p_acao==='validar'){row.status='aguardando_atendimento';row.pode_assumir=true;detail.ficha=b.p_dados.ficha}
  if(b.p_acao==='assumir')row={...row,tipo:'comercial',status:'em_atendimento',profissional_id:user,profissional:'Consultor',aberta:true};
  if(b.p_acao==='detalhe')return Response.json({...detail,...row});
  if(b.p_acao==='proposta'){const p=b.p_dados;detail.propostas=[{...p,id:'prop',numero:1,total:500,subtotal:500,autor:'Consultor',status:'em_negociacao',criado_em:date,itens:p.itens.map(i=>({...i,total:i.quantidade*i.valor_unitario}))}]}
  if(b.p_acao==='resultado'){row.status='fechado';row.total_aceito=500;detail.propostas[0].status='aceita'}
  if(b.p_acao==='medidas')detail.produtor=b.p_dados.produtor;
  return Response.json({ok:true,id});
 }
 return Response.json({});
};
const api=await import('../auth.js?v=0.4.1');const mod=await import('../atendimento.js?v=0.8.0');await api.login('qa','senha-teste');
const ctx={profile:{id:user},permissions:new Set(['recepcao.visualizar','recepcao.editar','recepcao.cadastrar','atendimentos.visualizar','atendimentos.cadastrar','atendimentos.editar','negociacao.visualizar','negociacao.editar']),units:[{id:unit,nome:'Unidade Teste'}],active:()=>true};
const find=fn=>descend(root).find(fn),btn=t=>find(n=>n.tagName==='BUTTON'&&n.textContent===t),label=t=>find(n=>n.tagName==='LABEL'&&n.textContent.startsWith(t))?.children[0],tick=()=>new Promise(r=>setTimeout(r,20)),formWith=t=>find(n=>n.tagName==='FORM'&&n.querySelectorAll('button').some(b=>b.textContent===t));
assert.deepEqual(['compareceu','em_atendimento','aguardando_decisao','fechado','recuperacao','nao_contatar'].map(mod.queueOf),['espera','atendendo','retornos','fechamentos','nao_fechados','nao_fechados']);
await mod.renderAtendimento(root,ctx);
assert.equal(descend(root).filter(n=>n.className.includes('one-at-tab ')&&n.tagName==='BUTTON').length,5);
await find(n=>n.className.startsWith('one-at-row')).fire('click');await tick();
await btn('Abrir ficha').fire('click');await tick();
label('Cidade').value='Sorocaba';
await formWith('Validar ficha e liberar atendimento').fire('submit');await tick();
await btn('Assumir e iniciar atendimento').fire('click');await tick();
assert.match(root.textContent,/Em atendimento/);
label('Serviço do catálogo').value='book';await btn('Adicionar serviço').fire('click');
label('Forma / condição').value='Cartão';
await formWith('Salvar proposta').fire('submit');await tick();
label('Resultado do atendimento').value='fechado';await label('Resultado do atendimento').fire('change');label('Proposta aceita').value='prop';await formWith('Registrar resultado').fire('submit');await tick();
assert.match(root.textContent,/Fechamento registrado/);
const measure=formWith('Salvar medidas opcionais');const height=descend(measure).find(n=>n.tagName==='LABEL'&&n.textContent.startsWith('Altura')).children[0];height.value='170';await measure.fire('submit');await tick();
assert.equal(actions.find(a=>a.p_acao==='medidas').p_dados.produtor.altura,'170');
const nav=readFileSync(new URL('../app.js',import.meta.url),'utf8');assert(!nav.includes("['avaliacoes','"));assert(nav.includes("if(route==='avaliacoes')route='atendimento'"));
console.log('PASS: atendimento unificado, chegada, ficha, autoatribuição, proposta, fechamento e medidas.');
