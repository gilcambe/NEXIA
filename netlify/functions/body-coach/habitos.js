'use strict';

// NEXIA Body Coach — hábitos passados pelo coach (12/12/2026): metas do dia a dia (água, passos, sono, proteína,
// mobilidade, ou o que o coach escrever). O aluno marca no dia; o coach vê a adesão de 7 e 30 dias.
// Grátis: um documento por aluno em bc_habitos. Só o coach principal do aluno define e vê.

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const hojeBR = (t = Date.now()) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
const somaDias = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const ICONES = ['agua', 'passos', 'sono', 'proteina', 'mobilidade', 'fruta', 'sol', 'livre'];
const MAX = 8;
const GUARDA_DIAS = 60;

function metasLimpas(lista) {
  const vistos = new Set();
  return (Array.isArray(lista) ? lista : []).slice(0, MAX).map((m) => ({
    id: limpa(m && m.id, 12).replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).slice(2, 10),
    nome: limpa(m && m.nome, 40),
    icone: ICONES.includes(m && m.icone) ? m.icone : 'livre',
  })).filter((m) => m.nome && !vistos.has(m.id) && vistos.add(m.id));
}

/** % de dias×metas cumpridos nos últimos n dias (contando hoje). Sem metas: null. */
function adesao(doc, n, hoje = hojeBR()) {
  const metas = (doc && doc.metas) || [];
  if (!metas.length) return null;
  const ids = new Set(metas.map((m) => m.id));
  let feitos = 0;
  for (let i = 0; i < n; i += 1) feitos += ((doc.dias || {})[somaDias(hoje, -i)] || []).filter((id) => ids.has(id)).length;
  return Math.round((feitos / (metas.length * n)) * 100);
}

async function habitos(body, uid, db, eu) {
  const acao = body.acao;
  if (!['habitos_definir', 'habitos_meus', 'habito_marcar', 'habitos_do_aluno'].includes(acao)) return null;
  const col = db.collection('bc_habitos');
  const dir = db.collection('bc_diretorio');
  const hoje = hojeBR();

  if (acao === 'habitos_meus' || acao === 'habito_marcar') {
    if (!eu || eu.papel !== 'aluno') return [200, { metas: [], hoje: [] }];
    const ref = col.doc(uid);
    const doc = (await ref.get()).data?.() || {};
    // Metas de um coach antigo não valem mais (o aluno mudou de coach).
    if (!doc.metas || !doc.metas.length || doc.coachUid !== eu.coachUid) return [200, { metas: [], hoje: [] }];
    if (acao === 'habito_marcar') {
      const id = limpa(body.id, 12);
      if (!doc.metas.some((m) => m.id === id)) return [404, { error: 'Hábito não encontrado.' }];
      const dia = new Set((doc.dias || {})[hoje] || []);
      if (body.feito === false) dia.delete(id); else dia.add(id);
      const limite = somaDias(hoje, -GUARDA_DIAS);
      const dias = Object.fromEntries(Object.entries({ ...(doc.dias || {}), [hoje]: [...dia] }).filter(([d]) => d > limite));
      await ref.set({ dias }, { merge: true });
      doc.dias = dias;
    }
    return [200, { metas: doc.metas, hoje: (doc.dias || {})[hoje] || [], semana: adesao(doc, 7, hoje) }];
  }

  if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach.' }];
  const alunoUid = limpa(body.aluno, 80);
  const aluno = alunoUid ? (await dir.doc(alunoUid).get()).data?.() : null;
  if (!aluno || aluno.coachUid !== uid) return [403, { error: 'Esse aluno não é seu.' }];
  const ref = col.doc(alunoUid);
  const atual = (await ref.get()).data?.() || {};
  const doc = atual.coachUid === uid ? atual : { metas: [], dias: {} };

  if (acao === 'habitos_definir') {
    const metas = metasLimpas(body.metas);
    await ref.set({ coachUid: uid, metas, dias: doc.dias || {}, em: Date.now() });
    return [200, { metas, adesao7: adesao({ metas, dias: doc.dias }, 7, hoje), adesao30: adesao({ metas, dias: doc.dias }, 30, hoje) }];
  }
  // habitos_do_aluno: metas, adesão e os últimos 7 dias (quantos de quantos).
  const ultimos = Array.from({ length: 7 }, (_, i) => somaDias(hoje, -6 + i)).map((d) => ({ data: d, feitos: ((doc.dias || {})[d] || []).filter((id) => (doc.metas || []).some((m) => m.id === id)).length }));
  return [200, { metas: doc.metas || [], adesao7: adesao(doc, 7, hoje), adesao30: adesao(doc, 30, hoje), ultimos }];
}

module.exports = { habitos, adesao, metasLimpas, ICONES };
