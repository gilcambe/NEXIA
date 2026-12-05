'use strict';
// Dono 04/12/2026: "Meu Pluggy é pago". Alternativa grátis: script do Gmail (Google Apps Script) manda o trecho do e-mail do banco
// para o link de captura. Testa: o script gerado é JavaScript válido, recorta em volta do valor e o servidor lê o trecho.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lerNotificacao } = require('../../netlify/functions/prumo-lib/automatico.js');

const src = fs.readFileSync(path.join(__dirname, '../../prumo/automatico.js'), 'utf8');
const scriptGmail = new Function(src.match(/function scriptGmail[\s\S]*?\n  }\n/)[0] + ';return scriptGmail')();

function rodarScript(emails) {
  const enviados = []; const props = {};
  const ctx = {
    PropertiesService: { getUserProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    GmailApp: { search: () => [{ getMessages: () => emails.map((e, i) => ({ getId: () => 'm' + i, getDate: () => new Date(), getSubject: () => e.assunto, getPlainBody: () => e.corpo })) }] },
    UrlFetchApp: { fetch: (url, o) => enviados.push({ url, texto: JSON.parse(o.payload).texto }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => null }) }) }) },
  };
  const sc = scriptGmail('https://cortex.kernex.com.br/api/prumo?captura=abc');
  const fn = new Function(...Object.keys(ctx), sc + ';return { lerBanco, ligar };');
  return { api: fn(...Object.values(ctx)), enviados };
}

test('script do Gmail: válido, manda só o trecho do valor e não manda o mesmo e-mail duas vezes', () => {
  const { api, enviados } = rodarScript([
    { assunto: 'Compra aprovada', corpo: 'Olá! Sua compra no cartão final 1234 de R$ 42,90 em PADARIA SAO JOSE foi aprovada em 04/12. Seu limite disponível é R$ 3.000,00. Nunca pedimos sua senha.' },
    { assunto: 'Novidades', corpo: 'Sem valor nenhum aqui.' },
  ]);
  api.ligar(); api.lerBanco();
  assert.equal(enviados.length, 1, 'e-mail sem valor não vai; o mesmo e-mail não vai de novo');
  assert.match(enviados[0].url, /captura=abc$/);
  assert.doesNotMatch(enviados[0].texto, /senha/);
  const l = lerNotificacao(enviados[0].texto, '2026-12-04');
  assert.equal(l.valor, 42.9);
  assert.equal(l.tipo, 'despesa');
  assert.equal(l.descricao, 'PADARIA SAO JOSE');
  assert.equal(l.categoria, 'alimentacao');
});

test('Pix recebido por e-mail vira receita', () => {
  const { api, enviados } = rodarScript([{ assunto: 'Você recebeu um Pix', corpo: 'Você recebeu um Pix de R$ 1.200,00 de MARIA SILVA.' }]);
  api.lerBanco();
  const l = lerNotificacao(enviados[0].texto, '2026-12-04');
  assert.equal(l.tipo, 'receita'); assert.equal(l.valor, 1200);
});
