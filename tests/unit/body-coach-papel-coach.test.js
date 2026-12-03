'use strict';
// Bug 03/12/2026 (coaches): o coach entrava e o app abria como ALUNO, e "Meus alunos" mandava de volta para Hoje
// (por isso não conseguia montar treino). Causa: o "ver como" do dono (bc_ver_como) ficava guardado no aparelho
// e valia para QUALQUER conta que entrasse depois. Agora só vale para o dono e some ao sair da conta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');

async function carregarVerComo() {
  const ts = require('typescript');
  const src = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/lib/verComo.ts'), 'utf8');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-ver-como-'));
  const arq = path.join(dir, `verComo-${Date.now()}.mjs`);
  fs.writeFileSync(arq, ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  return import(require('node:url').pathToFileURL(arq).href);
}
function aparelho() {
  const m = new Map();
  global.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  global.window = { dispatchEvent: () => true };
  global.Event = class { constructor(t) { this.type = t; } };
  return m;
}

test('BCP1. "ver como" guardado no aparelho NÃO vale para quem não é o dono (coach abre como coach)', async () => {
  const m = aparelho();
  const { verComo } = await carregarVerComo();
  m.set('bc_ver_como', 'nenhum'); // o dono usou o app neste aparelho
  assert.equal(verComo(), null, 'outra conta não herda a visão do dono');
  m.set('bc_eh_dono', '1');
  assert.equal(verComo(), 'nenhum', 'o dono continua com a visão dele');
});

test('BCP2. deixar de ser dono (sair da conta ou o servidor dizer que não é) apaga o "ver como"', async () => {
  const m = aparelho();
  const { verComo, guardarEhDono, mudarVerComo } = await carregarVerComo();
  guardarEhDono(true); mudarVerComo('aluno');
  assert.equal(verComo(), 'aluno');
  guardarEhDono(false);
  assert.equal(m.has('bc_ver_como'), false);
  assert.equal(m.has('bc_eh_dono'), false);
  assert.equal(verComo(), null);
});

test('BCP3. sair da conta limpa o dono e o papel; o papel da memória é por conta', () => {
  const auth = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/components/feature/AuthContext.tsx'), 'utf8');
  assert.match(auth, /guardarEhDono\(false\); esquecerPapel\(\)/);
  const papel = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/lib/papelCoach.ts'), 'utf8');
  assert.match(papel, /if \(uid !== papelDoUid\)/, 'outra conta no mesmo aparelho descobre o papel de novo');
  assert.match(papel, /papelPromessa = undefined;\n    \}\);/, 'falha de rede não prende o papel errado até fechar o app');
});
