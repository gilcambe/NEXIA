'use strict';
// Contrato (Workstream 5, 10/12/2026: tela "Regras de categoria"). A pessoa cria uma regra
// "descrição ou estabelecimento → categoria" e os PRÓXIMOS lançamentos que batem com ela já entram
// com essa categoria (extrato, documento e "digitar rápido" via doc_confirmar). Criar, mudar ou apagar
// uma regra NUNCA muda um lançamento já gravado: não há recategorização retroativa. A categoria que a
// pessoa escolhe na hora de confirmar também nunca é trocada pela regra.
// Arquivos: netlify/functions/prumo-lib/documentos.js (regras_listar/salvar/apagar + aplicar na
// confirmação) e prumo/regras.js (tela), ligada em prumo/app.js, prumo/index.html e prumo/mes.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const ler = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

test('regras_salvar cria a regra, regras_listar mostra, e dado inválido é recusado', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  assert.deepEqual((await A({ acao: 'regras_listar' }))[1].regras, []);
  const [st, r] = await A({ acao: 'regras_salvar', texto: 'PADARIA DO ZE', categoria: 'alimentacao' });
  assert.equal(st, 200);
  assert.equal(r.categoria, 'alimentacao');
  assert.equal(r.texto, 'PADARIA DO ZE');
  const [, ls] = await A({ acao: 'regras_listar' });
  assert.equal(ls.regras.length, 1);
  assert.equal(ls.regras[0].texto, 'PADARIA DO ZE');
  assert.equal(ls.regras[0].categoria, 'alimentacao');
  assert.equal((await A({ acao: 'regras_salvar', texto: 'PADARIA DO ZE', categoria: 'alimentacao' }))[0], 200, 'salvar de novo não duplica');
  assert.equal((await A({ acao: 'regras_listar' }))[1].regras.length, 1);
  assert.equal((await A({ acao: 'regras_salvar', texto: 'X', categoria: 'nao-existe' }))[0], 400, 'categoria inválida');
  assert.equal((await A({ acao: 'regras_salvar', texto: '   ', categoria: 'alimentacao' }))[0], 400, 'texto vazio');
  assert.equal((await A({ acao: 'regras_salvar', texto: '12345', categoria: 'alimentacao' }))[0], 400, 'só número não vira chave');
});

test('regra nova categoriza o próximo extrato; o que não bate não muda', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  await A({ acao: 'regras_salvar', texto: 'PADARIA DO ZE', categoria: 'alimentacao' });
  const csv = 'Data;Descrição;Valor\n10/11/2026;PADARIA DO ZE 456;-12,50\n11/11/2026;POSTO SHELL;-100,00\n';
  const r = (await A({ acao: 'extrato_ler', nome: 'x.csv', conteudo: csv }))[1];
  assert.equal(r.prontos.find((x) => /PADARIA/.test(x.descricao)).categoria, 'alimentacao', 'regra nova vale no extrato');
  assert.equal(r.prontos.find((x) => /SHELL/.test(x.descricao)).categoria, 'outros', 'não mexe no resto');
  // E o lançamento gravado a partir dele fica com a categoria da regra.
  const [, conf] = await A({ acao: 'doc_confirmar', lancamentos: r.prontos });
  assert.equal(conf.gravados, 2);
  const lancs = (await A({ acao: 'lanc_listar', mes: '2026-11' }))[1].lancamentos;
  assert.equal(lancs.find((x) => /PADARIA/.test(x.descricao)).categoria, 'alimentacao');
  assert.equal(lancs.find((x) => /SHELL/.test(x.descricao)).categoria, 'outros');
});

test('regra criada depois não muda lançamento já gravado; apagar a regra não muda nada gravado', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-11-05', descricao: 'PADARIA DO ZE 123', valor: 20, tipo: 'despesa', categoria: 'outros' }] });
  const antes = (await A({ acao: 'lanc_listar', mes: '2026-11' }))[1].lancamentos;
  assert.equal(antes.length, 1);
  assert.equal(antes[0].categoria, 'outros');
  await A({ acao: 'regras_salvar', texto: 'PADARIA DO ZE', categoria: 'alimentacao' });
  const depois = (await A({ acao: 'lanc_listar', mes: '2026-11' }))[1].lancamentos;
  assert.equal(depois.length, 1, 'criar a regra não cria nem apaga lançamento');
  assert.equal(depois[0].categoria, 'outros', 'lançamento antigo não é recategorizado');
  assert.equal(depois[0].id, antes[0].id);
  const chave = (await A({ acao: 'regras_listar' }))[1].regras[0].chave;
  assert.equal((await A({ acao: 'regras_apagar', chave }))[0], 200);
  assert.deepEqual((await A({ acao: 'regras_listar' }))[1].regras, []);
  assert.equal((await A({ acao: 'regras_apagar', chave }))[0], 404, 'apagar de novo não existe mais');
  const fim = (await A({ acao: 'lanc_listar', mes: '2026-11' }))[1].lancamentos;
  assert.equal(fim.length, 1);
  assert.equal(fim[0].categoria, 'outros', 'apagar a regra também não muda o gravado');
});

test('doc_confirmar aplica a regra ao lançamento sem categoria; categoria escolhida vence a regra', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  await A({ acao: 'regras_salvar', texto: 'PADARIA DO ZE', categoria: 'alimentacao' });
  // "Digitar rápido" sem categoria (o formulário manda "outros"): a regra categoriza.
  const [, r1] = await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-09', descricao: 'PADARIA DO ZE 999', valor: 15, tipo: 'despesa', categoria: 'outros', documento: 'manual' }] });
  assert.equal(r1.gravados, 1);
  // A pessoa escolheu "compras" na hora de confirmar: a escolha dela vale, a regra não troca.
  await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-09', descricao: 'PADARIA DO ZE 100', valor: 15, tipo: 'despesa', categoria: 'compras', documento: 'manual' }] });
  const lancs = (await A({ acao: 'lanc_listar', mes: '2026-12' }))[1].lancamentos;
  assert.equal(lancs.find((x) => /999/.test(x.descricao)).categoria, 'alimentacao', 'regra vale no digitado sem categoria');
  assert.equal(lancs.find((x) => /100/.test(x.descricao)).categoria, 'compras', 'categoria escolhida vence a regra');
});

test('depois de apagar a regra, o próximo lançamento volta a ficar sem categoria', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  await A({ acao: 'regras_salvar', texto: 'UBER', categoria: 'transporte' });
  const chave = (await A({ acao: 'regras_listar' }))[1].regras[0].chave;
  await A({ acao: 'regras_apagar', chave });
  const csv = 'Data;Descrição;Valor\n10/12/2026;UBER *VIAGEM;-25,00\n';
  const r = (await A({ acao: 'extrato_ler', nome: 'x.csv', conteudo: csv }))[1];
  assert.equal(r.prontos[0].categoria, 'outros', 'sem a regra, não categoriza');
});

test('tela Regras existe, chama as ações e está ligada no menu e no Mês', () => {
  const tela = ler('prumo/regras.js');
  assert.match(tela, /MB\.telas\.regras/);
  assert.match(tela, /chamar\('regras_listar'/);
  assert.match(tela, /chamar\('regras_salvar'/);
  assert.match(tela, /chamar\('regras_apagar'/);
  assert.match(tela, /já estão gravados não mudam|não mudam/);
  assert.match(ler('prumo/app.js'), /'regras'/);
  assert.match(ler('prumo/app.js'), /regras: 'mes'/);
  assert.match(ler('prumo/index.html'), /data-aba="regras"/);
  assert.match(ler('prumo/mes.js'), /\['regras',/);
});
