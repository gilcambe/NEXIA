'use strict';
// Simuladores (2ª leva do compilado de 10/12/2026). Contas determinísticas; nada é recomendação.
// F22 parcelado × à vista · F56 empréstimo pelo custo total (CET) · F34 decisão grande em 12 meses (ex.: carro)
// F24/F54 troco arredondado (com os gastos reais dos últimos 3 meses) · F49 renda extra com horas livres.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/[R$%\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const SEMANAS_MES = 52 / 12;

/** Taxa mensal que iguala o valor presente de um fluxo ao valor recebido hoje (bisseção; TIR). */
function taxaInterna(valorHoje, pagamentos) {
  const vp = (i) => pagamentos.reduce((t, p, k) => t + p / Math.pow(1 + i, k + 1), 0);
  if (vp(0) <= valorHoje) return 0;
  let lo = 0, hi = 1;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (vp(m) > valorHoje) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const anual = (m) => Math.pow(1 + m, 12) - 1;
const pct = (x) => Math.round(x * 10000) / 100;

/** F22: vale mais à vista ou parcelado? Considera o rendimento do dinheiro enquanto as parcelas vencem. */
function parceladoVsVista({ avista, parcela, parcelas, rendimento_mes_pct = 0.8 }) {
  const av = num(avista), p = num(parcela), n = Math.round(num(parcelas) || 0), rm = (num(rendimento_mes_pct) || 0) / 100;
  if (!(av > 0) || !(p > 0) || !(n >= 2 && n <= 120)) return { erro: 'Informe o preço à vista, o valor da parcela e o número de parcelas (2 a 120).' };
  const total = r2(p * n);
  const juros = taxaInterna(av, Array(n).fill(p));
  const vpParcelas = r2(Array.from({ length: n }, (_, k) => p / Math.pow(1 + rm, k + 1)).reduce((a, b) => a + b, 0));
  const melhor = vpParcelas < av ? 'parcelado' : 'avista';
  return { total_parcelado: total, a_mais: r2(total - av), a_mais_pct: pct((total - av) / av), juros_mes_pct: pct(juros), juros_ano_pct: pct(anual(juros)),
    valor_presente_parcelas: vpParcelas, economia_avista: r2(total - av), melhor,
    explicacao: melhor === 'avista' ? `À vista sai mais barato: parcelado você paga R$ ${r2(total - av).toFixed(2).replace('.', ',')} a mais (juros embutidos de ${pct(juros).toFixed(2).replace('.', ',')}% ao mês), mais do que o dinheiro renderia no período.` : `Parcelar compensa: deixando o dinheiro rendendo ${String(rendimento_mes_pct).replace('.', ',')}% ao mês, as parcelas valem hoje R$ ${vpParcelas.toFixed(2).replace('.', ',')}, menos que o preço à vista.` };
}

/** F56: empréstimo/financiamento pela tabela Price, com tarifas e seguro no CET. Compara várias ofertas. */
function emprestimo({ valor, taxa_mes_pct, parcelas, tarifas = 0, seguro = 0, nome }) {
  const v = num(valor), i = (num(taxa_mes_pct) || 0) / 100, n = Math.round(num(parcelas) || 0);
  if (!(v > 0) || !(n >= 1 && n <= 480) || i < 0 || i > 0.2) return { erro: 'Informe valor, taxa ao mês (0 a 20%) e parcelas.' };
  const parcela = i === 0 ? v / n : v * i / (1 - Math.pow(1 + i, -n));
  const extras = (num(tarifas) || 0) + (num(seguro) || 0);
  const total = parcela * n + extras;
  const cet = taxaInterna(v - extras, Array(n).fill(parcela)); // tarifas/seguro descontados do que cai na conta
  return { nome: nome || null, parcela: r2(parcela), total_pago: r2(total), juros_total: r2(total - v), cet_mes_pct: pct(cet), cet_ano_pct: pct(anual(cet)) };
}
function compararEmprestimos(ofertas) {
  const ok = (ofertas || []).slice(0, 5).map(emprestimo);
  const validas = ok.filter((x) => !x.erro).sort((a, b) => a.total_pago - b.total_pago);
  return { ofertas: validas, erros: ok.filter((x) => x.erro).length, mais_barata: validas[0] || null,
    aviso: 'Compare pelo custo total e pelo CET, não só pela parcela. A taxa e as tarifas reais estão no contrato.' };
}

/** F34: decisão grande (ex.: carro) — quanto custa por mês e como fica a sobra em 12 meses. */
function decisaoGrande({ preco, entrada = 0, taxa_mes_pct = 0, parcelas = 0, seguro_ano = 0, ipva_pct = 4, manutencao_ano = 0, combustivel_mes = 0, outros_mes = 0, sobra_mes_hoje }) {
  const pr = num(preco); if (!(pr > 0)) return { erro: 'Informe o preço.' };
  const ent = num(entrada) || 0; const fin = Math.max(0, pr - ent); const n = Math.round(num(parcelas) || 0);
  const parcela = fin > 0 && n > 0 ? emprestimo({ valor: fin, taxa_mes_pct, parcelas: n }).parcela : 0;
  const ipvaMes = r2(pr * (num(ipva_pct) || 0) / 100 / 12);
  const fixosMes = r2((num(seguro_ano) || 0) / 12 + ipvaMes + (num(manutencao_ano) || 0) / 12 + (num(combustivel_mes) || 0) + (num(outros_mes) || 0));
  const custoMes = r2(parcela + fixosMes);
  const sobra = num(sobra_mes_hoje);
  const meses = Array.from({ length: 12 }, (_, k) => ({ mes: k + 1, custo: r2((k < n ? parcela : 0) + fixosMes), sobra_depois: sobra != null ? r2(sobra - ((k < n ? parcela : 0) + fixosMes)) : null }));
  return { financiado: r2(fin), parcela, ipva_mes: ipvaMes, custos_fixos_mes: fixosMes, custo_mes: custoMes, custo_12_meses: r2(meses.reduce((t, m) => t + m.custo, 0) + ent),
    sobra_mes_hoje: sobra, sobra_depois: sobra != null ? r2(sobra - custoMes) : null, cabe: sobra != null ? sobra - custoMes >= 0 : null, meses,
    aviso: 'IPVA, seguro e manutenção variam por carro e cidade: confira os valores reais. Simulação, não recomendação.' };
}

/** F24/F54: quanto o troco arredondado teria guardado, com as despesas reais dos últimos 3 meses. */
function trocoArredondado(lancs, hoje, passo = 1) {
  const ini = new Date(Date.parse(hoje + 'T12:00:00Z') - 90 * 86400000).toISOString().slice(0, 10);
  const desp = (lancs || []).filter((l) => l.tipo === 'despesa' && l.categoria !== 'fatura' && String(l.data) >= ini && String(l.data) <= hoje && Number(l.valor) > 0);
  const p = [1, 5, 10].includes(Number(passo)) ? Number(passo) : 1;
  const troco = desp.reduce((t, l) => { const v = Math.round(Number(l.valor) * 100); const resto = (p * 100 - (v % (p * 100))) % (p * 100); return t + resto; }, 0) / 100;
  const porMes = r2(troco / 3);
  return { passo: p, compras: desp.length, troco_3_meses: r2(troco), por_mes: porMes, em_12_meses: r2(porMes * 12),
    explicacao: desp.length ? `Arredondando cada compra para os próximos R$ ${p}, você teria separado R$ ${r2(troco).toFixed(2).replace('.', ',')} em 3 meses (≈ R$ ${porMes.toFixed(2).replace('.', ',')} por mês).` : 'Sem despesas nos últimos 3 meses para calcular.',
    como_fazer: 'Para fazer de verdade: alguns bancos têm "arredondamento" automático; ou transfira esse valor uma vez por mês para a reserva ou um cofre. O app não move dinheiro.' };
}

/** F49: renda extra com horas livres (potencial, não garantido). */
function rendaExtra({ horas_semana, valor_hora }) {
  const h = num(horas_semana), v = num(valor_hora);
  if (!(h > 0) || !(v > 0)) return { erro: 'Informe as horas livres por semana e o valor da hora.' };
  return { por_semana: r2(h * v), por_mes: r2(h * v * SEMANAS_MES), por_ano: r2(h * v * 52), aviso: 'Potencial, não garantido: depende de ter cliente e de manter as horas. Lembre do imposto (MEI/DAS) e do descanso.' };
}

const ACOES = ['simulador'];
async function agirSimuladores(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const tipo = String((body && body.tipo) || '');
  const b = body || {};
  let r;
  if (tipo === 'parcelado') r = parceladoVsVista(b);
  else if (tipo === 'emprestimo') r = compararEmprestimos(Array.isArray(b.ofertas) ? b.ofertas : [b]);
  else if (tipo === 'decisao') r = decisaoGrande(b);
  else if (tipo === 'troco') { const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10); r = trocoArredondado(await c.listar(c.base.collection('lancamentos')), hoje, b.passo); }
  else if (tipo === 'renda_extra') {
    let vh = num(b.valor_hora);
    if (!vh) { const s = await c.base.collection('config').doc('horas').get(); vh = (s && s.exists && num(s.data().valor_hora_padrao)) || 50; }
    r = rendaExtra({ horas_semana: b.horas_semana, valor_hora: vh });
  } else return [400, { error: 'Simulador desconhecido.' }];
  return r && r.erro ? [400, { error: r.erro }] : [200, r];
}

module.exports = { agirSimuladores, parceladoVsVista, emprestimo, compararEmprestimos, decisaoGrande, trocoArredondado, rendaExtra, taxaInterna };
