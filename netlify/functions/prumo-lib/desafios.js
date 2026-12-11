'use strict';
// F52 (3ª leva do compilado de 10/12/2026): desafio de economia com prêmio. O progresso sai dos lançamentos reais;
// o prêmio é o que a própria pessoa escolhe se dar (o app não guarda nem paga dinheiro).
// Tipos: economizar R$ X frente à média dos 3 meses antes · gastar no máximo R$ X numa categoria · N dias sem gastar
// numa categoria (ex.: delivery).
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const texto = (s, n = 80) => String(s == null ? '' : s).trim().slice(0, n);
const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[R$\s]/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const DIA = 86400000;
const somarDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DIA);
const TIPOS = { economizar: 'Economizar', teto_categoria: 'Teto numa categoria', dias_sem: 'Dias sem gastar' };
const ehGasto = (l) => l.tipo === 'despesa' && l.categoria !== 'fatura' && Number(l.valor) > 0;

/** Progresso de um desafio na data de hoje. */
function progresso(d, lancs, hoje) {
  const fim = somarDias(d.inicio, d.dias - 1);
  const ate = hoje < fim ? hoje : fim;
  const passados = Math.max(0, Math.min(d.dias, entre(d.inicio, ate) + 1));
  const acabou = hoje >= fim; // no último dia já dá o resultado
  const gastos = (lancs || []).filter(ehGasto);
  const noPeriodo = gastos.filter((l) => String(l.data) >= d.inicio && String(l.data) <= ate && (!d.categoria || l.categoria === d.categoria));
  const gasto = r2(noPeriodo.reduce((t, l) => t + Number(l.valor), 0));
  let pct = 0, ok = false, frase = '';
  if (d.tipo === 'economizar') {
    const iniRef = somarDias(d.inicio, -90);
    const ref = gastos.filter((l) => String(l.data) >= iniRef && String(l.data) < d.inicio && (!d.categoria || l.categoria === d.categoria)).reduce((t, l) => t + Number(l.valor), 0) / 90;
    const economia = r2(ref * passados - gasto);
    pct = d.meta > 0 ? Math.max(0, Math.round((economia / d.meta) * 100)) : 0; ok = economia >= d.meta;
    frase = ref > 0 ? `Economizou R$ ${economia.toFixed(2).replace('.', ',')} frente ao seu normal (R$ ${r2(ref).toFixed(2).replace('.', ',')} por dia).` : 'Preciso de gastos dos 3 meses antes do início para comparar.';
  } else if (d.tipo === 'teto_categoria') {
    pct = d.meta > 0 ? Math.round((gasto / d.meta) * 100) : 0; ok = gasto <= d.meta;
    frase = `Gastou R$ ${gasto.toFixed(2).replace('.', ',')} de R$ ${Number(d.meta).toFixed(2).replace('.', ',')}${ok ? '' : ' (passou do teto)'}.`;
  } else {
    const diasCom = new Set(noPeriodo.map((l) => String(l.data))).size;
    const semGasto = passados - diasCom;
    pct = d.meta > 0 ? Math.round((semGasto / d.meta) * 100) : 0; ok = semGasto >= d.meta;
    const aindaDa = semGasto + (d.dias - passados) >= d.meta;
    frase = `${semGasto} dia(s) sem gastar${aindaDa || ok ? '' : ' — já não dá para chegar na meta'}.`;
  }
  const status = d.desistiu ? 'desistiu' : acabou ? (ok ? 'ganhou' : 'nao_deu') : (d.tipo === 'teto_categoria' && !ok ? 'nao_deu' : 'andando');
  return { fim, dias_passados: passados, dias_faltam: Math.max(0, d.dias - passados), gasto, pct: Math.min(pct, 999), status, frase };
}

function validar(b, hoje) {
  const tipo = TIPOS[b.tipo] ? b.tipo : null; if (!tipo) return { erro: 'Escolha o tipo do desafio.' };
  const meta = num(b.meta); if (!(meta > 0)) return { erro: tipo === 'dias_sem' ? 'Quantos dias sem gastar?' : 'Informe o valor da meta.' };
  const dias = Math.round(num(b.dias) || 30); if (dias < 7 || dias > 90) return { erro: 'O desafio dura de 7 a 90 dias.' };
  if (tipo === 'dias_sem' && meta > dias) return { erro: 'A meta de dias não pode passar a duração.' };
  const categoria = texto(b.categoria, 40) || null;
  if (tipo !== 'economizar' && !categoria) return { erro: 'Escolha a categoria.' };
  const inicio = /^\d{4}-\d{2}-\d{2}$/.test(String(b.inicio || '')) ? b.inicio : hoje;
  const nome = texto(b.nome, 60) || (tipo === 'economizar' ? `Economizar R$ ${meta}` : tipo === 'teto_categoria' ? `No máximo R$ ${meta} em ${categoria}` : `${meta} dias sem ${categoria}`);
  return { item: { nome, tipo, meta, dias, categoria, inicio, premio: texto(b.premio, 100) || null, desistiu: !!b.desistiu } };
}

const ACOES = ['desafio_listar', 'desafio_salvar', 'desafio_apagar'];
async function agirDesafios(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10);
  const col = c.base.collection('desafios'); const b = body || {};
  if (acao === 'desafio_apagar') { const id = texto(b.id, 80); if (!id) return [400, { error: 'Diga qual desafio apagar.' }]; await col.doc(id).delete(); return [200, { ok: true }]; }
  if (acao === 'desafio_salvar') {
    const v = validar(b, hoje); if (v.erro) return [400, { error: v.erro }];
    const id = texto(b.id, 80) || `desafio_${Date.parse(c.agoraIso)}`;
    await col.doc(id).set({ ...v.item, id, atualizado_em: c.agoraIso }); return [200, { ok: true, id }];
  }
  const [lista, lancs] = await Promise.all([c.listar(col), c.listar(c.base.collection('lancamentos'))]);
  const itens = lista.map((d) => ({ ...d, progresso: progresso(d, lancs, hoje) })).sort((a, z) => String(z.inicio).localeCompare(String(a.inicio)));
  return [200, { itens, ganhos: itens.filter((d) => d.progresso.status === 'ganhou').length, tipos: TIPOS }];
}

module.exports = { agirDesafios, progresso, validar, TIPOS };
