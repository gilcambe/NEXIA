// Teste "humano" dos TUDO NO LUGAR CERTO (voz e vários arquivos) do Kernex Finance (dono 03/12: "não tem opção de mandar os prints...
// nada está sendo atualizado"), no navegador de celular, com Firebase e banco FALSOS (conta de teste u1, nada real).
// A leitura do print (IA de visão) é simulada; o resto é o app e o servidor de verdade.
// Uso: node scripts/kernex-finance-teste-tudo.js   (fotos em test-results/kernex-finance-tudo)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'test-results', 'kernex-finance-tudo');
fs.mkdirSync(SAIDA, { recursive: true });
const FIREBASE = `window.firebase={apps:[],initializeApp(){this.apps.push(1)},auth(){const u={uid:'u1',getIdToken:async()=>'t'};return{onAuthStateChanged(cb){setTimeout(()=>cb(u),50)},signInWithPopup:async()=>{},getRedirectResult:async()=>null,signOut(){}}}};window.firebase.auth.GoogleAuthProvider=function(){};`;
const VOZ = `window.__falado=[];window.SpeechRecognition=function(){const r=this;r.start=()=>setTimeout(()=>{const t=window.__proximaFrase||'';r.onresult&&r.onresult({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:true})]});r.onend&&r.onend();},300);r.stop=()=>{r.onend&&r.onend()};};
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak:(u)=>window.__falado.push(u.text),cancel(){},getVoices:()=>[]}});window.SpeechSynthesisUtterance=function(t){this.text=t};`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', serviceWorkers: 'block' });
  await ctx.addInitScript(VOZ);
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
  dados.set('prumo_users/u1/contas/k1', { nome: 'Nubank', tipo: 'corrente', instituicao: 'Nubank', saldo: 100, moeda: 'BRL' });
  dados.set('prumo_users/u1/carteira/a', { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Participante', tipo: 'previdencia', valor: 60000, data_valor: '2026-10-01' });
  dados.set('prumo_users/u1/carteira/b', { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Patrocinadora', tipo: 'previdencia', valor: 30000, data_valor: '2026-10-01' });
  dados.set('prumo_users/u1/dividas/d1', { credor: 'João', tipo: 'outro', saldo: 800, juros_mes: 0, parcela: 0 });
  let tipos = 0; const lidos = [];
  const TIPOS = [{ tipo: 'fatura_cartao', aba: 'cartoes', modo: 'fatura', nome: 'fatura do cartão' }, { tipo: 'conta_saldo', aba: 'contas', modo: 'conta', nome: 'saldo da conta' }, { tipo: 'fatura_cartao', aba: 'cartoes', modo: 'fatura', nome: 'fatura do cartão' }];
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.includes('gstatic')) return r.fulfill({ body: u.pathname.includes('app-compat') ? FIREBASE : '', contentType: 'text/javascript' });
    if (u.pathname === '/api/firebase-config') return r.fulfill({ json: { apiKey: 'x' } });
    if (u.pathname === '/api/prumo') {
      const corpo = JSON.parse(r.request().postData() || '{}');
      if (corpo.acao === 'doc_tipo') return r.fulfill({ json: TIPOS[tipos++ % 3] });
      if (/ler|fatura/.test(corpo.acao) && corpo.imagens) { lidos.push(corpo.acao); return r.fulfill({ status: 503, json: { error: 'teste: leitura simulada' } }); }
      const [st, js] = await api.agir('u1', corpo); return r.fulfill({ status: st, json: js });
    }
    if (u.pathname.startsWith('/prumo/')) { const f = path.join(RAIZ, u.pathname === '/prumo/' ? '/prumo/index.html' : u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const ok = (cond, msg) => { passos.push((cond ? 'OK   ' : 'FALHA ') + msg); if (!cond) erros.push('falhou: ' + msg); };
  const doc = (k) => dados.get(`prumo_users/u1/${k}`);
  let n = 0; const foto = (nome) => p.screenshot({ path: path.join(SAIDA, `${++n}-${nome}.png`) });

  await p.goto('http://x.test/prumo/');
  await p.waitForSelector('#tela-app:not([hidden])');
  await p.waitForTimeout(3500);
  // 1) VOZ: saldo do banco, dívida e previdência numa frase só
  await p.evaluate(() => { window.__proximaFrase = 'tenho 2 mil no nubank e devo 500 pro joão e minha previdência está em 99 mil'; });
  await p.click('#kf-falar');
  await p.waitForSelector('#kf-confirmar', { timeout: 15000 });
  const txt = await p.textContent('#kf-res');
  ok(/Saldo de Nubank/.test(txt) && /antes R\$\s?100,00/.test(txt), 'voz: saldo do Nubank vai para a conta que já existe');
  ok(/Dívida com João/.test(txt) && /antes R\$\s?800,00/.test(txt), 'voz: dívida vai para a dívida do João');
  ok(/Saldo de investimento/.test(txt) && /dividi na proporção/.test(txt), 'voz: previdência dividida entre as 2 contas do plano');
  ok(!doc('contas/k1').saldo || doc('contas/k1').saldo === 100, 'nada gravado antes de Confirmar');
  await foto('voz-saldo-divida-previdencia');
  await p.click('#kf-confirmar');
  await p.waitForSelector('#kf-fim', { timeout: 15000 });
  ok(doc('contas/k1').saldo === 2000, 'Nubank agora R$ 2.000');
  ok(doc('dividas/d1').saldo === 500, 'dívida do João agora R$ 500');
  ok(Math.abs(doc('carteira/a').valor + doc('carteira/b').valor - 99000) < 0.01 && doc('carteira/a').data_valor === '2026-12-03', 'previdência = R$ 99.000 com a data de hoje');
  await foto('voz-gravado');
  await p.click('#kf-fim');
  // 2) PRINTS/PDF misturados: cada um para a sua tela
  await p.evaluate(() => window.MB.abrirLancar());
  await p.waitForSelector('[data-o=foto]');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-o=foto]')]);
  await chooser.setFiles([1, 2, 3].map((k) => ({ name: `print${k}.png`, mimeType: 'image/png', buffer: PNG })));
  await p.waitForFunction(() => /Entendi/.test((document.querySelector('#kl-msg') || {}).textContent || ''), null, { timeout: 15000 });
  const m = await p.textContent('#kl-msg');
  ok(/2 × fatura do cartão → Cartões/.test(m) && /1 × saldo da conta → Contas/.test(m), 'separou: 2 faturas → Cartões, 1 saldo → Contas');
  await foto('lancar-separou-arquivos');
  await p.waitForSelector('#kf-fila', { timeout: 10000 });
  ok(/Ainda falta: 1 × saldo da conta/.test(await p.textContent('#kf-fila')), 'barra mostra o que ainda falta ler');
  await p.waitForTimeout(2500);
  ok(await p.evaluate(() => /Cartões|cartão|Cartão/.test(document.querySelector('#conteudo').textContent)), 'abriu Cartões primeiro');
  await foto('fila-de-documentos');
  await p.click('#kf-fila-ir');
  await p.waitForTimeout(2500);
  ok(!(await p.$('#kf-fila')), 'depois do último, a barra some');
  ok(lidos.length >= 1, 'cada tela recebeu os seus arquivos para ler (' + lidos.join(', ') + ')');
  const largura = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(largura <= 390, 'cabe no celular sem rolar para o lado (' + largura + 'px)');

  console.log(passos.join('\n'));
  await b.close();
  const reais = erros.filter((e) => !/teste: leitura simulada|503/.test(e));
  if (reais.length) { console.log('ERROS:\n' + reais.join('\n')); console.log('FAILED'); process.exit(1); }
  console.log('PASSED ' + passos.length + '/' + passos.length);
})();
