const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const caminho = path.join(__dirname, '../../nexia-ai/skills/job-agendado/SKILL.md');
function ler() { return fs.readFileSync(caminho, 'utf8'); }
function semAcento(s) { const marcas = new RegExp('[' + String.fromCharCode(768) + '-' + String.fromCharCode(879) + ']', 'g'); return s.normalize('NFD').replace(marcas, '').toLowerCase(); }
function partes(texto) {
  const linhas = texto.split(String.fromCharCode(10));
  assert.equal(linhas[0].trim(), '---', 'primeira linha deve ser ---');
  let fim = -1;
  for (let i = 1; i < linhas.length; i++) { if (linhas[i].trim() === '---') { fim = i; break; } }
  assert.notEqual(fim, -1, 'frontmatter deve fechar com ---');
  assert.ok(fim > 1, 'frontmatter nao pode ser vazio');
  return { fm: linhas.slice(1, fim).join(String.fromCharCode(10)), corpo: linhas.slice(fim + 1).join(String.fromCharCode(10)) };
}
test('frontmatter nomeia job-agendado e descreve cron fila varredura', () => {
  const p = partes(ler());
  const fm = semAcento(p.fm);
  assert.ok(fm.includes('name: job-agendado'), 'fm: ' + p.fm);
  assert.ok(fm.includes('description:'), 'deve ter description');
  assert.ok(fm.includes('quando a tarefa cria ou muda cron'), 'descricao deve dizer quando cria ou muda cron');
  assert.ok(fm.includes('robo'), 'descricao deve citar robo');
  assert.ok(fm.includes('fila'), 'descricao deve citar fila');
  assert.ok(fm.includes('varredura'), 'descricao deve citar varredura');
  assert.ok(!fm.includes('tela-finance'), 'nome nao deve ser tela-finance');
});
test('corpo sem frontmatter traz as tres regras do job', () => {
  const p = partes(ler());
  const corpo = semAcento(p.corpo);
  assert.ok(corpo.includes('idempotencia por pr juntado'), 'corpo deve citar idempotencia por PR juntado');
  assert.ok(corpo.includes('prazo antes do limite do job'), 'corpo deve citar prazo antes do limite do job');
  assert.ok(corpo.includes('log por item feito'), 'corpo deve citar log por item feito');
  assert.ok(!corpo.includes('name: job-agendado'), 'corpo nao deve repetir frontmatter');
  assert.ok(!corpo.includes('description: quando'), 'corpo nao deve repetir description');
});
test('borda: arquivo nao e so frontmatter nem stub vazio', () => {
  const txt = ler();
  const p = partes(txt);
  assert.ok(p.corpo.trim().length >= 80, 'corpo deve ter conteudo concreto');
  assert.ok(p.fm.split(String.fromCharCode(10)).length >= 2, 'frontmatter deve ter name e description');
  assert.ok(semAcento(txt).includes('job-agendado'), 'arquivo deve citar job-agendado');
});
test('invalida: sem delimitadores o teste reprova pela estrutura', () => {
  const txt = ler();
  const linhas = txt.split(String.fromCharCode(10));
  assert.equal(linhas[0].trim(), '---');
  assert.ok(linhas.slice(1).some((l) => l.trim() === '---'), 'deve haver segundo ---');
});
