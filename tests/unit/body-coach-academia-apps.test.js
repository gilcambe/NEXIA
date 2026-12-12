'use strict';
// Atalho Wellhub/TotalPass: Android abre o app (ou a Play Store), iPhone vai à App Store, computador à Play Store.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/lib/academiaApps.ts'), 'utf8');

test('links oficiais das lojas (conferidos), sem link inventado', () => {
  assert.match(src, /package=\$\{app\.pacote\}/);
  assert.match(src, /'com\.gympass'/);
  assert.match(src, /'com\.totalpassmobile'/);
  assert.match(src, /apps\.apple\.com\/br\/app\/id703761434/);
  assert.match(src, /apps\.apple\.com\/br\/app\/id1506830649/);
  for (const u of src.match(/https:\/\/[^'\s]+/g)) assert.match(u, /^https:\/\/(play\.google\.com|apps\.apple\.com)\//);
});

test('aparece na tela de antes do treino (PreTreino), logo abaixo da música', () => {
  const pagina = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/pages/workout/components/PreTreino.tsx'), 'utf8');
  assert.match(pagina, /<MusicaTreino variante="cartao" \/><\/div>\n\s*<div className="mb-2"><CheckinAcademia \/>/);
});
