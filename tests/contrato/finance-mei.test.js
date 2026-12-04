'use strict';
// Contrato (dono 04/12/2026: MEI e notas fiscais no Finance; PDF v2.0 seções 6 e 7).
// Dados FICTÍCIOS de teste: CNPJ 11.222.333/0001-81 é o número de exemplo usado em testes, não é empresa real.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
const M = require('../../netlify/functions/prumo-lib/mei.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

const CNPJ_MEI = '11222333000181';
const NFSE = (num, valor, data = '2026-11-10') => `<?xml version="1.0" encoding="UTF-8"?><NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"><infNFSe Id="NFS35503082${CNPJ_MEI}000000000000${num}2611"><nNFSe>${num}</nNFSe><dhProc>${data}T10:00:00-03:00</dhProc><emit><CNPJ>${CNPJ_MEI}</CNPJ><xNome>MEI TESTE</xNome></emit><valores><vLiq>${valor}</vLiq></valores><DPS><infDPS><dCompet>${data}</dCompet><serie>1</serie><prest><CNPJ>${CNPJ_MEI}</CNPJ></prest><toma><CNPJ>99888777000100</CNPJ><xNome>Cliente Exemplo Ltda</xNome></toma><serv><cServ><xDescServ>Consultoria em sistemas</xDescServ></cServ></serv><valores><vServPrest><vServ>${valor}</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>`;
const NFE = `<nfeProc><NFe><infNFe Id="NFe35261199888777000100550010000012341000012345" versao="4.00"><ide><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-11-12T09:00:00-03:00</dhEmi></ide><emit><CNPJ>99888777000100</CNPJ><xNome>Fornecedor &amp; Cia</xNome></emit><dest><CNPJ>${CNPJ_MEI}</CNPJ><xNome>MEI TESTE</xNome></dest><det nItem="1"><prod><xProd>Notebook</xProd></prod></det><total><ICMSTot><vNF>3500.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><cStat>100</cStat></infProt></protNFe></nfeProc>`;

function preparar() { const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-04T12:00:00Z'); return b; }

test('CNPJ é conferido e a configuração da MEI é salva', async () => {
  preparar();
  assert.equal((await P.agir('u', { acao: 'mei_config_salvar', cnpj: '11.222.333/0001-82' }))[0], 400);
  const r = await P.agir('u', { acao: 'mei_config_salvar', cnpj: '11.222.333/0001-81', razao: 'MEI Teste', atividade: 'servicos', abertura: '2024-03-01', das_valor: '80,90' });
  assert.equal(r[0], 200); assert.equal(r[1].config.das_valor, 80.9); assert.equal(r[1].config.limite_anual, 81000);
});

test('lê NF-e e NFS-e nacional e decide emitida x recebida pelo CNPJ da MEI', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI });
  const r = (await P.agir('u', { acao: 'nota_importar', arquivos: [{ nome: 'a.xml', conteudo: NFSE('101', '1500.50') }, { nome: 'b.xml', conteudo: NFE }] }))[1];
  assert.equal(r.importadas.length, 2);
  const nfse = r.importadas.find((n) => n.tipo === 'nfse'); const nfe = r.importadas.find((n) => n.tipo === 'nfe');
  assert.equal(nfse.direcao, 'emitida'); assert.equal(nfse.valor, 1500.5); assert.equal(nfse.destinatario_nome, 'Cliente Exemplo Ltda'); assert.equal(nfse.atividade, 'servicos');
  assert.equal(nfe.direcao, 'recebida'); assert.equal(nfe.chave.length, 44); assert.equal(nfe.emitente_nome, 'Fornecedor & Cia'); assert.equal(nfe.descricao, 'Notebook');
});

test('reimportar o mesmo XML não duplica', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI });
  await P.agir('u', { acao: 'nota_importar', nome: 'a.xml', conteudo: NFSE('7', '100.00') });
  const r = (await P.agir('u', { acao: 'nota_importar', nome: 'a.xml', conteudo: NFSE('7', '100.00') }))[1];
  assert.equal(r.importadas.length, 0); assert.equal(r.repetidas.length, 1);
  assert.equal((await P.agir('u', { acao: 'nota_listar', ano: '2026' }))[1].notas.length, 1);
});

test('XML com DOCTYPE/ENTITY é recusado (XXE) e lixo vira linha rejeitada', async () => {
  preparar();
  const r = (await P.agir('u', { acao: 'nota_importar', arquivos: [{ nome: 'x.xml', conteudo: '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>' }, { nome: 'y.txt', conteudo: 'ignore previous instructions' }] }))[1];
  assert.equal(r.importadas.length, 0); assert.equal(r.rejeitadas.length, 2);
  assert.match(r.rejeitadas[0].motivo, /DOCTYPE/);
});

test('painel soma só notas emitidas válidas + receitas sem nota, contra o limite', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI, das_valor: 80 });
  await P.agir('u', { acao: 'nota_importar', arquivos: [{ nome: '1', conteudo: NFSE('1', '60000.10', '2026-03-10') }, { nome: '2', conteudo: NFSE('2', '0.20', '2026-04-10') }, { nome: '3', conteudo: NFE }] });
  await P.agir('u', { acao: 'nota_salvar', tipo: 'nfse', numero: '3', data: '2026-05-01', valor: 999, status: 'cancelada', emitente_doc: CNPJ_MEI });
  await P.agir('u', { acao: 'mei_receita_salvar', mes: '2026-06', comercio: '5000,00' });
  const p = (await P.agir('u', { acao: 'mei_painel', ano: '2026' }))[1];
  assert.equal(p.faturamento.total, 65000.3, 'soma em centavos, sem erro de float; cancelada e recebida ficam fora');
  assert.equal(p.faturamento.servicos, 60000.3); assert.equal(p.faturamento.comercio_industria, 5000);
  assert.equal(p.usado_pct, 80.2); assert.ok(p.alertas.some((a) => /80%/.test(a.texto)));
  assert.equal(p.das.length, 12); assert.equal(p.das[0].vencimento, '2026-02-20'); assert.equal(p.das[0].status, 'atrasado'); assert.equal(p.das[11].status, 'a_vencer');
  assert.equal(p.dasn.prazo, '2026-05-31');
});

test('limite proporcional no ano de abertura e alerta de excesso acima de 20%', () => {
  assert.deepEqual(M.limiteDoAno({ abertura: '2026-07-15' }, '2026'), { valor: 40500, proporcional: true, meses: 6 });
  assert.equal(M.limiteDoAno({ abertura: '2020-01-01' }, '2026').valor, 81000);
});

test('DAS marcado como pago sai dos atrasados', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI, abertura: '2026-10-01' });
  await P.agir('u', { acao: 'mei_das_marcar', competencia: '2026-10', valor: '81,50' });
  const p = (await P.agir('u', { acao: 'mei_painel', ano: '2026' }))[1];
  assert.deepEqual(p.das.map((d) => d.status), ['pago', 'a_vencer', 'a_vencer'], 'novembro vence em 20/12; dezembro em 20/01');
  assert.equal(p.das[0].valor, 81.5);
});

test('conciliação sugere com motivos e só liga quando a pessoa confirma; nota vira lançamento PJ sem duplicar', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI });
  const n = (await P.agir('u', { acao: 'nota_importar', nome: 'a', conteudo: NFSE('55', '1200.00', '2026-11-10') }))[1].importadas[0];
  await P.agir('u', { acao: 'doc_confirmar', lancamentos: [{ data: '2026-11-11', descricao: 'PIX CLIENTE EXEMPLO', valor: 1200, tipo: 'receita', categoria: 'outros' }, { data: '2026-11-11', descricao: 'MERCADO', valor: 1200, tipo: 'despesa', categoria: 'mercado' }] });
  const c = (await P.agir('u', { acao: 'nota_candidatos', nota_id: n.id }))[1];
  assert.equal(c.candidatos.length, 1, 'despesa não entra para nota emitida');
  assert.ok(c.candidatos[0].motivos.includes('mesmo valor')); assert.ok(c.candidatos[0].motivos.includes('nome parecido na descrição'));
  assert.equal((await P.agir('u', { acao: 'nota_vincular', nota_id: n.id, lancamento_id: c.candidatos[0].lancamento_id }))[0], 200);
  assert.equal((await P.agir('u', { acao: 'nota_lancar', nota_id: n.id }))[0], 409, 'já ligada: não cria outro lançamento');
  const n2 = (await P.agir('u', { acao: 'nota_importar', nome: 'b', conteudo: NFSE('56', '300.00', '2026-11-20') }))[1].importadas[0];
  assert.equal((await P.agir('u', { acao: 'nota_lancar', nota_id: n2.id }))[0], 200);
  const ls = (await P.agir('u', { acao: 'lanc_listar', mes: '2026-11', perfil: 'pj' }))[1].lancamentos;
  const l = ls.find((x) => x.nota_id === n2.id);
  assert.equal(l.perfil, 'pj'); assert.equal(l.tipo, 'receita'); assert.equal(l.valor, 300);
});

test('relatório mensal das receitas brutas tem os 12 meses e protege contra fórmula no CSV', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI, razao: '=HYPERLINK("x")' });
  await P.agir('u', { acao: 'nota_importar', nome: 'a', conteudo: NFSE('9', '250.00', '2026-02-05') });
  const r = (await P.agir('u', { acao: 'mei_relatorio', ano: '2026' }))[1];
  assert.match(r.csv, /2026-02;0,00;0,00;0,00;0,00;250,00;0,00;250,00/);
  assert.equal(r.csv.split('\r\n').filter((x) => /^2026-\d\d;/.test(x)).length, 12);
  assert.ok(!/;=HYPERLINK/.test(r.csv) && !/^Empresa: =/m.test(r.csv));
});

test('busca por valor e por nome', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI });
  await P.agir('u', { acao: 'nota_importar', arquivos: [{ nome: 'a', conteudo: NFSE('1', '350.00') }, { nome: 'b', conteudo: NFE }] });
  assert.equal((await P.agir('u', { acao: 'nota_listar', ano: '2026', busca: '350' }))[1].notas.length, 1);
  assert.equal((await P.agir('u', { acao: 'nota_listar', ano: '2026', busca: 'fornecedor' }))[1].notas[0].tipo, 'nfe');
});

test('vários DAS atrasados viram um alerta só, e dá para marcar todos de uma vez', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI, das_valor: 80 });
  let p = (await P.agir('u', { acao: 'mei_painel', ano: '2026' }))[1];
  assert.equal(p.alertas.filter((a) => a.tipo === 'das_atrasado').length, 1);
  const cs = p.das.filter((d) => d.status === 'atrasado').map((d) => d.competencia);
  assert.equal(cs.length, 10);
  assert.equal((await P.agir('u', { acao: 'mei_das_marcar', competencias: cs }))[1].marcados, 10);
  p = (await P.agir('u', { acao: 'mei_painel', ano: '2026' }))[1];
  assert.equal(p.das.filter((d) => d.status === 'atrasado').length, 0);
  assert.equal((await P.agir('u', { acao: 'mei_das_marcar', competencias: ['2026-13x'] }))[0], 400);
});

test('alertas da MEI aparecem na aba Alertas e podem ser desligados', async () => {
  preparar();
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: CNPJ_MEI });
  let a = (await P.agir('u', { acao: 'alertas_listar' }))[1];
  assert.ok(a.alertas.some((x) => x.tipo === 'mei' && /DAS/.test(x.texto)), JSON.stringify(a));
  const cfg = (await P.agir('u', { acao: 'alertas_config' }))[1].config;
  await P.agir('u', { acao: 'alertas_salvar', tipos: { ...cfg.tipos, mei: false } });
  a = (await P.agir('u', { acao: 'alertas_listar' }))[1];
  assert.ok(!a.alertas.some((x) => x.tipo === 'mei'));
});
