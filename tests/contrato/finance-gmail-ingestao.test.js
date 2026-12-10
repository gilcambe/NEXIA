'use strict';
// Dono 10/12/2026: atualização automática pelo Gmail. O Google Apps Script (scripts/gmail-ingestao.gs,
// 1x por dia às 7h) lê os e-mails do Itaú (conta corrente/cartão) e manda o movimento já estruturado
// para o endpoint ?ingestao=<código> (mesmo código secreto do link de captura; só o hash fica no banco).
// O lançamento entra pelo mesmo caminho de validação do doc_confirmar e nunca duplica (id = hash do conteúdo).
// Investimentos NÃO passam por aqui: ficam na Inter e andam pela cotação (bolsai/Brapi).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({ path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where: () => col(c), orderBy: () => col(c), limit: () => col(c) });
  return { dados, db: { collection: col } };
}

async function preparar() {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const { token } = (await p.agir('u1', { acao: 'captura_link' }))[1];
  const ev = (q, body) => ({ httpMethod: 'POST', headers: {}, queryStringParameters: q, body });
  return { p, b, token, ev };
}

test('ingestão do Gmail: movimento do Itaú vira lançamento; o mesmo e-mail não duplica', async () => {
  const { p, b, token, ev } = await preparar();
  const mov = { data: '2026-12-10', valor: 42.9, descricao: 'PADARIA SAO JOSE', estabelecimento: 'PADARIA SAO JOSE', tipo: 'despesa', instituicao: 'Itaú', confianca: 0.9 };
  const r = await p.handler(ev({ ingestao: token }, JSON.stringify(mov)));
  assert.equal(r.statusCode, 200);
  const corpo = JSON.parse(r.body);
  assert.equal(corpo.ok, true);
  assert.match(corpo.id, /^[a-f0-9]{20}$/, 'id é o hash do conteúdo');
  const r2 = await p.handler(ev({ ingestao: token }, JSON.stringify(mov)));
  assert.equal(JSON.parse(r2.body).repetido, true, 'o mesmo movimento não grava de novo');
  const ls = [...b.dados.entries()].filter(([k]) => k.startsWith('prumo_users/u1/lancamentos/')).map(([, v]) => v);
  assert.equal(ls.length, 1);
  assert.equal(ls[0].valor, 42.9);
  assert.equal(ls[0].origem, 'gmail');
  assert.equal(ls[0].conferir, true);
  assert.equal(ls[0].categoria, 'alimentacao', 'regras de categoria se aplicam (padaria)');
  const cfg = b.dados.get('prumo_users/u1/config/automatico');
  assert.equal(cfg.gmail_ultima, '2026-12-10T12:00:00.000Z', 'última ingestão registrada');
});

test('ingestão do Gmail: sem código dá 401; JSON inválido dá 400; sem valor dá 400', async () => {
  const { p, token, ev } = await preparar();
  assert.equal((await p.handler(ev({ ingestao: 'f'.repeat(48) }, '{}'))).statusCode, 401);
  assert.equal((await p.handler(ev({ ingestao: token }, '{invalido'))).statusCode, 400);
  const r = await p.handler(ev({ ingestao: token }, JSON.stringify({ data: '2026-12-10', descricao: 'X', tipo: 'despesa' })));
  assert.equal(r.statusCode, 400);
});

test('ingestão do Gmail: total de fatura já gravada é recusado (409), não vira cópia', async () => {
  const { p, b, token, ev } = await preparar();
  b.dados.set('prumo_users/u1/lancamentos/fat-2026-12-06-x', { id: 'fat-2026-12-06-x', data: '2026-12-06', descricao: 'Fatura Itau', valor: 100, tipo: 'despesa', categoria: 'fatura' });
  const r = await p.handler(ev({ ingestao: token }, JSON.stringify({ data: '2026-12-08', valor: 100, descricao: 'Fatura aberta - Dezembro', tipo: 'despesa' })));
  assert.equal(r.statusCode, 409);
});

// O script do Apps Script roda num sandbox (sem Gmail de verdade): Itaú entra, promoção e e-mail sem valor não entram.
function rodarScript(emails) {
  const enviados = []; const props = {};
  const ctx = {
    PropertiesService: { getUserProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    GmailApp: { search: () => [{ getMessages: () => emails.map((e, i) => ({ getId: () => 'm' + i, getDate: () => new Date('2026-12-10T10:00:00-03:00'), getSubject: () => e.assunto, getPlainBody: () => e.corpo })) }] },
    UrlFetchApp: { fetch: (url, o) => enviados.push({ url, payload: JSON.parse(o.payload) }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ atHour: () => ({ everyDays: () => ({ create: () => null }) }) }) }) },
    Utilities: { formatDate: () => '2026-12-10' },
  };
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/gmail-ingestao.gs'), 'utf8');
  const fn = new Function(...Object.keys(ctx), src + ';return { lerBanco: lerBanco, ligar: ligar };');
  return { api: fn(...Object.values(ctx)), enviados };
}

test('script do Gmail: Itaú vira JSON estruturado; promoção e e-mail sem valor não vão; não reenvia', () => {
  const { api, enviados } = rodarScript([
    { assunto: 'Compra aprovada', corpo: 'Olá! Sua compra no cartão final 1234 de R$ 42,90 em PADARIA SAO JOSE foi aprovada em 10/12.' },
    { assunto: 'Você recebeu um Pix', corpo: 'Você recebeu um Pix de R$ 1.200,00 de MARIA SILVA.' },
    { assunto: 'Promoção Itaú', corpo: 'Ganhe 50% de desconto em compras acima de R$ 100. Seu código é 123456.' },
    { assunto: 'Novidades', corpo: 'Sem valor nenhum aqui.' },
  ]);
  assert.equal(api.lerBanco(), 2, 'só os 2 movimentos vão');
  assert.equal(enviados.length, 2);
  assert.match(enviados[0].url, /ingestao=COLE_O_CODIGO_AQUI$/);
  assert.deepEqual(enviados[0].payload, { data: '2026-12-10', valor: 42.9, descricao: 'PADARIA SAO JOSE', estabelecimento: 'PADARIA SAO JOSE', tipo: 'despesa', instituicao: 'Itaú', confianca: 0.9 });
  assert.equal(enviados[1].payload.tipo, 'receita');
  assert.equal(enviados[1].payload.valor, 1200);
  assert.equal(api.lerBanco(), 0, 'segunda rodada não reenvia os mesmos e-mails');
});
