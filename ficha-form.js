export const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
export const add=(n,...children)=>{n.append(...children);return n};
export const button=(text,cls,fn)=>{const n=el('button',cls,text);n.type='button';n.addEventListener('click',fn);return n};
export const FIELDS=[
 ['Dados pessoais',[['sexo','Sexo']]],
 ['Endereço e contato',[['endereco','Endereço'],['numero','Número'],['bairro','Bairro'],['cidade','Cidade'],['telefone','Telefone','tel'],['celular','Celular / WhatsApp','tel'],['email','E-mail','email'],['instagram','Instagram']]],
 ['Dados dos responsáveis',[['pai','Nome do pai'],['profissao_pai','Profissão do pai'],['mae','Nome da mãe'],['profissao_mae','Profissão da mãe']]],
 ['Informações complementares',[['idioma','Fala outro idioma?','yesno'],['qual_idioma','Qual idioma?'],['estuda','Estuda atualmente?','yesno'],['horario_estudo','Horário de estudo'],['trabalha','Trabalha atualmente?','yesno'],['horario_trabalho','Horário de trabalho']]]
];
export const GUARDIAN=['Responsável legal (obrigatório para menores)',[['responsavel_nome','Nome completo'],['responsavel_parentesco','Parentesco / vínculo'],['responsavel_telefone','Telefone','tel']]];
export const PRODUCER=[['Anotações do produtor',[['altura','Altura (cm)'],['peso','Peso (kg)'],['busto','Busto (cm)'],['torax','Tórax (cm)'],['cintura','Cintura (cm)'],['quadril','Quadril (cm)'],['pele','Pele'],['olhos','Olhos'],['cabelo','Cabelo'],['manequim','Manequim'],['sapato','Sapato'],['cicatriz','Cicatriz'],['observacoes','Observações','textarea']]]];
export function field(title,{value='',type='text',options,required=false,maxLength=250}={}){
 const node=el(options||type==='yesno'?'select':type==='textarea'?'textarea':'input');if(node.tagName==='INPUT')node.type=type;if(type==='textarea')node.rows=3;
 const choices=options||(type==='yesno'?[['','Não informado'],['Sim','Sim'],['Não','Não']]:null);
 if(choices)choices.forEach(([key,label])=>{const o=el('option','',label);o.value=key;node.append(o)});
 node.value=value||'';node.required=required;node.maxLength=maxLength;
 return {wrap:add(el('div','cap-field'),add(el('label','',title+(required?' *':'')),node)),node};
}
export function formFields(data={},minor=false,producer=false,disabled=false){
 const container=el('div','rec-form-sections'),fields={};const groups=producer?PRODUCER:[...FIELDS,...(minor?[GUARDIAN]:[])];
 for(const [title,defs] of groups){
  const grid=el('div','cap-fields'),p=add(el('section','rec-section'),el('h3','',title),grid);
  for(const [key,label,type] of defs){const f=field(label,{type,value:data[key],required:minor&&key.startsWith('responsavel_'),maxLength:key==='observacoes'?2000:250});f.node.disabled=disabled;fields[key]=f.node;grid.append(f.wrap)}
  container.append(p);
 }
 return {container,values:()=>Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value.trim()]))};
}
export const localDay=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export function age(d,today=localDay()){if(!d)return null;let a=Number(today.slice(0,4))-Number(d.slice(0,4));if(today.slice(5)<d.slice(5))a--;return a}
export const isMinor=d=>age(d)!==null&&age(d)<18;
export const labelStatus=s=>({agendado:'Agendado',confirmado:'Confirmado',compareceu:'Compareceu · iniciar recepção',recepcionado:'Recepcionado',preenchendo_ficha:'Preenchendo ficha',ficha_recebida:'Ficha recebida · conferir',aguardando_atendimento:'Aguardando atendimento',em_atendimento:'Em atendimento',concluido:'Atendimento concluído',nao_compareceu:'Não compareceu',cancelado:'Cancelado',reagendado:'Reagendado'})[s]||s;
export const LABEL_RESULT={fechamento:'Fechamento — encaminhar ao contrato',retorno:'Não fechou — retorno programado',desistencia:'Desistência',nao_contatar:'Solicitou não receber contatos'};
