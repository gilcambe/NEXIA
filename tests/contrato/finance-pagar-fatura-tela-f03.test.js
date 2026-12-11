'use strict';
// F03 (10/12/2026): botão "Pagar fatura" na tela. A fatura paga sai do "a pagar", o painel manda o fatura_id para o
// botão, e "desfazer" apaga o pagamento e devolve a fatura ao "a pagar".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const prv = require('../../netlify/functions/prumo-lib/previsto.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const FAT = 'fat-2026-12-20-nubank';

function preparar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  return (x) => P.agir('u', x);
}

test('F03: fatura paga antes do vencimento sai do a pagar do mês; desfazer devolve', async () => {
  const A = preparar();
  assert.equal((await A({ acao: 'fatura_gravar', nome: 'Nubank', valor: 500, vencimento: '2026-12-20' }))[0], 200);
  const aPagar = async () => prv.resumoPrevisto({ lancs: (await A({ acao: 'lanc_listar' }))[1].lancamentos, pagamentos: [], dividas: [] }, '2026-12', '2026-12-10');
  let r = await aPagar();
  const item = r.itens.find((x) => x.tipo === 'pagar' && x.id === FAT);
  assert.ok(item, 'fatura aberta aparece no a pagar');
  assert.equal(item.fatura, true, 'marcada como fatura para a tela mostrar o botão');
  assert.equal(r.a_pagar, 500);

  const [st] = await A({ acao: 'fatura_pagar', fatura_id: FAT, pago_em: '2026-12-10' });
  assert.equal(st, 200);
  r = await aPagar();
  assert.equal(r.itens.some((x) => x.id === FAT), false, 'fatura paga não está mais no a pagar');
  assert.equal(r.a_pagar, 0);

  const [st2, d] = await A({ acao: 'fatura_despagar', fatura_id: FAT });
  assert.equal(st2, 200, JSON.stringify(d));
  const todos = (await A({ acao: 'lanc_listar' }))[1].lancamentos;
  assert.equal(todos.some((l) => l.tipo === 'pagamento_fatura'), false, 'o pagamento foi apagado');
  const fat = todos.find((l) => l.id === FAT);
  assert.equal(fat.pago_em, undefined);
  assert.equal(fat.pagamento_id, undefined);
  r = await aPagar();
  assert.equal(r.a_pagar, 500, 'voltou para o a pagar');
});

test('F03: desfazer de algo que não é fatura é recusado', async () => {
  const A = preparar();
  assert.equal((await A({ acao: 'fatura_despagar', fatura_id: 'nao-existe' }))[0], 404);
  assert.equal((await A({ acao: 'fatura_despagar' }))[0], 400);
});

test('F03: telas Mês e Início têm o botão Pagar e o desfazer ligados às ações', () => {
  const mes = fs.readFileSync(path.join(__dirname, '../../prumo/mes.js'), 'utf8');
  const ini = fs.readFileSync(path.join(__dirname, '../../prumo/inicio.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '../../prumo/app.js'), 'utf8');
  assert.match(mes, /data-pagar-fatura/);
  assert.match(mes, /MB\.api\('fatura_pagar'/);
  assert.match(ini, /data-despagar/);
  assert.match(ini, /MB\.api\('fatura_despagar'/);
  assert.match(ini, /paga em/);
  assert.match(app, /'fatura_despagar'/);
});
