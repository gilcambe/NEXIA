'use strict';
// 3ª leva do compilado: F50 itens parados, F78 foto vira anúncio (IA só descreve), F79 negociador que nunca fecha venda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const V = require('../../netlify/functions/prumo-lib/vender.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const IMG = 'data:image/jpeg;base64,' + Buffer.from('foto de teste').toString('base64');

test('preço estimado pela idade e estado (múltiplo de 5, mínimo 80% do sugerido)', () => {
  const p = V.precoEstimado(1000, 18, 'bom');
  assert.equal(p.sugerido, 550); assert.equal(p.minimo, 440); assert.equal(p.pct_do_pago, 55);
  assert.ok(V.precoEstimado(1000, 18, 'otimo').sugerido > p.sugerido);
  assert.ok(V.precoEstimado(1000, 18, 'defeito').sugerido < p.sugerido);
  assert.equal(V.precoEstimado(0, 5), null);
});

test('F50: só objetos de valor com 6 meses a 5 anos; serviço, mercado e já listado ficam de fora', () => {
  const l = [
    { id: 'a', tipo: 'despesa', descricao: 'Bicicleta aro 29', valor: 1500, data: '2025-06-10', categoria: 'lazer' },
    { id: 'b', tipo: 'despesa', descricao: 'Supermercado Extra', valor: 600, data: '2025-06-10', categoria: 'compras' },
    { id: 'c', tipo: 'despesa', descricao: 'Air fryer', valor: 400, data: '2026-10-01', categoria: 'compras' }, // nova demais
    { id: 'd', tipo: 'despesa', descricao: 'Console', valor: 3000, data: '2024-01-05', categoria: 'compras' },
    { id: 'e', tipo: 'despesa', descricao: 'Escola', valor: 900, data: '2025-01-05', categoria: 'educacao' },
    { id: 'f', tipo: 'despesa', descricao: 'Cadeira gamer', valor: 100, data: '2025-01-05', categoria: 'compras' }];
  const s = V.itensParados(l, '2026-12-11', [{ origem_id: 'd' }]);
  assert.deepEqual(s.map((x) => x.origem_id), ['a']);
  assert.equal(s[0].idade_meses, 18); assert.equal(s[0].preco.sugerido, 825);
});

test('F79: proposta abaixo do mínimo vira contraproposta; dentro do mínimo, sugere aceitar; perguntas comuns respondidas', () => {
  const it = { nome: 'Bicicleta', preco_anuncio: 800, preco_minimo: 650, estado: 'bom', descricao: 'Revisada.', faq: { entrega: 'Retirada no metrô.' } };
  const a = V.negociar(it, 'Faz por 500?');
  assert.equal(a.acao, 'contraproposta'); assert.equal(a.valor_proposto, 500); assert.equal(a.contraproposta, 650);
  const b = V.negociar(it, 'aceita R$ 700,00 no pix?');
  assert.equal(b.acao, 'aceitar'); assert.equal(b.valor_proposto, 700);
  assert.equal(V.negociar(it, 'Você entrega?').sugestao, 'Retirada no metrô.');
  assert.match(V.negociar(it, 'ainda tem?').sugestao, /disponível/);
  assert.match(V.negociar(it, 'qual o menor preço?').sugestao, /725,00/);
  assert.equal(V.negociar(it, 'Bom dia').acao, 'responder');
});

test('anúncio pronto para colar, com estado e valor', () => {
  const a = V.montarAnuncio({ nome: 'Bicicleta aro 29 Caloi', estado: 'otimo', descricao: 'Revisada em novembro.', comprado_em: '2025-06-10', preco_anuncio: 800, faq: { entrega: 'Retirada no metrô.' } });
  assert.equal(a.titulo, 'Bicicleta aro 29 Caloi');
  assert.match(a.texto, /Ótimo estado/); assert.match(a.texto, /06\/2025/); assert.match(a.texto, /R\$ 800,00/); assert.match(a.texto, /metrô/);
});

test('ações: foto vira rascunho (IA sem preço), salvar, editar, negociar, vendido soma e apagar', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  P.deps.perguntarVisao = async () => '{"nome":"Bicicleta","marca":"Caloi","modelo":"Explorer","estado":"otimo","titulo":"Bicicleta Caloi Explorer aro 29","descricao":"Preta, com pneus bons."}';
  const A = (x) => P.agir('u', x);
  const [sf, f] = await A({ acao: 'vender_foto', imagens: [IMG] });
  assert.equal(sf, 200, JSON.stringify(f)); assert.equal(f.rascunho.estado, 'otimo'); assert.match(f.rascunho.descricao, /Marca: Caloi/); assert.equal(f.rascunho.preco, undefined);
  P.deps.perguntarVisao = async () => 'não sei';
  assert.equal((await A({ acao: 'vender_foto', imagens: [IMG] }))[0], 422);
  delete P.deps.perguntarVisao;
  assert.equal((await A({ acao: 'vender_salvar', nome: 'X', preco_anuncio: 100, preco_minimo: 200 }))[0], 400);
  const [, s1] = await A({ acao: 'vender_salvar', ...f.rascunho, valor_pago: 1500, comprado_em: '2025-06-10', preco_anuncio: 800, preco_minimo: 650, faq_entrega: 'Retirada no metrô.' });
  const [, l1] = await A({ acao: 'vender_listar' });
  assert.equal(l1.itens.length, 1); assert.equal(l1.itens[0].preco.sugerido, 1015); assert.match(l1.itens[0].anuncio.texto, /R\$ 800,00/);
  assert.match(l1.itens[0].links[1].url, /olx\.com\.br/);
  const [sn, n] = await A({ acao: 'vender_negociar', id: s1.id, mensagem: 'faz 600?' });
  assert.equal(sn, 200); assert.equal(n.contraproposta, 700); assert.match(n.aviso, /nunca fecha/);
  await A({ acao: 'vender_salvar', id: s1.id, nome: 'Bicicleta', status: 'vendido', vendido_por: 720 });
  assert.equal((await A({ acao: 'vender_listar' }))[1].ja_vendido, 720);
  await A({ acao: 'vender_apagar', id: s1.id });
  assert.equal((await A({ acao: 'vender_listar' }))[1].itens.length, 0);
  assert.ok(require('../../netlify/functions/prumo-lib/ajuda').COLECOES.includes('vendas_itens'));
});

test('tela Vender ligada no Patrimônio', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  assert.match(fs.readFileSync(path.join(raiz, 'vender.js'), 'utf8'), /MB\.telas\.vender/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="vender"/);
  assert.match(fs.readFileSync(path.join(raiz, 'patrimonio.js'), 'utf8'), /\['vender'/);
});
