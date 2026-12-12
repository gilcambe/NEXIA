'use strict';

// NEXIA Body Coach — lembretes das pendências do aluno (12/12/2026), pelo mesmo robô de 5 em 5 minutos:
//  - domingo 10:00: check-in da semana (se o coach ligou e o aluno ainda não respondeu);
//  - segunda 10:00: termo do coach ainda não aceito (ou mudou depois do aceite);
//  - todo dia 20:00: hábitos do dia que faltam marcar.
// Cada lembrete sai no máximo uma vez por semana/dia (marca gravada) e respeita "mensagens" nas preferências.

const { avisar } = require('./push');
const { semanaDe } = require('./checkin');

const agoraBR = (t) => new Date(t - 3 * 3600000);
const diaBR = (t) => agoraBR(t).toISOString().slice(0, 10);

// A marca de 'já lembrei' fica no doc de avisos do aluno (bc_push), nunca nos dados do check-in/termo:
// assim o painel do coach não confunde lembrete com resposta. Sem aparelho cadastrado, não há o que mandar.
async function lembrarUmaVez(db, uid, campo, valor, conteudo) {
  const ref = db.collection('bc_push').doc(uid);
  const d = (await ref.get()).data?.();
  if (!d || !Array.isArray(d.subs) || !d.subs.length || d[campo] === valor) return 0;
  await ref.set({ [campo]: valor }, { merge: true });
  return avisar(db, uid, conteudo);
}

async function lembrarCheckin(db, t) {
  const hoje = diaBR(t); const semana = semanaDe(hoje);
  const coaches = (await db.collection('bc_checkin_cfg').where('ativo', '==', true).limit(300).get()).docs;
  let enviados = 0;
  for (const c of coaches) {
    const alunos = (await db.collection('bc_diretorio').where('coachUid', '==', c.id).limit(500).get()).docs;
    for (const a of alunos) {
      const atual = (await db.collection('bc_checkins').doc(`${a.id}__${semana}`).get()).data?.();
      if (atual && atual.respostas) continue;
      enviados += await lembrarUmaVez(db, a.id, 'lembrouCheckin', semana, { titulo: 'Check-in da semana 📋', corpo: 'Seu coach quer saber como foi a semana. Leva 1 minuto.', url: '', tag: 'checkin' });
    }
  }
  return enviados;
}

async function lembrarTermo(db, t) {
  const semana = semanaDe(diaBR(t));
  const termos = (await db.collection('bc_termos').where('ativo', '==', true).limit(300).get()).docs;
  let enviados = 0;
  for (const tr of termos) {
    const versao = tr.data().versao;
    const alunos = (await db.collection('bc_diretorio').where('coachUid', '==', tr.id).limit(500).get()).docs;
    for (const a of alunos) {
      const atual = (await db.collection('bc_termo_aceites').doc(`${a.id}__${tr.id}`).get()).data?.() || {};
      if (atual.versao === versao) continue;
      enviados += await lembrarUmaVez(db, a.id, 'lembrouTermo', semana, { titulo: 'Termo do seu coach ✍️', corpo: 'Leia e aceite o termo de responsabilidade para seguir treinando com segurança.', url: '', tag: 'termo' });
    }
  }
  return enviados;
}

async function lembrarHabitos(db, t) {
  const hoje = diaBR(t);
  const docs = (await db.collection('bc_habitos').limit(2000).get()).docs;
  let enviados = 0;
  for (const d of docs) {
    const h = d.data();
    const metas = Array.isArray(h.metas) ? h.metas : [];
    if (!metas.length) continue;
    const feitos = ((h.dias || {})[hoje] || []).filter((id) => metas.some((m) => m.id === id)).length;
    if (feitos >= metas.length) continue;
    const aluno = (await db.collection('bc_diretorio').doc(d.id).get()).data?.() || {};
    if (aluno.coachUid !== h.coachUid) continue; // mudou de coach: metas antigas não valem
    const faltam = metas.length - feitos;
    enviados += await lembrarUmaVez(db, d.id, 'lembrouHabitos', hoje, { titulo: 'Hábitos de hoje ✅', corpo: `${faltam === 1 ? 'Falta 1 hábito' : `Faltam ${faltam} hábitos`} para fechar o dia. Marque em 1 toque.`, url: '', tag: 'habitos' });
  }
  return enviados;
}

/** Chamado a cada bloco de 5 min; só faz algo nos horários certos. */
async function rodarPendencias(db, t, s) {
  const dow = agoraBR(t).getUTCDay();
  const out = {};
  if (s === '10:00' && dow === 0) out.checkin = await lembrarCheckin(db, t).catch((e) => ({ erro: e.message }));
  if (s === '10:00' && dow === 1) out.termo = await lembrarTermo(db, t).catch((e) => ({ erro: e.message }));
  if (s === '20:00') out.habitos = await lembrarHabitos(db, t).catch((e) => ({ erro: e.message }));
  return Object.keys(out).length ? out : undefined;
}

module.exports = { rodarPendencias, lembrarCheckin, lembrarTermo, lembrarHabitos };
