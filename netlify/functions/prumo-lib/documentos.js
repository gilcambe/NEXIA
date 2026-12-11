'use strict';
/**
 * Kernex Finance, fase 2: leitor universal de documentos + lançamentos + resumo do Início.
 * A IA só LÊ o documento e devolve campos; quem soma, concilia e decide o que é dado confirmado é o motor.
 * Regras: dado duvidoso vai para "conferir" e só vira lançamento depois que a pessoa confirma;
 * nunca registra valores da pessoa em log; só IA grátis (anthropic fora).
 */
const crypto = require('crypto');
const { conciliar, chave, patrimonio, totais } = require('./motor');
const prv = require('./previsto');

const TIPOS_LANC = ['despesa', 'receita', 'transferencia_propria', 'pagamento_fatura'];
const CATEGORIAS_KF = ['moradia', 'alimentacao', 'transporte', 'saude', 'educacao', 'familia', 'lazer', 'compras', 'assinaturas', 'financeiro', 'impostos', 'investimentos', 'renda', 'outros'];
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MES = /^\d{4}-\d{2}$/;
const MAX_LANC = 200;
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const LER_DOC = `Você lê documentos financeiros brasileiros (foto, print ou PDF renderizado): fatura de cartão, extrato bancário, comprovante Pix/TED, nota ou cupom fiscal, boleto, recibo, conta de consumo, extrato de corretora ou de milhas.
Devolva SOMENTE um JSON, sem texto fora dele:
{"tipo_documento":"fatura|extrato|comprovante|nota|boleto|recibo|conta|corretora|milhas|outro","instituicao":"banco ou loja","cartao_nome":"nome do cartão como aparece (ex.: Black Visa) ou null","limite_documento":número (limite total do cartão) ou null,"total_documento":número ou null,"vencimento_documento":"AAAA-MM-DD ou null","lancamentos":[{"data":"AAAA-MM-DD","data_processamento":"AAAA-MM-DD ou null","descricao":"texto","estabelecimento":"nome","valor":número positivo,"moeda":"BRL","categoria":"uma de: ${CATEGORIAS_KF.join(', ')}","subcategoria":"texto curto ou null","conta_ou_cartao":"final 1234 ou nome","parcela":número ou null,"parcelas_total":número ou null,"vencimento":"AAAA-MM-DD ou null","tipo":"despesa|receita|transferencia_propria|pagamento_fatura","confianca":número de 0 a 1}]}
Regras:
1. "valor" é sempre positivo; o sentido está em "tipo". Compra, débito, boleto pago e saque são "despesa". Salário, Pix recebido, rendimento e reembolso são "receita".
2. Pagamento da fatura do cartão é "pagamento_fatura". Transferência entre contas da própria pessoa (mesmo nome/titularidade, "minha poupança") é "transferencia_propria". Pix ou TED enviado para OUTRA pessoa ou empresa é "despesa". Nenhum dos dois é despesa nem receita.
3. Números com ponto decimal (R$ 1.234,56 vira 1234.56). Datas como AAAA-MM-DD; se faltar o ano, use o ano do documento.
4. "confianca" baixa (menos de 0.8) quando o texto estiver borrado, cortado ou você estiver adivinhando.
5. Conta de consumo (luz, água, gás, internet, telefone), boleto ou fatura AINDA A PAGAR: devolva UM lançamento "despesa" com o total a pagar, "data" = vencimento e "vencimento" preenchido. Nunca devolva lista vazia só porque ainda não foi paga.
6. Não invente nada que não esteja legível. Se não houver lançamentos, devolva lista vazia.
7. Fatura de cartão (inclusive tela "fatura aberta" do app do banco): "total_documento" = total da fatura atual a pagar e "vencimento_documento" = data de vencimento dela. Valores de outros meses (anteriores ou futuros) não são o total.`;

// Melhoria 8 (dono 19/11): categorias aprendidas. Quando a pessoa corrige a categoria de um lançamento, guardamos
// "este estabelecimento = esta categoria" em config/categorias e usamos nos próximos documentos e extratos.
const chaveCat = (l) => String((l && (l.estabelecimento || l.descricao)) || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\d+/g, '').replace(/[^a-z]+/g, ' ').trim().slice(0, 40);
async function lerRegras(base) { const s = await base.collection('config').doc('categorias').get(); return (s && s.exists && s.data() && s.data().regras) || {}; }
/** Texto que a pessoa digitou para cada regra (a chave é normalizada e não serve para mostrar). */
async function lerRegrasTexto(base) { const s = await base.collection('config').doc('categorias').get(); return (s && s.exists && s.data() && s.data().regras_texto) || {}; }
function aplicarRegras(itens, regras) { for (const l of itens) { const r = regras[chaveCat(l)]; if (r && CATEGORIAS_KF.includes(r)) l.categoria = r; } return itens; }
async function aprender(base, l, categoria) {
  const k = chaveCat(l); if (!k || !CATEGORIAS_KF.includes(categoria)) return;
  const regras = await lerRegras(base); regras[k] = categoria;
  const textos = await lerRegrasTexto(base);
  if (!textos[k]) textos[k] = String((l && (l.estabelecimento || l.descricao)) || '').trim().slice(0, 120) || k;
  await base.collection('config').doc('categorias').set({ regras, regras_texto: textos });
}
// Workstream 5 (10/12/2026): regra criada na tela "Regras de categoria" ("descrição → categoria").
// Vale SÓ para os próximos lançamentos; criar, mudar ou apagar uma regra nunca toca no que já está gravado
// (não há recategorização retroativa) e nunca troca uma categoria que a pessoa escolheu na hora de confirmar.
function validarRegra(o) {
  const textoRegra = texto(o && (o.texto || o.descricao || o.estabelecimento), 120);
  if (!textoRegra) return { ok: false, erro: 'Escreva a descrição ou o estabelecimento da regra (ex.: Padaria do Zé).' };
  const categoria = String((o && o.categoria) || '').trim().toLowerCase();
  if (!CATEGORIAS_KF.includes(categoria)) return { ok: false, erro: 'Escolha uma categoria válida.' };
  const chave = chaveCat({ estabelecimento: textoRegra });
  if (!chave) return { ok: false, erro: 'Escreva a descrição ou o estabelecimento da regra.' };
  return { ok: true, item: { chave, texto: textoRegra, categoria } };
}

function valorLido(v) {
  if (typeof v === 'number') return v;
  let t = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
  if (!t || t === '-') return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  return Number(t);
}
function dataLida(v) {
  const t = String(v == null ? '' : v).trim();
  if (DATA.test(t)) return t;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(t);
  if (!m) return '';
  return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
/** Qual cartão cadastrado é o da fatura: final dos 4 dígitos > dia de vencimento (único) > palavras do nome. */
function acharCartao(cartoes, { final, ven, nome }) {
  if (!cartoes || !cartoes.length) return null;
  if (final) { const k = cartoes.find((x) => String(x.final || '') === final || String(x.nome || '').includes(final)); if (k) return k; }
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pal = n(nome).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  if (ven) {
    const dia = Number(ven.slice(8, 10));
    const doDia = cartoes.filter((x) => Number(x.dia_vencimento) === dia);
    if (doDia.length === 1) return doDia[0];
    if (doDia.length > 1) { const k = doDia.find((x) => pal.some((w) => n(x.nome).includes(w))); if (k) return k; }
  }
  const pontos = cartoes.map((x) => ({ x, p: pal.filter((w) => !/^(itau|banco|cartao|credito|fatura)$/.test(w) && n(x.nome).includes(w)).length })).sort((a, b) => b.p - a.p);
  return pontos[0] && pontos[0].p > 0 ? pontos[0].x : null;
}
/** Fatura com ano chutado errado (print sem ano): devolve { velho } e corrige as datas do lido no lugar; senão null. */
function ajusteDeAno(lido, hoje) {
  if (!lido || !/fatura|cart/i.test(String(lido.tipo_documento || '') + JSON.stringify((lido.lancamentos || []).map((x) => x && x.conta_ou_cartao)))) return null;
  const ven = dataLida(lido.vencimento_documento) || (lido.lancamentos || []).map((x) => dataLida(x && x.vencimento)).filter(Boolean).sort().pop() || '';
  if (!ven) return null;
  const dias = (a, b) => (Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000;
  if (dias(ven, hoje) >= -40) return null;
  let k = 0;
  for (let n = 1; n <= 2; n++) { const d = String(Number(ven.slice(0, 4)) + n) + ven.slice(4); if (dias(d, hoje) >= -40 && dias(d, hoje) <= 70) { k = n; break; } }
  if (!k) return null;
  const mais = (v) => { const d = dataLida(v); return d ? String(Number(d.slice(0, 4)) + k) + d.slice(4) : v; };
  lido.vencimento_documento = mais(ven);
  for (const x of lido.lancamentos || []) if (x && typeof x === 'object') { for (const c of ['data', 'data_processamento', 'vencimento']) if (x[c]) x[c] = mais(x[c]); }
  return { velho: ven };
}
const APELIDO_TIPO = [[/pagamento.*fatura|fatura.*pag/i, 'pagamento_fatura'], [/propria|mesma titular|entre contas/i, 'transferencia_propria'],
  [/receita|entrada|credito|crédito|recebid|sal[aá]rio|rendimento|reembolso/i, 'receita'], [/despesa|saida|saída|debito|débito|compra|pagamento|saque/i, 'despesa']];
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Arruma e valida um lançamento vindo da IA ou da tela. Devolve { ok, item } ou { ok:false, motivo }. */
function normalizarLancamento(b, doc) {
  if (!b || typeof b !== 'object') return { ok: false, motivo: 'lançamento inválido' };
  const valor = valorLido(b.valor);
  if (!Number.isFinite(valor) || valor === 0) return { ok: false, motivo: 'valor ilegível' };
  // Conta de luz, boleto e similares às vezes só mostram o vencimento: usa ele como data em vez de jogar fora.
  const data = dataLida(b.data) || dataLida(b.data_processamento) || dataLida(b.vencimento);
  if (!data) return { ok: false, motivo: 'data ilegível' };
  const bruto = sem(b.tipo);
  const tipo = TIPOS_LANC.includes(bruto) ? bruto : ((APELIDO_TIPO.find(([re]) => re.test(bruto)) || [])[1] || null);
  if (!tipo) return { ok: false, motivo: 'não sei se é gasto ou entrada' };
  const descricao = texto(b.descricao, 120) || texto(b.estabelecimento, 120);
  if (!descricao) return { ok: false, motivo: 'sem descrição' };
  const cat = sem(b.categoria);
  const num = (x) => { const n = Number(x); return Number.isInteger(n) && n > 0 && n < 400 ? n : null; };
  const item = {
    data, data_processamento: dataLida(b.data_processamento) || null, descricao, estabelecimento: texto(b.estabelecimento, 120) || descricao,
    valor: Math.round(Math.abs(valor) * 100) / 100, moeda: texto(b.moeda, 3).toUpperCase() || 'BRL',
    categoria: CATEGORIAS_KF.includes(cat) ? cat : 'outros', subcategoria: texto(b.subcategoria, 60) || null,
    instituicao: texto(b.instituicao, 80) || texto(doc && doc.instituicao, 80) || null, conta_ou_cartao: texto(b.conta_ou_cartao, 60) || null,
    parcela: num(b.parcela), parcelas_total: num(b.parcelas_total), vencimento: dataLida(b.vencimento) || null, tipo,
    documento: texto(b.documento, 40) || texto(doc && doc.tipo_documento, 40) || 'outro',
    perfil: b.perfil === 'pj' ? 'pj' : 'pf',
  };
  const conf = Number(b.confianca);
  if (Number.isFinite(conf)) item.confianca = Math.max(0, Math.min(1, conf));
  if (b.forcar === true) item.forcar = true;
  // Dono 10/12: pagamento de fatura carrega o vínculo com a fatura (fatura_id) e a data em que foi pago (pago_em),
  // separados do vencimento da fatura. Sem pago_em informado, o pagamento foi na própria data do lançamento.
  const faturaId = texto(b.fatura_id, 80) || null;
  if (faturaId) item.fatura_id = faturaId;
  const pagoEm = dataLida(b.pago_em) || null;
  if (tipo === 'pagamento_fatura') item.pago_em = pagoEm || data;
  else if (pagoEm) item.pago_em = pagoEm;
  return { ok: true, item };
}
const idDe = (l) => crypto.createHash('sha1').update(chave(l)).digest('hex').slice(0, 20);

/** Espera a promessa, mas desiste no prazo; o relógio sempre é desligado (nada fica pendurado). */
function comPrazo(promessa, ms) {
  let relogio;
  const prazo = new Promise((_, rej) => { relogio = setTimeout(() => rej(new Error('timeout')), ms); });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

/** Lê as imagens com IA grátis que enxerga. Cada imagem corre separada; devolve [{json}|null]. */
async function lerComVisao(imagens, deps) {
  const { VISAO, extrairJson, viaWorkersAi } = require('../prumo');
  const ai = deps.ai !== undefined ? deps.ai : globalThis.__NEXIA_AI__;
  const router = deps.getRouter();
  const vistos = new Set();
  const lista = [...VISAO, ...deps.listFor('fast')].filter((d) => d.provider !== 'anthropic' && !vistos.has(d.provider + d.model) && vistos.add(d.provider + d.model));
  const inicio = Date.now();
  const uma = async (img) => {
    let tentou = 0;
    for (const d of lista) {
      try {
        const cap = router.capabilities(d);
        if (!cap.available || !cap.vision) continue;
        const resta = 150000 - (Date.now() - inicio);
        if (resta < 5000) break;
        const ms = Math.min(tentou++ === 0 ? 90000 : 30000, resta);
        const out = await comPrazo(router.chat(d, { system: LER_DOC, messages: [{ role: 'user', content: 'Leia este documento e devolva o JSON.' }], images: [img], maxTokens: 8192, temperature: 0, timeoutMs: ms }), ms + 3000);
        const j = extrairJson(out && out.text);
        if (j && Array.isArray(j.lancamentos)) return j;
      } catch { /* tenta o próximo modelo grátis */ }
    }
    return null;
  };
  // Duas pistas ao mesmo tempo, como no print da carteira: a lista de IAs grátis e o Workers AI do Cloudflare.
  // Sem o Workers AI, documentos davam 503 quando o Gemini estava sem cota e a NVIDIA demorava.
  const ler = (img) => {
    // PDF inteiro (18/11): o leitor único manda ao Gemini (lê PDF, várias páginas) e à Cloudflare (PDF → texto).
    if (deps.perguntarVisao || (img && img.mime === 'application/pdf')) { // perguntarVisao injetado = teste com documentos reais
      const perguntar = deps.perguntarVisao || ((im, s) => require('./visao').perguntarVisao(deps, im, s, { maxTokens: 8192, totalMs: 140000, porIaMs: 90000 }));
      return Promise.resolve(perguntar(img, LER_DOC)).then((t) => { const j = t && extrairJson(t); return j && Array.isArray(j.lancamentos) ? j : null; }).catch(() => null);
    }
    const pistas = [uma(img)];
    if (ai && typeof ai.run === 'function') pistas.push(viaWorkersAi(ai, img, [], LER_DOC, 'lancamentos', 'Leia este documento e devolva o JSON.'));
    return Promise.any(pistas.map((x) => x.then((j) => j || Promise.reject(new Error('nada'))))).catch(() => null);
  };
  return Promise.all(imagens.map(ler));
}

const doMesReceitas = (lancs, mes) => totais(lancs.filter((x) => String(x.data).startsWith(mes))).receitas;
const mesAnterior = (mes) => { const [a, m] = mes.split('-').map(Number); const d = new Date(Date.UTC(a, m - 2, 1)); return d.toISOString().slice(0, 7); };
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : null);

async function agirDoc(acao, body, c) {
  if (!['doc_ler', 'doc_confirmar', 'lanc_listar', 'lanc_apagar', 'lanc_editar', 'inicio_resumo', 'regras_listar', 'regras_salvar', 'regras_apagar', 'regras_aplicar_antigos', 'regras_desfazer_aplicacao'].includes(acao)) return null;
  const { base, listar, deps, agoraIso } = c;
  const col = base.collection('lancamentos');
  const hoje = prv.hojeDe(agoraIso);
  switch (acao) {
    case 'doc_ler': {
      const im = c.lerImagens(body.imagens, { pdf: true });
      if (!im.ok) return [400, { error: im.erro }];
      const aj = require('./ajuda');
      const lim = await aj.contarLeitura(base, agoraIso, im.imagens.length, !!c.master);
      if (!lim.ok) return [429, { error: aj.msgLimite(lim) }];
      const lidos = await lerComVisao(im.imagens, deps);
      if (!lidos.some(Boolean)) return [503, { error: 'Não consegui ler agora. Tente de novo com uma foto mais nítida.' }];
      const existentes = new Set((await listar(col)).map((x) => x.id));
      const brutos = []; const conferir = []; const tipos = []; let fatura = null; const faturas = [];
      for (const lido of lidos) {
        if (!lido) continue;
        tipos.push(texto(lido.tipo_documento, 30) || 'outro');
        // Dono 19/11: a fatura vence no mês seguinte; o total e o vencimento vão para o "A pagar" (fatura_gravar).
        // Dono 20/11: "a fatura de dezembro não aparece no mês de dezembro". Cada fatura lida (dois cartões = duas) é
        // gravada já na leitura como conta a pagar no vencimento; as compras sem vencimento herdam o da fatura.
        let venFat = null; let totFat = null;
        // Dono 20/11 (3ª vez): o print diz só "vence 06/12"; a IA chutou 2025 e a fatura caiu no ano passado.
        // Se o vencimento lido ficou bem no passado e um ano depois cai perto de hoje, corrige o ano do documento todo.
        const anoErrado = ajusteDeAno(lido, hoje);
        if (anoErrado) {
          const velho = anoErrado.velho; const lixo = (await listar(col)).filter((x) => x.categoria === 'fatura' && String(x.vencimento || x.data) === velho);
          for (const x of lixo) await col.doc(x.id).delete(); // a fatura gravada no ano errado sai
        }
        // Dono 20/11 (2ª vez): "cadastrei, mas ainda aparece zerado". A IA às vezes não marca o print como fatura, não
        // acha o total ou o vencimento. Agora: cartão no texto também conta; sem total, soma as compras; sem vencimento,
        // usa o dia de vencimento do cartão cadastrado (próxima data depois de hoje).
        const itensLido = Array.isArray(lido.lancamentos) ? lido.lancamentos : [];
        const temCartao = itensLido.some((x) => /cart|final|credit/i.test(String((x && x.conta_ou_cartao) || '')));
        if (/fatura|cart/i.test(String(lido.tipo_documento || '')) || (temCartao && !/extrato|comprovante|boleto|conta|nota|recibo/i.test(String(lido.tipo_documento || '')))) {
          const final = itensLido.map((x) => String((x && x.conta_ou_cartao) || '').match(/\d{4}/)).find(Boolean);
          const nome = [texto(lido.instituicao, 40), final ? 'final ' + final[0] : ''].filter(Boolean).join(' ') || null;
          let ven = dataLida(lido.vencimento_documento) || itensLido.map((x) => dataLida(x && x.vencimento)).filter(Boolean).sort().pop() || null;
          // Dono 20/11: "o cartão já deveria cadastrar sozinho". Liga a fatura ao cartão: pelo final, pelo dia de
          // vencimento ou pelo nome; se não houver nenhum, cadastra o cartão com o que a fatura mostra.
          const cartoes = await listar(base.collection('cartoes'));
          const k = acharCartao(cartoes, { final: final && final[0], ven, nome: `${texto(lido.cartao_nome, 60)} ${texto(lido.instituicao, 60)}` });
          if (!ven) {
            const dia = k && Number(k.dia_vencimento);
            if (dia >= 1 && dia <= 31) { const [a, m] = hoje.split('-').map(Number); let t = a * 12 + (m - 1); if (dia <= Number(hoje.slice(8, 10))) t++; ven = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${String(Math.min(28, dia)).padStart(2, '0')}`; }
          }
          venFat = ven;
          let cartao = k;
          if (!cartao && ven) {
            const dv = Number(ven.slice(8, 10)); const lim = valorLido(lido.limite_documento);
            const nomeK = (texto(lido.cartao_nome, 40) ? [texto(lido.cartao_nome, 40), texto(lido.instituicao, 20)].join(' ') : nome || 'Cartão').trim().slice(0, 60);
            const idK = 'kc-' + nomeK.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
            cartao = { id: idK, nome: nomeK, limite: Number.isFinite(lim) && lim > 0 ? Math.round(lim * 100) / 100 : 0, dia_vencimento: dv, dia_fechamento: ((dv + 23) % 31) + 1, programa_pontos: null, final: final ? final[0] : null, origem: 'leitura', criado_em: agoraIso };
            const { id: _i, ...dadosK } = cartao; await base.collection('cartoes').doc(idK).set(dadosK); cartoes.push(cartao);
          } else if (cartao && !(Number(cartao.limite) > 0) && valorLido(lido.limite_documento) > 0) {
            const { id: idC, ...resto } = cartao; await base.collection('cartoes').doc(idC).set({ ...resto, limite: Math.round(valorLido(lido.limite_documento) * 100) / 100 });
          }
          let tot = valorLido(lido.total_documento);
          if (!(Number.isFinite(tot) && tot > 0)) tot = itensLido.reduce((s, x) => { const v = valorLido(x && x.valor); const t = String((x && x.tipo) || ''); return Number.isFinite(v) ? s + (/pagamento|receita|transfer/i.test(t) ? 0 : Math.abs(v)) : s; }, 0);
          if (Number.isFinite(tot) && tot > 0) {
            totFat = Math.round(Math.abs(tot) * 100) / 100;
            const fv = { total: Math.round(Math.abs(tot) * 100) / 100, vencimento: ven, instituicao: cartao ? cartao.nome : nome, cartao_id: cartao ? cartao.id : null, cartao_novo: !!(cartao && !k), gravada: false };
            if (ven) { const g = await require('./faturas').agirFaturas('fatura_gravar', { nome: fv.instituicao || 'Cartão', valor: fv.total, vencimento: ven, cartao_id: fv.cartao_id }, c); fv.gravada = !!(g && g[0] === 200); }
            faturas.push(fv); if (!fatura) fatura = { total: fv.total, vencimento: fv.vencimento, instituicao: fv.instituicao };
          }
        }
        for (const b of (lido.lancamentos || []).slice(0, MAX_LANC)) {
          const v = normalizarLancamento(b, lido);
          // Dono 20/11: a IA também devolvia o TOTAL como um lançamento ("Fatura aberta - Dezembro"); ele já é a fatura gravada.
          if (v.ok && totFat && /fatura/i.test(v.item.descricao) && Math.abs(v.item.valor - totFat) < 0.01) continue;
          if (v.ok && venFat && !v.item.vencimento && v.item.tipo === 'despesa') v.item.vencimento = venFat;
          if (v.ok) brutos.push(v.item); else conferir.push({ ...b, motivo: v.motivo });
        }
      }
      const novos = []; let jaLancados = 0;
      for (const l of brutos) { if (existentes.has(idDe(l))) jaLancados++; else novos.push(l); }
      aplicarRegras(novos, await lerRegras(base)); // categorias que a pessoa já corrigiu antes
      const r = conciliar(novos);
      return [200, { documento: tipos[0] || 'outro', imagens_lidas: lidos.filter(Boolean).length, imagens_total: lidos.length,
        prontos: r.confirmados, conferir: [...conferir, ...r.conferir], ja_lancados: jaLancados, receitas: r.receitas, despesas: r.despesas, fatura, faturas }];
    }
    case 'doc_confirmar': {
      const lista = Array.isArray(body.lancamentos) ? body.lancamentos.slice(0, MAX_LANC) : [];
      if (!lista.length) return [400, { error: 'Nenhum lançamento para gravar.' }];
      const jaGravados = await listar(col);
      const existentes = new Set(jaGravados.map((x) => x.id));
      const { repeteFaturaGravada } = require('./duplicidade');
      const rejeitados = []; const normais = []; const forcados = [];
      for (const b of lista) {
        const v = normalizarLancamento(b, null);
        if (!v.ok) { rejeitados.push({ descricao: texto(b && b.descricao, 60), motivo: v.motivo }); continue; }
        // Plano 09/12 (T1.3): o total de uma fatura já gravada não entra de novo como lançamento comum.
        if (repeteFaturaGravada(v.item, jaGravados)) { rejeitados.push({ descricao: texto(v.item.descricao, 60), motivo: 'fatura já gravada (mesmo valor)' }); continue; }
        (v.item.forcar ? forcados : normais).push(v.item);
      }
      // Workstream 5 (10/12/2026): a regra criada depois da leitura (ou o lançamento digitado à mão sem
      // categoria) entra com a categoria da regra. Só vale para item ainda em "outros": a categoria que a
      // pessoa escolheu na tela de conferir ou no "digitar rápido" nunca é trocada, e o que já está gravado
      // não muda (aqui só entram lançamentos novos, ainda não gravados).
      const regrasConfirmar = await lerRegras(base);
      for (const l of normais) if (l.categoria === 'outros') aplicarRegras([l], regrasConfirmar);
      const r = conciliar(normais);
      let gravados = 0; let jaExistiam = 0;
      const lote = 'lt' + novoId(); const doLote = []; // redesign fase 3: apagar o documento apaga o que veio dele
      // Dono 10/12: pagamento confirmado já com fatura_id marca a fatura como paga (pago_em + pagamento_id),
      // para a tela mostrar "paga em 30/12, vence em janeiro" sem outra ação.
      const marcarFaturaPaga = async (l, pagId) => {
        if (!l || l.tipo !== 'pagamento_fatura' || !l.fatura_id) return;
        const s = await col.doc(l.fatura_id).get();
        if (!s || !s.exists) return;
        const fat = s.data() || {};
        if (fat.categoria !== 'fatura') return;
        if (!fat.pago_em) await col.doc(l.fatura_id).set({ ...fat, pago_em: l.pago_em || l.data, pagamento_id: pagId });
      };
      for (const l of r.confirmados) {
        const id = idDe(l);
        if (existentes.has(id)) { jaExistiam++; continue; }
        existentes.add(id);
        await col.doc(id).set({ ...l, status: prv.statusInicial(l.data, hoje), origem: 'documento', criado_em: agoraIso, lote });
        await marcarFaturaPaga(l, id);
        doLote.push(l); gravados++;
      }
      for (const l of forcados) {
        const { forcar, ...limpo } = l;
        const fid = idDe(l) + '-' + novoId();
        await col.doc(fid).set({ ...limpo, status: prv.statusInicial(limpo.data, hoje), origem: 'documento', revisado: true, criado_em: agoraIso, lote });
        await marcarFaturaPaga(limpo, fid);
        doLote.push(limpo); gravados++;
      }
      if (doLote.length) await require('./lotes').registrar(base, { id: lote, nome: body.nome, agoraIso, itens: doLote });
      return [200, { ok: true, gravados, ja_existiam: jaExistiam, para_conferir: r.conferir.length, rejeitados, lote: doLote.length ? lote : null }];
    }
    case 'lanc_listar': {
      const mes = texto(body.mes, 7);
      if (mes && !MES.test(mes)) return [400, { error: 'O mês precisa estar no formato AAAA-MM.' }];
      const perfilPedido = body.perfil === 'pj' ? 'pj' : 'pf'; // totais de PF e PJ nunca se misturam
      const todos = (await listar(col)).filter((x) => (x.perfil === 'pj' ? 'pj' : 'pf') === perfilPedido).filter((x) => !mes || String(x.data).startsWith(mes)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
      // Só o que já aconteceu entra nos totais; o previsto (data futura) aparece à parte.
      const comStatus = todos.map((x) => ({ ...x, status: prv.statusDe(x, 'data', hoje) }));
      const prontos = comStatus.filter((x) => x.status === 'realizado');
      const futuros = comStatus.filter((x) => x.status === 'previsto');
      const ap = prv.resumoPrevisto({ lancs: futuros.map((x) => ({ ...x, perfil: 'pf' })), pagamentos: [], dividas: [] }, mes || agoraIso.slice(0, 7), hoje);
      return [200, { lancamentos: comStatus.slice(0, 300), total: todos.length, ...totais(prontos), a_receber: mes ? ap.a_receber : totais(futuros).receitas, a_pagar: mes ? ap.a_pagar : totais(futuros).despesas }];
    }
    case 'lanc_editar': { // dono 19/11: "não deixa editar". Troca descrição, valor, data, tipo e categoria; o id muda junto (o id vem do conteúdo).
      const id = texto(body.id, 80);
      if (!id) return [400, { error: 'Diga qual lançamento editar.' }];
      const s0 = await col.doc(id).get();
      if (!s0 || !s0.exists) return [404, { error: 'Esse lançamento já não existe.' }];
      const antigo = s0.data();
      if (antigo.categoria === 'fatura') { // total da fatura: troca valor e vencimento no mesmo registro (dono 20/11: editar e apagar em tudo)
        const valor = valorLido(body.valor); const data = dataLida(body.data) || antigo.data;
        if (body.valor !== undefined && body.valor !== '' && !(valor > 0)) return [400, { error: 'Digite o valor da fatura.' }];
        const nv = { ...antigo, valor: valor > 0 ? Math.round(valor * 100) / 100 : antigo.valor, data, vencimento: data, status: prv.statusInicial(data, hoje), editado_em: agoraIso };
        await col.doc(id).set(nv); return [200, { ok: true, id }];
      }
      const v = normalizarLancamento({ ...antigo, ...['descricao', 'valor', 'data', 'tipo', 'categoria'].reduce((o, k) => (body[k] !== undefined && body[k] !== '' ? { ...o, [k]: body[k] } : o), {}) }, { tipo_documento: antigo.documento });
      if (!v.ok) return [400, { error: 'Não deu para salvar: ' + v.motivo + '.' }];
      if (body.categoria && body.categoria !== antigo.categoria) await aprender(base, v.item, body.categoria); // aprende a correção
      const novoId = idDe(v.item);
      const novo = { ...antigo, ...v.item, id: novoId, editado_em: agoraIso };
      if (body.categoria) delete novo.categoria_por_regra; // F04: categoria escolhida à mão não é desfeita pelo 'desfazer regras'
      await col.doc(novoId).set(novo);
      if (novoId !== id) await col.doc(id).delete();
      return [200, { ok: true, id: novoId }];
    }
    case 'regras_listar': { // Workstream 5 (10/12/2026): tela "Regras de categoria" (descrição → categoria).
      const regras = await lerRegras(base); const textos = await lerRegrasTexto(base);
      const lista = Object.entries(regras).map(([chave, categoria]) => ({ chave, texto: textos[chave] || chave, categoria }))
        .sort((a, b) => String(a.texto).localeCompare(String(b.texto), 'pt-BR'));
      return [200, { regras: lista }];
    }
    // F04 (10/12/2026): aplicar as regras aos lançamentos JÁ gravados, só quando a pessoa pede. Sem aplicar: true
    // é só prévia (quantos mudariam e para qual categoria). Só mexe em lançamento ainda em "outros" (a categoria
    // escolhida à mão nunca muda) e guarda a lista para desfazer.
    case 'regras_aplicar_antigos': {
      const regras = await lerRegras(base);
      const mudar = [];
      for (const l of await listar(col)) {
        if (l.tipo !== 'despesa' && l.tipo !== 'receita') continue;
        if ((l.categoria || 'outros') !== 'outros') continue;
        const para = regras[chaveCat(l)];
        if (para && para !== 'outros' && CATEGORIAS_KF.includes(para)) mudar.push({ l, para });
      }
      const porCategoria = {};
      for (const m of mudar) porCategoria[m.para] = (porCategoria[m.para] || 0) + 1;
      const exemplos = mudar.slice(0, 10).map((m) => ({ descricao: texto(m.l.descricao || m.l.estabelecimento, 60), data: m.l.data, valor: m.l.valor, para: m.para }));
      if (body.aplicar !== true) return [200, { mudariam: mudar.length, por_categoria: porCategoria, exemplos, aplicado: false }];
      for (const m of mudar) await col.doc(m.l.id).set({ ...m.l, categoria: m.para, categoria_por_regra: true, atualizado_em: agoraIso });
      await base.collection('config').doc('regras_aplicacao').set({ em: agoraIso, ids: mudar.map((m) => m.l.id) });
      return [200, { mudariam: mudar.length, por_categoria: porCategoria, exemplos, aplicado: true }];
    }
    case 'regras_desfazer_aplicacao': {
      const s0 = await base.collection('config').doc('regras_aplicacao').get();
      const ids = (s0 && s0.exists && s0.data() && s0.data().ids) || [];
      let voltaram = 0;
      for (const id of ids) {
        const d = await col.doc(id).get();
        if (!d || !d.exists) continue;
        const l = d.data();
        if (!l.categoria_por_regra) continue; // a pessoa mudou depois: não desfaz
        const { categoria_por_regra, ...resto } = l; // eslint-disable-line no-unused-vars
        await col.doc(id).set({ ...resto, categoria: 'outros', atualizado_em: agoraIso }); voltaram++;
      }
      await base.collection('config').doc('regras_aplicacao').set({ em: agoraIso, ids: [] });
      return [200, { ok: true, voltaram }];
    }
    case 'regras_salvar': {
      const v = validarRegra(body);
      if (!v.ok) return [400, { error: v.erro }];
      const regras = await lerRegras(base); regras[v.item.chave] = v.item.categoria;
      const textos = await lerRegrasTexto(base); textos[v.item.chave] = v.item.texto;
      await base.collection('config').doc('categorias').set({ regras, regras_texto: textos });
      return [200, { ok: true, ...v.item }];
    }
    case 'regras_apagar': {
      const chave = texto(body.chave, 40);
      if (!chave) return [400, { error: 'Diga qual regra apagar.' }];
      const regras = await lerRegras(base);
      if (!regras[chave]) return [404, { error: 'Essa regra já não existe.' }];
      delete regras[chave];
      const textos = await lerRegrasTexto(base); delete textos[chave];
      await base.collection('config').doc('categorias').set({ regras, regras_texto: textos });
      return [200, { ok: true }];
    }
    case 'lanc_apagar': {
      const id = texto(body.id, 80);
      if (!id) return [400, { error: 'Diga qual lançamento apagar.' }];
      await col.doc(id).delete();
      return [200, { ok: true }];
    }
    case 'inicio_resumo': {
      const mes = texto(body.mes, 7) || agoraIso.slice(0, 7);
      if (!MES.test(mes)) return [400, { error: 'O mês precisa estar no formato AAAA-MM.' }];
      const fin = require('./financas');
      // 17/11 (lento no celular do dono): tudo numa leva só; o fluxo começa junto e reusa as mesmas leituras.
      const pFluxo = require('./fluxo').carregar(c).catch(() => null);
      const [lancsTodos, carteira, pontos, cartoes, contas, limites, dividas, pagamentosTodos, cfgDiv, cfgCaixa] = await Promise.all([listar(col), c.listarCarteira(), listar(base.collection('pontos')), listar(base.collection('cartoes')), listar(base.collection('contas')), listar(base.collection('limites')), listar(base.collection('dividas')), listar(base.collection('pagamentos')), base.collection('config').doc('dividas').get(), base.collection('config').doc('caixa').get()]);
      const reserva = (cfgCaixa && cfgCaixa.exists && cfgCaixa.data().reserva_minima) || 0;
      const lancs = prv.realizados(lancsTodos.filter((x) => x.perfil !== 'pj'), 'data', hoje); // PJ nunca entra nos totais pessoais; previsto (data futura) fica de fora
      const aReceberPagar = prv.resumoPrevisto({ lancs: lancsTodos, pagamentos: pagamentosTodos, dividas }, mes, hoje);
      const resDiv = require('./dividas').resumoDividas(dividas, !!(cfgDiv && cfgDiv.exists && cfgDiv.data().sem_dividas), doMesReceitas(lancs, mes));
      const doMes = totais(lancs.filter((x) => String(x.data).startsWith(mes)));
      const anterior = totais(lancs.filter((x) => String(x.data).startsWith(mesAnterior(mes))));
      const sd = fin.saldoDisponivel(contas);
      const pat = patrimonio({ contas: contas.filter((k) => (k.moeda || 'BRL') === 'BRL').map((k) => ({ valor: k.saldo })), investimentos: carteira, milhas: [], dividas: dividas.map((d) => ({ valor: d.saldo })) });
      const consumo = fin.consumoLimites(limites, doMes.por_categoria);
      const milhas = Math.round(pontos.reduce((s, p) => s + ((p.saldo || 0) / 1000) * (p.valor_milheiro || 0), 0) * 100) / 100;
      const dia = new Date(agoraIso).getUTCDate();
      const vencimentos = cartoes.map((k) => ({ cartao: k.nome, dia: k.dia_vencimento, em_dias: (k.dia_vencimento - dia + 31) % 31 })).filter((v) => v.
em_dias <= 7).sort((a, b) => a.em_dias - b.em_dias);
      let fluxo_inicio = null;
      try { const dadosFluxo = await pFluxo; if (dadosFluxo) fluxo_inicio = require('./fluxo').resumoInicio(dadosFluxo, agoraIso.slice(0, 10)); } catch { fluxo_inicio = null; } // cartão "quanto ainda cai" (carreira)
      const lacunas = [];
      if (!resDiv.registradas && !resDiv.sem) lacunas.push('dividas');
      if (!contas.length) lacunas.push('contas');
      if (!lancs.length) lacunas.push('lancamentos');
      return [200, { mes, receitas: doMes.receitas, despesas: doMes.despesas, economia: Math.round((doMes.receitas - doMes.despesas) * 100) / 100,
        despesas_mes_anterior: anterior.despesas, variacao_despesas_pct: pct(doMes.despesas, anterior.despesas), por_categoria: doMes.por_categoria,
        saldo_disponivel: sd.saldo, outras_moedas: sd.outras_moedas, limites: consumo, alertas_limite: consumo.filter((x) => x.status !== 'ok'),
        dividas: resDiv, investimentos: Math.round(carteira.reduce((t, x) => t + Math.round((x.valor || 0) * 100), 0)) / 100, patrimonio: pat, milhas_estimado: milhas, vencimentos, fluxo_inicio, lacunas, a_receber: aReceberPagar.a_receber, a_pagar: aReceberPagar.a_pagar, previstos: aReceberPagar.itens, proximos: prv.proximos({ lancs: lancsTodos, pagamentos: pagamentosTodos }, hoje), qtd_lancamentos: lancs.length,
        tres_numeros: fin.tresNumeros({ saldo: sd.saldo, a_pagar: aReceberPagar.a_pagar, reserva, hoje }) }];
    }
    default: return null;
  }
}

module.exports = { aplicarRegras, lerRegras, lerRegrasTexto, validarRegra, chaveCat, agirDoc, lerComVisao, normalizarLancamento, idDe, LER_DOC, CATEGORIAS_KF, TIPOS_LANC };
