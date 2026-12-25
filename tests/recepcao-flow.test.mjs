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
const user='qa',unit='unit',date=new Date().toISOString(),appt='appt',id='visit';
globalThis.location={href:'https://example.test/app-one/#avaliacoes'};
globalThis.confirm=()=>true;
let row={agendamento_id:appt,nome:'Pessoa Teste',nascimento:'2000-01-01',telefone:'15999999990',horario:date,status:'agendado'},actions=[];
globalThis.fetch=async(url,o)=>{
 const path=new URL(url).pathname.split('/').at(-1),b=o.body?JSON.parse(o.body):null;
 let data={};
 if(path==='token')data={access_token:'qa',refresh_token:'test',expires_in:3600};
 else if(path==='recepcao_lista')data={visitas:[row],profissionais:[{id:user,nome:'Avaliador Teste'}]};
 else if(path==='recepcao_acao'){
  actions.push(b);
  if(b.p_acao==='chegada')row={...row,id,chegada:date,status:'recepcionado',recepcionista:'Recepção Teste',ficha:{},eventos:[]};
  if(b.p_acao==='link'){row={...row,status:'preenchendo_ficha',token_ativo:true};return Response.json({ok:true,id,token:'a'.repeat(64)})}
  if(b.p_acao==='validar')row={...row,status:'aguardando_atendimento',ficha:b.p_dados.ficha,origem:'recepcao'};
  if(b.p_acao==='encaminhar')row={...row,profissional_id:user,profissional:'Avaliador Teste'};
  if(b.p_acao==='iniciar')row={...row,status:'em_atendimento',inicio:date};
  if(b.p_acao==='concluir')row={...row,status:'concluido',fim:date,resultado:b.p_dados.resultado,produtor:b.p_dados.produtor};
  data={ok:true,id};
 }
 return Response.json(data);
};
const api=await import('../auth.js?v=0.4.1');const mod=await import('../recepcao.js?v=0.7.1');const ff=await import('../ficha-form.js?v=0.4.2');
await api.login('qa','senha-teste');
const ctx={profile:{id:user},permissions:new Set(['recepcao.visualizar','recepcao.editar','recepcao.cadastrar','atendimentos.visualizar','atendimentos.cadastrar','atendimentos.editar']),units:[{id:unit,nome:'Unidade Teste'}],active:()=>true};
const search=fn=>descend(root).find(fn),button=t=>search(n=>n.tagName==='BUTTON'&&n.textContent===t),label=t=>search(n=>n.tagName==='LABEL'&&n.textContent.startsWith(t))?.children[0],tick=()=>new Promise(r=>setTimeout(r,10));
await mod.renderRecepcao(root,ctx,()=>{});
assert.match(root.textContent,/Pessoa Teste/);assert(!button('Confirmar chegada / abrir ficha'));assert.match(root.textContent,/Aguardando confirmação/);
row={...row,status:'confirmado'};await button('Atualizar').fire('click');await tick();
await button('Confirmar chegada / abrir ficha').fire('click');await tick();assert.equal(actions.at(-1).p_acao,'chegada');
assert.match(root.textContent,/Recepcionado/);
await button('Gerar link para candidato').fire('click');await tick();assert.equal(actions.at(-1).p_acao,'link');
assert.match(search(n=>n.tagName==='A'&&n.textContent==='Abrir ficha em nova aba').href,/ficha.html#a{64}$/);
label('Cidade').value='Sorocaba';
await search(n=>n.tagName==='FORM'&&n.className==='rec-form').fire('submit');await tick();
assert.equal(actions.at(-1).p_dados.ficha.cidade,'Sorocaba');assert.match(root.textContent,/Aguardando atendimento/);
label('Encaminhar para').value=user;await button('Encaminhar').fire('click');await tick();
await button('Iniciar meu atendimento').fire('click');await tick();assert.match(root.textContent,/Em atendimento/);
label('Altura (cm)').value='170';label('Resultado').value='fechamento';
await descend(root).filter(n=>n.tagName==='FORM'&&n.className==='rec-form').at(-1).fire('submit');await tick();
assert.equal(actions.at(-1).p_acao,'concluir');assert.equal(actions.at(-1).p_dados.produtor.altura,'170');assert.match(root.textContent,/Atendimento concluído/);
assert.equal(ff.age('2008-12-24','2026-12-23'),17);assert.equal(ff.age('2008-12-23','2026-12-23'),18);
console.log('PASS: DOM simulado — check-in, link, validação, encaminhamento, avaliação e conclusão.');

