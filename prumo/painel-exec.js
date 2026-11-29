'use strict';

// Módulo de cálculos e execução do Painel Financeiro (Parte 1).
// Exporta funções CommonJS puras, sem dependências externas.

const NOMES_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function getFiltrosPadrao(agora = new Date()) {
  const ano = agora.getFullYear();
  const mes = agora.getMonth() + 1;
  return {
    ano,
    mes,
    categoria: 'todas',
    cartao: 'todos',
  };
}

function filtrarTransacoes(transacoes = [], filtros = {}) {
  if (!Array.isArray(transacoes)) return [];

  const anoFiltro = filtros.ano != null ? Number(filtros.ano) : null;
  const mesFiltro = filtros.mes != null ? Number(filtros.mes) : null;
  const categoriaFiltro = filtros.categoria || 'todas';
  const cartaoFiltro = filtros.cartao || 'todos';

  return transacoes.filter((t) => {
    if (!t || typeof t !== 'object') return false;

    const anoT = t.ano != null ? Number(t.ano) : null;
    const mesT = t.mes != null ? Number(t.mes) : null;

    if (anoFiltro != null && anoT !== anoFiltro) return false;
    if (mesFiltro != null && mesT !== mesFiltro) return false;

    if (categoriaFiltro && categoriaFiltro !== 'todas') {
      if (t.categoria !== categoriaFiltro) return false;
    }

    if (cartaoFiltro && cartaoFiltro !== 'todos') {
      if (t.cartao !== cartaoFiltro && t.conta !== cartaoFiltro) return false;
    }

    return true;
  });
}
