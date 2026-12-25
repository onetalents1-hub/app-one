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
const user='qa',unit='unit',id='visit',date=new Date().toISOString();
globalThis.confirm=()=>true;
let row={id,nome:'Pessoa Teste',nascimento:'2000-01-01',profissional:'Avaliador',profissional_id:user,status:'aguardando',chegada:date,aberta:false,total_aceito:null,ficha:{cidade:'Sorocaba'},produtor:{},propostas:[],eventos:[],contatos:[]},actions=[],catalog=[{id:'book',nome:'Book',ativo:true,categoria:'Foto',valor_referencia:500,descricao:'Book de teste'}];
globalThis.fetch=async(url,o)=>{
 const path=new URL(url).pathname.split('/').at(-1),b=o.body?JSON.parse(o.body):null;
 if(path==='token')return Response.json({access_token:'qa',refresh_token:'test',expires_in:3600});
 if(path==='negociacao_catalogo'){
  if(b.p_dados){actions.push(b);catalog=[...catalog,{...b.p_dados,id:'new'}]}
  return Response.json(catalog);
 }
 if(path==='negociacao_acao'){
  actions.push(b);
  if(b.p_acao==='lista')return Response.json([row]);
  if(b.p_acao==='detalhe')return Response.json(row);
  if(b.p_acao==='abrir')row={...row,status:'em_atendimento',aberta:true,inicio:date};
  if(b.p_acao==='proposta'){const p=b.p_dados;row.propostas=[{...p,id:'prop',numero:1,total:900,subtotal:1000,autor:'Avaliador',status:'em_negociacao',criado_em:date,itens:p.itens.map(i=>({...i,total:i.quantidade*i.valor_unitario}))}]}
  if(b.p_acao==='resultado'){row.status=b.p_dados.resultado;row.total_aceito=900;row.propostas[0].status='aceita'}
  return Response.json({ok:true,id});
 }
 return Response.json({});
};
const api=await import('../auth.js?v=0.4.1');const mod=await import('../negociacao.js?v=0.7.1');
await api.login('qa','senha-teste');
const ctx={profile:{id:user},permissions:new Set(['negociacao.visualizar','negociacao.editar','configuracoes.visualizar','configuracoes.cadastrar','configuracoes.editar']),units:[{id:unit,nome:'Unidade Teste'}],active:()=>true};
const find=fn=>descend(root).find(fn),btn=t=>find(n=>n.tagName==='BUTTON'&&n.textContent===t),label=t=>find(n=>n.tagName==='LABEL'&&n.textContent.startsWith(t))?.children[0],tick=()=>new Promise(r=>setTimeout(r,15));
const formWith=t=>find(n=>n.tagName==='FORM'&&n.querySelectorAll('button').some(b=>b.textContent===t));
await mod.renderNegociacao(root,ctx);await btn('Abrir atendimento').fire('click');await tick();
await btn('Iniciar atendimento comercial').fire('click');await tick();assert.match(root.textContent,/Em atendimento/);
label('Serviço do catálogo').value='book';await btn('Adicionar serviço').fire('click');
label('Quantidade').value='2';label('Desconto').value='100';label('Entrada').value='200';label('Quantidade de parcelas').value='3';label('Forma / condição').value='Cartão';
await formWith('Salvar proposta').fire('submit');await tick();
const saved=actions.find(a=>a.p_acao==='proposta');assert.equal(saved.p_dados.itens[0].servico_id,'book');assert.equal(saved.p_dados.itens[0].quantidade,2);assert.equal(saved.p_dados.desconto,100);
assert.match(root.textContent,/900,00/);
label('Resultado do atendimento').value='fechado';await label('Resultado do atendimento').fire('change');label('Proposta aceita').value='prop';
await formWith('Registrar resultado').fire('submit');await tick();assert.equal(actions.find(a=>a.p_acao==='resultado').p_dados.proposta_id,'prop');assert.match(root.textContent,/Fechamento registrado/);
assert.deepEqual(mod.proposalTotals([{quantidade:3,valor_unitario:0.1}],0.1),{subtotal:0.3,total:0.2});
root.replaceChildren();await mod.renderCatalogo(root,ctx);await btn('+ Novo serviço').fire('click');label('Nome do serviço').value='Personalizado';label('Categoria').value='Teste';await formWith('Salvar serviço').fire('submit');await tick();assert.match(root.textContent,/Personalizado/);
console.log('PASS: módulo 07 — fila, início, proposta de catálogo, fechamento e serviço novo.');

