const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..', '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');
const cofre = ler('apps/body-coach/src/lib/cofreFotos.ts');
const postura = ler('apps/body-coach/src/pages/evolution/fotos/Postura.tsx');

test('cofre: PIN de 4 dígitos guardado só como hash no aparelho', () => {
  assert.match(cofre, /pinValido/);
  assert.match(cofre, /\\d\{4\}/);
  assert.match(cofre, /hashPin\(pin\)/);
  assert.match(cofre, /bc_cofre_fotos_pin_hash/);
  assert.doesNotMatch(cofre, /setItem\(CHAVE_PIN_HASH,\s*pin\)/);
});

test('cofre: sem PIN digitado a foto fica borrada; desbloqueio é só da sessão', () => {
  assert.match(postura, /blur-xl/);
  assert.match(postura, /cofreAtivo && !desbloqueado/);
  assert.match(cofre, /sessionStorage/);
  assert.match(postura, /Desbloquear/);
});

test('cofre: opção de esconder da galeria do coach, sem mexer no formato salvo', () => {
  assert.match(cofre, /deveEsconderDoCoach/);
  assert.match(postura, /galeria do coach/);
  assert.doesNotMatch(cofre, /setItem\([^)]*foto/i);
});

test('postura: checagem existente continua', () => {
  assert.match(postura, /Checar postura/);
  assert.match(postura, /analisarPostura/);
  assert.match(postura, /resumoPostura/);
});
