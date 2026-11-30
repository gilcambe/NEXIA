'use strict';

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const CATS_PALAVRAS = {
  alimentacao: ['almoco', 'almocei', 'jantar', 'jantei', 'lanche', 'lanches', 'cafe', 'padaria', 'mercado', 'supermercado', 'restaurante', 'ifood', 'pizza', 'acougue', 'feira'],
  transporte: ['uber', '99', 'taxi', 'gasolina', 'combustivel', 'onibus', 'metro', 'estacionamento', 'pedagio'],
  moradia: ['aluguel', 'luz', 'energia', 'agua', 'condominio', 'internet', 'gas'],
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

  return { data, semData };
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

function interpretarFrase(texto, hoje) {
  if (typeof texto !== 'string' || !texto.trim()) {
    return { ok: false, erro: 'Informe uma frase com o valor do lançamento.' };
  }
  const baseHoje = typeof hoje === 'string' && DATA_ISO.test(hoje) ? hoje : hojeBrasilia();
  const { data, semData } = extrairData(texto, baseHoje);

  const m = semData.match(RE_VALOR);
  if (!m) return { ok: false, erro: 'Não encontrei o valor na frase.' };
  const valor = parseNumero(m[1], Boolean(m[2]));
  if (!Number.isFinite(valor) || valor <= 0) {
    return { ok: false, erro: 'Informe um valor maior que zero na frase.' };
  }

  const semValor = `${semData.slice(0, m.index)} ${semData.slice(m.index + m[0].length)}`;

  const normFull = normalizar(texto);
  const tipo = /\b(recebi|ganhei|entrou|caiu|vendi|salarios?|reembolso)\b/.test(normFull) ? 'receita' : 'despesa';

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
  while (RE_INICIO.test(desc)) {
    desc = desc.replace(RE_INICIO, '').trim();
  }
  desc = desc.replace(/\s+/g, ' ').trim();
  if (desc) {
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
    if (desc.length > 80) desc = desc.slice(0, 80).trim();
  } else {
    desc = texto.trim().slice(0, 80);
  }

  return {
    ok: true,
    lancamento: { data, descricao: desc, valor, tipo, categoria },
  };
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
  const r = interpretarFrase(aparado, hoje);
  if (!r.ok) return [400, { error: r.erro }];
  return [200, { ok: true, lancamento: r.lancamento }];
}

module.exports = { interpretarFrase, agirFrase };
