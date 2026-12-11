'use strict';
/**
 * Kernex Finance, fase 5: assistente. Entende pedidos por regras fixas (sem IA inventando números):
 * - PERGUNTAS são respondidas só com os números do motor, sempre dizendo a fonte, o mês e o que falta;
 * - COMANDOS ("registre uma despesa...", "crie um limite...") só viram uma PROPOSTA. Nada é gravado
 *   até a pessoa confirmar (ação assistente_confirmar). Nunca paga, transfere, resgata nem investe.
 */
const crypto = require('crypto');
const { totais, chave } = require('./motor');
const cartoes = require('./cartoes');
const fin = require('./financas');
const { CATEGORIAS_KF } = require('./documentos');

const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const fmt = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NOME = { moradia: 'Moradia', alimentacao: 'Alimentação', transporte: 'Transporte', saude: 'Saúde', educacao: 'Educação', familia: 'Família', lazer: 'Lazer', compras: 'Compras', assinaturas: 'Assinaturas', financeiro: 'Financeiro', impostos: 'Impostos', investimentos: 'Investimentos', outros: 'Outros' };
const SINONIMOS = { mercado: 'alimentacao', supermercado: 'alimentacao', comida: 'alimentacao', restaurante: 'alimentacao', delivery: 'alimentacao', lanche: 'alimentacao', aluguel: 'moradia', condominio: 'moradia', casa: 'moradia', uber: 'transporte', gasolina: 'transporte', combustivel: 'transporte', onibus: 'transporte',
  farmacia: 'saude', remedio: 'saude', medico: 'saude', escola: 'educacao', curso: 'educacao', cinema: 'lazer', viagem: 'lazer', streaming: 'assinaturas', roupa: 'compras', roupas: 'compras' };

function categoriaDe(t) {
  const x = sem(t).replace(/[^a-z\s]/g, ' ');
  for (const c of CATEGORIAS_KF) if (new RegExp(`\\b${c}\\b`).test(x)) return c;
  for (const [k, c] of Object.entries(SINONIMOS)) if (new RegExp(`\\b${k}\\b`).test(x)) return c;
  return null;
}
function valorDe(t) {
  const m = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?|\d+\.\d{1,2})/.exec(String(t).toLowerCase());
  if (!m) return NaN;
  let s = m[1];
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/\.\d{3}/.test(s)) s = s.replace(/\./g, '');
  return Number(s);
}

/** Extrai quantidade e nome dos itens de uma frase de lista de compras. */
function extrairItensLista(texto) {
  // Ex: "arroz, feijão e 2 leites" ou "pasta de dente"
  const t = String(texto || '').replace(/\blista\b.*$/, '').trim();
  // Tenta quebrar por vírgulas ou ' e '
  const partes = t.split(/,|\se\s/).map(s => s.trim()).filter(Boolean);
  const itens = [];
  for (const p of partes) {
    if (!p) continue;
    const mQtd = /^(\d+)\s+(.+)$/.exec(p);
    let qtd = 1;
    let nome = p;
    if (mQtd) {
      qtd = Number(mQtd[1]) || 1;
      nome = mQtd[2].trim();
    }
    // Remove artigos iniciais comuns
    nome = nome.replace(/^(o|a|os|as|um|uma|uns|umas)\s+/i, '');
    if (nome) {
      itens.push({ nome: nome.charAt(0).toUpperCase() + nome.slice(1), qtd, comprado: false });
    }
  }
  return itens.length ? itens : [{ nome: t.charAt(0).toUpperCase() + t.slice(1), qtd: 1, comprado: false }];
}

/** Interpreta frases por regras para suportar novas propostas (despesa, receita, lista, conta prevista). */
function interpretarFrasePorRegras(frase) {
  const t = sem(frase);
  
  // 1. Receita: "recebi 3500 de salario", "ganhei 200"
  if (/\b(recebi|ganhei|entrou)\b/.test(t)) {
    const valor = valorDe(frase);
    if (!(valor > 0)) return { erro: 'Qual o valor recebido? Exemplo: "recebi R$ 3.500 de salário".' };
    const resto = frase.replace(/r\$\s*[\d.,]+|\d[\d.,]*/g, ' ').replace(/\b(de|em|com|no|na|para|uma|um|reais|real|recebi|ganhei|entrou)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    return { tipo: 'registrar_receita', valor, descricao: resto || 'Receita' };
  }

  // 2. Lista adicionar: "coloca arroz, feijao e 2 leites na lista do mercado", "adiciona pasta de dente"
  if (/\b(coloca|colocar|adiciona|adicionar|põe|poe|botar|bota)\b/.test(t)) {
    // Tenta extrair nome da lista se houver "na lista X" ou "do X"
    const mLista = /\b(na lista|do|da)\s+([a-z0-9\s]+)(?:\s+|$)/.exec(t);
    let nomeLista = 'Mercado';
    if (mLista && mLista[2]) {
      const cand = mLista[2].trim();
      if (!['mercado', 'compras'].includes(cand) || cand.length > 2) {
        nomeLista = cand.charAt(0).toUpperCase() + cand.slice(1);
      }
    }
    // O que vem antes de "na lista" ou o texto todo se não tiver
    let textoItens = frase.replace(/\b(na lista|do|da)\s+[a-z0-9\s]+/gi, '').replace(/\b(coloca|colocar|adiciona|adicionar|põe|poe|botar|bota)\b/gi, '').trim();
    const itens = extrairItensLista(textoItens);
    return { tipo: 'lista_adicionar', nome_lista: nomeLista, itens };
  }

  // 3. Lista remover: "tira o arroz da lista", "remove feijao"
  if (/\b(tira|tirar|remove|remover|apaga|apagar)\b/.test(t)) {
    const mLista = /\b(da lista|do|da)\s+([a-z0-9\s]+)(?:\s+|$)/.exec(t);
    let nomeLista = 'Mercado';
    if (mLista && mLista[2]) {
      nomeLista = mLista[2].trim().charAt(0).toUpperCase() + mLista[2].trim().slice(1);
    }
    let textoItem = frase.replace(/\b(da lista|do|da)\s+[a-z0-9\s]+/gi, '').replace(/\b(tira|tirar|remove|remover|apaga|apagar)\b/gi, '').trim();
    textoItem = textoItem.replace(/^(o|a|os|as)\s+/i, '');
    return { tipo: 'lista_remover', nome_lista: nomeLista, item: textoItem };
  }

  // 4. Conta prevista: "conta de luz de 180 vence dia 10", "luz 150 dia 15"
  if (/\b(vence|vencimento|conta|boleto)\b/.test(t) || /\bdia\s+\d{1,2}\b/.test(t)) {
    const valor = valorDe(frase);
    const mDia = /\bdia\s*(\d{1,2})\b/.exec(t);
    const dia = mDia ? Number(mDia[1]) : new Date().getDate();
    let descricao = frase.replace(/r\$\s*[\d.,]+|\d[\d.,]*/g, ' ').replace(/\b(vence|vencimento|conta|boleto|dia|de|do|da)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    return { tipo: 'conta_prevista', valor: valor > 0 ? valor : 0, dia, descricao: descricao || 'Conta' };
  }

  return null;
}

/** Texto -> proposta de comando, ou null. */
function parseComando(texto) {
  const t = sem(texto);
  
  // Tenta interpretar pelas novas regras estendidas (despesa, receita, lista, conta prevista)
  const regraEstendida = interpretarFrasePorRegras(texto);
  if (regraEstendida) {
    if (regraEstendida.erro) return regraEstendida;
    if (regraEstendida.tipo === 'registrar_receita') {
      return regraEstendida;
    }
    if (regraEstendida.tipo === 'lista_adicionar' || regraEstendida.tipo === 'lista_remover' || regraEstendida.tipo === 'conta_prevista') {
      return regraEstendida;
    }
  }

  let m = /\b(registre|registrar|anote|anotar|lance|lancar|adicione|adicionar)\b.*\b(despesa|gasto)\b(.*)$/.exec(t);
  if (m) {
    const valor = valorDe(m[3]);
    if (!(valor > 0)) return { erro: 'Qual o valor da despesa? Exemplo: "registre uma despesa de R$ 50 em alimentação".' };
    const categoria = categoriaDe(m[3]) || 'outros';
    const resto = m[3].replace(/r\$\s*[\d.,]+|\d[\d.,]*/g, ' ').replace(/\b(de|em|com|no|na|para|uma|um|reais|real)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return { tipo: 'registrar_despesa', valor, categoria, descricao: resto && !CATEGORIAS_KF.includes(resto) ? resto : NOME[categoria] };
  }
  m = /\b(crie|criar|defina|definir|coloque|colocar|estabeleca)\b.*\blimite\b(.*)$/.exec(t);
  if (m) {
    const valor = valorDe(m[2]); const categoria = categoriaDe(m[2]);
    if (!(valor > 0) || !categoria) return { erro: 'Diga o valor e a categoria. Exemplo: "crie um limite de R$ 300 para lazer".' };
    return { tipo: 'criar_limite', valor, categoria };
  }
  if (/\b(pague|pagar|transfira|transferir|resgate|resgatar|invista|investir|compre|comprar)\b/.test(t) && /\b(r\$|\d)/.test(t) && !/(posso|da pra|consigo|devo) comprar|cabe no/.test(t)) return { erro: 'Eu não faço pagamentos, transferências, resgates nem investimentos. Posso registrar uma despesa, criar um limite ou simular se a compra cabe.' };
  return null;
}

const descreve = (p) => {
  if (p.tipo === 'registrar_despesa') return `Registrar uma despesa de ${fmt(p.valor)} em ${NOME[p.categoria]} (${p.descricao}), com a data de hoje.`;
  if (p.tipo === 'registrar_receita') return `Registrar uma receita de ${fmt(p.valor)} (${p.descricao}), com a data de hoje.`;
  if (p.tipo === 'lista_adicionar') return `Adicionar ${p.itens.map(i => `${i.qtd > 1 ? i.qtd + ' ' : ''}${i.nome}`).join(', ')} na lista ${p.nome_lista}.`;
  if (p.tipo === 'lista_remover') return `Remover "${p.item}" da lista ${p.nome_lista}.`;
  if (p.tipo === 'conta_prevista') return `Adicionar conta prevista "${p.descricao}" no valor de ${fmt(p.valor)} para o dia ${p.dia}.`;
  return `Criar o limite mensal de ${fmt(p.valor)} para ${NOME[p.categoria]}.`;
};

/** Pergunta -> resposta só com números reais, com fonte. null se não entendi. */
function responder(texto, d) {
  const t = sem(texto); const fonteMes = `lançamentos confirmados de ${d.mes}`;
  const r = (resposta, fonte, falta = []) => ({ resposta, fonte, atualizado_em: d.agoraIso, falta });
  let m;
  // Redesign fase 7: "posso comprar X?" e "quanto posso gastar?" usam os MESMOS números do Início (painel_resumo),
  // sempre citando os números usados. Não é recomendação: é a conta com os dados da pessoa.
  if (d.painel && d.painel.kpis && d.painel.kpis.posso_mes != null) {
    const k = d.painel.kpis; const dr = d.painel.dias_restantes || 1; const pm = String(d.painel.mes || ""); const fimMes = pm ? new Date(Date.UTC(Number(pm.slice(0, 4)), Number(pm.slice(5, 7)), 0)).toISOString().slice(8, 10) + "/" + pm.slice(5, 7) : "o fim do mês";
    const usados = `Tenho ${fmt(k.tenho)} + falta receber ${fmt(k.falta_receber)} − a pagar ${fmt(k.a_pagar)} = ${fmt(k.posso_mes)} no mês (${dr} dia(s)).` + (k.estado === 'estimado' ? ' Estimado: faltam despesas fixas.' : '');
    const mv = /(posso|da pra|consigo|devo) comprar|cabe no (meu )?bolso/.test(t) ? /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(mil)?/.exec(t.replace(/r\$\s*/g, '')) : null;
    if (mv) {
      const valor = Number(mv[1].replace(/\./g, '').replace(',', '.')) * (mv[2] ? 1000 : 1);
      const depois = Math.round((k.posso_mes - valor) * 100) / 100;
      const txt = depois >= 0
        ? `Cabe: depois da compra de ${fmt(valor)} ainda sobram ${fmt(depois)} no mês (cerca de ${fmt(depois / dr)} por dia).`
        : `Agora não cabe: faltariam ${fmt(-depois)} para fechar o mês. Vale esperar o próximo salário entrar.`;
      return r(txt + ' Números usados: ' + usados, 'mesmo cálculo do Início');
    }
    if (/posso gastar|dinheiro livre|quanto (eu )?posso|ate (eu )?receber|sobra (pra|para) gastar/.test(t)) {
      return r(`Hoje dá para gastar até ${fmt(k.posso_hoje)}. No mês, até ${fimMes}, ${fmt(k.posso_mes)}. Números usados: ${usados}`, 'mesmo cálculo do Início');
    }
  }
  // Fase 11 (#4013, manual seção 7): "quanto posso gastar até receber?" usa o MESMO cálculo do Início (servidor), nunca a IA.
  if (d.tres && /posso gastar|dinheiro livre|quanto (eu )?posso|ate (eu )?receber|sobra (pra|para) gastar/.test(t)) {
    const x = d.tres; const ate = x.ate ? `${x.ate.slice(8, 10)}/${x.ate.slice(5, 7)}` : 'o fim do mês';
    if (x.tenho === null) return r('Ainda não sei: cadastre suas contas com o saldo de hoje na aba Contas.', 'contas', ['contas']);
    return r(`Até ${ate} você pode gastar ${fmt(x.posso_gastar)}. Você tem ${fmt(x.tenho)} em conta e eu já descontei ${fmt(x.comprometido)} de contas e parcelas previstas${x.reserva > 0 ? ` e ${fmt(x.reserva)} da sua reserva mínima` : ''}.`,
      'saldo das contas − contas previstas do mês − reserva (mesmo cálculo do Início)');
  }
  if (/\bsaldo\b|\bdinheiro disponivel\b|^quanto (eu )?tenho( disponivel)?( hoje)?( em conta)?\??$/.test(t) && !/milha|ponto|investi|patrimonio/.test(t))
    return d.saldo === null ? r('Ainda não sei: você não cadastrou nenhuma conta.', 'contas', ['contas']) : r(`Você tem ${fmt(d.saldo)} disponíveis em conta (só reais; limite de cartão não conta).`, 'saldos das contas que você cadastrou');
  // "Quanto gastei este mês?" / "quanto gastei?" / "total de gastos": soma de todas as despesas do mês.
  if (/^quanto (eu )?gastei( (este|neste|nesse|no|esse) mes| ao todo| no total| ate agora)?\??$|total (de|dos) (gastos|despesas)|quanto (eu )?gastei (este|neste|nesse|no) mes/.test(t))
    return r(`Você gastou ${fmt(d.despesas || 0)} em ${d.mes} (despesas confirmadas; pagamento de fatura e transferência entre suas contas não contam).`, fonteMes, d.qtd ? [] : ['lançamentos (envie uma fatura ou extrato)']);
  if ((m = /quanto (eu )?gastei (com|em|no|na|de)\s+(.+?)(?:\s+(este|neste|nesse|no)\s+mes)?\??$/.exec(t))) {
    const c = categoriaDe(m[3]);
    if (!c) return r(`Não reconheci a categoria "${m[3]}". As categorias são: ${Object.values(NOME).join(', ')}.`, 'categorias do Kernex Finance');
    return r(`Em ${NOME[c]} você gastou ${fmt(d.por_categoria[c] || 0)} em ${d.mes}.`, fonteMes, d.qtd ? [] : ['lançamentos (envie uma fatura ou extrato)']);
  }
  if (/maior (despesa|gasto)/.test(t)) {
    if (!d.maior) return r('Ainda não há despesas confirmadas neste mês.', fonteMes, ['lançamentos']);
    return r(`Sua maior despesa em ${d.mes} foi "${d.maior.descricao}": ${fmt(d.maior.valor)} em ${d.maior.data.split('-').reverse().join('/')}.`, fonteMes);
  }
  if (/quanto (eu )?(devo|tenho (de|em)? ?(fatura|divida)).*cart|fatura/.test(t) || /quanto devo nos cart/.test(t))
    return r(`Seus cartões têm ${fmt(d.comprometido)} comprometidos (estimativa: soma as parcelas do mês em diante, sem saber o que já foi pago).`, 'compras e parcelas lançadas nos cartões', d.temCartao ? [] : ['cartões']);
  if (/patrimonio/.test(t)) return d.dividasConhecidas
    ? r(`Seu patrimônio líquido é ${fmt(d.patrimonio)} (contas em reais + investimentos${d.dividaTotal ? ' − dívidas de ' + fmt(d.dividaTotal) : ', sem dívidas'}).`, 'contas, carteira e dívidas')
    : r(`Seu patrimônio líquido é ${fmt(d.patrimonio)} (contas em reais + investimentos). Dívidas ainda não estão cadastradas, então não foram descontadas.`, 'contas e carteira', ['dividas']);
  if (/quanto (eu )?devo\b|minhas dividas|divida/.test(t) && !/cart/.test(t)) return d.dividasConhecidas ? r(d.dividaTotal ? `Você deve ${fmt(d.dividaTotal)} em dívidas cadastradas (fora a fatura dos cartões).` : 'Você informou que não tem dívidas.', 'dívidas que você cadastrou') : r('Ainda não sei: você não cadastrou dívidas nem informou que não tem.', 'dívidas', ['dividas']);
  if (/milhas|pontos/.test(t)) return r(`Suas milhas e pontos valem cerca de ${fmt(d.milhas)} pelo valor do milheiro que você informou.`, 'saldos de pontos que você cadastrou');
  if (/quanto (eu )?(recebi|ganhei)/.test(t)) return r(`Você recebeu ${fmt(d.receitas)} em ${d.mes}.`, fonteMes);
  return null;
}

/** #3533: perguntas da carteira com cotação ao vivo ("quanto rendeu meu MXRF11?", "quanto recebo de dividendos?"). */
const PERG_INVEST = /\b[a-z]{4}\d{1,2}\b|rend(eu|imento)|dividend|provento|carteira|investiment|cota[cç]|alerta|caiu|subiu/;
function responderInvest(texto, itens, r) {
  const t = sem(texto);
  const resp = (resposta) => ({ resposta, fonte: `cotações ao vivo (${[...new Set(r.itens.map((x) => x.vivo && x.vivo.fonte).filter(Boolean))].join(', ') || 'valores du print'})`, atualizado_em: r.atualizado_em, falta: [] });
  const porId = Object.fromEntries(itens.map((i) => [i.id, i]));
  const tk = (/\b([a-z]{4}\d{1,2})\b/.exec(t) || [])[1];
  if (tk) {
    const x = r.itens.find((y) => y.ticker === tk.toUpperCase());
    if (!x) return resp(`Não achei ${tk.toUpperCase()} na sua carteira.`);
    const i = porId[x.id] || {}; const v = x.vivo;
    if (!v) return resp(`${x.ticker}: ${fmt(x.valor_print)} pelo último print (sem cotação ao vivo agora).`);
    return resp(`${x.ticker}: ${i.quantidade} cotas × ${fmt(v.preco)} = ${fmt(v.valor)}${v.variacao_dia_pct != null ? ` (${String(v.variacao_dia_pct).replace('.', ',')}% hoje)` : ''}.${v.ganho != null ? ` ${v.ganho >= 0 ? 'Ganho' : 'Perda'} de ${fmt(Math.abs(v.ganho))} sobre o que você pagou (preço médio ${fmt(i.preco_medio)}).` : ''}${x.renda_mensal ? ` Proventos: cerca de ${fmt(x.renda_mensal)} por mês.` : ''}`);
  }
  if (/dividend|provento|renda passiva|recebo/.test(t)) return resp(r.assessor.renda_mensal_estimada ? `Pelos proventos dos últimos 12 meses, sua carteira paga cerca de ${fmt(r.assessor.renda_mensal_estimada)} por mês (${fmt(r.assessor.renda_anual_estimada)} por ano).` : 'Ainda não achei proventos para os seus ativos.');
  if (/alerta|caiu|subiu/.test(t)) return resp(r.assessor.alertas.length ? r.assessor.alertas.map((a) => a.texto).join(' ') : 'Nenhum alerta agora.');
  return resp(`Seus investimentos valem ${fmt(r.total)} agora (${r.variacao >= 0 ? '+' : '−'}${fmt(Math.abs(r.variacao))} desde o último print).`);
}

const AJUDA = 'Posso responder: "Quanto rendeu meu MXRF11?", "Quanto recebo de dividendos?", "Algum alerta na carteira?", "Quanto gastei este mês?", "Quanto tenho disponível?", "Quanto posso gastar até receber?", "Quanto gastei com alimentação?", "Qual foi minha maior despesa?", "Quanto devo nos cartões?", "Qual o meu patrimônio?" e "Quanto tenho em milhas?". Também registro uma despesa, receita, itens em lista, conta prevista ou crio um limite, sempre pedindo sua confirmação.';

async function agirAssistente(acao, body, c) {
  if (!['assistente_perguntar', 'assistente_confirmar'].includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  if (acao === 'assistente_perguntar') {
    const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, 300) : '';
    if (!texto) return [400, { error: 'Escreva o que você quer saber ou fazer.' }];
    const cmd = parseComando(texto);
    if (cmd && cmd.erro) return [200, { tipo: 'recusa', resposta: cmd.erro }];
    if (cmd) return [200, { tipo: 'proposta', proposta: cmd, resposta: descreve(cmd), precisa_confirmar: true }];
    // Dono 11/12/2026: dicas de dólar/euro (proteção no exterior e viagem) — educativas, sem recomendação personalizada.
    if (/\b(dolar|dolares|euro|euros|cambio|exterior|moeda estrangeira|usd|eur)\b/.test(sem(texto))) return [200, { tipo: 'resposta', ...(await require('./cambio').responderAssistente(texto, c)) }];
    const mes = agoraIso.slice(0, 7);
    const prv = require('./previsto');
    const [[lancsTodos, contas, carteira, pontos, cts, gastos, dividas, pagamentos], cfgDiv, cfgCaixa] = await Promise.all([
      Promise.all(['lancamentos', 'contas', 'carteira', 'pontos', 'cartoes', 'gastos', 'dividas', 'pagamentos'].map((n) => listar(base.collection(n)))),
      base.collection('config').doc('dividas').get(), base.collection('config').doc('caixa').get()]);
    const hoje = prv.hojeDe(agoraIso);
    // Futuro só conta quando acontece (dono 17/11); PJ fica fora dos totais pessoais, como no Início.
    const lancs = prv.realizados(lancsTodos.filter((x) => x.perfil !== 'pj'), 'data', hoje);
    const aPagar = prv.resumoPrevisto({ lancs: lancsTodos, pagamentos, dividas }, mes, hoje).a_pagar;
    const reserva = (cfgCaixa && cfgCaixa.exists && cfgCaixa.data().reserva_minima) || 0;
    const dividaTotal = dividas.reduce((s, x) => s + Math.round(x.saldo * 100), 0) / 100;
    const doMes = lancs.filter((x) => String(x.data).startsWith(mes));
    const tot = totais(doMes);
    const sd = fin.saldoDisponivel(contas);
    const desp = doMes.filter((x) => x.tipo === 'despesa').sort((a, b) => b.valor - a.valor);
    const comprometido = cts.reduce((s, k) => s + Math.round(cartoes.limiteDoCartao(k, gastos, mes).comprometido * 100), 0) / 100;
    const inv = carteira.reduce((s, x) => s + Math.round((x.valor || 0) * 100), 0) / 100;
    const brl = contas.filter((k) => (k.moeda || 'BRL') === 'BRL').reduce((s, k) => s + Math.round((k.saldo || 0) * 100), 0) / 100;
    if (PERG_INVEST.test(sem(texto)) && !/patrimonio|gastei|saldo/.test(sem(texto)) && carteira.length) {
      const cot = require('./cotacoes');
      const rr = await cot.carteiraAoVivo(carteira, { fetch: (c.deps && c.deps.fetch) || ((...a) => fetch(...a)), agora: new Date(agoraIso), env: typeof process !== 'undefined' ? process.env : {} });
      return [200, { tipo: 'resposta', ...responderInvest(texto, carteira, rr) }];
    }
    const tres = fin.tresNumeros({ saldo: sd.saldo, a_pagar: aPagar, reserva, hoje });
    const painel = /posso|consigo|da pra|dá pra|devo comprar|cabe no|dinheiro livre|ate (eu )?receber|sobra/.test(sem(texto)) ? await require('./painel').montarPainel(c).catch(() => null) : null;
    const out = responder(texto, { mes, agoraIso, tres, painel, saldo: sd.saldo, por_categoria: tot.por_categoria, qtd: doMes.length, maior: desp[0], comprometido, temCartao: cts.length > 0, patrimonio: Math.round((brl + inv - dividaTotal * 1) * 100) / 100, dividaTotal, dividasConhecidas: dividas.length > 0 || !!(cfgDiv && cfgDiv.exists && cfgDiv.data().sem_dividas),
      milhas: Math.round(pontos.reduce((s, p) => s + ((p.saldo || 0) / 1000) * (p.valor_milheiro || 0), 0) * 100) / 100, receitas: tot.receitas, despesas: tot.despesas });
    return [200, out ? { tipo: 'resposta', ...out } : { tipo: 'nao_entendi', resposta: 'Não entendi esse pedido e prefiro não chutar um número. ' + AJUDA }];
  }
  
  // assistente_confirmar: só grava o que a pessoa confirmou na tela
  const p = body.proposta;
  if (!p || typeof p !== 'object') return [400, { error: 'Nada para confirmar.' }];
  
  const TIPOS_VALIDOS = ['registrar_despesa', 'registrar_receita', 'criar_limite', 'lista_adicionar', 'lista_remover', 'conta_prevista'];
  if (!TIPOS_VALIDOS.includes(p.tipo)) return [400, { error: 'Tipo de proposta desconhecido ou não suportado.' }];

  if (p.tipo === 'registrar_despesa' || p.tipo === 'registrar_receita') {
    if (!CATEGORIAS_KF.includes(p.categoria) && p.tipo === 'registrar_despesa') return [400, { error: 'Proposta inválida.' }];
    if (!(Number(p.valor) > 0) || Number(p.valor) > 1e7) return [400, { error: 'Proposta inválida.' }];
    const valor = Math.round(Number(p.valor) * 100) / 100;
    const tipoLanc = p.tipo === 'registrar_receita' ? 'receita' : 'despesa';
    const catLanc = p.tipo === 'registrar_receita' ? 'outros' : p.categoria;
    const l = { data: agoraIso.slice(0, 10), valor, descricao: String(p.descricao || (p.tipo === 'registrar_receita' ? 'Receita' : NOME[p.categoria])).slice(0, 120), estabelecimento: String(p.descricao || '').slice(0, 120), tipo: tipoLanc, categoria: catLanc, moeda: 'BRL', documento: 'comando', origem: 'assistente', criado_em: agoraIso };
    const id = crypto.createHash('sha1').update(chave(l) + agoraIso).digest('hex').slice(0, 20);
    await base.collection('lancamentos').doc(id).set(l);
    return [200, { ok: true, resposta: `Pronto: ${tipoLanc === 'receita' ? 'receita' : 'despesa'} de ${fmt(valor)} registrada.` }];
  }

  if (p.tipo === 'criar_limite') {
    if (!CATEGORIAS_KF.includes(p.categoria) || !(Number(p.valor) > 0) || Number(p.valor) > 1e7) return [400, { error: 'Proposta inválida.' }];
    const valor = Math.round(Number(p.valor) * 100) / 100;
    await base.collection('limites').doc(p.categoria).set({ categoria: p.categoria, limite: valor, atualizado_em: agoraIso });
    return [200, { ok: true, resposta: `Pronto: limite de ${fmt(valor)} por mês para ${NOME[p.categoria]} criado.` }];
  }

  if (p.tipo === 'lista_adicionar') {
    const nomeLista = String(p.nome_lista || 'Mercado').slice(0, 80);
    const itensNovos = Array.isArray(p.itens) ? p.itens : [];
    if (!itensNovos.length) return [400, { error: 'Nenhum item informado para a lista.' }];
    
    // Procura lista existente com o mesmo nome
    const listasSnap = await base.collection('listas').get();
    const listas = listasSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    let listaAlvo = listas.find(l => sem(l.nome) === sem(nomeLista));
    
    let listaId = listaAlvo ? listaAlvo.id : novoId();
    let itensAtuais = listaAlvo && Array.isArray(listaAlvo.itens) ? [...listaAlvo.itens] : [];
    
    for (const it of itensNovos) {
      const nomeIt = String(it.nome || '').trim().slice(0, 80);
      if (!nomeIt) continue;
      const qtd = Number(it.qtd) > 0 ? Number(it.qtd) : 1;
      itensAtuais.push({ nome: nomeIt, qtd, comprado: false, preco_estimado: null });
    }

    await base.collection('listas').doc(listaId).set({
      nome: listaAlvo ? listaAlvo.nome : nomeLista,
      itens: itensAtuais,
      atualizado_em: agoraIso
    });
    return [200, { ok: true, resposta: `Pronto: itens adicionados à lista ${nomeLista}.` }];
  }

  if (p.tipo === 'lista_remover') {
    const nomeLista = String(p.nome_lista || 'Mercado').slice(0, 80);
    const itemNome = sem(p.item || '');
    if (!itemNome) return [400, { error: 'Informe qual item remover.' }];

    const listasSnap = await base.collection('listas').get();
    const listas = listasSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const listaAlvo = listas.find(l => sem(l.nome) === sem(nomeLista));
    if (!listaAlvo || !Array.isArray(listaAlvo.itens)) return [400, { error: 'Lista não encontrada.' }];

    const itensFiltrados = listaAlvo.itens.filter(i => !sem(i.nome).includes(itemNome));
    await base.collection('listas').doc(listaAlvo.id).set({
      ...listaAlvo,
      itens: itensFiltrados,
      atualizado_em: agoraIso
    });
    return [200, { ok: true, resposta: `Pronto: item removido da lista ${nomeLista}.` }];
  }

  if (p.tipo === 'conta_prevista') {
    const valor = Number(p.valor) || 0;
    const dia = Number(p.dia) || new Date().getDate();
    const descricao = String(p.descricao || 'Conta').slice(0, 120);
    const mes = agoraIso.slice(0, 7);
    const dataVenc = `${mes}-${String(dia).padStart(2, '0')}`;
    
    const pagId = novoId();
    await base.collection('pagamentos').doc(pagId).set({
      descricao,
      valor: Math.round(valor * 100) / 100,
      data: dataVenc,
      pago: false,
      atualizado_em: agoraIso
    });
    return [200, { ok: true, resposta: `Pronto: conta prevista "${descricao}" para o dia ${dia} adicionada.` }];
  }

  return [400, { error: 'Esse tipo de ação eu não executo.' }];
}

function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

module.exports = { responderInvest, agirAssistente, parseComando, responder, categoriaDe, valorDe, interpretarFrasePorRegras };
