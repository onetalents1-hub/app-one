import assert from 'node:assert/strict';
import {calendarRange,addDays,dayOf,whatsappHref,contactMessage,agendaAllowed,queueParams} from '../agendamentos.js';
assert.deepEqual(calendarRange('2026-12-23','semana'),{start:'2026-12-21',end:'2026-12-28'});
assert.deepEqual(calendarRange('2026-12-23','mes'),{start:'2026-12-01',end:'2027-01-01'});
assert.deepEqual(calendarRange('2026-12-23','dia'),{start:'2026-12-23',end:'2026-12-24'});
assert.equal(addDays('2026-12-31',1),'2027-01-01');
assert.equal(dayOf('2026-12-24T01:30:00Z'),'2026-12-23');
assert.equal(whatsappHref('invalid','oi'),null);
assert.equal(whatsappHref('5515999999999','Olá'), 'https://wa.me/5515999999999?text=Ol%C3%A1');
assert.match(contactMessage('Nome fictício',true,null,false),/responsável por Nome/);
assert.match(contactMessage('Nome fictício',false,'2026-12-23T13:00:00Z'),/confirmar sua visita/);
assert.match(contactMessage('Nome fictício',false,null,true),/esclarecer suas dúvidas/);
assert(!agendaAllowed({roles:[{nome:'captador'}],permissions:new Set(['agendamentos.visualizar'])}));
assert(agendaAllowed({roles:[{nome:'agendador'}],permissions:new Set(['agendamentos.visualizar'])}));
console.log('PASS: calendário, horários locais, WhatsApp manual, contato com responsável e perfis.');


const first=queueParams({unit:'unidade',stage:'novas',page:2,search:'+55 (15) 99999-9999',inicio:'2026-12-01',fim:'2026-12-25'});
assert.equal(first.agenda_fila,'eq.novas');assert(!first.status);
assert.equal(first.offset,'60');assert.equal(first.limit,'31');
assert.equal(first['pessoa.telefone'],'ilike.*15999999999*');
assert.equal(first.and,'(data_captacao.gte.2026-12-01T00:00:00-03:00,data_captacao.lt.2026-12-26T00:00:00-03:00)');
assert(!first.select.includes('data_nascimento,telefone'));
assert.equal(queueParams({unit:'unidade',stage:'retornos'}).agenda_fila,'eq.retornos');assert.match(queueParams({unit:'unidade',stage:'retornos'}).order,/^proximo_contato.asc/);
assert.equal(queueParams({unit:'unidade',stage:'recuperacao',responsavel:'qa'}).responsavel_contato_id,'eq.qa');
const confirmed=queueParams({unit:'unidade',stage:'confirmadas',filter:'confirmado'});assert.equal(confirmed['agendamentos.status'],'eq.confirmado');assert.match(confirmed.select,/agendamentos_captacao_id_fkey!inner/);
assert.throws(()=>queueParams({unit:'unidade',inicio:'2026-12-25',fim:'2026-12-01'}),/Período inválido/);
console.log('PASS: filtros, telefone normalizado, paginação, confirmação e escopo da fila.');

for(const stage of ['novas','aguardando','retornos','agendados','recuperacao','arquivadas'])assert.equal(queueParams({unit:'unidade',stage}).agenda_fila,'eq.'+stage);
assert.throws(()=>queueParams({unit:'unidade',stage:'todos'}),/Fila inválida/);

assert.equal(queueParams({unit:'unidade',stage:'agendados'})['agendamentos.status'],'eq.agendado');
assert.equal(queueParams({unit:'unidade',stage:'confirmadas'}).agenda_fila,'eq.agendados');

const attended=queueParams({unit:'unidade',stage:'comparecimentos',filter:'compareceu'});
assert.equal(attended['agendamentos.status'],'eq.compareceu');assert(!('agenda_fila' in attended));assert(!('status' in attended));assert.match(attended.select,/agendamentos_captacao_id_fkey!inner/);assert.match(attended.select,/data_hora_comparecimento/);assert.equal(attended.unidade_id,'eq.unidade');
console.log('PASS: histórico de comparecimentos independente da etapa posterior.');

// Paleta por fase, preservando a ordem e os nomes das oito filas.
const {readFileSync}=await import('node:fs');
const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
const {STAGES}=await import('../agendamentos.js');
assert.deepEqual(STAGES.map(x=>x[0]),['novas','aguardando','retornos','agendados','confirmadas','comparecimentos','recuperacao','arquivadas']);
for(const [first,last,color] of [[1,2,'#f8f8f8'],[3,4,'#fff6e5'],[5,6,'#eaf4ed'],[7,8,'#fbeeed']])assert(css.includes('.ag-kpi:nth-child('+first+'),.ag-kpi:nth-child('+last+'){background:'+color));
console.log('PASS: cores agrupadas em quatro pares.');
