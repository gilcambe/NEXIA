'use strict';

// NEXIA Body Coach — lembretes no celular pelo robô de 5 em 5 minutos (cron grátis do Cloudflare):
// hora do treino (só se ainda não treinou hoje), refeição e beber água. Lê só quem tem lembrete neste horário.

const { avisar, prefsLimpas, horariosDe, slot, horaAviso } = require('./push');
const { rodarCobrancas } = require('./negocio');

// Teste grátis/plano acabando: aviso no celular 3 dias antes e 1 dia antes (às 09:00).
async function avisarFimDoAcesso(db, t) {
  let enviados = 0;
  for (const [falta, quando] of [[3, 'em 3 dias'], [1, 'amanhã']]) {
    const snap = await db.collection('bc_acesso').where('fimDia', '==', diaBR(t + falta * 86400000)).limit(300).get();
    for (const d of snap.docs) {
      if (d.data().isento) continue;
      enviados += await avisar(db, d.id, { titulo: `Seu acesso acaba ${quando}`, corpo: 'Toque para ver como continuar usando o Body Coach.', url: 'acesso', tag: 'acesso' }, 'acesso');
    }
  }
  return enviados;
}

const agoraBR = (t) => new Date(t - 3 * 3600000);
const diaBR = (t) => agoraBR(t).toISOString().slice(0, 10);

// B37: às 22:00, quem tinha treino hoje e não treinou ganha o treino remarcado para amanhã; o coach fica sabendo.
async function remarcarFaltas(db, t = Date.now()) {
  const hoje = diaBR(t); const amanha = diaBR(t + 86400000); const dow = agoraBR(t).getUTCDay();
  const snap = await db.collection('bc_push').where('treinoRemarcar', '==', true).limit(300).get();
  let remarcados = 0;
  for (const doc of snap.docs) {
    const d = doc.data(); const prefs = prefsLimpas(d.prefs);
    if (!prefs.treino.ativo || !(prefs.treino.dias.includes(dow) || d.remarcadoPara === hoje) || d.remarcouEm === hoje) continue;
    const eu = (await db.collection('bc_diretorio').doc(doc.id).get().catch(() => null))?.data?.() || {};
    if (Number(eu.ultimoTreino) && diaBR(Number(eu.ultimoTreino)) === hoje) continue;
    await db.collection('bc_push').doc(doc.id).set({ remarcadoPara: amanha, remarcouEm: hoje }, { merge: true });
    await avisar(db, doc.id, { titulo: 'Treino remarcado 📅', corpo: `Hoje não deu? Remarquei para amanhã às ${prefs.treino.hora}.`, url: 'workout', tag: 'treino' }, 'treino');
    if (eu.coachUid) await avisar(db, eu.coachUid, { titulo: 'Aluno faltou ao treino', corpo: `${eu.nome || 'Um aluno'} não treinou hoje; remarquei para amanhã.`, url: 'coach/presenca', tag: 'falta' }).catch(() => 0);
    remarcados += 1;
  }
  return remarcados;
}

async function rodarLembretes(db, t = Date.now()) {
  const br = agoraBR(t);
  const s = slot(`${String(br.getUTCHours()).padStart(2, '0')}:${String(br.getUTCMinutes()).padStart(2, '0')}`);
  const hoje = diaBR(t);
  const marca = `${hoje} ${s}`;
  // Mensalidade: uma vez por dia, às 09:00 de Brasília.
  const cobrancas = s === '09:00' ? await rodarCobrancas(db, t).catch((e) => ({ erro: e.message })) : undefined;
  const fimDoAcesso = s === '09:00' ? await avisarFimDoAcesso(db, t).catch((e) => ({ erro: e.message })) : undefined;
  const remarcados = s === '22:00' ? await remarcarFaltas(db, t).catch((e) => ({ erro: e.message })) : undefined;
  const volta = s === '18:00' ? await require('./voltar').avisarQuemSumiu(db, t).catch((e) => ({ erro: e.message })) : undefined;
  const pendencias = await require('./pendencias').rodarPendencias(db, t, s).catch((e) => ({ erro: e.message }));
  const snap = await db.collection('bc_push').where('horarios', 'array-contains', s).limit(300).get();
  let enviados = 0;
  for (const doc of snap.docs) {
    const d = doc.data();
    if (d.ultimoLembrete === marca) continue; // o robô rodou duas vezes no mesmo bloco
    const prefs = prefsLimpas(d.prefs);
    if (!horariosDe(prefs).includes(s)) continue;
    await db.collection('bc_push').doc(doc.id).set({ ultimoLembrete: marca }, { merge: true });
    const diaDeTreino = prefs.treino.dias.includes(br.getUTCDay()) || d.remarcadoPara === hoje;
    if (prefs.treino.ativo && diaDeTreino && slot(horaAviso(prefs.treino)) === s) {
      const eu = (await db.collection('bc_diretorio').doc(doc.id).get().catch(() => null))?.data?.() || {};
      const ultimo = Number(eu.ultimoTreino) || 0;
      if (!ultimo || diaBR(ultimo) !== hoje) {
        const corpo = d.remarcadoPara === hoje ? `Treino remarcado para hoje às ${prefs.treino.hora}. Bora?` : prefs.treino.antes ? `Seu treino é às ${prefs.treino.hora}. Separe a roupa!` : 'O seu treino de hoje está pronto. Bora?';
        enviados += await avisar(db, doc.id, { titulo: 'Hora do treino 💪', corpo, url: 'workout', tag: 'treino', urgente: true }, 'treino');
        continue; // não manda água e treino juntos
      }
    }
    if (prefs.refeicao.ativo && prefs.refeicao.horas.some((x) => slot(x) === s)) {
      enviados += await avisar(db, doc.id, { titulo: 'Hora da refeição 🍽️', corpo: 'Registre em 1 toque: repita ontem ou uma favorita.', url: 'nutrition', tag: 'refeicao' }, 'refeicao');
      continue; // não manda água e refeição juntos
    }
    if (prefs.agua.ativo && horariosDe({ ...prefs, treino: { ativo: false }, refeicao: { ativo: false, horas: [] } }).includes(s)) enviados += await avisar(db, doc.id, { titulo: 'Hora de beber água 💧', corpo: 'Um copo agora. Toque para marcar.', url: 'nutrition', tag: 'agua' }, 'agua');
  }
  return { slot: s, pessoas: snap.docs.length, enviados, cobrancas, fimDoAcesso, volta, remarcados, pendencias };
}

module.exports = { rodarLembretes, avisarFimDoAcesso, remarcarFaltas };
