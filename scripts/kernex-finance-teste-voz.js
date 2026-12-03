// Teste "humano" da VOZ do Kernex Finance (dono 03/12: "como se tivesse uma Alexa dentro"), no navegador de celular,
// com Firebase, banco e microfone FALSOS (conta de teste u1, nada real). O microfone falso "ouve" as frases abaixo.
// Uso: node scripts/kernex-finance-teste-voz.js   (fotos em test-results/kernex-finance-voz)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'test-results', 'kernex-finance-voz');
fs.mkdirSync(SAIDA, { recursive: true });
const FIREBASE = `window.firebase={apps:[],initializeApp(){this.apps.push(1)},auth(){const u={uid:'u1',getIdToken:async()=>'t'};return{onAuthStateChanged(cb){setTimeout(()=>cb(u),50)},signInWithPopup:async()=>{},getRedirectResult:async()=>null,signOut(){}}}};window.firebase.auth.GoogleAuthProvider=function(){};`;
// Microfone e fala falsos: a próxima frase "ouvida" vem de window.__proximaFrase; o que o app fala vai para window.__falado.
const VOZ = `window.__falado=[];window.SpeechRecognition=function(){const r=this;r.start=()=>setTimeout(()=>{const t=window.__proximaFrase||'';r.onresult&&r.onresult({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:true})]});r.onend&&r.onend();},300);r.stop=()=>{r.onend&&r.onend()};};
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak:(u)=>window.__falado.push(u.text),cancel(){},getVoices:()=>[]}});window.SpeechSynthesisUtterance=function(t){this.text=t};`;
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'pt-BR', userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', serviceWorkers: 'block' });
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
  api.deps.agora = () => new Date('2026-12-02T15:00:00Z');
  api.deps.getRouter = () => ({ capabilities: () => ({ available: false }), chat: async () => ({ text: '{}' }) });
  api.deps.listFor = () => [];
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.includes('gstatic')) return r.fulfill({ body: u.pathname.includes('app-compat') ? FIREBASE : '', contentType: 'text/javascript' });
    if (u.pathname === '/api/firebase-config') return r.fulfill({ json: { apiKey: 'x' } });
    if (u.pathname === '/api/prumo') { const [st, js] = await api.agir('u1', JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: st, json: js }); }
    if (u.pathname.startsWith('/prumo/')) { const f = path.join(RAIZ, u.pathname === '/prumo/' ? '/prumo/index.html' : u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const ok = (cond, msg) => { passos.push((cond ? 'OK   ' : 'FALHA ') + msg); if (!cond) erros.push('falhou: ' + msg); };
  const lancs = () => [...dados.entries()].filter(([k]) => k.includes('/lancamentos/')).map(([, v]) => v);
  const listas = () => [...dados.entries()].filter(([k]) => k.includes('/listas/')).map(([, v]) => v);
  let n = 0;
  async function falar(frase, foto) {
    await p.evaluate((f) => { window.__proximaFrase = f; window.__falado = []; const r = document.querySelector('#kf-res'); if (r) r.innerHTML = ''; }, frase);
    if (await p.$('.kf-fundo')) await p.click('#kf-mic'); else await p.click('#kf-falar');
    await p.waitForFunction(() => { const r = document.querySelector('#kf-res'); return r && r.textContent.trim() && !/⏳/.test(r.textContent); }, null, { timeout: 15000 });
    await p.waitForTimeout(200);
    if (foto) await p.screenshot({ path: path.join(SAIDA, `${++n}-${foto}.png`) });
    return p.textContent('#kf-res');
  }
  async function confirmar(foto) {
    await p.click('#kf-confirmar');
    await p.waitForSelector('#kf-fim', { timeout: 15000 });
    if (foto) await p.screenshot({ path: path.join(SAIDA, `${++n}-${foto}.png`) });
    const t = await p.textContent('#kf-res');
    await p.click('#kf-fim');
    return t;
  }

  await p.goto('http://x.test/prumo/');
  await p.waitForSelector('#tela-app:not([hidden])');
  await p.waitForSelector('#kf-falar', { state: 'visible' });
  ok(true, 'botão 🎤 aparece no Início');
  await p.waitForTimeout(3500);
  await p.screenshot({ path: path.join(SAIDA, `${++n}-inicio-com-botao-falar.png`) });

  let t = await falar('gastei 30 no uber e 50 no mercado e coloca arroz, feijão e 2 leites na lista do mercado', 'entendeu-gastos-e-lista');
  ok(/2 lançamentos/.test(t) && /Pôr na lista/.test(t), 'uma frase: 2 gastos + itens da lista');
  ok(lancs().length === 0 && listas().length === 0, 'nada gravado antes de Confirmar');
  ok(await p.evaluate(() => window.__falado.join(' ').includes('Toque em Confirmar')), 'responde falando');
  t = await confirmar('gravou-gastos-e-lista');
  ok(/2 lançamentos gravados/.test(t) && /3 itens na lista Mercado/.test(t), 'confirmou: 2 lançamentos e 3 itens');
  ok(lancs().some((l) => l.descricao === 'Uber' && l.valor === 30 && l.categoria === 'transporte') && lancs().some((l) => l.descricao === 'Mercado' && l.categoria === 'alimentacao'), 'Uber em Transporte e Mercado em Comida');

  t = await falar('recebi três mil e quinhentos de salário', 'entrada-por-extenso');
  ok(await p.$eval('.kf-lin [data-c=valor]', (e) => e.value) === '3500,00', 'número falado por extenso vira 3.500');
  await confirmar();
  ok(lancs().some((l) => l.tipo === 'receita' && l.valor === 3500), 'entrada de 3.500 gravada');

  t = await falar('conta de luz de 180 vence dia 10', 'conta-a-pagar');
  ok(/Conta a pagar/.test(t), 'entendeu conta a pagar');
  await confirmar();
  const luz = lancs().find((l) => /luz/i.test(l.descricao));
  ok(luz && luz.data === '2026-12-10' && luz.status === 'previsto', 'conta de luz prevista para 10/12 (A pagar)');

  t = await falar('acabou o café e tira o arroz da lista do mercado');
  await confirmar();
  const merc = listas()[0];
  ok(merc && merc.itens.some((i) => i.nome === 'Café') && !merc.itens.some((i) => i.nome === 'Arroz'), 'café entrou e arroz saiu da lista');

  // Dono 03/12: "arroz à lista de compras" deu "Não entendi" — agora entra na lista.
  t = await falar('arroz à lista de compras', 'arroz-a-lista-de-compras');
  ok(/Pôr na lista/.test(t) && !/Não entendi/.test(t), '"arroz à lista de compras" é entendido como lista');
  await confirmar();
  ok(listas()[0].itens.some((i) => i.nome === 'Arroz'), 'arroz voltou para a lista');
  t = await falar('detergente', 'palavra-solta-sugere-lista');
  ok(/Você quer pôr na lista/.test(t), 'palavra solta: pergunta se é para pôr na lista (com botão)');
  await p.click('[data-sim]'); await p.waitForSelector('#kf-confirmar');
  await confirmar();
  ok(listas()[0].itens.some((i) => i.nome === 'Detergente'), 'tocou "Sim, pôr na lista": detergente entrou');
  await p.evaluate(() => { window.__proximaFrase = ''; });
  await p.click('#kf-falar'); await p.waitForSelector('#kf-texto'); await p.waitForTimeout(600);
  await p.fill('#kf-texto', 'qual é a cor do céu'); await p.click('#kf-ir');
  await p.waitForFunction(() => /Lançar um gasto|Não tenho certeza|Fonte|Você/.test(document.querySelector('#kf-res').textContent), null, { timeout: 10000 });
  ok(!/prefiro não chutar/.test(await p.textContent('#kf-res')), 'frase sem sentido não mostra o erro seco antigo');
  await p.click('.kf-fundo', { position: { x: 5, y: 5 } });
  t = await falar('o que falta na lista do mercado?', 'ler-lista');
  ok(/faltam 5: Feijão, 2 Leites, Café, Arroz, Detergente/.test(t), 'leu a lista: faltam 5');
  ok(await p.evaluate(() => window.__falado.join(' ').includes('faltam 5')), 'leu a lista em voz alta');

  t = await falar('quanto gastei este mês?', 'pergunta');
  ok(/80,00/.test(t), 'pergunta respondida com os números reais (R$ 80)');
  await p.click('.kf-fundo', { position: { x: 5, y: 5 } });

  // Digitar rápido com 2 coisas passa para a folha do Falar
  await p.click('#barra [data-ir=lancar]'); await p.click('[data-o=digitar]');
  await p.fill('#kl-frase', 'gastei 12 na padaria e 8 no café'); await p.press('#kl-frase', 'Enter');
  await p.waitForSelector('#kf-confirmar', { timeout: 10000 });
  ok(/2 lançamentos/.test(await p.textContent('#kf-res')), 'Digitar rápido com 2 coisas abre a conferência dos 2');
  await confirmar();

  // Dono 03/12: "não tá aparecendo o local de lista de compras" — atalho no Início, sem sobrar para os lados no celular.
  await p.click('#barra [data-ir=inicio]'); await p.waitForSelector('#ki-compras');
  await p.click('#ki-compras'); await p.waitForSelector('.card[data-id]');
  ok(/Mercado/.test(await p.textContent('#conteudo')), 'atalho Lista de compras do Início abre as listas');
  await p.click('.card[data-id]'); await p.waitForSelector('#falar-itens');
  await p.screenshot({ path: path.join(SAIDA, `${++n}-lista-de-compras.png`) });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'lista cabe na largura do celular');
  await p.setViewportSize({ width: 320, height: 640 }); await p.click('#kf-falar'); await p.waitForSelector('#kf-ir');
  ok(await p.evaluate(() => document.querySelector('#kf-ir').getBoundingClientRect().right <= document.documentElement.clientWidth), 'folha do Falar cabe num celular pequeno (320 px)');
  await p.click('.kf-fundo', { position: { x: 5, y: 5 } }); await p.setViewportSize({ width: 400, height: 860 });
  // Dono 03/12: só o mês atual por padrão; o mês passado só quando escolhe.
  await api.agir('u1', { acao: 'doc_confirmar', lancamentos: [{ data: '2026-11-20', descricao: 'Mercado de novembro', valor: 99, tipo: 'despesa', categoria: 'alimentacao', forcar: true }] });
  await p.click('#barra [data-ir=inicio]'); await p.waitForSelector('#ki-todos'); await p.waitForTimeout(500);
  ok(!/Mercado de novembro/.test(await p.textContent('#conteudo')), 'Início não mostra gasto do mês passado');
  await p.click('#ki-todos'); await p.waitForSelector('#kf-mes');
  ok(!/Mercado de novembro/.test(await p.textContent('#conteudo')) && /Uber/.test(await p.textContent('#conteudo')), 'Lançamentos abre no mês atual');
  await p.click('[data-mes="-1"]'); await p.waitForFunction(() => /Mercado de novembro/.test(document.querySelector('#conteudo').textContent), null, { timeout: 10000 });
  await p.screenshot({ path: path.join(SAIDA, `${++n}-mes-passado-so-quando-escolhe.png`) });
  ok(true, 'mês passado aparece só ao tocar em ‹ Anterior');
  await p.click('#barra [data-ir=inicio]'); await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(SAIDA, `${++n}-inicio-depois.png`) });
  ok(lancs().length === 7, '7 lançamentos no total: ' + lancs().length);
  console.log(passos.join('\n'));
  if (erros.length) { console.log('\nERROS:\n' + erros.join('\n')); process.exitCode = 1; } else console.log('\nPASSED');
  await b.close();
})();
