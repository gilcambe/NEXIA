'use strict';
// F02 (10/12/2026): a importação do OFX de dezembro criou duplicatas — o mesmo rendimento/pagamento já tinha sido
// lançado por outra fonte (print, e-mail) com outra descrição, e o id exato não pegava. Agora: mesmo valor, mesmo
// sentido e data a até 1 dia de algo já gravado vai para "conferir" (não entra sozinho); reimportar não grava nada.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const tr = (data, valor, memo, id) => `<STMTTRN><TRNTYPE>OTHER<DTPOSTED>${data.replace(/-/g, '')}120000<TRNAMT>${valor}<FITID>${id}<MEMO>${memo}</STMTTRN>`;
const OFX = 'OFXHEADER:100\n<OFX><BANKTRANLIST>'
  + tr('2026-12-02', '6.29', 'REND PAGO APLIC AUT', 'a1')
  + tr('2026-12-03', '-1192.75', 'PAGTO FATURA CARTAO', 'a2')
  + tr('2026-12-04', '-45.90', 'PADARIA DO BAIRRO', 'a3')
  + '</BANKTRANLIST></OFX>';

function preparar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  return (x) => P.agir('u', x);
}
const ler = async (A) => (await A({ acao: 'extrato_ler', nome: 'extrato.ofx', conteudo: OFX }))[1];

test('F02: movimento já lançado por outra fonte (outra descrição) vai para conferir, não entra sozinho', async () => {
  const A = preparar();
  // Lançados antes por print/e-mail, com descrições diferentes e o pagamento um dia antes.
  await A({ acao: 'doc_confirmar', lancamentos: [
    { data: '2026-12-02', descricao: 'Rendimento conta', valor: 6.29, tipo: 'receita', categoria: 'investimento' },
    { data: '2026-12-02', descricao: 'Pagamento fatura Itaú', valor: 1192.75, tipo: 'despesa', categoria: 'outros' },
  ] });
  const r = await ler(A);
  assert.deepEqual(r.prontos.map((x) => x.descricao), ['PADARIA DO BAIRRO'], 'só o que é novo entra');
  assert.equal(r.conferir.length, 2);
  assert.ok(r.conferir.every((x) => /^parece já lançado: /.test(x.motivo)), JSON.stringify(r.conferir.map((x) => x.motivo)));
});

test('F02: reimportar o mesmo OFX depois de confirmar não grava nada de novo', async () => {
  const A = preparar();
  const r1 = await ler(A);
  assert.equal(r1.prontos.length, 3);
  const [st, c] = await A({ acao: 'doc_confirmar', lancamentos: r1.prontos });
  assert.equal(st, 200); assert.equal(c.gravados, 3);
  const r2 = await ler(A);
  assert.equal(r2.prontos.length, 0);
  assert.equal(r2.ja_lancados, 3);
});

test('F02: mesmo valor em sentido contrário ou 2+ dias longe não é tratado como repetido', async () => {
  const A = preparar();
  await A({ acao: 'doc_confirmar', lancamentos: [
    { data: '2026-12-02', descricao: 'Estorno', valor: 45.9, tipo: 'receita', categoria: 'outros' }, // sentido oposto
    { data: '2026-12-07', descricao: 'Rendimento', valor: 6.29, tipo: 'receita', categoria: 'outros' }, // 5 dias depois
  ] });
  const r = await ler(A);
  assert.equal(r.prontos.length, 3);
  assert.equal(r.conferir.length, 0);
});
