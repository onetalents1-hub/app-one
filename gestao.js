import * as api from './auth.js?v=0.4.1';
import {renderCatalogo} from './negociacao.js?v=0.5.0';
const e=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node};
const add=(parent,...children)=>{parent.append(...children);return parent};
const btn=(text,cls,action)=>{const b=e('button',cls,text);b.type='button';b.addEventListener('click',action);return b};
const panel=title=>add(e('section','panel mg-panel'),e('h2','cap-panel-title',title));
const notice=(text,ok=false)=>e('div','message'+(ok?' ok':''),text);
const can=(c,p)=>c.permissions.has(p);
const isAdmin=c=>c.roles.some(x=>x.nome==='administrador');
export const roleLabels={administrador:'Administrador',gestor:'Gestor',supervisor:'Supervisor',captador:'Captador',agendador:'Agendador',recepcionista:'Recepção',avaliador:'Consultor de atendimento',comercial:'Comercial',operacional:'Operacional',administrativo:'Administrativo'};
export const roleName=r=>r?.nome_exibicao||roleLabels[r?.nome]||r?.nome||'—';
export const roleType=r=>r?.tipo_funcional||r?.nome;
export const sortRoles=roles=>[...roles].sort((a,b)=>(a.nivel??100)-(b.nivel??100)||roleName(a).localeCompare(roleName(b),'pt-BR'));
const isOriginal=r=>!String(r?.nome||'').startsWith('personalizado_');
const functionalTypes=Object.entries(roleLabels).filter(([code])=>code!=='administrador');
async function allRows(table,params){
 const out=[];for(let offset=0;;offset+=500){const rows=await api.rows(table,{...params,limit:'500',offset:String(offset)});out.push(...rows);if(rows.length<500)return out}
}
const permLabels={captacao:'Captação',agendamentos:'Agendamentos',contatos:'Contatos',atendimentos:'Atendimentos',negociacao:'Negociação comercial',recepcao:'Recepção',talentos:'Talentos',clientes:'Clientes',oportunidades:'Oportunidades',trabalhos:'Trabalhos',escalas:'Escalas',propostas:'Propostas',dashboard:'Dashboard',relatorios:'Relatórios',auditoria:'Histórico',notificacoes:'Notificações',usuarios:'Usuários',configuracoes:'Configurações'};
export const scopeLabels={perfil:'Padrão dos perfis',proprios:'Somente registros próprios',equipe:'Próprios e da equipe subordinada',todos:'Todos das unidades autorizadas'};
export const customizableCodes=new Set(['captacao.visualizar','captacao.cadastrar','captacao.editar','agendamentos.visualizar','agendamentos.cadastrar','agendamentos.editar','agendamentos.recuperar','contatos.visualizar','contatos.cadastrar','contatos.editar','recepcao.visualizar','recepcao.editar','dashboard.visualizar','notificacoes.visualizar','notificacoes.editar','negociacao.visualizar','negociacao.editar','negociacao.recuperar']);
const actionLabels={visualizar:'Visualizar',cadastrar:'Cadastrar',editar:'Editar',recuperar:'Recuperar'};
export function effectivePermissions(ids,bindings,permissions,overrides={}){
 const selected=new Set(ids),permitted=new Set(bindings.filter(x=>x.ativo!==false&&selected.has(x.perfil_id)).map(x=>x.permissao_id));
 return permissions.filter(x=>x.ativo!==false&&(customizableCodes.has(x.codigo)&&typeof overrides[x.codigo]==='boolean'?overrides[x.codigo]:permitted.has(x.id))).sort((a,b)=>a.codigo.localeCompare(b.codigo));
}
function field(label,type,value='',required=false,extra={}){
 const wrap=e('label','mg-field');const input=e(type==='textarea'?'textarea':'input');
 if(type!=='textarea')input.type=type;
 input.value=value??'';input.required=required;Object.assign(input,extra);
 wrap.append(e('span','',label),input);return {wrap,input};
}
function pick(label,options,value=''){
 const wrap=e('label','mg-field'),input=e('select');
 for(const [id,name] of options){let o=e('option','',name);o.value=id;input.append(o)}
 input.value=value;wrap.append(e('span','',label),input);return {wrap,input};
}
function check(text,value,selected,fn){
 const l=e('label','mg-check'),i=e('input');i.type='checkbox';i.value=value;i.checked=selected;i.addEventListener('change',fn??(()=>{}));return add(l,i,e('span','',text));
}
function table(heads,rows){
 const t=e('table','user-table');t.append(add(e('thead'),add(e('tr'),...heads.map(s=>e('th','',s)))));
 const body=e('tbody');rows.forEach(row=>body.append(add(e('tr'),...row.map(x=>typeof x==='string'?e('td','',x):add(e('td'),x)))));return add(e('div','table-wrap'),add(t,body));
}
async function imageAsJpeg(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)throw Error('Selecione uma foto JPEG, PNG ou WebP de até 8 MB.');
 const bitmap=await createImageBitmap(file);try{const c=document.createElement('canvas'),scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',.75);if(data.length>180000)throw Error('A foto é muito grande.');return data}finally{bitmap.close()}
}
export async function renderGestao(root,c,navigate){
 root.append(add(e('header','page-heading'),add(e('div'),e('h1','','Gestão APP'),e('p','muted','Gerencie funcionários, perfis de acesso e configurações.'))));
 const admin=isAdmin(c),mayEdit=admin&&can(c,'usuarios.editar'),mayCreate=admin&&can(c,'usuarios.cadastrar');
 const tabs=e('div','cap-tabs'),body=e('div','mg-body');root.append(tabs,body);
 let tab='usuarios',generation=0;
 const tabsList=[...(can(c,'usuarios.visualizar')?[['usuarios','Usuários'],['perfis','Perfis e permissões']]:[]),...(admin&&can(c,'configuracoes.visualizar')?[['configuracoes','Configurações'],['catalogo','Catálogo de serviços']]:[]),...(can(c,'auditoria.visualizar')?[['historico','Histórico']]:[])];
 if(!tabsList.length){body.append(notice('Seu perfil não possui acesso a esta área.'));return}
 tab=tabsList[0][0];
 let dataset=null;
 async function load(){
  const [people,roles,links,units,members,permissions,bindings]=await Promise.all([
   api.rows('usuarios',{select:'id,nome_completo,email,telefone,email_contato,cargo,data_inicio,superior_id,ativo,observacoes,escopo_registros',order:'nome_completo.asc',limit:'1000'}),
   allRows('perfis',{select:'id,nome,nome_exibicao,tipo_funcional,nivel,descricao,ativo',order:'id.asc'}),
   api.rows('usuarios_perfis',{select:'usuario_id,perfil_id,ativo',ativo:'eq.true'}),
   api.rows('unidades',{select:'id,nome,ativo',ativo:'eq.true',order:'nome.asc'}),
   api.rows('usuarios_unidades',{select:'usuario_id,unidade_id,unidade_principal,ativo',ativo:'eq.true'}),
   api.rows('permissoes',{select:'id,codigo,modulo,descricao,ativo',ativo:'eq.true'}),
   allRows('perfis_permissoes',{select:'perfil_id,permissao_id,ativo',ativo:'eq.true',order:'id.asc'})
  ]);
  return {people,roles:sortRoles(roles),links,units,members,permissions,bindings};
 }
 function drawTabs(){tabs.replaceChildren(...tabsList.map(([id,label])=>btn(label,'cap-tab'+(tab===id?' active':''),()=>{tab=id;draw()})))}
 async function draw(message=''){
  const current=++generation;drawTabs();body.replaceChildren(e('p','empty','Carregando…'));
  try{
   if(tab==='usuarios'||tab==='perfis')dataset=await load();
   if(!c.active()||current!==generation)return;
   body.replaceChildren();
   if(message)body.append(notice(message,true));
   if(tab==='usuarios')users();
   else if(tab==='perfis')await profiles(current);
   else if(tab==='configuracoes')await settings(current);
   else if(tab==='catalogo')await renderCatalogo(body,{...c,active:()=>c.active()&&generation===current});
   else await history(current);
  }catch{if(c.active()&&generation===current)body.replaceChildren(notice('Não foi possível carregar a área. Atualize e tente novamente.'),btn('Tentar novamente','secondary',()=>draw()))}
 }
 function memberships(user){return dataset.links.filter(x=>x.usuario_id===user.id).map(x=>x.perfil_id)}
 function users(){
  const p=panel('Funcionários'),tools=e('div','mg-toolbar'),search=field('Buscar funcionário','search'),status=pick('Situação',[['','Todos'],['ativo','Ativos'],['inativo','Inativos']],'');
  const list=e('div');tools.append(search.wrap,status.wrap);if(mayCreate)tools.append(btn('+ Novo funcionário','primary',()=>openForm(null)));
  p.append(tools,list);body.append(p);
  function refresh(){
   const q=search.input.value.trim().toLocaleLowerCase('pt-BR'),filter=status.input.value;
   const found=dataset.people.filter(u=>[u.nome_completo,u.email,u.cargo].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(q))&&(!filter||(filter==='ativo')===u.ativo));
   list.replaceChildren();
   if(!found.length){list.append(e('p','empty','Nenhum funcionário encontrado.'));return}
   list.append(table(['Nome / usuário','Cargo','Perfis / escopo','Situação','Ações'],found.map(u=>{
    const name=add(e('div'),e('strong','',u.nome_completo),e('small','muted mg-small',u.email.split('@')[0]));
    const labels=memberships(u).map(id=>roleName(dataset.roles.find(r=>r.id===id))).join(', ')||'—';
    const actions=e('div','mg-actions');
    if(mayEdit&&u.id!==c.profile.id)actions.append(btn('Editar','secondary',()=>openForm(u)),btn('Redefinir senha','secondary',()=>passwordForm(u)));
    else actions.append(e('small','muted',u.id===c.profile.id?'Minha conta':'Consulta'));
    return [name,u.cargo||'—',add(e('div'),e('span','',labels),e('small','muted mg-small',scopeLabels[u.escopo_registros]||scopeLabels.perfil)),e('span','status-pill'+(u.ativo?' active-pill':''),u.ativo?'Ativo':'Inativo'),actions];
   })));
  }
  search.input.addEventListener('input',refresh);status.input.addEventListener('change',refresh);refresh();
 }
 async function openForm(u){
  const current=++generation;body.replaceChildren(e('p','empty','Carregando cadastro…'));
  let photo='',individuals=[];
  if(u){try{const [[row],settings]=await Promise.all([api.rows('usuarios',{select:'foto',id:'eq.'+u.id}),api.rows('usuarios_permissoes_individuais',{select:'permissao_id,permitido',usuario_id:'eq.'+u.id})]);photo=row?.foto||'';individuals=settings}catch{if(c.active()&&current===generation)body.replaceChildren(notice('Não foi possível carregar o cadastro e suas permissões.'),btn('Voltar','secondary',()=>draw()));return}}
  if(!c.active()||current!==generation)return;
  const p=panel(u?'Editar funcionário':'Novo funcionário'),f=e('form','mg-form'),grid=e('div','mg-grid');
  const fields={
   nome_completo:field('Nome completo *','text',u?.nome_completo,true,{maxLength:150}),
   login:field('Nome de usuário *','text',u?.email.split('@')[0],true,{maxLength:64,readOnly:!!u,autocomplete:'off',pattern:'[a-zA-Z0-9][a-zA-Z0-9._\\-]{1,63}'}),
   cargo:field('Cargo ou função *','text',u?.cargo,true,{maxLength:100}),
   telefone:field('Telefone','tel',u?.telefone,false,{maxLength:40}),
   email_contato:field('E-mail de contato','email',u?.email_contato,false,{maxLength:200}),
   data_inicio:field('Data de início','date',u?.data_inicio),
   superior_id:pick('Superior responsável',[['','Nenhum'],...dataset.people.filter(x=>x.ativo&&x.id!==u?.id).map(x=>[x.id,x.nome_completo])],u?.superior_id||''),
   ativo:pick('Situação',[['true','Ativo'],['false','Inativo']],u?.ativo===false?'false':'true')
  };
  let secret,confirm;
  if(!u){secret=field('Senha inicial *','password','',true,{minLength:6,maxLength:72,autocomplete:'new-password'});confirm=field('Confirmar senha *','password','',true,{minLength:6,maxLength:72,autocomplete:'new-password'});}
  grid.append(...Object.values(fields).map(x=>x.wrap));if(secret)grid.append(secret.wrap,confirm.wrap,e('p','muted','Mínimo de 6 caracteres. O funcionário deverá escolher uma senha pessoal no primeiro acesso.'));
  const observations=field('Observações','textarea',u?.observacoes,false,{maxLength:4000,rows:3});
  const roleSet=new Set(u?memberships(u):[]);
  const oldUnits=u?dataset.members.filter(x=>x.usuario_id===u.id):[];
  const unitSet=new Set(u?oldUnits.map(x=>x.unidade_id):dataset.units.length===1?[dataset.units[0].id]:[]);
  let principal=oldUnits.find(x=>x.unidade_principal)?.unidade_id||([...unitSet][0]||'');
  const roleBox=e('div','mg-options'),unitBox=e('div','mg-options'),permissionsView=e('div','mg-permissions'),unitPrincipal=e('div');
  const overrides=Object.fromEntries(individuals.map(x=>[dataset.permissions.find(p=>p.id===x.permissao_id)?.codigo,x.permitido]).filter(([k])=>customizableCodes.has(k)));
  const scope=pick('Escopo dos registros',Object.entries(scopeLabels),u?.escopo_registros||'perfil');
  const isSelectedAdmin=()=>dataset.roles.some(r=>r.nome==='administrador'&&roleSet.has(r.id));
  const isSelectedExternal=()=>dataset.roles.some(r=>roleType(r)==='captador'&&roleSet.has(r.id))&&!dataset.roles.some(r=>['administrador','gestor','agendador','recepcionista','avaliador','supervisor'].includes(roleType(r))&&roleSet.has(r.id));
  const matrix=e('div','mg-individual'),scopeHelp=e('p','muted'),summary=e('div','mg-permissions');
  const personalSection=add(e('details','mg-detail'),e('summary','','Personalizar permissões por ação'),e('p','muted','Herdar usa o perfil; Permitir e Negar substituem a regra dos perfis. As funções internas e unidades continuam sendo exigidas.'),matrix);
  permissionsView.append(scope.wrap,scopeHelp,personalSection,summary);
  function updateSummary(){const perms=effectivePermissions([...roleSet],dataset.bindings,dataset.permissions,isSelectedAdmin()?{}:overrides);summary.replaceChildren(e('strong','',perms.length+' permissões efetivas'),...Array.from(new Set(perms.map(x=>x.modulo))).map(module=>add(e('div','mg-perm-row'),e('strong','',permLabels[module]||module),e('span','',perms.filter(x=>x.modulo===module).map(x=>x.codigo.split('.').at(-1)).join(' · ')))))}
  const updatePerms=()=>{
   const admin=isSelectedAdmin(),ext=isSelectedExternal(),inherited=new Set(effectivePermissions([...roleSet],dataset.bindings,dataset.permissions).map(p=>p.codigo));
   scope.input.disabled=admin||ext;personalSection.hidden=admin;
   scopeHelp.textContent=admin?'Administradores mantêm acesso integral protegido.':ext?'Captadores externos acessam apenas os próprios registros. Para a equipe, atribua um perfil interno.':'O escopo afeta a captação, os agendamentos e a supervisão das negociações. Próprios inclui registros criados ou atribuídos; equipe inclui subordinados diretos e indiretos. Todos respeita as unidades autorizadas.';
   matrix.replaceChildren();
   for(const module of [...new Set(dataset.permissions.filter(p=>customizableCodes.has(p.codigo)).map(p=>p.modulo))].sort()){
    const block=add(e('div','mg-individual-group'),e('h4','',permLabels[module]||module));
    for(const perm of dataset.permissions.filter(p=>p.modulo===module&&customizableCodes.has(p.codigo)).sort((a,b)=>a.codigo.localeCompare(b.codigo))){
     const action=perm.codigo.split('.').at(-1),selection=pick(actionLabels[action]||action,[['herdar','Herdar ('+(inherited.has(perm.codigo)?'permitido':'negado')+')'],['permitir','Permitir'],['negar','Negar']],typeof overrides[perm.codigo]==='boolean'?(overrides[perm.codigo]?'permitir':'negar'):'herdar');
     selection.input.addEventListener('change',()=>{if(selection.input.value==='herdar')delete overrides[perm.codigo];else overrides[perm.codigo]=selection.input.value==='permitir';updateSummary()});
     block.append(selection.wrap);
    }matrix.append(block);
   }updateSummary();
  };
  dataset.roles.filter(r=>r.ativo).forEach(r=>roleBox.append(check(roleName(r),r.id,roleSet.has(r.id),event=>{event.target.checked?roleSet.add(r.id):roleSet.delete(r.id);updatePerms()})));
  function updatePrincipal(){if(!unitSet.has(principal))principal=[...unitSet][0]||'';const pr=pick('Unidade principal *',[['','Selecione'],...dataset.units.filter(x=>unitSet.has(x.id)).map(x=>[x.id,x.nome])],principal);pr.input.required=true;pr.input.addEventListener('change',()=>{principal=pr.input.value});unitPrincipal.replaceChildren(pr.wrap)}
  dataset.units.forEach(unit=>unitBox.append(check(unit.nome,unit.id,unitSet.has(unit.id),event=>{event.target.checked?unitSet.add(unit.id):unitSet.delete(unit.id);updatePrincipal()})));updatePrincipal();updatePerms();
  const photoField=field('Foto do funcionário','file','',false,{accept:'image/jpeg,image/png,image/webp'}),preview=e('div','mg-photo'),photoError=e('p','muted');let photoBusy=false;
  function updatePhoto(){preview.replaceChildren();if(photo){let img=e('img','mg-avatar');img.src=photo;img.alt='Foto do funcionário';preview.append(img,btn('Remover foto','secondary',()=>{photo='';photoField.input.value='';updatePhoto()}))}}
  updatePhoto();photoField.input.addEventListener('change',async()=>{if(!photoField.input.files[0])return;photoBusy=true;photoError.textContent='Processando foto…';try{photo=await imageAsJpeg(photoField.input.files[0]);photoError.textContent='';updatePhoto()}catch(err){photoError.textContent=err.message;photoField.input.value=''}finally{photoBusy=false}});
  const status=e('div','message');status.hidden=true;status.role='status';const submit=e('button','primary',u?'Salvar alterações':'Cadastrar funcionário');submit.type='submit';
  f.append(grid,e('h3','','Perfis de acesso *'),e('p','muted','Selecione todas as funções exercidas pelo funcionário.'),roleBox,permissionsView,e('h3','','Unidades autorizadas *'),unitBox,unitPrincipal,photoField.wrap,preview,photoError,observations.wrap,status,add(e('div','actions'),submit,btn('Cancelar','secondary',()=>draw())));
  p.append(f);body.replaceChildren(p);
  f.addEventListener('submit',async ev=>{
   ev.preventDefault();status.hidden=false;status.className='message';
   if(!roleSet.size||!unitSet.size||!principal){status.textContent='Selecione ao menos um perfil e uma unidade principal.';return}
   if(photoBusy){status.textContent='Aguarde o processamento da foto.';return}
   if(secret&&secret.input.value!==confirm.input.value){status.textContent='As senhas não coincidem.';return}
   const dados={...Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='login').map(([k,v])=>[k,v.input.value])),ativo:fields.ativo.input.value==='true',observacoes:observations.input.value,perfis:[...roleSet],unidades:[...unitSet],unidade_principal:principal,foto:photo,escopo_registros:isSelectedAdmin()?'perfil':isSelectedExternal()?'proprios':scope.input.value,permissoes_individuais:isSelectedAdmin()?{}:overrides};
   if(u&&!dados.ativo&&u.ativo&&!window.confirm('Desativar o acesso deste funcionário? O histórico será preservado.'))return;
   submit.disabled=true;status.hidden=true;
   try{if(u)await api.rpc('one_gestao_salvar',{p_usuario:u.id,p_dados:dados,p_novo:false});else await api.manageUser({acao:'criar',login:api.normalizeUsername(fields.login.input.value),senha:secret.input.value,dados});if(secret){secret.input.value='';confirm.input.value=''}if(c.active()&&current===generation)await draw(u?'Cadastro atualizado.':'Funcionário cadastrado e login criado.')}
   catch(err){status.hidden=false;status.textContent=err.message||'Não foi possível salvar.'}
   finally{submit.disabled=false}
  });
 }
 function passwordForm(u){
  const current=++generation,p=panel('Redefinir senha'),form=e('form','mg-form'),a=field('Nova senha *','password','',true,{minLength:6,maxLength:72,autocomplete:'new-password'}),b=field('Confirmar nova senha *','password','',true,{minLength:6,maxLength:72,autocomplete:'new-password'}),msg=e('div','message'),save=e('button','primary','Redefinir senha');msg.hidden=true;msg.role='status';save.type='submit';
  form.append(e('p','',u.nome_completo+' · '+u.email.split('@')[0]),e('p','muted','Defina uma senha temporária com pelo menos 6 caracteres e entregue-a em particular. A troca será obrigatória no próximo acesso.'),a.wrap,b.wrap,msg,add(e('div','actions'),save,btn('Cancelar','secondary',()=>draw())));
  p.append(form);body.replaceChildren(p);form.addEventListener('submit',async ev=>{ev.preventDefault();msg.hidden=false;if(a.input.value!==b.input.value){msg.textContent='As senhas não coincidem.';return}save.disabled=true;try{const result=await api.manageUser({acao:'senha',id:u.id,senha:a.input.value});a.input.value=b.input.value='';if(c.active()&&current===generation)draw(result.aviso||'Senha redefinida.')}catch(err){msg.textContent=err.message}finally{save.disabled=false}});
 }
 async function profiles(current){
  const p=panel('Cargos e perfis de acesso');
  const counts=admin?await api.rpc('one_perfis_vinculos'):[];
  if(!c.active()||current!==generation)return;
  const countOf=role=>counts.find(x=>x.perfil_id===role.id)||{ativos:0,total:0};
  const toolbar=e('div','mg-toolbar');
  toolbar.append(e('p','muted','Nível 1 é o mais alto. O nível organiza os cargos; o superior responsável e as permissões continuam definidos separadamente.'));
  if(mayCreate)toolbar.append(btn('+ Novo cargo','primary',()=>profileForm(null)));
  p.append(toolbar);
  const visible=dataset.roles.filter(x=>admin||x.ativo);
  if(!visible.length)p.append(e('p','empty','Nenhum cargo disponível.'));
  for(const role of visible){
   const perms=effectivePermissions([role.id],dataset.bindings,dataset.permissions),detail=e('details','mg-detail'),count=countOf(role),protectedRole=role.nome==='administrador';
   detail.append(e('summary','',role.nivel+' · '+roleName(role)+' · '+(role.ativo?'Ativo':'Inativo')+' · '+perms.length+' permissões'));
   const info=add(e('div','role-profile-info'),e('p','muted',role.descricao||'Sem descrição.'));
   if(admin){
    info.append(e('p','muted','Função operacional: '+(roleLabels[roleType(role)]||roleType(role))+' · '+count.ativos+' vínculo(s) ativo(s) · '+count.total+' no histórico'));
    if(protectedRole)info.append(e('p','muted','Administrador protegido — nível, situação e permissões não podem ser alterados.'));
    else if(mayEdit){
     const actions=e('div','mg-actions');
     actions.append(btn('Editar cargo','secondary',()=>profileForm(role,count)));
     const del=btn('Excluir cargo','secondary role-danger',()=>removeProfile(role));
     del.disabled=count.total>0;
     actions.append(del);
     info.append(actions);
     if(count.total>0)info.append(e('small','muted','A exclusão não é permitida enquanto houver vínculo atual ou histórico.'));
    }
   }
   detail.append(info,...Array.from(new Set(perms.map(x=>x.modulo))).map(module=>add(e('div','mg-perm-row'),e('strong','',permLabels[module]||module),e('span','',perms.filter(x=>x.modulo===module).map(x=>x.codigo.split('.').at(-1)).join(' · ')))));
   p.append(detail);
  }
  body.append(p);
 }
 async function removeProfile(role){
  if(!mayEdit||role.nome==='administrador')return;
  if(!window.confirm('Excluir definitivamente o cargo “'+roleName(role)+'”? As permissões do perfil serão removidas. Nenhum funcionário será excluído.'))return;
  const current=++generation;
  body.replaceChildren(e('p','empty','Excluindo cargo…'));
  try{await api.rpc('one_perfil_excluir',{p_id:role.id});if(c.active()&&current===generation)await draw('Cargo excluído.')}
  catch(err){if(c.active()&&current===generation){body.replaceChildren(notice(err.message||'Não foi possível excluir.'),btn('Voltar','secondary',()=>draw()))}}
 }
 function profileForm(role,count={ativos:0,total:0}){
  if(role?.nome==='administrador'||(role?!mayEdit:!mayCreate))return;
  const current=++generation,p=panel(role?'Editar cargo':'Novo cargo'),form=e('form','mg-form'),grid=e('div','mg-grid');
  const nome=field('Nome do cargo *','text',role?roleName(role):'',true,{maxLength:100});
  const nivel=field('Nível hierárquico *','number',role?.nivel??Math.min(999,Math.max(1,...dataset.roles.map(r=>r.nivel||1))+1),true,{min:2,max:999,step:1});
  const tipo=pick('Função operacional *',[['','Selecione'],...functionalTypes],role?roleType(role):'');tipo.input.required=true;tipo.input.disabled=!!role&&isOriginal(role);
  const ativo=pick('Situação',[['true','Ativo'],['false','Inativo']],role?.ativo===false?'false':'true');
  if(role&&count.ativos>0)ativo.input.disabled=true;
  grid.append(nome.wrap,nivel.wrap,tipo.wrap,ativo.wrap);
  const descricao=field('Descrição','textarea',role?.descricao||'',false,{maxLength:1000,rows:3});
  const selected=new Set(role?effectivePermissions([role.id],dataset.bindings,dataset.permissions).map(x=>x.codigo):[]);
  const matrix=e('div','mg-individual'),total=e('p','muted');
  function updateTotal(){total.textContent=selected.size+' permissões selecionadas'}
  function drawPermissionMatrix(){
   matrix.replaceChildren();
   for(const module of [...new Set(dataset.permissions.map(x=>x.modulo))].sort()){
    const block=add(e('div','mg-individual-group'),e('h4','',permLabels[module]||module));
    for(const perm of dataset.permissions.filter(x=>x.modulo===module&&x.ativo!==false).sort((a,b)=>a.codigo.localeCompare(b.codigo))){
     const code=perm.codigo,action=code.split('.').at(-1),label=actionLabels[action]||action;
     const choice=check(label,code,selected.has(code),event=>{event.target.checked?selected.add(code):selected.delete(code);updateTotal()});
     if(perm.descricao)choice.title=perm.descricao;
     block.append(choice);
    }
    matrix.append(block);
   }
   updateTotal();
  }
  const copy=btn('Copiar permissões da função','secondary',()=>{
   const base=dataset.roles.find(r=>r.nome===tipo.input.value&&r.ativo);
   if(!base)return;
   if(selected.size&&!window.confirm('Substituir a seleção atual pelas permissões da função original?'))return;
   selected.clear();for(const perm of effectivePermissions([base.id],dataset.bindings,dataset.permissions))selected.add(perm.codigo);
   drawPermissionMatrix();
  });
  function updateCopy(){copy.disabled=!dataset.roles.some(r=>r.nome===tipo.input.value&&r.ativo)}
  tipo.input.addEventListener('change',updateCopy);updateCopy();drawPermissionMatrix();
  const msg=e('div','message');msg.hidden=true;msg.role='status';
  const save=e('button','primary',role?'Salvar alterações':'Criar cargo');save.type='submit';
  form.append(grid,descricao.wrap,e('p','muted','A função operacional define quais rotinas o cargo pode exercer. As permissões abaixo autorizam as ações, respeitando a função e o escopo do funcionário.'));
  if(role&&count.ativos>0)form.append(e('p','notice','Este cargo tem funcionários vinculados. Altere seus perfis antes de desativá-lo. Mudanças nas permissões afetam quem usa este cargo.'));
  form.append(e('h3','','Permissões por módulo'),copy,total,matrix,msg,add(e('div','actions'),save,btn('Cancelar','secondary',()=>draw())));
  p.append(form);body.replaceChildren(p);
  form.addEventListener('submit',async event=>{
   event.preventDefault();msg.hidden=false;
   const data={nome:nome.input.value.trim(),descricao:descricao.input.value.trim(),nivel:Number(nivel.input.value),tipo_funcional:tipo.input.value,ativo:ativo.input.value==='true',permissoes:[...selected]};
   if(!data.nome||!data.tipo_funcional||!Number.isInteger(data.nivel)||data.nivel<2||data.nivel>999){msg.textContent='Informe nome, função operacional e nível entre 2 e 999.';return}
   if(role&&count.ativos>0&&!window.confirm('Salvar alterações neste cargo? As permissões dos funcionários vinculados podem mudar.'))return;
   if(!selected.size&&data.ativo&&!window.confirm('Criar ou salvar um cargo ativo sem permissões próprias?'))return;
   save.disabled=true;msg.hidden=true;
   try{await api.rpc('one_perfil_salvar',{p_id:role?.id||null,p_dados:data});if(c.active()&&current===generation)await draw(role?'Cargo atualizado.':'Cargo criado.')}
   catch(err){msg.hidden=false;msg.textContent=err.message||'Não foi possível salvar o cargo.'}finally{save.disabled=false}
  });
 }
 async function settings(current){
  const p=panel('Configurações gerais'),config=await api.rows('configuracoes',{select:'chave,valor,descricao'});
  if(!c.active()||current!==generation)return;
  const tz=config.find(x=>x.chave==='fuso_horario');
  p.append(add(e('div','list-row'),e('strong','','Fuso horário de operação'),e('span','',String(tz?.valor||'America/Sao_Paulo'))));
  if(can(c,'agendamentos.visualizar'))p.append(add(e('div','list-row'),add(e('div'),e('strong','','Horários e capacidade de agenda'),e('small','','Dias, duração, capacidade, motivos e bloqueios')),btn('Abrir agendamentos','secondary',()=>navigate('agendamentos'))));
  body.append(p);
 }
 async function history(current){
  const records=await api.rows('historico',{select:'id,usuario_id,tabela,registro_id,acao,dados_novos,data_hora',order:'data_hora.desc',limit:'100'});
  const people=can(c,'usuarios.visualizar')?await api.rows('usuarios',{select:'id,nome_completo'}):[];
  if(!c.active()||current!==generation)return;
  const p=panel('Últimas 100 atividades autorizadas'),name=id=>people.find(x=>x.id===id)?.nome_completo||(id?'Usuário':'Sistema');
  const operations={INSERT:'Cadastro',UPDATE:'Alteração',DELETE:'Exclusão'};
  if(records.length)p.append(table(['Data e hora','Responsável','Área','Operação'],records.map(x=>[new Date(x.data_hora).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),name(x.usuario_id),x.tabela.replaceAll('_',' '),x.dados_novos?.evento||operations[x.acao]||x.acao])));
  else p.append(e('p','empty','Nenhuma atividade disponível.'));body.append(p);
 }
 await draw();
}
