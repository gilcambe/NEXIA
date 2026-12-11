'use strict';
// F07 (10/12/2026): relatório do mês por cliente (pronto para enviar) e rascunho de NFS-e com os dados da última
// nota guardados no cliente. O app não emite nota.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

async function montar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Cliente Exemplo', valor_hora: 50 });
  for (const [data, inicio, fim, descricao] of [['2026-12-02', '09:00', '13:00', 'suporte'], ['2026-12-02', '14:00', '15:30', 'reunião'], ['2026-12-05', '09:00', '12:30', '']]) {
    const [st, r] = await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data, inicio, fim, descricao });
    assert.equal(st, 200, JSON.stringify(r));
  }
  await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-11-28', inicio: '09:00', fim: '10:00' }); // outro mês
  return { A, id: cli.id };
}

test('F07: relatório soma por dia e o total = horas × valor/hora', async () => {
  const { A, id } = await montar();
  const [st, r] = await A({ acao: 'horas_relatorio', mes: '2026-12', cliente_id: id });
  assert.equal(st, 200, JSON.stringify(r));
  assert.deepEqual(r.dias.map((d) => [d.data, d.minutos]), [['2026-12-02', 330], ['2026-12-05', 210]]);
  assert.equal(r.minutos, 540);
  assert.equal(r.total, 450); // 9 h × R$ 50
  assert.equal(r.periodo, '02/12/2026 a 05/12/2026');
  assert.match(r.texto, /Total: 9h.*R\$ 450,00/);
  assert.match(r.texto, /suporte; reunião/);
  assert.equal(r.rascunho_nfse.valor, 450);
  assert.match(r.rascunho_nfse.aviso, /não emite/);
});

test('F07: dados da nota ficam no cliente e entram no rascunho do mês seguinte', async () => {
  const { A, id } = await montar();
  const [st] = await A({ acao: 'horas_nfse_salvar', cliente_id: id, tomador: 'Exemplo Ltda', documento: '00.000.000/0001-00', codigo_servico: '1.07', descricao: 'Consultoria em TI', referencia: 'Pedido 123' });
  assert.equal(st, 200);
  const [, r] = await A({ acao: 'horas_relatorio', mes: '2026-12', cliente_id: id });
  assert.equal(r.rascunho_nfse.tomador, 'Exemplo Ltda');
  assert.equal(r.rascunho_nfse.codigo_servico, '1.07');
  assert.match(r.rascunho_nfse.descricao, /^Consultoria em TI — período 02\/12\/2026 a 05\/12\/2026: 9h.*Pedido 123$/);
  assert.equal((await A({ acao: 'horas_nfse_salvar', cliente_id: 'nao-existe' }))[0], 404);
  assert.equal((await A({ acao: 'horas_relatorio', mes: '2026-12' }))[0], 400);
});

test('F07: tela de Horas tem o botão e o diálogo ligados às ações', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/horas.js'), 'utf8');
  assert.match(s, /data-relatorio=/);
  assert.match(s, /chamar\('horas_relatorio'/);
  assert.match(s, /chamar\('horas_nfse_salvar'/);
  assert.match(s, /Imprimir \/ salvar PDF/);
});
