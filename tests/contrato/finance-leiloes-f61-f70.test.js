'use strict';
// F61–F70 (compilado de 10/12/2026): monitor de leilões. Casos reais do documento viram teste:
// - HB20S 2017, lance R$ 33.000 → total estimado R$ 37.500; teto R$ 40.000 de lance / R$ 44.850 no total.
// - Cronos com dano na longarina dos dois lados e na caixa de roda → sem selo verde; não passar do lance inicial.
// - Imóvel Caixa sem ocupação informada → "ocupação não confirmada"; nunca "desocupado".
// - Lote Albino, pátio R$ 800 e comissão 5% → total = lance × 1,05 + 800, antes da logística.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../../netlify/functions/prumo-lib/leiloes.js');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

const HB20S = { tipo: 'carro', titulo: 'HB20S 1.6 automático 2017', lance_atual: 33000, comissao_pct: 5, patio: 800, logistica_estimada: 1500, doc_estimada: 550, referencia_mercado: 59800 };

test('Albino: total = lance × 1,05 + R$ 800 antes da logística, com a decomposição e a fonte de cada parcela', () => {
  const c = L.custoTotal({ tipo: 'carro', lance_atual: 30000, comissao_pct: 5, patio: 800 });
  assert.equal(c.total, 30000 * 1.05 + 800);
  assert.deepEqual(c.partes.map((p) => [p.valor, p.fonte]), [[30000, 'informado'], [1500, 'edital'], [800, 'informado']]);
  const semEdital = L.custoTotal({ tipo: 'carro', lance_atual: 10000 });
  assert.equal(semEdital.partes[1].fonte, 'estimativa', 'comissão sem edital aparece como estimativa');
});

test('HB20S 2017: total estimado R$ 37.500; teto R$ 40.000 de lance / R$ 44.850 no total', () => {
  assert.equal(L.custoTotal(HB20S).total, 37500);
  const t = L.tetoLance(HB20S, { margem_pct: 25 });
  assert.deepEqual([t.teto_lance, t.teto_total], [40000, 44850]);
  assert.match(L.avaliar(HB20S, { margem_pct: 25 }).recomendacao, /Pare em R\$ 40\.000 de lance \(R\$ 44\.850,00 no total\)/);
  // Teto total da busca menor que o da margem manda.
  assert.equal(L.tetoLance(HB20S, { margem_pct: 25, teto_total_carro: 40000 }).teto_total <= 40000, true);
});

test('Cronos com dano estrutural: score rebaixado, sem selo verde, não passar do lance inicial', () => {
  const cronos = { tipo: 'carro', titulo: 'Cronos', lance_atual: 20000, comissao_pct: 5, referencia_mercado: 60000, riscos: { estrutural: true } };
  const a = L.avaliar(cronos, {});
  assert.notEqual(a.cor, 'verde');
  assert.ok(a.score <= 30);
  assert.equal(a.recomendacao, 'Não passe do lance inicial.');
  assert.ok(a.motivos.some((m) => /estrutural/i.test(m)));
  const bom = L.avaliar({ ...cronos, riscos: {} }, {});
  assert.equal(bom.cor, 'verde', 'o mesmo lote sem dano seria verde');
});

test('Imóvel Caixa sem ocupação informada: "ocupação não confirmada", desocupação como risco; nunca "desocupado"', () => {
  const im = { tipo: 'imovel', titulo: 'Apto', lance_atual: 200000, avaliacao: 300000, riscos: { ocupacao: null } };
  const a = L.avaliar(im, {});
  assert.ok(a.motivos.some((m) => /Ocupação não confirmada/.test(m)));
  assert.ok(!a.motivos.some((m) => /desocupado/i.test(m.replace(/desocupação/gi, ''))));
  const c = L.custoTotal(im);
  assert.ok(c.partes.some((p) => /ITBI e cartório/.test(p.nome) && p.fonte === 'estimativa' && p.valor === 10000));
});

test('lista da Caixa: lê o CSV real (latin1, ;) e filtra por cidade ou bairro e teto', () => {
  const csv = ' Lista de Imóveis da Caixa;;Data de geração:;09/12/2026;;;;;;;\n N° do imóvel;UF;Cidade;Bairro;Endereço;Preço;Valor de avaliação;Desconto;Financiamento;Descrição;Modalidade de venda;Link de acesso\n'
    + ' 1444408501866 ;SP ;CIDADE A ;CENTRO ;RUA X, 1 ;219.294,46;301.000,00;27.14;Sim;Apartamento, 0.00 de área total, 51.43 de área privativa, 0.00 de área do terreno.;Venda Direta Online;https://venda-imoveis.caixa.gov.br/sistema/detalhe-imovel.asp?hdnimovel=1444408501866\n'
    + ' 1444408501867 ;SP ;SAO PAULO ;BAIRRO B ;RUA Y, 2 ;199.000,00;250.000,00;20.4;Não;Casa, 0.00 de área total, 70.00 de área privativa, 100.00 de área do terreno.;Leilão SFI - Edital Único;https://venda-imoveis.caixa.gov.br/sistema/detalhe-imovel.asp?hdnimovel=1444408501867\n'
    + ' 1444408501868 ;SP ;SAO PAULO ;OUTRO ;RUA Z, 3 ;150.000,00;200.000,00;25;Sim;Casa, 0.00 de área total, 60.00 de área privativa.;Venda Online;https://venda-imoveis.caixa.gov.br/x\n';
  const l = L.lerCaixa(csv);
  assert.equal(l.length, 3);
  assert.deepEqual([l[0].lance_atual, l[0].avaliacao, l[0].area_m2, l[0].tipo_imovel], [219294.46, 301000, 51.43, 'Apartamento']);
  const f = L.filtrarCaixa(l, { cidades: ['Cidade A'], bairros: ['Bairro B'], teto_lance_imovel: 250000 });
  assert.deepEqual(f.map((x) => x.lote_id_externo), ['1444408501866', '1444408501867']);
});

test('alertas: lote bom, encerrando abaixo do teto (≤ 2h15), passou do teto (uma vez só) e encerrado', () => {
  const agora = new Date('2026-12-10T12:00:00Z');
  const l = { ...HB20S, encerra_em: '2026-12-10T14:00:00Z' };
  let r = L.alertasDoLote(l, { margem_pct: 25, score_min: 60 }, agora);
  assert.deepEqual(r.alertas.map((a) => a.tipo).sort(), ['encerrando', 'novo']);
  r = L.alertasDoLote({ ...l, alertas_enviados: r.marcas }, { margem_pct: 25, score_min: 60 }, agora);
  assert.equal(r.alertas.length, 0, 'não repete');
  r = L.alertasDoLote({ ...l, lance_atual: 41000 }, { margem_pct: 25 }, agora);
  assert.ok(r.alertas.some((a) => a.tipo === 'passou_teto'));
  r = L.alertasDoLote({ ...l, status: 'vendido', preco_final: 40000 }, { margem_pct: 25 }, agora);
  assert.match(r.alertas.find((a) => a.tipo === 'encerrado').texto, /dentro do teto de R\$ 40\.000/);
});

test('revenda e comparador mostram lucro, margem e diferença para a referência', () => {
  const rv = L.revenda({ ...HB20S, revenda: { preco_venda: 50000, reparo: 2000, anuncio: 500 } });
  assert.deepEqual([rv.lucro, rv.custo_total], [10000, 37500]);
  const cp = L.comparar(HB20S);
  assert.deepEqual([cp.diferenca, cp.diferenca_pct], [22300, 37.3]);
});

test('ações: salvar lote, listar com cálculo, encerrar (vai para o histórico), FIPE e apagar', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  P.deps.fetch = async (url) => {
    const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    if (/\/marcas$/.test(url)) return ok([{ codigo: '26', nome: 'Hyundai' }]);
    if (/\/marcas\/26\/modelos$/.test(url)) return ok({ modelos: [{ codigo: 1, nome: 'HB20S Comfort Plus 1.6 Flex 16V Aut.' }, { codigo: 2, nome: 'Creta 2.0' }] });
    if (/\/modelos\/1\/anos$/.test(url)) return ok([{ codigo: '2017-1', nome: '2017 Gasolina' }]);
    if (/\/anos\/2017-1$/.test(url)) return ok({ Valor: 'R$ 59.800,00', Modelo: 'HB20S Comfort Plus 1.6', AnoModelo: 2017, MesReferencia: 'dezembro de 2026' });
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const A = (x) => P.agir('u', x);
  const [sf, fp] = await A({ acao: 'leilao_fipe', marca: 'Hyundai', modelo: 'HB20S 1.6', ano: 2017 });
  assert.equal(sf, 200, JSON.stringify(fp)); assert.equal(fp.valor, 59800); assert.match(fp.fonte, /FIPE/);
  assert.equal((await A({ acao: 'leilao_config_salvar', margem_pct: 25, score_min: 60 }))[0], 200);
  assert.equal((await A({ acao: 'leilao_lote_salvar', titulo: 'x', lance_atual: 1, url_original: 'http://inseguro' }))[0], 400);
  const [s1, r1] = await A({ acao: 'leilao_lote_salvar', ...HB20S, referencia_fonte: fp.fonte, url_original: 'https://leiloeiro.exemplo/lote/1', encerra_em: '2026-12-10T14:00:00Z' });
  assert.equal(s1, 200, JSON.stringify(r1));
  const [, lst] = await A({ acao: 'leilao_listar' });
  const lote = lst.lotes[0];
  assert.equal(lote.custo.total, 37500); assert.equal(lote.teto.teto_lance, 40000);
  assert.ok(lst.alertas.some((a) => a.tipo === 'encerrando'));
  assert.match(lst.aviso, /não dá lance/);
  assert.equal((await A({ acao: 'leilao_listar' }))[1].alertas.length, 0, 'alerta só uma vez');
  const [, enc] = await A({ acao: 'leilao_encerrar', id: r1.id, preco_final: 40000 });
  assert.equal(enc.diferenca_teto, 0);
  const [, h] = await A({ acao: 'leilao_historico', q: 'hb20s' });
  assert.equal(h.vendidos.length, 1); assert.equal(h.vendidos[0].preco_final, 40000);
  assert.equal((await A({ acao: 'leilao_lote_apagar', id: r1.id }))[0], 200);
  assert.equal((await A({ acao: 'leilao_importar_caixa' }))[0], 400, 'sem cidades configuradas não busca');
});

test('tela Leilões existe, está no menu e as coleções estão no apagar/exportar', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  const tela = ler('prumo/leiloes.js');
  for (const a of ['leilao_listar', 'leilao_lote_salvar', 'leilao_importar_caixa', 'leilao_fipe', 'leilao_encerrar', 'leilao_historico', 'leilao_config_salvar', 'leilao_lote_apagar']) assert.match(tela, new RegExp(`'${a}'`));
  assert.match(tela, /não dá lance/);
  assert.match(ler('prumo/app.js'), /'leiloes'/);
  assert.match(ler('prumo/index.html'), /data-aba="leiloes"/);
  const { COLECOES } = require('../../netlify/functions/prumo-lib/ajuda');
  assert.ok(COLECOES.includes('leiloes') && COLECOES.includes('leiloes_vendidos'));
});
