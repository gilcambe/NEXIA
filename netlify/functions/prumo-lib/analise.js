'use strict';
// Análise do mês (2ª leva do compilado de 10/12/2026). Funções PURAS sobre os lançamentos + 2 ações.
// F15 mês × mês anterior por categoria · F30 previsão do próximo mês pela média de 6 meses (estimativa)
// F33 gasto fora do padrão (compra bem acima do normal da categoria) · F26 cobrança habitual que ficou mais cara
// F12 dividir uma compra em categorias (ex.: mercado com farmácia junto). Nada é recomendação.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const CENT = (v) => Math.round((Number(v) || 0) * 100);
const mesDe = (d) => String(d || '').slice(0, 7);
function somarMes(mes, n) { const [a, m] = mes.split('-').map(Number); const t = a * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }
const ehDespesa = (l) => l && l.tipo === 'despesa' && l.categoria !== 'fatura' && Number(l.valor) > 0;
const nomeDe = (l) => String(l.estabelecimento || l.descricao || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\d+/g, '').replace(/[^a-z]+/g, ' ').trim().slice(0, 40);
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const k = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : 0; };
const porCategoria = (lancs) => lancs.reduce((o, l) => { const k = l.categoria || 'outros'; o[k] = r2((o[k] || 0) + Number(l.valor)); return o; }, {});

/** F15: este mês × mês anterior, por categoria. Até o mesmo dia quando o mês está em andamento (comparação justa). */
function compararMeses(lancs, mes, hoje) {
  const ant = somarMes(mes, -1);
  const emAndamento = mesDe(hoje) === mes;
  const dia = emAndamento ? String(hoje).slice(8, 10) : '31';
  const desp = (lancs || []).filter(ehDespesa);
  const atual = desp.filter((l) => mesDe(l.data) === mes && String(l.data).slice(8, 10) <= dia);
  const antes = desp.filter((l) => mesDe(l.data) === ant && String(l.data).slice(8, 10) <= dia);
  const a = porCategoria(atual), b = porCategoria(antes);
  const cats = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => ({ categoria: k, este_mes: a[k] || 0, mes_anterior: b[k] || 0, diferenca: r2((a[k] || 0) - (b[k] || 0)),
    variacao_pct: b[k] ? Math.round(((a[k] || 0) / b[k] - 1) * 100) : null })).sort((x, y) => Math.abs(y.diferenca) - Math.abs(x.diferenca));
  const tA = r2(atual.reduce((t, l) => t + Number(l.valor), 0)), tB = r2(antes.reduce((t, l) => t + Number(l.valor), 0));
  return { mes, mes_anterior: ant, ate_dia: emAndamento ? Number(dia) : null, total: tA, total_anterior: tB, diferenca: r2(tA - tB), variacao_pct: tB ? Math.round((tA / tB - 1) * 100) : null, categorias: cats };
}

/** F30: previsão do próximo mês = média dos últimos 6 meses fechados (só meses com gasto), por categoria. */
function preverProximoMes(lancs, hoje) {
  const atual = mesDe(hoje);
  const meses = Array.from({ length: 6 }, (_, k) => somarMes(atual, -(k + 1)));
  const desp = (lancs || []).filter((l) => ehDespesa(l) && meses.includes(mesDe(l.data)));
  const com = [...new Set(desp.map((l) => mesDe(l.data)))];
  if (com.length < 2) return { proximo_mes: somarMes(atual, 1), meses_usados: com.length, total: null, categorias: [], aviso: 'Preciso de pelo menos 2 meses de gastos lançados para estimar.' };
  const soma = porCategoria(desp);
  const cats = Object.entries(soma).map(([k, v]) => ({ categoria: k, previsto: r2(v / com.length) })).sort((a, b) => b.previsto - a.previsto);
  const totaisMes = com.map((m) => desp.filter((l) => mesDe(l.data) === m).reduce((t, l) => t + Number(l.valor), 0));
  return { proximo_mes: somarMes(atual, 1), meses_usados: com.length, total: r2(totaisMes.reduce((a, b) => a + b, 0) / com.length),
    menor_mes: r2(Math.min(...totaisMes)), maior_mes: r2(Math.max(...totaisMes)), categorias: cats, aviso: 'Estimativa pela média dos meses anteriores; gastos novos ou sazonais (IPVA, viagem) mudam o valor.' };
}

/** F33: compras do mês muito acima do normal da categoria (≥ 2× a mediana dos 6 meses e ≥ R$ 50 a mais). */
function foraDoPadrao(lancs, mes) {
  const ini = somarMes(mes, -6);
  const desp = (lancs || []).filter(ehDespesa);
  const hist = {};
  for (const l of desp) { const m = mesDe(l.data); if (m >= ini && m < mes) (hist[l.categoria || 'outros'] = hist[l.categoria || 'outros'] || []).push(Number(l.valor)); }
  const out = [];
  for (const l of desp.filter((x) => mesDe(x.data) === mes)) {
    const h = hist[l.categoria || 'outros'];
    if (!h || h.length < 3) continue;
    const med = mediana(h); const v = Number(l.valor);
    if (v >= med * 2 && v - med >= 50) out.push({ id: l.id || null, descricao: l.descricao || l.estabelecimento || '', data: l.data, categoria: l.categoria || 'outros', valor: r2(v), normal: r2(med), vezes: Math.round((v / med) * 10) / 10 });
  }
  return out.sort((a, b) => b.valor - b.normal - (a.valor - a.normal)).slice(0, 10);
}

/** F26: cobrança que se repete há 3+ meses e cuja última ficou ≥ 5% (e ≥ R$ 2) mais cara que o valor de costume. */
function cobrancasMaisCaras(lancs) {
  const g = new Map();
  for (const l of (lancs || []).filter(ehDespesa)) { const k = nomeDe(l); if (k) (g.get(k) || g.set(k, []).get(k)).push(l); }
  const out = [];
  for (const [, arr] of g) {
    const porMes = new Map(); for (const l of arr) porMes.set(mesDe(l.data), l); // uma por mês (a última lida)
    const ms = [...porMes.keys()].sort(); if (ms.length < 4) continue;
    const ult = porMes.get(ms[ms.length - 1]); const antes = ms.slice(0, -1).slice(-6).map((m) => CENT(porMes.get(m).valor));
    const med = mediana(antes); if (!antes.every((c) => Math.abs(c - med) <= med * 0.1)) continue; // não é cobrança fixa
    const agora = CENT(ult.valor);
    if (agora >= med * 1.05 && agora - med >= 200) out.push({ descricao: ult.estabelecimento || ult.descricao, data: ult.data, antes: r2(med / 100), agora: r2(agora / 100), aumento_pct: Math.round((agora / med - 1) * 100), a_mais_no_ano: r2((agora - med) * 12 / 100) });
  }
  return out.sort((a, b) => b.a_mais_no_ano - a.a_mais_no_ano);
}

const ACOES = ['analise_mes', 'lanc_dividir'];
async function agirAnalise(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10);
  const col = c.base.collection('lancamentos');
  if (acao === 'analise_mes') {
    const mes = /^\d{4}-\d{2}$/.test(String(body.mes || '')) ? body.mes : mesDe(hoje);
    const lancs = await c.listar(col);
    return [200, { mes, comparativo: compararMeses(lancs, mes, hoje), previsao: preverProximoMes(lancs, hoje), fora_do_padrao: foraDoPadrao(lancs, mes), mais_caras: cobrancasMaisCaras(lancs) }];
  }
  // F12: dividir uma compra em partes com categorias diferentes. A soma tem de bater com o valor original.
  const D = require('./documentos');
  const id = String(body.id || '').slice(0, 80);
  if (!id) return [400, { error: 'Diga qual lançamento dividir.' }];
  const s0 = await col.doc(id).get();
  if (!s0 || !s0.exists) return [404, { error: 'Esse lançamento já não existe.' }];
  const orig = s0.data();
  if (orig.tipo !== 'despesa' || orig.categoria === 'fatura') return [400, { error: 'Só dá para dividir uma despesa (não o total da fatura).' }];
  const partes = (Array.isArray(body.partes) ? body.partes : []).slice(0, 6).map((p) => ({ categoria: String((p && p.categoria) || '').slice(0, 40), valor: Number(String(p && p.valor).replace(',', '.')) }));
  if (partes.length < 2 || partes.some((p) => !p.categoria || !(p.valor > 0))) return [400, { error: 'Informe pelo menos 2 partes, cada uma com categoria e valor.' }];
  const soma = partes.reduce((t, p) => t + CENT(p.valor), 0);
  if (soma !== CENT(orig.valor)) return [400, { error: `As partes somam R$ ${(soma / 100).toFixed(2).replace('.', ',')}, mas a compra foi R$ ${Number(orig.valor).toFixed(2).replace('.', ',')}.` }];
  const base = orig.descricao || orig.estabelecimento || 'Compra';
  const ids = [];
  for (const [i, p] of partes.entries()) {
    const v = D.normalizarLancamento({ ...orig, descricao: `${base} (parte ${i + 1}/${partes.length})`, estabelecimento: undefined, valor: r2(p.valor), categoria: p.categoria }, { tipo_documento: orig.documento });
    if (!v.ok) return [400, { error: 'Não deu para dividir: ' + v.motivo + '.' }];
    const novoId = D.idDe(v.item);
    await col.doc(novoId).set({ ...orig, ...v.item, id: novoId, dividido_de: { id, descricao: base, valor: orig.valor }, editado_em: c.agoraIso });
    ids.push(novoId);
  }
  if (!ids.includes(id)) await col.doc(id).delete();
  return [200, { ok: true, ids }];
}

module.exports = { agirAnalise, compararMeses, preverProximoMes, foraDoPadrao, cobrancasMaisCaras };
