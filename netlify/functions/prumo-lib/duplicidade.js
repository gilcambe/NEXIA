'use strict';
// Plano KERNEX Finance 09/12/2026, Fase 1 (T1.1, T1.2): a mesma fatura entrou 2 vezes em dezembro — o total gravado
// pela fatura (categoria 'fatura', id fat-...) e uma cópia lida como lançamento ("Fatura aberta - Dezembro", outros).
// 1) 'fatura_duplicadas' só LÊ e mostra os pares (nada grava).
// 2) 'fatura_duplicada_remover' tira a cópia da lista: ela vai para 'lancamentos_arquivados' com o motivo (nunca some).
// 3) 'arquivado_desfazer' devolve um arquivado para a lista.
// A auditoria (prumo.js, ACAO_GRAVA) registra 2 e 3 sozinha.

const JANELA_DIAS = 7;
const centavos = (v) => Math.round(Math.abs(Number(v) || 0) * 100);
const dia = (s) => Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z');
const ehPagamento = (l) => l.tipo === 'pagamento_fatura' || /pagamento\s+de\s+fatura|fatura\s+paga/i.test(String(l.descricao || ''));
const ehFaturaGravada = (l) => l.categoria === 'fatura';
// Total de fatura que entrou como lançamento comum (o caminho que gerou a cópia de dezembro).
const pareceTotalDeFatura = (l) => !ehFaturaGravada(l) && l.tipo === 'despesa' && /fatura/i.test(String(l.descricao || ''));

/** Pares {canonico, duplicado}: fatura gravada + lançamento comum de fatura com o mesmo valor, até 7 dias de distância. */
function detectarFaturasDuplicadas(lancs) {
  const ativos = (lancs || []).filter((l) => l && !ehPagamento(l));
  const gravadas = ativos.filter((l) => ehFaturaGravada(l) && l.tipo === 'despesa');
  const soltas = ativos.filter(pareceTotalDeFatura);
  const pares = []; const usados = new Set();
  for (const s of soltas) {
    const c = s && centavos(s.valor);
    if (!c) continue;
    const alvo = gravadas
      .filter((g) => !usados.has(g.id) && centavos(g.valor) === c && Math.abs(dia(g.data) - dia(s.data)) <= JANELA_DIAS * 86400000)
      .sort((a, b) => Math.abs(dia(a.data) - dia(s.data)) - Math.abs(dia(b.data) - dia(s.data)))[0];
    if (!alvo) continue;
    usados.add(alvo.id);
    const curto = (l) => ({ id: l.id, data: String(l.data).slice(0, 10), descricao: l.descricao || '', valor: Math.round(Number(l.valor) * 100) / 100, categoria: l.categoria || 'outros' });
    pares.push({ canonico: curto(alvo), duplicado: curto(s) });
  }
  return pares;
}

/** Lançamento novo que repete uma fatura já gravada (mesmo valor, até 7 dias)? Usado para não gravar a cópia de novo. */
function repeteFaturaGravada(novo, existentes) {
  if (!novo || !pareceTotalDeFatura(novo) || ehPagamento(novo)) return false;
  return detectarFaturasDuplicadas([...(existentes || []).filter(ehFaturaGravada), { ...novo, id: '__novo' }]).length > 0;
}

async function agirDuplicidade(acao, body, c) {
  if (!['fatura_duplicadas', 'fatura_duplicada_remover', 'arquivado_desfazer', 'arquivados_listar'].includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const col = base.collection('lancamentos');
  const arq = base.collection('lancamentos_arquivados');
  const id = String((body && body.id) || '').slice(0, 80);
  switch (acao) {
    case 'fatura_duplicadas': return [200, { pares: detectarFaturasDuplicadas(await listar(col)), janela_dias: JANELA_DIAS, grava: false }];
    case 'fatura_duplicada_remover': {
      if (!id) return [400, { error: 'Diga qual lançamento repetido tirar.' }];
      const par = detectarFaturasDuplicadas(await listar(col)).find((p) => p.duplicado.id === id);
      if (!par) return [409, { error: 'Esse lançamento não aparece mais como fatura repetida. Nada foi mexido.' }];
      const s = await col.doc(id).get();
      if (!s || !s.exists) return [404, { error: 'Esse lançamento já não existe.' }];
      await arq.doc(id).set({ ...s.data(), arquivado_em: agoraIso, motivo: 'duplicidade_fatura', canonico_id: par.canonico.id });
      await col.doc(id).delete();
      return [200, { ok: true, id, canonico_id: par.canonico.id }];
    }
    case 'arquivados_listar': return [200, { itens: (await listar(arq)).sort((a, b) => String(b.arquivado_em).localeCompare(String(a.arquivado_em))).slice(0, 100) }];
    case 'arquivado_desfazer': {
      if (!id) return [400, { error: 'Diga qual lançamento devolver.' }];
      const s = await arq.doc(id).get();
      if (!s || !s.exists) return [404, { error: 'Esse arquivado não existe.' }];
      const { arquivado_em, motivo, canonico_id, item_ids, ...orig } = s.data();
      // Plano 09/12 (fatura itemizada): desfazer o agregado tira também os itens que nasceram dele, senão o
      // agregado e os itens somariam 2 vezes no mês. Só os itens ligados a esta fatura (fatura_id).
      if (motivo === 'fatura_itemizada') for (const x of (await listar(col)).filter((l) => l.fatura_id === id)) await col.doc(x.id).delete();
      await col.doc(id).set({ ...orig, restaurado_em: agoraIso });
      await arq.doc(id).delete();
      return [200, { ok: true, id }];
    }
    default: return null;
  }
}

module.exports = { agirDuplicidade, detectarFaturasDuplicadas, repeteFaturaGravada, JANELA_DIAS };
