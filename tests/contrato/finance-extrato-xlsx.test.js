'use strict';
// Contrato (PDF v2.0, seção 5 "fallback obrigatório OFX/CSV/XLSX"): planilha .xlsx do banco entra como o CSV.
// O arquivo de teste é montado aqui mesmo (zip + XML mínimo), com dados FICTÍCIOS.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

function zip(arquivos) {
  const locais = []; const centrais = []; let pos = 0;
  for (const [nome, texto] of Object.entries(arquivos)) {
    const cru = Buffer.from(texto); const dados = zlib.deflateRawSync(cru); const n = Buffer.from(nome);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(cru.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(cru.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    locais.push(l, n, dados); centrais.push(c, n); pos += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(centrais.length / 2, 8); e.writeUInt16LE(centrais.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, cd, e]);
}
const SS = '<sst><si><t>Data</t></si><si><t>Descrição</t></si><si><t>Valor</t></si><si><t>MERCADO &amp; CIA</t></si><si><t>SALARIO</t></si></sst>';
const SHEET = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>'
  + '<row r="2"><c r="A2" s="1"><v>46336</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>-87.5</v></c></row>'
  + '<row r="3"><c r="A3" t="inlineStr"><is><t>05/11/2026</t></is></c><c r="B3" t="s"><v>4</v></c><c r="C3"><v>3000</v></c></row></sheetData></worksheet>';

test('extrato em XLSX vira lançamentos (data serial e texto, sinal do valor)', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-11-20T12:00:00Z');
  const arq = 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + zip({ 'xl/sharedStrings.xml': SS, 'xl/worksheets/sheet1.xml': SHEET }).toString('base64');
  const [st, r] = await P.agir('u', { acao: 'extrato_ler', nome: 'extrato.xlsx', conteudo: arq });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.prontos.length, 2);
  const m = r.prontos.find((x) => /MERCADO/.test(x.descricao));
  assert.equal(m.data, '2026-11-10'); assert.equal(m.valor, 87.5); assert.equal(m.tipo, 'despesa');
  assert.equal(r.receitas, 3000);
});

test('planilha quebrada e nota fiscal no lugar do extrato dão erro claro', async () => {
  const b = banco(); P.deps.db = () => b;
  assert.match((await P.agir('u', { acao: 'extrato_ler', nome: 'x.xlsx', conteudo: 'data:application/zip;base64,AAAA' }))[1].error, /CSV/);
  assert.match((await P.agir('u', { acao: 'extrato_ler', nome: 'n.xml', conteudo: '<NFe><infNFe Id="x"></infNFe></NFe>' }))[1].error, /nota fiscal/);
});
