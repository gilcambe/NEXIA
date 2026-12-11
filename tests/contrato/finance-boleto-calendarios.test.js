'use strict';
// 2ª leva do compilado (10/12/2026): F20 boleto, F58 promoções, F80 proventos estimados, F35 explicação simples.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const B = require('../../netlify/functions/prumo-lib/boleto.js');
const C = require('../../netlify/functions/prumo-lib/calendarios.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

// Monta um boleto bancário válido (código de barras e linha digitável) a partir de banco, fator e valor.
function boletoBancario(bancoCod, fator, centavos, livre = '1234567890123456789012345') {
  const sem = bancoCod + '9' + String(fator).padStart(4, '0') + String(centavos).padStart(10, '0') + livre;
  const barras = sem.slice(0, 4) + B.mod11(sem) + sem.slice(4);
  const c1 = barras.slice(0, 4) + barras.slice(19, 24), c2 = barras.slice(24, 34), c3 = barras.slice(34, 44);
  const linha = c1 + B.mod10(c1) + c2 + B.mod10(c2) + c3 + B.mod10(c3) + barras[4] + barras.slice(5, 19);
  return { barras, linha };
}
function contaConsumo(centavos) { // segmento 3 (energia), valor real com mod10
  const sem = '836' + String(centavos).padStart(11, '0') + '00000000000000000000000000000'.slice(0, 29);
  const barras = sem.slice(0, 3) + B.mod10(sem) + sem.slice(3);
  const linha = [0, 1, 2, 3].map((k) => { const b = barras.slice(k * 11, k * 11 + 11); return b + B.mod10(b); }).join('');
  return { barras, linha };
}

test('F20: linha digitável bancária confere DV, valor, banco e vencimento (fator novo de 2025)', () => {
  const { linha, barras } = boletoBancario('341', 1658, 25990);
  assert.equal(linha.length, 47);
  const r = B.lerBoleto(linha.replace(/(\d{5})(\d{5})/, '$1.$2 '), '2026-12-11');
  assert.equal(r.ok, true, r.erro); assert.equal(r.banco, 'Itaú'); assert.equal(r.valor, 259.9); assert.equal(r.vencimento, '2026-12-12');
  assert.equal(r.codigo_barras, barras);
  assert.equal(B.lerBoleto(barras, '2026-12-11').valor, 259.9); // câmera lê os 44 dígitos
  const errado = linha.slice(0, 5) + ((Number(linha[5]) + 1) % 10) + linha.slice(6);
  assert.equal(B.lerBoleto(errado, '2026-12-11').ok, false);
  assert.equal(B.vencimentoDoFator(9999, '2025-01-10'), '2025-02-21');
  assert.equal(B.vencimentoDoFator(1000, '2025-03-01'), '2025-02-22');
});

test('F20: conta de consumo (48 dígitos) tem valor e pede o vencimento', () => {
  const { linha, barras } = contaConsumo(18745);
  const r = B.lerBoleto(linha, '2026-12-11');
  assert.equal(r.ok, true, r.erro); assert.equal(r.tipo, 'arrecadacao'); assert.equal(r.valor, 187.45); assert.equal(r.vencimento, null);
  assert.equal(r.segmento, 'Energia elétrica e gás'); assert.equal(B.lerBoleto(barras, '2026-12-11').valor, 187.45);
  assert.equal(B.lerBoleto('123', '2026-12-11').ok, false);
});

test('F20 pela ação: lança como conta a pagar futura e não lança duas vezes', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const { linha } = boletoBancario('237', 1670, 10000);
  const [s0, l0] = await P.agir('u', { acao: 'boleto_ler', codigo: linha });
  assert.equal(s0, 200); assert.equal(l0.banco, 'Bradesco');
  const [s, r] = await P.agir('u', { acao: 'boleto_lancar', codigo: linha, descricao: 'Escola' });
  assert.equal(s, 200, JSON.stringify(r)); assert.equal(r.valor, 100); assert.equal(r.vencimento, '2026-12-24');
  const doc = (await b.collection('prumo_users').doc('u').collection('lancamentos').doc(r.id).get()).data();
  assert.equal(doc.status, 'previsto'); assert.equal(doc.tipo, 'despesa'); assert.equal(doc.origem, 'boleto');
  assert.equal((await P.agir('u', { acao: 'boleto_lancar', codigo: linha, descricao: 'Escola' }))[0], 409);
  const conta = contaConsumo(5000).linha;
  assert.equal((await P.agir('u', { acao: 'boleto_lancar', codigo: conta }))[0], 400); // sem vencimento
  assert.equal((await P.agir('u', { acao: 'boleto_lancar', codigo: conta, vencimento: '2026-12-20' }))[0], 200);
});

test('F58: datas de promoção calculadas (Black Friday 2026 = 27/11) e só os próximos 12 meses', () => {
  const d = C.datasDoAno(2026);
  assert.equal(d.find((x) => x.nome === 'Black Friday').data, '2026-11-27');
  assert.equal(d.find((x) => x.nome === 'Cyber Monday').data, '2026-11-30');
  assert.equal(d.find((x) => x.nome === 'Dia das Mães').data, '2026-05-10');
  assert.equal(C.datasDoAno(2027).find((x) => x.nome === 'Black Friday').data, '2027-11-26');
  const p = C.promocoes('2026-12-11');
  assert.equal(p[0].nome, 'Trocas e saldões pós-Natal'); assert.equal(p[0].dias, 15);
  assert.ok(p.every((x) => x.data >= '2026-12-11' && x.data < '2027-12-11'));
});

test('F80: proventos do último ano viram estimativa por mês; mês atual já pago não repete', async () => {
  const cal = C.calendarioProventos([{ ticker: 'AAAA11', quantidade: 100, pagamentos: [{ data: '2026-01-15', valor: 0.1 }, { data: '2026-12-05', valor: 0.12 }] }, { ticker: 'BBBB3', quantidade: 0, pagamentos: [{ data: '2026-03-01', valor: 1 }] }], '2026-12-11');
  assert.equal(cal.meses.length, 12); assert.equal(cal.meses[0].mes, '2026-12'); assert.equal(cal.meses[0].total, 0);
  assert.equal(cal.meses[1].mes, '2027-01'); assert.equal(cal.meses[1].total, 10);
  assert.equal(cal.total_12m, 10);
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  await b.collection('prumo_users').doc('u').collection('carteira').doc('x').set({ id: 'x', nome: 'Fundo', ticker: 'CCCC11', quantidade: 10, tipo: 'fiis', valor: 1000 });
  P.deps.fetch = async (url) => ({ ok: true, status: 200, json: async () => (/CCCC11/.test(url) ? { chart: { result: [{ events: { dividends: { a: { amount: 1, date: Date.parse('2026-06-10') / 1000 } } } }] } } : {}) });
  const [s, r] = await P.agir('u', { acao: 'proventos_calendario' });
  assert.equal(s, 200, JSON.stringify(r)); assert.equal(r.ativos, 1); assert.equal(r.total_12m, 10);
  assert.equal(r.meses.find((m) => m.mes === '2027-06').total, 10); assert.match(r.aviso, /Estimativa/);
});

test('F35: explicação simples só dos tipos pedidos, com aviso de não recomendação', async () => {
  const r = C.explicar(['renda_fixa', 'fiis', 'xyz']);
  assert.deepEqual(r.itens.map((x) => x.tipo), ['renda_fixa', 'fiis']);
  assert.ok(r.itens.every((x) => x.o_que_e && x.risco && x.saque && x.imposto));
  assert.match(r.aviso, /Não é recomendação/);
  assert.equal(C.explicar().itens.length, Object.keys(C.EXPLICA).length);
});

test('telas ligadas: Boleto no Mês, Datas no Patrimônio, Entenda na Carteira', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
  assert.match(ler('boleto.js'), /MB\.telas\.boleto/); assert.match(ler('boleto.js'), /BarcodeDetector/);
  assert.match(ler('datas.js'), /MB\.telas\.datas/);
  assert.match(ler('index.html'), /data-aba="boleto"/); assert.match(ler('index.html'), /data-aba="datas"/);
  assert.match(ler('mes.js'), /\['boleto'/); assert.match(ler('patrimonio.js'), /\['datas'/);
  assert.match(ler('carteira.js'), /investimento_explicar/);
});
