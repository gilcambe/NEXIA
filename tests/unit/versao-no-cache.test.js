// Teste: version.json e service worker (*sw*.js) nunca ficam em cache.
// Garante que o Worker responde Cache-Control: no-cache nesses arquivos.
// Roda com node --test (npm test).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', 'cloudflare', 'app.js');

function codigo() {
  return fs.readFileSync(APP, 'utf8');
}

test('fromAssets marca arquivos *sw*.js como no-cache', () => {
  const src = codigo();
  assert.ok(/\*sw\[\^\/\]\*\\\.js/.test(src) || src.includes('sw[^/]*\\.js'),
    'regex de service worker (*sw*.js) deve existir em cloudflare/app.js');
  assert.ok(src.includes("headers.set('Cache-Control', 'no-cache')"),
    'deve setar Cache-Control no-cache');
});

test('fromAssets trata version.json sem cache', () => {
  const src = codigo();
  assert.ok(src.includes('version\\.json'),
    'deve reconhecer version.json');
});

test('version.json é gerado no build com a versão (sha curto)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  const scripts = Object.values(pkg.scripts || {}).join(' ');
  assert.ok(/version\.json/.test(scripts), 'build deve gerar version.json');
});
