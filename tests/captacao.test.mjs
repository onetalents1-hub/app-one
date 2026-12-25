import assert from 'node:assert/strict';
import {age,periodRange,normalizePhone,formatPhone,validPhone,whatsappUrl,internal,external,contactAvailable,formatCaptureList,whatsappListUrl} from '../captacao.js';
const now=new Date('2026-12-23T12:00:00Z');
assert.equal(age('2008-12-23',now),18);
assert.equal(age('2008-12-24',now),17);
assert.equal(age('2026-12-24',now),null);
assert.equal(age('2025-02-30',now),null);
assert.equal(age('',now),null);
assert.deepEqual(periodRange('semana',now),{p_inicio:'2026-12-21',p_fim:'2026-12-23'});
assert.deepEqual(periodRange('mes',now),{p_inicio:'2026-12-01',p_fim:'2026-12-23'});
assert.deepEqual(periodRange('anterior',now),{p_inicio:'2026-11-01',p_fim:'2026-11-30'});
assert.equal(normalizePhone('+55 (15) 99999-9990'),'15999999990');
assert.equal(formatPhone(''),'');
assert.equal(formatPhone('1'),'(1');
assert.equal(formatPhone('15'),'(15');
assert.equal(formatPhone('159'),'(15) 9');
assert.equal(formatPhone('15 3456.7890'),'(15) 3456-7890');
assert.equal(formatPhone('+55 (15) 99999-9990'),'(15) 99999-9990');
assert.equal(formatPhone('5515999999990'),'(15) 99999-9990');
assert.equal(formatPhone('(55) 99999-99990'),'(55) 99999-99990');
assert(validPhone('(15) 3456-7890'));
assert(validPhone('(15) 99999-9990'));
assert(validPhone('(55) 99999-9990'));
assert(!validPhone('(15) 123'));
assert(!validPhone('(05) 99999-9990'));
assert(!validPhone('(55) 99999-99990'));
assert(!validPhone('159999999900'));
assert.equal(whatsappUrl('15999999990'),'https://wa.me/5515999999990');
assert.equal(whatsappUrl('x'),null);
assert.equal(external({roles:[{nome:'captador'}]}),true);
assert.equal(external({roles:[{nome:'captador'},{nome:'gestor'}]}),false);
assert.equal(internal({roles:[{nome:'agendador'}]}),true);
console.log('PASS: idade, períodos, telefone/WhatsApp e perfis.');

const granted={id:'a',tipo_consentimento:'comunicacoes',status:'concedido',data_consentimento:'2026-12-22T10:00:00Z'};
const revoked={id:'b',tipo_consentimento:'comunicacoes',status:'revogado',data_revogacao:'2026-12-23T10:00:00Z'};
assert(contactAvailable({ativo:true,consentimentos:[]}));
assert(contactAvailable({ativo:true,consentimentos:[granted]}));
assert(!contactAvailable({ativo:true,consentimentos:[granted,revoked]}));
assert(!contactAvailable({ativo:false,consentimentos:[]}));
assert(contactAvailable({ativo:true,consentimentos:[{...revoked,tipo_consentimento:'uso_imagem'}]}));
console.log('PASS: contato inicial sem autorização formal e bloqueio de revogação.');

const sample=[
 {nome_completo:'Pessoa fictícia',idade:27,telefone:'15999999990',local_nome:'Local A',tipo:'primeira'},
 {nome_completo:'Menor fictício',idade:15,telefone:'15999999991',responsavel:'Responsável fictício',local_nome:'Local B',observacoes:'Retornar amanhã',tipo:'reabordagem'}
];
const message=formatCaptureList(sample);
assert.equal(message,['*Nome:* Pessoa fictícia','*Idade:* 27','*Telefone:* (15) 99999-9990','*Responsável:*','*Local:* Local A','*Obs:*','','*Nome:* Menor fictício','*Idade:* 15','*Telefone:* (15) 99999-9991','*Responsável:* Responsável fictício','*Local:* Local B','*Obs:* Reabordagem — Retornar amanhã'].join('\n'));
assert.equal(new URL(whatsappListUrl(message)).searchParams.get('text'),message);
assert.equal(whatsappListUrl(''),null);
assert.equal(whatsappListUrl('x'.repeat(6000)),null);
assert.equal(formatCaptureList([]),'');
console.log('PASS: lista diária WhatsApp, formatação, reabordagem, codificação e limite de URL.');

