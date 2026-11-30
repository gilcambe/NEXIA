'use strict';

const NOMES_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function extrairAnoMes(dataStr) {
  if (!dataStr) return { ano: 0, mes: 0 };
  if (typeof dataStr === 'string' && /^\d{4}-\d{2}/.test(dataStr)) {
    const [ano, mes] = dataStr.slice(0, 7).split('-').map(Number);
    return { ano, mes };
  }
  const d = new Date(dataStr);
  if (isNaN(d.getTime())) return { ano: 0, mes: 0 };
  return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
}

function getFiltrosPadrao() {
  const agora = new Date();
  return { ano: agora.getFullYear(), mes: agora.getMonth() + 1, categoria: null, cartao: null };
}

function filtrarTransacoes(transacoes = [], filtros = {}) {
  if (!Array.isArray(transacoes)) return [];
  const { ano, mes, categoria, cartao } = filtros;
  return transacoes.filter((t) => {
    if (!t) return false;
    const { ano: tAno, mes: tMes } = extrairAnoMes(t.data);
    if (ano != null && tAno !== Number(ano)) return false;
    if (mes != null && tMes !== Number(mes)) return false;
    if (categoria != null && t.categoria !== categoria) return false;
    if (cartao != null && t.cartao !== cartao) return false;
    return true;
  });
}

function calcularTotais(transacoesFiltradas = []) {
  if (!Array.isArray(transacoesFiltradas)) {
    return { entradas: 0, saidas: 0, saldo: 0, pctPoupada: 0 };
  }
  let entradas = 0;
  let saidas = 0;
  for (const t of transacoesFiltradas) {
    if (!t) continue;
    const valor = Number(t.valor) || 0;
    if (t.tipo === 'entrada') entradas += valor;
    else if (t.tipo === 'saida') saidas += valor;
  }
  entradas = Number(entradas.toFixed(2));
  saidas = Number(saidas.toFixed(2));
  const saldo = Number((entradas - saidas).toFixed(2));
  const pctPoupada = entradas > 0 ? Number(((saldo / entradas) * 100).toFixed(2)) : 0;
  return { entradas, saidas, saldo, pctPoupada };
}

function calcularEvolucao12Meses(transacoes = [], anoRef, mesRef) {
  const agora = new Date();
  const aRef = anoRef != null ? Number(anoRef) : agora.getFullYear();
  const mRef = mesRef != null ? Number(mesRef) : agora.getMonth() + 1;
  const resultado = [];
  for (let passo = 11; passo >= 0; passo -= 1) {
    const idxMes = (mRef - 1) - passo;
    const ano = aRef + Math.floor(idxMes / 12);
    const mes = ((idxMes % 12) + 12) % 12 + 1;
    const mesNome = `${NOMES_MESES[mes - 1]}/${String(ano).slice(-2)}`;
    const { entradas, saidas, saldo } = calcularTotais(filtrarTransacoes(transacoes, { ano, mes }));
    resultado.push({ mesNome, entradas, saidas, saldo });
  }
  return resultado;
}

function calcularRankingCategorias(transacoesFiltradas = [], topN = 10) {
  if (!Array.isArray(transacoesFiltradas)) return [];
  const map = new Map();
  const lista = transacoesFiltradas.some((t) => t && t.tipo === 'saida')
    ? transacoesFiltradas.filter((t) => t && t.tipo === 'saida')
    : transacoesFiltradas;
  for (const t of lista) {
    if (!t) continue;
    const cat = t.categoria || 'Sem categoria';
    const val = Math.abs(Number(t.valor) || 0);
    map.set(cat, (map.get(cat) || 0) + val);
  }
  let totalGeral = 0;
  for (const v of map.values()) totalGeral += v;
  const ranking = [];
  for (const [categoria, total] of map.entries()) {
    ranking.push({
      categoria,
      total: Number(total.toFixed(2)),
      pctDoTotal: totalGeral > 0 ? Number(((total / totalGeral) * 100).toFixed(2)) : 0,
    });
  }
  ranking.sort((a, b) => b.total - a.total);
  return ranking.slice(0, topN);
}

function calcularComparativo(transacoes = [], anoRef, mesRef) {
  const agora = new Date();
  const aRef = anoRef != null ? Number(anoRef) : agora.getFullYear();
  const mRef = mesRef != null ? Number(mesRef) : agora.getMonth() + 1;
  const anoAnt = mRef === 1 ? aRef - 1 : aRef;
  const mesAnt = mRef === 1 ? 12 : mRef - 1;
  return {
    atual: calcularTotais(filtrarTransacoes(transacoes, { ano: aRef, mes: mRef })),
    anterior: calcularTotais(filtrarTransacoes(transacoes, { ano: anoAnt, mes: mesAnt })),
    mesmoMesAnoPassado: calcularTotais(filtrarTransacoes(transacoes, { ano: aRef - 1, mes: mRef })),
  };
}

function calcTopCards(data = {}) {
  const entradas = Number(data.entradas) || 0;
  const saidas = Number(data.saidas) || 0;
  const poupada = Number(data.poupada) || 0;
  return {
    entradas,
    saidas,
    saldo: entradas - saidas,
    percPoupada: entradas > 0 ? Math.round((poupada / entradas) * 100) : 0,
    faturaCartoes: Number(data.faturaCartoes) || 0,
    patrimonio: Number(data.patrimonio) || 0,
  };
}

function getSemaforoStatus(data = {}) {
  const entradas = Number(data.entradas) || 0;
  const saldo = Number(data.saldo) || 0;
  const pctPoupada = Number(data.pctPoupada) || 0;

  let statusSaldo = 'verde';
  if (saldo > 0) statusSaldo = 'verde';
  else if (saldo >= -0.05 * entradas) statusSaldo = 'amarelo';
  else statusSaldo = 'vermelho';

  let statusPoupada = 'verde';
  if (pctPoupada >= 20) statusPoupada = 'verde';
  else if (pctPoupada >= 5) statusPoupada = 'amarelo';
  else statusPoupada = 'vermelho';

  const statusCategorias = (Array.isArray(data.categorias) ? data.categorias : []).map((c) => {
    const nome = typeof c === 'string' ? c : (c.categoria || c.nome || 'Categoria');
    const gastoAtual = typeof c === 'object' ? Number(c.gastoAtual ?? c.total ?? c.valor ?? 0) : 0;
    const media = typeof c === 'object' ? Number(c.media ?? c.media3Meses ?? 0) : 0;
    let status = 'verde';
    if (media <= 0) status = gastoAtual > 0 ? 'amarelo' : 'verde';
    else if (gastoAtual <= 1.10 * media) status = 'verde';
    else if (gastoAtual <= 1.30 * media) status = 'amarelo';
    else status = 'vermelho';
    return { categoria: nome, status };
  });

  const limitesCartoes = data.limitesCartoes || {};
  const statusCartoes = (Array.isArray(data.cartoes) ? data.cartoes : []).map((c) => {
    const nome = typeof c === 'string' ? c : (c.cartao || c.nome || 'Cartão');
    const gastoAtual = typeof c === 'object' ? Number(c.gastoAtual ?? c.total ?? c.valor ?? 0) : 0;
    const limite = Number(limitesCartoes[nome] ?? c.limite ?? 0);
    let status = 'verde';
    if (limite > 0 && gastoAtual > limite) status = 'vermelho';
    return { cartao: nome, status };
  });

  return { saldo: statusSaldo, poupada: statusPoupada, categorias: statusCategorias, cartoes: statusCartoes };
}

function gerarInsights(data = {}) {
  const conclusoes = [];
  const riscos = [];
  const oportunidades = [];
  const recomendacoes = [];

  const entradas = Number(data.entradas) || 0;
  const saidas = Number(data.saidas) || 0;
  const saldo = entradas - saidas;
  const pctPoupada = entradas > 0 ? Math.round(((saldo) / entradas) * 100) : 0;

  if (entradas === 0 && saidas === 0) {
    conclusoes.push('Sem movimentação registrada no período.');
    return { conclusoes, riscos, oportunidades, recomendacoes };
  }

  conclusoes.push(`Saldo de R$ ${saldo.toFixed(2)} (entradas R$ ${entradas.toFixed(2)}, saídas R$ ${saidas.toFixed(2)}).`);
  conclusoes.push(`Percentual poupado de ${pctPoupada}%.`);

  if (saldo < 0) riscos.push('Saídas superam entradas; há saldo negativo no período.');
  if (pctPoupada < 5) riscos.push('Poupança abaixo de 5% das entradas; risco de falta de reserva.');
  if (pctPoupada >= 20) oportunidades.push('Boa capacidade de poupança; pode direcionar excedente a investimentos.');
  if (saidas > 0) oportunidades.push('Revisar categorias de maior gasto para reduzir custos.');

  recomendacoes.push('Mantenha entradas acima das saídas para evitar saldo negativo.');
  recomendacoes.push('Aponte pelo menos 20% das entradas para poupança ou reserva de emergência.');
  recomendacoes.push('Acompanhe o ranking de categorias mensalmente para controlar gastos.');

  return { conclusoes, riscos, oportunidades, recomendacoes };
}

function validateData(data = {}) {
  const meses = Array.isArray(data.meses) ? data.meses : [];
  const categorias = Array.isArray(data.categorias) ? data.categorias : [];
  if (meses.length < 2 || categorias.length === 0) {
    return 'Dados insuficientes: menos de 2 meses ou sem categorias.';
  }
  return null;
}

module.exports = {
  extrairAnoMes,
  getFiltrosPadrao,
  filtrarTransacoes,
  calcularTotais,
  calcularEvolucao12Meses,
  calcularRankingCategorias,
  calcularComparativo,
  calcTopCards,
  getSemaforoStatus,
  gerarInsights,
  validateData,
};
