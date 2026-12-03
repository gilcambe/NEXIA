'use strict';
// Dono 03/12 (print do site da previdência com o total certo e o app mostrando valor antigo): previdência, FGTS e tudo que não
// tem cotação pública precisa de um jeito claro de atualizar o saldo (digitando ou por print), com a data de cada valor
// sempre à vista, e de um lembrete quando passar de 30 dias. Nunca finge que um valor antigo é atual.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const TICKER = /^[A-Z]{4}\d{1,2}$/;
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'plano', 'conta', 'saldo', 'total', 'ltda', 'sa', 's', 'a']);
const palavras = (s) => sem(s).split(' ').filter((w) => w.length > 1 && !VAZIAS.has(w));

/** Tem fonte automática? (ação/FII com código e quantidade, ou CDB/LCI/LCA que anda pelo CDI) */
function temFonte(i) {
  const tk = String(i.ticker || '').toUpperCase();
  if (TICKER.test(tk) && Number(i.quantidade) > 0) return true;
  return !tk && i.tipo === 'renda_fixa' && /cdb|lci|lca|liquidez|rdb|lc\b/i.test(i.nome || '');
}
const diasDesde = (data, hoje) => (/^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) ? Math.max(0, Math.round((Date.parse(hoje) - Date.parse(data)) / 86400000)) : null);

/** Saldos que só a pessoa consegue atualizar, do mais velho para o mais novo. */
function pendentes(itens, hoje) {
  return (itens || []).filter((i) => !temFonte(i)).map((i) => {
    const dias = diasDesde(i.data_valor, hoje);
    return { id: i.id, nome: i.nome, banco: i.banco || null, tipo: i.tipo, valor: r2(i.valor), data_valor: i.data_valor || null, dias, velho: dias == null || dias > 30, fonte: i.saldo_fonte || null };
  }).sort((a, b) => (b.dias == null ? 1e9 : b.dias) - (a.dias == null ? 1e9 : a.dias));
}

/** Casa o que o print leu com os saldos escolhidos. Um valor que serve igualmente para várias contas (ex.: site da previdência mostra
 *  só o TOTAL de Participante + Patrocinadora) é dividido na proporção dos saldos antigos, para a pessoa conferir. */
function casarSaldos(alvos, lidos) {
  const itens = ((lidos && lidos.itens) || []).filter((x) => x && Number(x.valor) > 0);
  const totais = ((lidos && lidos.conferencia) || []).map((c) => Number(c && c.total_print)).filter((v) => v > 0);
  const out = new Map();
  const usados = new Set();
  const DO_TIPO = { fgts: /fgts|garantia/, previdencia: /previd|pgbl|vgbl|pens[aã]o|participante|patrocinadora/ };
  const nota = (a, b) => {
    const txt = `${b.nome || ''} ${b.banco || ''}`; const pb = new Set(palavras(txt));
    const re = DO_TIPO[a.tipo];
    return palavras(a.nome).filter((w) => pb.has(w)).length + (re && re.test(sem(txt)) ? 1 : 0);
  };
  // 1) um a um: o lido que mais combina com o alvo e só com ele
  for (const l of itens) {
    const notas = alvos.map((a) => ({ a, n: nota(a, l) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n);
    if (!notas.length) continue;
    const empate = notas.filter((x) => x.n === notas[0].n);
    if (empate.length === 1 && !out.has(notas[0].a.id)) { out.set(notas[0].a.id, { id: notas[0].a.id, novo: r2(l.valor), como: 'print' }); usados.add(l); }
  }
  // 2) sobrou alvo: um lido que serve para vários, ou o total do print, é dividido entre os que sobraram
  const faltam = alvos.filter((a) => !out.has(a.id));
  if (faltam.length) {
    const grupo = itens.filter((l) => !usados.has(l)).map((l) => ({ l, alvos: faltam.filter((a) => nota(a, l) > 0) })).filter((x) => x.alvos.length).sort((x, y) => y.alvos.length - x.alvos.length)[0];
    let valor = null; let quem = faltam;
    if (grupo) { valor = Number(grupo.l.valor); quem = grupo.alvos; } else if (totais.length) {
      // Só o total, sem nomes: vale para um saldo só, ou para contas irmãs (mesmo tipo e mesmo nome, ex.: Participante e
      // Patrocinadora do mesmo plano). Sem grupo claro, não chuto.
      const irmas = (a) => faltam.filter((b) => b.tipo === a.tipo && palavras(a.nome).filter((w) => palavras(b.nome).includes(w)).length >= 2);
      const grupos = faltam.map(irmas).sort((x, y) => y.length - x.length);
      if (faltam.length === 1) valor = totais[0];
      else if (grupos[0].length > 1 && grupos.filter((g) => g.length === grupos[0].length && g[0].id !== grupos[0][0].id && !g.some((x) => grupos[0].includes(x))).length === 0) { valor = totais[0]; quem = grupos[0]; }
    } else if (itens.length === 1 && faltam.length === 1) valor = Number(itens[0].valor);
    if (valor > 0 && quem.length) {
      if (quem.length === 1) out.set(quem[0].id, { id: quem[0].id, novo: r2(valor), como: 'print' });
      else {
        const base = quem.reduce((s, a) => s + (Number(a.valor) || 0), 0);
        let resto = r2(valor);
        quem.forEach((a, k) => {
          const parte = k === quem.length - 1 ? resto : r2(base > 0 ? valor * (Number(a.valor) || 0) / base : valor / quem.length);
          resto = r2(resto - parte);
          out.set(a.id, { id: a.id, novo: parte, como: 'dividido', total: r2(valor) });
        });
      }
    }
  }
  return alvos.map((a) => out.get(a.id) || { id: a.id, novo: null, como: null });
}

async function agirSaldos(acao, body, c) {
  if (!['saldos_pendentes', 'saldo_atualizar', 'saldo_casar'].includes(acao)) return null;
  const hoje = require('./previsto').hojeDe(c.agoraIso);
  const itens = await c.listarCarteira();
  if (acao === 'saldos_pendentes') return [200, { itens: pendentes(itens, hoje), hoje }];
  if (acao === 'saldo_casar') {
    const ids = Array.isArray(body && body.ids) ? body.ids.map(String) : [];
    const alvos = pendentes(itens, hoje).filter((p) => !ids.length || ids.includes(p.id));
    return [200, { propostas: casarSaldos(alvos, body && body.lidos) }];
  }
  // saldo_atualizar: [{ id, valor }], fonte 'digitado' | 'print' | 'voz'
  const lista = Array.isArray(body && body.itens) ? body.itens.slice(0, 50) : [];
  const fonte = ['digitado', 'print', 'voz'].includes(body && body.fonte) ? body.fonte : 'digitado';
  const porId = Object.fromEntries(itens.map((i) => [i.id, i]));
  const col = c.base.collection('carteira');
  const feitos = [];
  for (const x of lista) {
    const atual = porId[String(x && x.id)];
    const valor = Number(String(x && x.valor).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    if (!atual) return [404, { error: 'Investimento não encontrado. Atualize a tela.' }];
    if (!/\d/.test(String(x && x.valor)) || !Number.isFinite(valor) || valor < 0 || valor > 1e10) return [400, { error: `Valor inválido para ${atual.nome}.` }];
    const novo = { ...atual, valor: r2(valor), data_valor: hoje, saldo_fonte: fonte, saldo_anterior: r2(atual.valor), data_anterior: atual.data_valor || null, atualizado_em: c.agoraIso };
    delete novo.id;
    await col.doc(atual.id).set(novo);
    feitos.push({ id: atual.id, nome: atual.nome, antes: r2(atual.valor), depois: r2(valor), diferenca: r2(valor - (Number(atual.valor) || 0)) });
  }
  // Foto do dia no histórico com os valores novos.
  try { await require('./futuro').agirFuturo('patrimonio_resumo', {}, c); } catch { /* opcional */ }
  return [200, { ok: true, atualizados: feitos, data: hoje }];
}

module.exports = { agirSaldos, pendentes, casarSaldos, temFonte };
