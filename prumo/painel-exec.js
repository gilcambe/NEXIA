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
    cartao: 'todos'
  };
}

function verificarDadosInsuficientes(transacoes) {
  return !transacoes || transacoes.length < 5;
}

// Renderiza a estrutura da tela Painel
function renderPainel(container, transacoes, filtros) {
  const insuficientes = verificarDadosInsuficientes(transacoes);
  
  container.innerHTML = `
    <div class="painel-filtros" style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:20px;">
      <select id="filtro-ano"><option value="2025">2025</option></select>
      <select id="filtro-mes"><option value="1">Jan</option></select>
      <select id="filtro-cat"><option value="todas">Todas Categorias</option></select>
      <select id="filtro-conta"><option value="todos">Contas/Cartões</option></select>
    </div>
    
    ${insuficientes ? '<div class="aviso">Dados insuficientes para gerar análises completas.</div>' : ''}
    
    <div class="painel-cards" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap:10px;">
      <div class="card">Entradas: R$ 0,00</div>
      <div class="card">Saídas: R$ 0,00</div>
      <div class="card">Saldo: R$ 0,00</div>
    </div>

    ${!insuficientes ? `
      <h3>Evolução 12 Meses</h3>
      <div style="overflow-x:auto;"><table id="tab-evolucao">...</table></div>
      <h3>Top 10 Categorias</h3>
      <div id="ranking-cat"></div>
    ` : ''}
  `;
}

module.exports = {
  getFiltrosPadrao,
  verificarDadosInsuficientes,
  renderPainel
};
