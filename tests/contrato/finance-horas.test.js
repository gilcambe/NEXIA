'use strict';
// Kernex Finance, controle de horas PJ (dono 10/12/2026): timer, lançamento manual, totais do mês
// e estimativa MEI (bruto − DAS fixo − custos fixos; sem alíquota %).
// Exemplo real: 17h × R$ 50 = R$ 850 (NFS-e 04/12/2026, Taking, PO36082).
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
const H = require('../../netlify/functions/prumo-lib/horas.js');

function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

async function montar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  return (x) => P.agir('u', x);
}

test('valor da sessão: 17h a R$ 50 = R$ 850; 90 min a R$ 50 = R$ 75', () => {
  assert.equal(H.valorSessaoCentavos(17 * 60, 50), 85000);
  assert.equal(H.valorSessaoCentavos(90, 50), 7500);
  assert.equal(H.valorSessaoCentavos(30, 50), 2500);
});

test('timer: inicia, aparece como ativo e sobrevive (início no servidor); parar registra os minutos', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results', valor_hora: 50 });
  const [st, ini] = await A({ acao: 'horas_timer_iniciar', cliente_id: cli.id, descricao: 'suporte' });
  assert.equal(st, 200);
  // Segundo timer ao mesmo tempo é recusado.
  assert.equal((await A({ acao: 'horas_timer_iniciar', cliente_id: cli.id }))[0], 409);
  const [, ativo] = await A({ acao: 'horas_timer_ativo' });
  assert.equal(ativo.ativo.id, ini.id);
  assert.equal(ativo.ativo.inicio, '2026-12-10T12:00:00.000Z');
  // 2h depois: parar registra 120 minutos e R$ 100.
  P.deps.agora = () => new Date('2026-12-10T14:00:00Z');
  const [stp, par] = await A({ acao: 'horas_timer_parar', id: ini.id });
  assert.equal(stp, 200); assert.equal(par.sessao.minutos, 120); assert.equal(par.sessao.valor_bruto, 100); assert.equal(par.sessao.status, 'pendente');
});

test('manual + resumo MEI: 17h = R$ 850 bruto; DAS R$ 80,90 e contador R$ 150 => líquido R$ 619,10', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results' });
  await A({ acao: 'horas_config_salvar', valor_hora_padrao: 50, das_valor: 80.9, custos_fixos: [{ nome: 'Contador', valor: 150 }] });
  const [st] = await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-11-17', inicio: '09:00', fim: '18:00', descricao: 'suporte' });
  assert.equal(st, 200); // 9h = R$ 450
  await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-11-30', minutos: 480, descricao: 'suporte' });
  const [, r] = await A({ acao: 'horas_resumo', mes: '2026-11' });
  assert.equal(r.minutos, 17 * 60); assert.equal(r.bruto, 850); assert.equal(r.liquido_estimado, 619.1);
  assert.equal(r.deducoes[0].nome, 'DAS (MEI)'); assert.equal(r.deducoes[0].valor, 80.9);
  assert.ok(r.premissas.some((p) => /não há alíquota/.test(p)));
  assert.equal(r.por_cliente[0].bruto, 850);
});

test('sem DAS configurado: só o bruto, sem líquido inventado', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results' });
  await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-12-01', minutos: 60 });
  const [, r] = await A({ acao: 'horas_resumo', mes: '2026-12' });
  assert.equal(r.bruto, 50); assert.equal(r.liquido_estimado, null);
  assert.ok(r.premissas.some((p) => /DAS ainda não configurado/.test(p)));
});

test('faturar: só aí vira lançamento (receita PJ, renda, com sessao_id); faturar de novo é recusado', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results' });
  const [, s] = await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-12-02', minutos: 120 });
  // Antes de faturar, nada em lancamentos.
  let [, l] = await A({ acao: 'lanc_listar', mes: '2026-12', perfil: 'pj' });
  assert.equal(l.total, 0);
  const [st, f] = await A({ acao: 'horas_sessao_faturar', id: s.id });
  assert.equal(st, 200);
  [, l] = await A({ acao: 'lanc_listar', mes: '2026-12', perfil: 'pj' });
  assert.equal(l.total, 1); assert.equal(l.lancamentos[0].tipo, 'receita'); assert.equal(l.lancamentos[0].categoria, 'renda');
  assert.equal(l.lancamentos[0].perfil, 'pj'); assert.equal(l.lancamentos[0].sessao_id, s.id); assert.equal(l.lancamentos[0].valor, 100);
  assert.equal(f.lancamento_id, l.lancamentos[0].id);
  assert.equal((await A({ acao: 'horas_sessao_faturar', id: s.id }))[0], 409);
  // PF não vê a receita PJ.
  [, l] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(l.total, 0);
});

test('cliente com sessões não some; sessão faturada não apaga nem edita', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results' });
  const [, s] = await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-12-03', minutos: 60 });
  assert.equal((await A({ acao: 'horas_cliente_apagar', id: cli.id }))[0], 409);
  await A({ acao: 'horas_sessao_faturar', id: s.id });
  assert.equal((await A({ acao: 'horas_sessao_apagar', id: s.id }))[0], 409);
  assert.equal((await A({ acao: 'horas_sessao_salvar', id: s.id, cliente_id: cli.id, data: '2026-12-03', minutos: 30 }))[0], 409);
});

test('exportar CSV do mês traz as sessões e o bruto', async () => {
  const A = await montar();
  const [, cli] = await A({ acao: 'horas_cliente_salvar', nome: 'Taking Results' });
  await A({ acao: 'horas_sessao_salvar', cliente_id: cli.id, data: '2026-12-04', minutos: 60, descricao: 'suporte' });
  const [st, x] = await A({ acao: 'horas_exportar', mes: '2026-12' });
  assert.equal(st, 200); assert.equal(x.nome_arquivo, 'horas-consultoria-2026-12.csv');
  assert.match(x.csv, /Taking Results/); assert.match(x.csv, /50,00/);
});
