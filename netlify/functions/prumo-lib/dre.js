'use strict';
/**
 * Kernex Finance: DRE gerencial da empresa (MEI/PJ) e centro de custo (PDF v2.0, seções 1 e 9: "Relatórios: DRE gerencial,
 * centros de custo"). Regime de caixa: usa os lançamentos da EMPRESA (perfil pj) que já aconteceram.
 * Receita bruta − impostos (lançamentos "impostos" ou, no mês sem eles, o DAS marcado como pago) = receita líquida
 * − despesas por categoria = resultado. Fatura de cartão fica fora (as compras já estão nos lançamentos).
 * Não substitui a contabilidade. Somas em centavos.
 */
const ANO = /^\d{4}$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const AVISO = 'DRE gerencial pelo regime de caixa, com os lançamentos marcados como da empresa. Não substitui a contabilidade.';
const cent = (v) => Math.round(Number(v || 0) * 100);
const reais = (c) => Math.round(c) / 100;
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const SEM_CENTRO = 'Sem centro de custo';

function calcular(lancs, das, periodo, hoje) {
  const noPeriodo = (d) => String(d || '').startsWith(periodo) && String(d) <= hoje;
  const ls = lancs.filter((l) => l.perfil === 'pj' && (l.tipo === 'receita' || l.tipo === 'despesa') && l.categoria !== 'fatura' && noPeriodo(l.data));
  const meses = {};
  const centros = {};
  const cats = {};
  let receita = 0; let impostos = 0; let despesas = 0;
  const mesDe = (k) => (meses[k] = meses[k] || { mes: k, receita: 0, impostos: 0, despesas: 0 });
  const centroDe = (k) => (centros[k] = centros[k] || { centro: k, receita: 0, despesas: 0 });
  const mesesComImposto = new Set();
  for (const l of ls) {
    const v = cent(l.valor); const m = mesDe(String(l.data).slice(0, 7)); const c = centroDe(texto(l.centro_custo, 40) || SEM_CENTRO);
    if (l.tipo === 'receita') { receita += v; m.receita += v; c.receita += v; continue; }
    c.despesas += v;
    if (l.categoria === 'impostos') { impostos += v; m.impostos += v; mesesComImposto.add(String(l.data).slice(0, 7)); continue; }
    despesas += v; m.despesas += v; cats[l.categoria || 'outros'] = (cats[l.categoria || 'outros'] || 0) + v;
  }
  // DAS marcado como pago na aba MEI conta como imposto no mês do pagamento, se aquele mês não tem lançamento de imposto.
  let dasUsado = 0;
  for (const d of das) {
    if (!d.pago || !(Number(d.valor) > 0)) continue;
    const quando = String(d.pago_em || '').slice(0, 10);
    if (!noPeriodo(quando) || mesesComImposto.has(quando.slice(0, 7))) continue;
    const v = cent(d.valor); impostos += v; dasUsado += v; mesDe(quando.slice(0, 7)).impostos += v;
    centroDe(SEM_CENTRO).despesas += v;
  }
  const liquida = receita - impostos;
  const resultado = liquida - despesas;
  return {
    periodo, receita_bruta: reais(receita), impostos: reais(impostos), das_da_aba_mei: reais(dasUsado), receita_liquida: reais(liquida),
    despesas: reais(despesas), resultado: reais(resultado), margem_pct: receita > 0 ? Math.round((resultado / receita) * 1000) / 10 : null,
    despesas_por_categoria: Object.entries(cats).map(([categoria, v]) => ({ categoria, valor: reais(v) })).sort((a, b) => b.valor - a.valor),
    por_mes: Object.values(meses).sort((a, b) => a.mes.localeCompare(b.mes)).map((m) => ({ mes: m.mes, receita: reais(m.receita), impostos: reais(m.impostos), despesas: reais(m.despesas), resultado: reais(m.receita - m.impostos - m.despesas) })),
    por_centro: Object.values(centros).map((c) => ({ centro: c.centro, receita: reais(c.receita), despesas: reais(c.despesas), resultado: reais(c.receita - c.despesas) })).sort((a, b) => b.resultado - a.resultado),
    lancamentos: ls.length, aviso: AVISO,
  };
}

const celula = (v) => { let s = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const br = (n) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',');
function csv(d) {
  const L = [['DRE gerencial', d.periodo], [], ['Receita bruta', br(d.receita_bruta)], ['(-) Impostos (DAS e outros)', br(d.impostos)], ['= Receita líquida', br(d.receita_liquida)]];
  for (const c of d.despesas_por_categoria) L.push(['(-) ' + c.categoria, br(c.valor)]);
  L.push(['= Resultado', br(d.resultado)], ['Margem %', d.margem_pct == null ? '' : String(d.margem_pct).replace('.', ',')], [], ['Mês', 'Receita', 'Impostos', 'Despesas', 'Resultado']);
  for (const m of d.por_mes) L.push([m.mes, br(m.receita), br(m.impostos), br(m.despesas), br(m.resultado)]);
  L.push([], ['Centro de custo', 'Receita', 'Despesas', 'Resultado']);
  for (const c of d.por_centro) L.push([c.centro, br(c.receita), br(c.despesas), br(c.resultado)]);
  L.push([], [AVISO]);
  return L.map((r) => r.map(celula).join(';')).join('\r\n');
}

async function agirDre(acao, body, c) {
  if (!['dre_ver', 'dre_csv', 'lanc_centro', 'centros_listar', 'auditoria_listar'].includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  if (acao === 'auditoria_listar') { // PDF v2.0 seção 10: a pessoa vê o que foi gravado e quando (sem valores)
    const linhas = (await listar(base.collection('auditoria'))).sort((a, b) => String(b.id).localeCompare(String(a.id)));
    return [200, { linhas: linhas.slice(0, 200), total: linhas.length }];
  }
  const hoje = agoraIso.slice(0, 10);
  if (acao === 'lanc_centro') {
    const id = texto(body.id, 80);
    const s = id ? await base.collection('lancamentos').doc(id).get() : null;
    if (!s || !s.exists) return [404, { error: 'Lançamento não encontrado.' }];
    const centro = texto(body.centro_custo, 40);
    const l = { ...s.data() };
    if (centro) l.centro_custo = centro; else delete l.centro_custo;
    await base.collection('lancamentos').doc(id).set(l);
    return [200, { ok: true }];
  }
  const lancs = await listar(base.collection('lancamentos'));
  if (acao === 'centros_listar') {
    const pj = lancs.filter((l) => l.perfil === 'pj' && (l.tipo === 'receita' || l.tipo === 'despesa') && l.categoria !== 'fatura' && String(l.data) <= hoje).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    return [200, { centros: [...new Set(pj.map((l) => l.centro_custo).filter(Boolean))].sort(), recentes: pj.slice(0, 30).map((l) => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo, centro_custo: l.centro_custo || '' })) }];
  }
  const periodo = String(body.mes || body.ano || hoje.slice(0, 4));
  if (!ANO.test(periodo) && !MES.test(periodo)) return [400, { error: 'Período inválido (AAAA ou AAAA-MM).' }];
  const d = calcular(lancs, await listar(base.collection('mei_das')), periodo, hoje);
  if (acao === 'dre_csv') return [200, { csv: csv(d), nome_arquivo: `dre-gerencial-${periodo}.csv`, resumo: d }];
  return [200, { ...d, fonte: 'lançamentos da empresa (perfil PJ) e DAS pagos na aba MEI', atualizado_em: agoraIso }];
}

module.exports = { agirDre, calcular, csv, AVISO };
