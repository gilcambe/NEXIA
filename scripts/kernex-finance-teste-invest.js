// Teste "humano" dos PRINTS DE INVESTIMENTOS do Kernex Finance (dono 03/12: "não tem opção de mandar os prints...
// nada está sendo atualizado"), no navegador de celular, com Firebase e banco FALSOS (conta de teste u1, nada real).
// A leitura do print (IA de visão) é simulada; o resto é o app e o servidor de verdade.
// Uso: node scripts/kernex-finance-teste-invest.js   (fotos em test-results/kernex-finance-invest)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'test-results', 'kernex-finance-invest');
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
  let leituras = 0;
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.includes('gstatic')) return r.fulfill({ body: u.pathname.includes('app-compat') ? FIREBASE : '', contentType: 'text/javascript' });
    if (u.pathname === '/api/firebase-config') return r.fulfill({ json: { apiKey: 'x' } });
    if (u.pathname === '/api/prumo') {
      const corpo = JSON.parse(r.request().postData() || '{}');
      if (corpo.acao === 'ler_print') { leituras++; return r.fulfill({ json: { itens: [
        { nome: 'Petrobras PN', banco: 'Corretora', tipo: 'acoes', ticker: 'PETR4', quantidade: 100, valor: 3600, data_valor: '2026-12-03' },
        { nome: 'CDB Banco X 110% CDI', banco: 'Banco X', tipo: 'renda_fixa', valor: 5000, taxa: '110% do CDI', data_valor: '2026-12-03' },
      ], descartados: [], conferencia: [{ itens: 2, total_print: 8600 }] } }); }
      const [st, js] = await api.agir('u1', corpo); return r.fulfill({ status: st, json: js });
    }
    if (u.pathname.startsWith('/prumo/')) { const f = path.join(RAIZ, u.pathname === '/prumo/' ? '/prumo/index.html' : u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const ok = (cond, msg) => { passos.push((cond ? 'OK   ' : 'FALHA ') + msg); if (!cond) erros.push('falhou: ' + msg); };
  const carteira = () => [...dados.entries()].filter(([k]) => k.includes('/carteira/')).map(([, v]) => v);
  let n = 0; const foto = (nome) => p.screenshot({ path: path.join(SAIDA, `${++n}-${nome}.png`) });

  await p.goto('http://x.test/prumo/');
  await p.waitForSelector('#tela-app:not([hidden])');
  await p.evaluate(() => window.MB.abrirAba('patrimonio'));
  await p.waitForSelector('#kp-prints', { state: 'visible', timeout: 15000 });
  ok(true, 'Patrimônio mostra o botão "Atualizar investimentos com prints"');
  ok(/Mande os prints/.test(await p.textContent('#kp-auto')), 'sem investimentos: explica o que fazer');
  await foto('patrimonio-botao-prints');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#kp-prints')]);
  await chooser.setFiles([{ name: 'corretora.png', mimeType: 'image/png', buffer: PNG }]);
  await p.waitForSelector('#salvar', { timeout: 20000 });
  ok(leituras === 1, 'o print foi lido uma vez, direto pela Carteira');
  ok(carteira().length === 0, 'nada salvo antes de conferir');
  await foto('carteira-conferir-print');
  ok(/Soma confere/.test(await p.textContent('#conteudo')), 'confere a soma com o total do print');
  const salvar = await p.$('#salvar');
  ok(!!salvar, 'tela de conferir tem o botão Salvar');
  if (salvar) { await salvar.click(); await p.waitForTimeout(2500); }
  ok(carteira().length === 2, 'salvou 2 investimentos depois de conferir');
  await p.evaluate(() => window.MB.abrirAba('patrimonio'));
  await p.waitForSelector('#kp-auto', { timeout: 15000 });
  await p.waitForTimeout(500);
  const auto = await p.textContent('#kp-auto');
  ok(/Atualizado sozinho/.test(auto), 'Patrimônio diz que atualizou sozinho pela cotação: ' + auto.trim().slice(0, 120));
  ok(/1 de 2/.test(auto) || /2 de 2/.test(auto), 'conta quantos investimentos andam sozinhos');
  ok(dados.has('prumo_users/u1/historico/2026-12-03'), 'histórico de hoje gravado');
  ok(dados.get('prumo_users/u1/historico/2026-12-03').total === 8850, 'histórico com o valor do dia (100 × 38,50 + 5.000)');
  await foto('patrimonio-atualizado-sozinho');
  const largura = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(largura <= 390, 'cabe no celular sem rolar para o lado (' + largura + 'px)');

  console.log(passos.join('\n'));
  await b.close();
  if (erros.length) { console.log('ERROS:\n' + erros.join('\n')); console.log('FAILED'); process.exit(1); }
  console.log('PASSED ' + passos.length + '/' + passos.length);
})();
