// Teste "humano" dos TUDO AUTOMÁTICO do Kernex Finance (dono 03/12: "não tem opção de mandar os prints...
// nada está sendo atualizado"), no navegador de celular, com Firebase e banco FALSOS (conta de teste u1, nada real).
// A leitura do print (IA de visão) é simulada; o resto é o app e o servidor de verdade.
// Uso: node scripts/kernex-finance-teste-automatico.js   (fotos em test-results/kernex-finance-auto)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'test-results', 'kernex-finance-auto');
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
  for (const [i, d] of ['2026-09-10', '2026-10-10', '2026-11-10'].entries()) dados.set(`prumo_users/u1/lancamentos/x${i}`, { data: d, descricao: 'Internet Vivo', estabelecimento: 'Internet Vivo', valor: 99.9, tipo: 'despesa', categoria: 'moradia' });
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.includes('gstatic')) return r.fulfill({ body: u.pathname.includes('app-compat') ? FIREBASE : '', contentType: 'text/javascript' });
    if (u.pathname === '/api/firebase-config') return r.fulfill({ json: { apiKey: 'x' } });
    if (u.pathname === '/api/prumo') { const [st, js] = await api.agir('u1', JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: st, json: js }); }
    if (u.pathname.startsWith('/prumo/')) { const f = path.join(RAIZ, u.pathname === '/prumo/' ? '/prumo/index.html' : u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const ok = (cond, msg) => { passos.push((cond ? 'OK   ' : 'FALHA ') + msg); if (!cond) erros.push('falhou: ' + msg); };
  const lancs = () => [...dados.entries()].filter(([k]) => k.includes('/lancamentos/')).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
  let n = 0; const foto = (nome) => p.screenshot({ path: path.join(SAIDA, `${++n}-${nome}.png`) });

  await p.goto('http://x.test/prumo/');
  await p.waitForSelector('#tela-app:not([hidden])');
  await p.waitForFunction(() => { const t = document.querySelector('#ki-auto-txt'); return t && /hoje|em dia/.test(t.textContent); }, null, { timeout: 20000 });
  const txt = await p.textContent('#ki-auto-txt');
  ok(/1 conta\(s\) fixa/.test(txt), 'Início mostra o que entrou sozinho: ' + txt.trim());
  ok(lancs().some((l) => l.origem === 'automatico' && l.data === '2026-12-10' && l.valor === 99.9), 'Internet de dezembro entrou sozinha como prevista (dia 10)');
  await p.waitForTimeout(3500); await p.waitForFunction(() => /hoje|em dia/.test((document.querySelector('#ki-auto-txt') || {}).textContent || ''), null, { timeout: 15000 });
  await foto('inicio-automatico');
  await p.click('#ki-auto');
  await p.waitForSelector('#au-ligar', { timeout: 15000 });
  ok(/Internet Vivo/.test(await p.textContent('#conteudo')), 'tela Automático lista a conta fixa');
  ok(/Ainda precisa de você/.test(await p.textContent('#conteudo')), 'tela diz o que ainda é manual');
  await p.click('#au-ligar');
  await p.waitForSelector('#au-link');
  const link = await p.inputValue('#au-link');
  ok(/\/api\/prumo\?captura=[a-f0-9]{48}$/.test(link), 'gera o link secreto de captura');
  await foto('automatico-link-captura');
  // O celular (Automate no Android / Atalhos no iPhone) manda a notificação do banco para o link: entra sozinho.
  const token = new URL(link).searchParams.get('captura');
  const resp = await api.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: { captura: token }, body: JSON.stringify({ titulo: 'Nubank', texto: 'Compra de R$ 54,90 APROVADA em IFOOD' }) });
  ok(resp.statusCode === 200, 'notificação aceita pelo link');
  ok(lancs().some((l) => l.origem === 'notificacao' && l.valor === 54.9 && l.categoria === 'alimentacao'), 'compra do iFood entrou sozinha em Alimentação');
  await p.evaluate(() => window.MB.abrirAba('documentos'));
  await p.waitForTimeout(1500);
  ok(/IFOOD/.test(await p.textContent('#conteudo')), 'aparece nos lançamentos do mês');
  await foto('lancamentos-com-notificacao');
  const largura = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(largura <= 390, 'cabe no celular sem rolar para o lado (' + largura + 'px)');

  console.log(passos.join('\n'));
  await b.close();
  if (erros.length) { console.log('ERROS:\n' + erros.join('\n')); console.log('FAILED'); process.exit(1); }
  console.log('PASSED ' + passos.length + '/' + passos.length);
})();
