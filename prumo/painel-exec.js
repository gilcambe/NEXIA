// prumo/painel-exec.js - Núcleo de cálculos do Painel Financeiro (funções puras)

const NOMES_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function extrairAnoMes(dataStr) {
  if (!dataStr) return { ano: 0, mes: 0 };
  const d = new Date(dataStr);
  return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
}

function filtrarTransacoes(txs, filtros) {
  return txs.filter((t) => {
    const { ano, mes } = extrairAnoMes(t.data);
    let ok = true;
    if (filtros.ano && Number(ano) !== Number(filtros.ano)) ok = false;
    if (filtros.mes && Number(mes) !== Number(filtros.mes)) ok = false;
    if (filtros.categoria && t.categoria !== filtros.categoria) ok = false;
    if (filtros.cartao && t.cartao !== filtros.cartao) ok = false;
    return ok;
  });
}

function calcularTotais(txs) {
  let entradas = 0;
  let saidas = 0;
  txs.forEach((t) => {
    if (t.tipo === 'entrada') entradas += Number(t.valor) || 0;
    else saidas += Number(t.valor) || 0;
  });
  const saldo = entradas - saidas;
  const pctPoupada = entradas > 0 ? (saldo / entradas) * 100 : 0;
  return { entradas, saidas, saldo, pctPoupada };
}

function verificarDadosInsuficientes(txs) {
  return !txs || txs.length < 5;
}

function calcularEvolucao12Meses(txs, ano, mes) {
  const res = [];
  const hoje = new Date(ano, mes - 1);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i);
    const m = d.getMonth();
    const a = d.getFullYear();
    const filtradas = txs.filter((t) => {
      const { ano: ta, mes: tm } = extrairAnoMes(t.data);
      return ta === a && tm === (m + 1);
    });
    const totais = calcularTotais(filtradas);
    res.push({ mesNome: NOMES_MESES[m], entradas: totais.entradas, saidas: totais.saidas, saldo: totais.saldo });
  }
  return res;
}

function calcularRankingCategorias(txs, limit) {
  const mapa = {};
  const totalGeral = txs.reduce((acc, t) => (t.tipo === 'saida' ? acc + (Number(t.valor) || 0) : acc), 0);
  txs.filter((t) => t.tipo === 'saida').forEach((t) => {
    mapa[t.categoria] = (mapa[t.categoria] || 0) + (Number(t.valor) || 0);
  });
  return Object.entries(mapa)
    .map(([categoria, total]) => ({ categoria, total, pctDoTotal: totalGeral > 0 ? (total / totalGeral) * 100 : 0 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

function calcularComparativo(txs, ano, mes) {
  const getPeriodo = (a, m) => {
    const ft = txs.filter((t) => { const { ano: ta, mes: tm } = extrairAnoMes(t.data); return ta === a && tm === m; });
    return calcularTotais(ft);
  };
  return {
    atual: getPeriodo(ano, mes),
    anterior: getPeriodo(mes === 1 ? ano - 1 : ano, mes === 1 ? 12 : mes - 1),
    mesmoMesAnoPassado: getPeriodo(ano - 1, mes)
  };
}

function calcularSemafors(totais, cats, cartoes) {
  return {
    saldo: totais.saldo >= 0 ? 'verde' : 'vermelho',
    pctPoupada: totais.pctPoupada >= 20 ? 'verde' : totais.pctPoupada >= 10 ? 'amarelo' : 'vermelho'
  };
}

function gerarInsights(totais, evolucao, ranking, comp, semafors) {
  return {
    conclusoes: ['Saldo ' + (totais.saldo >= 0 ? 'positivo' : 'negativo')],
    riscos: totais.saidas > totais.entradas ? ['Gastos superam receitas'] : [],
    oportunidades: ['Reduzir gastos em ' + (ranking[0]?.categoria || 'categorias')],
    recomendacoes: ['Manter controle rigoroso']
  };
}

function getFiltrosPadrao() {
  const d = new Date();
  return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
}

if (typeof module !== 'undefined') module.exports = {
  filtrarTransacoes, calcularTotais, verificarDadosInsuficientes, calcularEvolucao12Meses,
  calcularRankingCategorias, calcularComparativo, calcularSemafors, gerarInsights, getFiltrosPadrao
};
else window.MB = Object.assign(window.MB || {}, {
  painelExec: {
    filtrarTransacoes, calcularTotais, verificarDadosInsuficientes, calcularEvolucao12Meses,
    calcularRankingCategorias, calcularComparativo, calcularSemafors, gerarInsights, getFiltrosPadrao
  }
});
