import assert from 'node:assert/strict';
import {mobileWhatsAppMessage,mobileWhatsAppBatch,mobileStatusLabel,mobileResultsSummary} from '../captacao.js?v=0.6.3';
const row={captacao_id:'1',nome_completo:'Pessoa fictícia',idade:20,telefone:'15999999990',local_nome:'Local de teste',tipo:'primeira'};
const m=mobileWhatsAppMessage('Captadora Teste',[row]);
assert(m.startsWith('*Captadora Teste enviando 1 captação.*'));
assert(m.includes('*Nome:* Pessoa fictícia'));
assert(mobileWhatsAppMessage('Captadora Teste',[row,row]).startsWith('*Captadora Teste enviando 2 captações.*'));
const all=Array.from({length:100},(_,i)=>({...row,captacao_id:String(i),observacoes:'x'.repeat(150)}));
const batch=mobileWhatsAppBatch('Captadora Teste',all);
assert(batch.selected.length>0&&batch.selected.length<100);
assert(batch.url.length<=6000);
assert(decodeURIComponent(batch.url).includes('enviando '+batch.selected.length+' captações'));
assert.equal(mobileStatusLabel('nao_abordado'),'Ainda não abordada');
assert.equal(mobileStatusLabel('fechamento_comercial'),'Fechamento comercial');
assert.equal(mobileStatusLabel('contrato_registrado'),'Contrato registrado');
assert.equal(mobileWhatsAppBatch('Captadora Teste',[]).url,null);
console.log('PASS: cabeçalho, mensagem original, lotes e distinção entre fechamento e contrato.');

const summary={total:30,tentativas:24,contatos:16,agendamentos:10,comparecimentos:5,fechamentos:4,contratos:1,situacoes:{nao_abordado:6,aguardando_resposta:8,contato_invalido:2}};
assert.deepEqual(mobileResultsSummary(summary),{captadas:30,agendadas:10,compareceram:5,fechamentos:4,contratos:1,naoContatadas:6,aguardando:8,responderam:16});
// No contacts pending should display actual zero; invalid contacts are not counted as waiting.
assert.deepEqual(mobileResultsSummary({total:0,agendamentos:0,comparecimentos:0,fechamentos:0,contratos:0,contatos:0,situacoes:{}}),{captadas:0,agendadas:0,compareceram:0,fechamentos:0,contratos:0,naoContatadas:0,aguardando:0,responderam:0});
assert.throws(()=>mobileResultsSummary({...summary,fechamentos:null}));
console.log('PASS: resultados simplificados, dados reais, zeros e distinção entre fechamentos e contratos.');

