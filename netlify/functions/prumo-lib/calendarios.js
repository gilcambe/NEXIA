'use strict';
// 2ª leva do compilado (10/12/2026). F58: calendário das datas de promoção do varejo (para planejar compra grande).
// F80: calendário de proventos dos próximos 12 meses, ESTIMADO pelos pagamentos dos últimos 12 meses de cada ativo.
// F35: explicação simples de cada tipo de investimento (o que é, risco, quando dá para sacar, imposto, garantia).
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** n-ésimo dia da semana (0=domingo) do mês. */
function nEsimo(a, m, diaSemana, n) { const p = new Date(Date.UTC(a, m - 1, 1)).getUTCDay(); return 1 + ((diaSemana - p + 7) % 7) + (n - 1) * 7; }
function datasDoAno(a) {
  const bf = nEsimo(a, 11, 4, 4) + 1; // Black Friday: sexta depois da 4ª quinta de novembro
  return [
    { data: iso(a, 1, 10), nome: 'Liquidações de janeiro', dica: 'Roupas, eletros e móveis de mostruário costumam baixar depois das festas.' },
    { data: iso(a, 3, 15), nome: 'Dia do Consumidor', dica: 'Muitas lojas online dão cupom na semana toda.' },
    { data: iso(a, 5, nEsimo(a, 5, 0, 2)), nome: 'Dia das Mães', dica: 'Compre o presente antes da última semana: o preço sobe perto da data.' },
    { data: iso(a, 6, 12), nome: 'Dia dos Namorados', dica: 'Restaurante e viagem ficam mais caros no fim de semana da data.' },
    { data: iso(a, 8, nEsimo(a, 8, 0, 2)), nome: 'Dia dos Pais', dica: 'Eletrônicos e ferramentas costumam entrar em oferta.' },
    { data: iso(a, 9, 9), nome: '9.9 (lojas online)', dica: 'Datas de marketplace: confira o histórico de preço antes.' },
    { data: iso(a, 10, 10), nome: '10.10 (lojas online)', dica: 'Bom para itens pequenos e importados.' },
    { data: iso(a, 10, 12), nome: 'Dia das Crianças', dica: 'Brinquedos baixam depois da data.' },
    { data: iso(a, 11, 11), nome: '11.11 (lojas online)', dica: 'Comece a lista de compras da Black Friday.' },
    { data: iso(a, 11, bf), nome: 'Black Friday', dica: 'Anote o preço 30 dias antes para saber se o desconto é real.' },
    { data: new Date(Date.UTC(a, 10, bf + 3)).toISOString().slice(0, 10), nome: 'Cyber Monday', dica: 'Segunda depois da Black Friday: eletrônicos online.' },
    { data: iso(a, 12, 26), nome: 'Trocas e saldões pós-Natal', dica: 'Bom para comprar presentes do ano que vem e itens de casa.' },
  ];
}
/** Próximas datas de promoção (12 meses a partir de hoje), com quantos dias faltam. */
function promocoes(hoje) {
  const a = Number(hoje.slice(0, 4)); const fim = iso(a + 1, Number(hoje.slice(5, 7)), Number(hoje.slice(8, 10)));
  return [...datasDoAno(a), ...datasDoAno(a + 1)].filter((x) => x.data >= hoje && x.data < fim)
    .map((x) => ({ ...x, dias: Math.round((Date.parse(x.data) - Date.parse(hoje)) / 86400000) })).sort((x, y) => x.data.localeCompare(y.data));
}

/** F80: estimativa por mês. itens = [{ ticker, quantidade, pagamentos: [{ data, valor }] (últimos 12 meses, por cota) }]. */
function calendarioProventos(itens, hoje) {
  const mesAtual = hoje.slice(0, 7); const a = Number(hoje.slice(0, 4));
  const meses = Array.from({ length: 12 }, (_, k) => { const t = a * 12 + Number(hoje.slice(5, 7)) - 1 + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; });
  const por = Object.fromEntries(meses.map((m) => [m, []]));
  for (const it of itens || []) {
    const q = Number(it.quantidade) || 0; if (!(q > 0)) continue;
    const jaEsteMes = (it.pagamentos || []).some((p) => String(p.data).slice(0, 7) === mesAtual);
    for (const p of it.pagamentos || []) {
      const mm = String(p.data).slice(5, 7);
      // mesmo mês do ano que vem; o mês atual só entra se ainda não houve pagamento nele
      const alvo = meses.find((m) => m.slice(5) === mm && !(m === mesAtual && (jaEsteMes || String(p.data).slice(0, 7) === mesAtual)));
      if (alvo) por[alvo].push({ ticker: it.ticker, valor: r2(Number(p.valor) * q), por_cota: Number(p.valor) });
    }
  }
  const lista = meses.map((m) => ({ mes: m, itens: por[m], total: r2(por[m].reduce((t, x) => t + x.valor, 0)) }));
  const total = r2(lista.reduce((t, x) => t + x.total, 0));
  return { meses: lista, total_12m: total, media_mes: r2(total / 12), aviso: 'Estimativa pelo que cada ativo pagou nos últimos 12 meses. Proventos não são garantidos e as datas mudam.' };
}

/** F35: explicação em linguagem simples, por tipo de investimento da carteira. */
const EXPLICA = {
  renda_fixa: { titulo: 'Renda fixa (CDB, LCI, LCA)', o_que_e: 'Você empresta dinheiro ao banco e ele devolve com juros combinados (ex.: 100% do CDI).', risco: 'Baixo. CDB, LCI e LCA têm garantia do FGC até R$ 250 mil por banco.', saque: 'Depende: liquidez diária ou só no vencimento. Veja no app do banco.', imposto: 'CDB paga IR de 22,5% a 15% sobre o lucro (menor quanto mais tempo). LCI e LCA são isentas para pessoa física.' },
  tesouro: { titulo: 'Tesouro Direto', o_que_e: 'Você empresta dinheiro ao governo federal. Selic acompanha os juros; IPCA+ protege da inflação; Prefixado tem taxa fixa.', risco: 'O mais baixo do país. Selic quase não oscila; IPCA+ e Prefixado podem render menos se vender antes do vencimento.', saque: 'Qualquer dia útil, pelo preço do dia.', imposto: 'IR de 22,5% a 15% sobre o lucro, mais taxa da B3 de 0,20% ao ano (Selic isento até R$ 10 mil).' },
  poupanca: { titulo: 'Poupança', o_que_e: 'Conta que rende todo mês no dia do aniversário do depósito.', risco: 'Baixo, com FGC até R$ 250 mil.', saque: 'Qualquer dia, mas sacar antes do aniversário perde o rendimento do mês.', imposto: 'Isenta de IR. Costuma render menos que CDB de 100% do CDI.' },
  acoes: { titulo: 'Ações', o_que_e: 'Pedaço de uma empresa. Ganha se a empresa crescer e com dividendos.', risco: 'Alto: o preço sobe e desce todo dia. Indicado para dinheiro que pode ficar 5 anos ou mais.', saque: 'Vende em qualquer dia útil (dinheiro cai em 2 dias), mas pode ser com prejuízo.', imposto: '15% sobre o lucro; vendas até R$ 20 mil no mês são isentas. Dividendos: desde 2026, acima de R$ 50 mil por mês da mesma empresa há retenção de 10%.' },
  fiis: { titulo: 'Fundos imobiliários (FIIs)', o_que_e: 'Cotas de um fundo que tem imóveis ou títulos de imóveis e paga aluguel todo mês.', risco: 'Médio: a cota oscila como ação; o aluguel pode cair com vacância.', saque: 'Vende na bolsa em dia útil.', imposto: 'Rendimento mensal isento para pessoa física; lucro na venda paga 20%.' },
  etf: { titulo: 'ETF (fundo de índice)', o_que_e: 'Uma cota que copia um índice: Ibovespa, S&P 500, ouro etc. É diversificar com uma compra só.', risco: 'Médio a alto, igual ao índice que copia. ETFs internacionais também variam com o dólar.', saque: 'Vende na bolsa em dia útil.', imposto: '15% sobre o lucro, sem a isenção de R$ 20 mil.' },
  fundos: { titulo: 'Fundos de investimento', o_que_e: 'Um gestor investe o dinheiro de muitas pessoas juntas.', risco: 'Depende do tipo (renda fixa, multimercado, ações). Leia a lâmina.', saque: 'Prazo de resgate varia (D+0 a D+30 ou mais).', imposto: 'IR no resgate e "come-cotas" em maio e novembro em muitos fundos. Taxa de administração reduz o ganho.' },
  previdencia: { titulo: 'Previdência privada (PGBL/VGBL)', o_que_e: 'Investimento de longo prazo para a aposentadoria.', risco: 'Depende do fundo escolhido.', saque: 'Pode resgatar, mas há carência e o imposto pode ser maior no curto prazo.', imposto: 'Tabela regressiva cai até 10% após 10 anos. PGBL deduz até 12% da renda no IR completo.' },
  cripto: { titulo: 'Criptomoedas', o_que_e: 'Moedas digitais como bitcoin, sem banco central.', risco: 'Muito alto: pode cair mais de 50%. Só com dinheiro que você aceita perder.', saque: 'Vende na corretora a qualquer hora.', imposto: 'Vendas acima de R$ 35 mil no mês pagam IR sobre o lucro (regras mudando).' },
  fgts: { titulo: 'FGTS', o_que_e: 'Depósito mensal do empregador de 8% do salário.', risco: 'Baixo, rende 3% ao ano + TR e parte do lucro do fundo.', saque: 'Só em situações previstas: demissão sem justa causa, casa própria, aniversário etc.', imposto: 'Isento.' },
  outro: { titulo: 'Outros investimentos', o_que_e: 'Debêntures, COE, CRI/CRA e outros.', risco: 'Varia muito. Debêntures e COE não têm FGC.', saque: 'Muitos só no vencimento.', imposto: 'Debêntures incentivadas, CRI e CRA são isentos para pessoa física.' },
};
function explicar(tipos) { const lista = (Array.isArray(tipos) && tipos.length ? tipos : Object.keys(EXPLICA)).filter((t) => EXPLICA[t]); return { itens: lista.map((t) => ({ tipo: t, ...EXPLICA[t] })), aviso: 'Explicação geral e educativa; regras de imposto podem mudar. Não é recomendação de investimento.' }; }

const ACOES = ['promocoes_calendario', 'proventos_calendario', 'investimento_explicar'];
async function agirCalendarios(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10);
  if (acao === 'promocoes_calendario') return [200, { datas: promocoes(hoje), aviso: 'Datas aproximadas do varejo; nem toda loja participa.' }];
  if (acao === 'investimento_explicar') return [200, explicar(body.tipos)];
  const cot = require('./cotacoes');
  const f = (c.deps && c.deps.fetch) || ((...a) => fetch(...a));
  const carteira = c.listarCarteira ? await c.listarCarteira() : await c.listar(c.base.collection('carteira'));
  const porTk = new Map();
  for (const i of carteira) { const tk = String(i.ticker || '').toUpperCase(); if (/^[A-Z]{4}\d{1,2}$/.test(tk) && Number(i.quantidade) > 0) porTk.set(tk, (porTk.get(tk) || 0) + Number(i.quantidade)); }
  const itens = await Promise.all([...porTk].slice(0, 40).map(async ([ticker, quantidade]) => { try { const p = await cot.proventos12m(ticker, f); return { ticker, quantidade, pagamentos: (p && p.lista) || [] }; } catch { return { ticker, quantidade, pagamentos: [] }; } }));
  return [200, { ...calendarioProventos(itens, hoje), ativos: itens.length, sem_ticker: carteira.length - [...porTk.keys()].length > 0 }];
}

module.exports = { agirCalendarios, promocoes, calendarioProventos, explicar, datasDoAno, EXPLICA };
