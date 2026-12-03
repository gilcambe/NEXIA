// Teste "humano" dos ATUALIZAR SALDOS (previdência, FGTS) do Kernex Finance (dono 03/12: "não tem opção de mandar os prints...
// nada está sendo atualizado"), no navegador de celular, com Firebase e banco FALSOS (conta de teste u1, nada real).
// A leitura do print (IA de visão) é simulada; o resto é o app e o servidor de verdade.
// Uso: node scripts/kernex-finance-teste-saldos.js   (fotos em test-results/kernex-finance-saldos)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'test-results', 'kernex-finance-saldos');
fs.mkdirSync(SAIDA, { recursive: true });
const FIREBASE = `window.firebase={apps:[],initializeApp(){this.apps.push(1)},auth(){const u={uid:'u1',getIdToken:async()=>'t'};return{onAuthStateChanged(cb){setTimeout(()=>cb(u),50)},signInWithPopup:async()=>{},getRedirectResult:async()=>null,signOut(){}}}};window.firebase.auth.GoogleAuthProvider=function(){};`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const erros = []; const passos = [];
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) erros.push('console: ' + m.text()); });
  const api = require(path.join(RAIZ, 'netlify/functions/prumo.js'));
  const dados = new Map();
  const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); }, get: async () => { const v = dados.get(`${c}/${id}`); return { exists: !!v, data: () => v }; } }),
    get: async () => ({ docs: [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }) });
  api.deps.db = () => ({ collection: col });
  api.deps.agora = () => new Date('2026-12-03T15:00:00Z');
  api.deps.fetch = async () => { throw new Error('sem rede no teste'); };
  api.deps.getRouter = () => ({ capabilities: () => ({ available: false }), chat: async () => ({ text: '{}' }) });
  api.deps.listFor = () => [];
  // Cotação guardada de ontem (o servidor usa quando a bolsa não responde).
  dados.set('prumo_users/u1/cotacoes/PETR4', { preco: 38.5, fonte: 'yahoo', data_hora: '2026-12-02T20:00:00Z' });
  const SEED = { a: { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Participante', tipo: 'previdencia', valor: 60000, data_valor: '2026-10-15' },
    b: { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Patrocinadora', tipo: 'previdencia', valor: 30000, data_valor: '2026-10-15' },
    c: { nome: 'EMPRESA X LTDA', tipo: 'fgts', valor: 5000, data_valor: '2026-11-20' },
    d: { nome: 'MXRF11', tipo: 'fiis', ticker: 'MXRF11', quantidade: 361, valor: 3173.19, data_valor: '2026-11-01' } };
  for (const [id, v] of Object.entries(SEED)) dados.set(`prumo_users/u1/carteira/${id}`, v);
  dados.set('prumo_users/u1/cotacoes/MXRF11', { preco: 8.79, fonte: 'yahoo', data_hora: '2026-12-03T14:00:00Z' });
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.includes('gstatic')) return r.fulfill({ body: u.pathname.includes('app-compat') ? FIREBASE : '', contentType: 'text/javascript' });
    if (u.pathname === '/api/firebase-config') return r.fulfill({ json: { apiKey: 'x' } });
    if (u.pathname === '/api/prumo') {
      const corpo = JSON.parse(r.request().postData() || '{}');
      // Print do site da previdência: a tabela mostra só o TOTAL (a coluna de cada conta fica cortada).
      if (corpo.acao === 'ler_print') return r.fulfill({ json: { itens: [], descartados: [], conferencia: [{ itens: 0, total_print: 99000 }] } });
      const [st, js] = await api.agir('u1', corpo); return r.fulfill({ status: st, json: js });
    }
    if (u.pathname.startsWith('/prumo/')) { const f = path.join(RAIZ, u.pathname === '/prumo/' ? '/prumo/index.html' : u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const ok = (cond, msg) => { passos.push((cond ? 'OK   ' : 'FALHA ') + msg); if (!cond) erros.push('falhou: ' + msg); };
  const cart = (id) => dados.get(`prumo_users/u1/carteira/${id}`);
  let n = 0; const foto = (nome) => p.screenshot({ path: path.join(SAIDA, `${++n}-${nome}.png`) });

  await p.goto('http://x.test/prumo/');
  await p.waitForSelector('#tela-app:not([hidden])');
  await p.waitForTimeout(3500);
  await p.evaluate(() => window.MB.abrirAba('investimentos'));
  await p.waitForSelector('#att-saldos', { timeout: 20000 });
  const tela = await p.textContent('#conteudo');
  ok(/saldo de 15\/10\/2026 \(há 49 dias\): toque para atualizar/.test(tela), 'Investir mostra a data do saldo da previdência e avisa que é antigo');
  ok(/saldo de 20\/11\/2026 \(há 13 dias\)/.test(tela), 'FGTS mostra a data (13 dias, sem aviso)');
  await p.evaluate(() => document.querySelector('.item[data-id="a"]').scrollIntoView());
  await foto('investir-datas-dos-saldos');
  await p.click('.item[data-id="a"]');
  await p.waitForSelector('.sl-it', { timeout: 15000 });
  ok((await p.$$('.sl-it')).length === 1, 'tocar na previdência abre Atualizar saldo só dela');
  await p.evaluate(() => window.MB.abrirAba('patrimonio'));
  await p.waitForSelector('#kp-tudo', { timeout: 15000 });
  ok(/2 saldo\(s\) sem cotação automática/.test(await p.textContent('#kp-auto')), 'Patrimônio avisa: 2 saldos com mais de 30 dias');
  await foto('patrimonio-atualizar-tudo');
  await p.click('#kp-tudo');
  await p.waitForSelector('.sl-it', { timeout: 15000 });
  ok((await p.$$('.sl-it')).length === 3, '"Atualizar tudo" lista os 3 saldos sem cotação (não lista o FII)');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#sl-print')]);
  await chooser.setFiles([{ name: 'previdencia.png', mimeType: 'image/png', buffer: PNG }]);
  await p.waitForFunction(() => /Achei|Não achei/.test((document.querySelector('#sl-msg') || {}).textContent || ''), null, { timeout: 15000 });
  const vals = await p.$$eval('.sl-v', (xs) => xs.map((x) => x.value));
  const num = (v) => Number(String(v).replace(',', '.'));
  ok(Math.abs(num(vals[0]) + num(vals[1]) - 99000) < 0.01 && vals[2] === '', 'total da previdência dividido entre Participante e Patrocinadora; FGTS fica em branco');
  ok(/só o total/.test(await p.textContent('#conteudo')), 'avisa que dividiu e pede para conferir');
  await foto('saldos-lidos-do-print');
  await p.fill('.sl-it[data-id="c"] .sl-v', '9.100,50');
  await p.click('#sl-salvar');
  await p.waitForSelector('#sl-volta', { timeout: 15000 });
  ok(cart('a').data_valor === '2026-12-03' && Math.abs(cart('a').valor + cart('b').valor - 99000) < 0.01, 'previdência gravada com a data de hoje');
  ok(cart('c').valor === 9100.5, 'FGTS digitado gravado');
  await foto('saldos-atualizados');
  await p.click('#sl-volta');
  await p.waitForSelector('#kp-auto', { timeout: 15000 });
  ok(!/com mais de 30 dias/.test(await p.textContent('#kp-auto')), 'Patrimônio sem aviso de saldo antigo depois de atualizar');
  const largura = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(largura <= 390, 'cabe no celular sem rolar para o lado (' + largura + 'px)');

  console.log(passos.join('\n'));
  await b.close();
  if (erros.length) { console.log('ERROS:\n' + erros.join('\n')); console.log('FAILED'); process.exit(1); }
  console.log('PASSED ' + passos.length + '/' + passos.length);
})();
