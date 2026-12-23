import {CONFIG} from './config.js?v=0.4.1';
import {el,add,formFields} from './ficha-form.js?v=0.4.2';
const root=document.getElementById('ficha');
const token=location.hash.slice(1);
if(token)history.replaceState(null,'',location.pathname);
async function call(ficha){
 const res=await fetch(CONFIG.url+'/rest/v1/rpc/recepcao_candidato',{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',headers:{apikey:CONFIG.key,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_ficha:ficha})});
 const data=await res.json().catch(()=>({}));if(!res.ok||!data.ok)throw Error(typeof data.message==='string'&&data.message.startsWith('ONE: ')?data.message.slice(5):'Não foi possível validar ou enviar a ficha. Procure a recepção.');return data;
}
async function main(){
 try{
  if(!/^[a-f0-9]{64}$/.test(token))throw Error('Link inválido. Solicite um novo à recepção.');
  const d=await call(null);root.replaceChildren(el('h1','','Ficha de avaliação'),el('p','muted','Olá, '+d.primeiro_nome+'! Complete os dados que souber. A equipe da ONE vai conferir sua ficha na recepção.'));
  if(d.menor)root.append(el('p','cap-note','Para menores de idade, esta ficha deve ser preenchida com o responsável legal.'));
  const f=el('form','rec-form'),ff=formFields(d.ficha||{},d.menor);const m=el('p','message');m.hidden=true;m.role='status';
  const b=el('button','primary full','Enviar ficha à recepção');b.type='submit';
  f.append(ff.container,el('p','muted','Os dados informados serão usados pela equipe para seu atendimento e avaliação. Se tiver dúvidas ou quiser corrigir seus dados, fale com a recepção.'),m,b);root.append(f);
  f.addEventListener('submit',async ev=>{ev.preventDefault();b.disabled=true;m.hidden=false;m.textContent='Enviando…';try{await call(ff.values());root.replaceChildren(el('h1','','Ficha recebida!'),el('p','muted','Obrigado. Avise a recepção que concluiu o preenchimento. Você já pode fechar esta página.'))}catch(e){m.textContent=e.message;b.disabled=false}});
 }catch(e){root.replaceChildren(el('h1','','Ficha de avaliação'),el('p','message',e.message))}
}
main();
