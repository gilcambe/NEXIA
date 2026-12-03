'use strict';

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const CATS_PALAVRAS = {
  alimentacao: ['almoco', 'almocei', 'jantar', 'jantei', 'lanche', 'lanches', 'cafe', 'padaria', 'mercado', 'supermercado', 'restaurante', 'ifood', 'pizza', 'pizzas', 'acougue', 'feira', 'pao', 'paes', 'acai', 'sorvete', 'hamburguer', 'lanchonete', 'comida', 'marmita', 'delivery', 'hortifruti', 'sacolao'],
  transporte: ['uber', '99', 'taxi', 'gasolina', 'combustivel', 'onibus', 'metro', 'estacionamento', 'pedagio', 'passagem', 'oficina', 'mecanico', 'lavagem'],
  moradia: ['aluguel', 'luz', 'energia', 'agua', 'condominio', 'internet', 'gas', 'celular', 'telefone', 'faxina', 'diarista'],
  saude: ['farmacia', 'remedio', 'remedios', 'medico', 'dentista', 'consulta', 'consultas', 'exame', 'exames', 'hospital'],
  educacao: ['escola', 'curso', 'cursos', 'faculdade', 'livro', 'livros'],
  lazer: ['cinema', 'show', 'bar', 'cerveja', 'cervejas', 'viagem', 'viagens', 'passeio'],
  assinaturas: ['netflix', 'spotify', 'assinatura', 'assinaturas', 'prime', 'disney'],
  compras: ['roupa', 'roupas', 'sapato', 'sapatos', 'tenis', 'shopping', 'presente', 'presentes'],
  impostos: ['ipva', 'iptu', 'imposto', 'impostos', 'darf'],
};

const RE_VALOR = /(?<![a-zA-Z0-9_])(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d|[.,]\d)(?:\s*(mil)(?![a-zA-Z\u00C0-\u024F]))?(?:\s*(?:reais?|real|brl)(?![a-zA-Z\u00C0-\u024F]))?/i;
const RE_DATA_DM = /(?<![a-zA-Z0-9_/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![a-zA-Z0-9_/])/g;
const RE_DATA_DIA = /(?<![a-zA-Z\u00C0-\u024F0-9_])dia\s+(\d{1,2})(?![a-zA-Z\u00C0-\u024F0-9_])/gi;
const RE_DATA_REL = /(?<![a-zA-Z\u00C0-\u024F0-9_])(anteontem|ontem|hoje)(?![a-zA-Z\u00C0-\u024F0-9_])/gi;
const RE_VERBOS = /(^|[^a-zA-Z\u00C0-\u024F0-9_])(gastei|paguei|comprei|recebi|ganhei|entrou|caiu|vendi)(?=$|[^a-zA-Z\u00C0-\u024F0-9_])/gi;
const RE_INICIO = /^\s*(?:no|na|nos|nas|em|de|do|da|com|o|a|um|uma|pra|para)(?=\s|$)/i;

// Dono 03/12 ("como se tivesse uma Alexa"): o reconhecimento de voz às vezes escreve o número por extenso.
const UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const DEZ = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const CEM = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };
const PALAVRA_NUM = (w) => w in UNID || w in DEZ || w in CEM || w === 'mil';
const MOEDA_DEPOIS = /^\s*(reais|real|conto|contos|pila|pilas)\b/i;

/** Troca números por extenso por algarismos: "cento e vinte e cinco reais" -> "125 reais", "dois mil e quinhentos" -> "2500".
 *  "um"/"uma" sozinhos só viram 1 antes de "reais" ("um tênis" continua "um tênis"). */
function extensoParaNumeros(texto) {
  // "2 mil" / "1,5 mil" já com algarismo: vira o número inteiro antes (senão "mil" sozinho viraria 1000)
  texto = String(texto).replace(/(?<![\d.,])(\d{1,3}(?:,\d{1,2})?)\s+mil(?![a-zA-Z\u00C0-\u024F])/gi, (f, n) => String(Math.round(Number(n.replace(',', '.')) * 1000)));
  const partes = String(texto).split(/(\s+)/);
  const out = [];
  let i = 0;
  const semAc = (w) => normalizar(w).replace(/[^a-z]/g, '');
  while (i < partes.length) {
    const w = semAc(partes[i]);
    if (!PALAVRA_NUM(w) || /\d/.test(partes[i])) { out.push(partes[i]); i++; continue; }
    // junta a sequência: palavra-número (espaço "e" espaço palavra-número)*
    const usadas = [i]; let j = i + 2;
    while (j < partes.length) {
      const wj = semAc(partes[j]);
      if (PALAVRA_NUM(wj) && !/\d/.test(partes[j])) { usadas.push(j); j += 2; continue; }
      if (wj === 'e' && j + 2 < partes.length && PALAVRA_NUM(semAc(partes[j + 2])) && !/\d/.test(partes[j + 2])) { usadas.push(j + 2); j += 4; continue; }
      break;
    }
    const ultima = usadas[usadas.length - 1];
    const palavras = usadas.map((k) => semAc(partes[k]));
    let total = 0; let grupo = 0;
    for (const p of palavras) {
      if (p === 'mil') { total += (grupo || 1) * 1000; grupo = 0; } else grupo += UNID[p] ?? DEZ[p] ?? CEM[p] ?? 0;
    }
    total += grupo;
    const resto = partes.slice(ultima + 1).join('');
    const sozinhoUm = palavras.length === 1 && (palavras[0] === 'um' || palavras[0] === 'uma');
    if (sozinhoUm && !MOEDA_DEPOIS.test(resto)) { out.push(partes[i]); i++; continue; }
    // pontuação colada na última palavra ("cinquenta,") fica
    const cauda = (String(partes[ultima]).match(/[^\p{L}]+$/u) || [''])[0];
    out.push(String(total) + cauda);
    i = ultima + 1;
  }
  // "25 reais e 50 centavos" -> "25,50 reais"; "50 centavos" -> "0,50 reais"
  return out.join('')
    .replace(/(\d+)\s+(?:reais|real)\s+e\s+(\d{1,2})\s+centavos?/gi, (f, r, c) => `${r},${c.padStart(2, '0')} reais`)
    .replace(/(?<![\d,])(\d{1,2})\s+centavos?/gi, (f, c) => `0,${c.padStart(2, '0')} reais`)
    .replace(/(\d)\s+(?:conto|contos|pila|pilas)\b/gi, '$1 reais');
}

function normalizar(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function hojeBrasilia() {
  return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function somarDias(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function formatarIso(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function extrairData(texto, hoje) {
  let data = hoje;
  let temData = false;
  const anoHoje = Number(hoje.slice(0, 4));
  const mesHoje = Number(hoje.slice(5, 7));

  let semData = texto.replace(RE_DATA_DM, (full, dStr, mStr, yStr) => {
    const dia = Number(dStr);
    const mes = Number(mStr);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return full;
    if (yStr) {
      const ano = yStr.length === 2 ? 2000 + Number(yStr) : Number(yStr);
      const cand = formatarIso(ano, mes, dia);
      if (!cand) return full;
      data = cand;
      return ' ';
    }
    let cand = formatarIso(anoHoje, mes, dia);
    if (!cand || cand > hoje) cand = formatarIso(anoHoje - 1, mes, dia);
    if (!cand) return full;
    data = cand;
    return ' ';
  });

  semData = semData.replace(RE_DATA_DIA, (full, dStr) => {
    const dia = Number(dStr);
    if (dia < 1 || dia > 31) return full;
    let cand = formatarIso(anoHoje, mesHoje, dia);
    if (!cand || cand > hoje) {
      const [py, pm] = mesHoje === 1 ? [anoHoje - 1, 12] : [anoHoje, mesHoje - 1];
      const maxD = new Date(Date.UTC(py, pm, 0)).getUTCDate();
      cand = formatarIso(py, pm, Math.min(dia, maxD));
    }
    if (cand) data = cand;
    return ' ';
  });

  semData = semData.replace(RE_DATA_REL, (full, p) => {
    const k = p.toLowerCase();
    if (k === 'anteontem') data = somarDias(hoje, -2);
    else if (k === 'ontem') data = somarDias(hoje, -1);
    else data = hoje;
    return ' ';
  });

  temData = data !== hoje || RE_DATA_REL.test(texto) || /\bhoje\b/i.test(texto);
  RE_DATA_REL.lastIndex = 0;
  return { data, semData, temData };
}

function parseNumero(numStr, temMil) {
  let n;
  if (numStr.includes(',')) {
    n = Number(numStr.replace(/\./g, '').replace(',', '.'));
  } else if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
    n = Number(numStr.replace(/\./g, ''));
  } else {
    n = Number(numStr);
  }
  if (temMil) n *= 1000;
  return Math.round(n * 100) / 100;
}

/** Entre vários números, o valor é o que tem R$/reais; senão o que vem depois de "por"/"custou"; senão o primeiro.
 *  Ex.: "comprei 2 pizzas por 60" => 60. */
function escolherValor(txt) {
  const re = new RegExp(RE_VALOR.source, 'gi');
  const todos = [...txt.matchAll(re)];
  if (!todos.length) return null;
  if (todos.length === 1) return todos[0];
  const comMoeda = todos.find((x) => /r\$|reais|real|brl/i.test(x[0]));
  if (comMoeda) return comMoeda;
  const depoisDe = todos.find((x) => /\b(por|custou|custa|deu|foi|valor|total)\s*$/i.test(txt.slice(0, x.index)));
  return depoisDe || todos[0];
}

function interpretarFrase(texto, hoje, opcoes) {
  if (typeof texto !== 'string' || !texto.trim()) {
    return { ok: false, erro: 'Informe uma frase com o valor do lançamento.' };
  }
  const baseHoje = typeof hoje === 'string' && DATA_ISO.test(hoje) ? hoje : hojeBrasilia();
  const original = texto;
  texto = extensoParaNumeros(texto);
  const ex = extrairData(texto, baseHoje);
  const semData = ex.semData;
  const data = ex.temData || !(opcoes && opcoes.dataPadrao) ? ex.data : opcoes.dataPadrao;

  const m = escolherValor(semData);
  if (!m) return { ok: false, erro: 'Não encontrei o valor na frase.' };
  const valor = parseNumero(m[1], Boolean(m[2]));
  if (!Number.isFinite(valor) || valor <= 0) {
    return { ok: false, erro: 'Informe um valor maior que zero na frase.' };
  }

  const semValor = `${semData.slice(0, m.index)} ${semData.slice(m.index + m[0].length)}`;

  const normFull = normalizar(texto);
  const ehReceita = /\b(recebi|ganhei|entrou|caiu|vendi|salarios?|reembolso|recebimento|rendeu)\b/.test(normFull);
  const ehDespesa = /\b(gastei|paguei|comprei|gasto|despesa)\b/.test(normFull);
  const tipo = ehReceita ? 'receita' : (ehDespesa || !(opcoes && opcoes.tipoPadrao) ? 'despesa' : opcoes.tipoPadrao);

  const palavras = normalizar(semValor).split(/[^a-z0-9]+/).filter(Boolean);
  let categoria = null;
  for (const [cat, lista] of Object.entries(CATS_PALAVRAS)) {
    if (palavras.some((p) => lista.includes(p))) {
      categoria = cat;
      break;
    }
  }
  if (!categoria) categoria = tipo === 'receita' ? 'renda' : 'outros';

  let desc = semValor.replace(RE_VERBOS, '$1').replace(/\s+/g, ' ').trim();
  // "pix de 200 do João" => "Pix do João" (sobra "de do" quando o valor sai do meio)
  desc = desc.replace(/(^|\s)(?:de|do|da|no|na|em|com)\s+(?=(?:de|do|da|dos|das|no|na|nos|nas|em|com|pra|para)\s)/gi, '$1');
  desc = desc.replace(/\s+(?:e|de|do|da|no|na|em|com|pra|para|por)\s*$/i, '');
  while (RE_INICIO.test(desc)) {
    desc = desc.replace(RE_INICIO, '').trim();
  }
  desc = desc.replace(/\s+/g, ' ').trim();
  if (desc) {
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
    if (desc.length > 80) desc = desc.slice(0, 80).trim();
  } else {
    desc = original.trim().slice(0, 80);
  }

  return {
    ok: true,
    lancamento: { data, descricao: desc, valor, tipo, categoria },
  };
}

const MAX_ITENS = 10;
/** Várias coisas numa frase só: "gastei 30 no uber e 50 no mercado" => 2 lançamentos.
 *  Só corta onde cada pedaço tem o seu valor; pedaço sem valor ("arroz e feijão 30") fica junto do vizinho.
 *  A data dita uma vez vale para todos; "recebi 100 do João e 50 da Maria" => as duas são entradas. */
function interpretarFrases(texto, hoje) {
  if (typeof texto !== 'string' || !texto.trim()) return { ok: false, erro: 'Informe uma frase com o valor do lançamento.' };
  const baseHoje = typeof hoje === 'string' && DATA_ISO.test(hoje) ? hoje : hojeBrasilia();
  const conv = extensoParaNumeros(texto);
  const pedacos = conv.split(/\s*(?:;|,\s+|\.\s+|\s+e\s+|\s+depois\s+|\s+tamb[eé]m\s+|\s+mais\s+)\s*/i).map((x) => x.trim()).filter(Boolean);
  const temValor = (p) => new RegExp(RE_VALOR.source, 'i').test(extrairData(p, baseHoje).semData);
  const grupos = [];
  let pendente = '';
  for (const p of pedacos) {
    if (temValor(p)) { grupos.push((pendente ? pendente + ' e ' : '') + p); pendente = ''; } else pendente = pendente ? pendente + ' e ' + p : p;
  }
  if (pendente) { if (grupos.length) grupos[grupos.length - 1] += ' e ' + pendente; else grupos.push(pendente); }
  if (grupos.length <= 1) {
    const r = interpretarFrase(texto, baseHoje);
    return r.ok ? { ok: true, lancamentos: [r.lancamento] } : r;
  }
  const dataGeral = extrairData(conv, baseHoje).data;
  const out = [];
  let tipoAnterior = null;
  for (const g of grupos.slice(0, MAX_ITENS)) {
    const r = interpretarFrase(g, baseHoje, { dataPadrao: dataGeral, tipoPadrao: tipoAnterior });
    if (!r.ok) continue;
    tipoAnterior = r.lancamento.tipo;
    out.push(r.lancamento);
  }
  if (!out.length) return { ok: false, erro: 'Não encontrei o valor na frase.' };
  return { ok: true, lancamentos: out };
}

async function agirFrase(acao, body, ctx) {
  if (acao !== 'frase_ler') return null;
  const raw = body && typeof body.texto === 'string' ? body.texto : '';
  const aparado = raw.trim();
  if (!aparado) return [400, { error: 'Digite uma frase com o valor do lançamento.' }];
  if (raw.length > 300) return [400, { error: 'A frase pode ter no máximo 300 caracteres.' }];
  // "Hoje" no horário de Brasília (UTC-3): depois das 21h o relógio UTC já está no dia seguinte.
  const t = ctx && typeof ctx.agoraIso === 'string' ? Date.parse(ctx.agoraIso) : NaN;
  const hoje = Number.isFinite(t) ? new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10) : hojeBrasilia();
  const r = interpretarFrases(aparado, hoje);
  if (!r.ok) return [400, { error: r.erro }];
  return [200, { ok: true, lancamento: r.lancamentos[0], lancamentos: r.lancamentos }];
}

module.exports = { interpretarFrase, interpretarFrases, extensoParaNumeros, agirFrase, CATS_PALAVRAS, normalizar, extrairData, hojeBrasilia };
