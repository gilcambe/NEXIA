'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'apps', 'body-coach', 'src');
const ler = p => fs.readFileSync(path.join(SRC, p), 'utf8');

test('convite com desconto: botão Convidar (em Ferramentas desde o redesign), link curto com cupom e recado do WhatsApp', () => {
  const home = ler('pages/ferramentas/page.tsx');
  assert.match(home, /Convidar\s*<\/button>/);
  assert.match(home, /<ConvidarAmigo/);
  const c = ler('pages/home/components/ConvidarAmigo.tsx');
  assert.match(c, /c\/\$\{codigoCoach\}/);
  assert.match(c, /ref=\$\{indicacao\}/);
  assert.match(ler('lib/ferramentas/cartao.ts'), /bc_cupom/);
  assert.match(c, /wa\.me\/\?text=/);
  assert.match(c, /verCupom/);
  const conv = ler('pages/chat/Convite.tsx');
  assert.match(conv, /bc_cupom/);
  assert.match(conv, /c !== 'AMIGO'/);
  assert.match(ler('components/feature/PagarPix.tsx'), /localStorage\.getItem\('bc_cupom'\)/);
});

test('Home mais limpa: itens secundários mudaram para Ferramentas e nenhum foi removido', () => {
  const home = ler('pages/home/page.tsx');
  const ferr = ler('pages/ferramentas/page.tsx');
  for (const n of ['PedirAvaliacao', 'LigarAvisos', 'ConviteTestador', 'NuncaFalhe', 'RecuperacaoCard']) assert.ok(ferr.includes(`<${n} />`), n);
  for (const n of ['AvisoAnamnese', 'AvisoFotos', 'TodayCard', 'DailyCheckIn']) assert.ok(home.includes(`<${n} />`), n);
});
