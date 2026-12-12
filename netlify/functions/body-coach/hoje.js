'use strict';

// NEXIA Body Coach — "Hoje" do coach (12/12/2026): junta numa resposta só o que estava espalhado em 5 telas:
// horários de hoje, quem não respondeu o check-in da semana, quem não aceitou o termo, hábitos abaixo de 50%
// e sinais por aluno (check-in com nota baixa, dor relatada, hábitos fracos) para a previsão de desistência.
// Só leitura: não grava nada e não avisa ninguém.

const { proximos } = require('./horarios');
const { semanaDe } = require('./checkin');
const { adesao } = require('./habitos');

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const hojeBR = (t = Date.now()) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
const somaDias = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Notas de 1 a 5 em que "baixo" é ruim. A fome fica de fora (5 = muita fome, a direção é outra).
const NOTAS_RUINS_SE_BAIXAS = ['sono', 'dieta', 'treino', 'energia'];

/** Sinais de um check-in: notas baixas (1 ou 2) e dor relatada. */
function sinaisCheckin(respostas) {
  const r = respostas || {};
  const baixas = NOTAS_RUINS_SE_BAIXAS.filter((id) => typeof r[id] === 'number' && r[id] <= 2);
  const dor = typeof r.dor === 'string' && r.dor.trim().length > 0 && !/^(n[aã]o|nada|nenhum[a]?|sem dor|-)\.?$/i.test(r.dor.trim());
  return { baixas, dor };
}

async function hoje(body, uid, db, eu) {
  if (body.acao !== 'coach_hoje') return null;
  if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach.' }];
  const lista = async (col, campo) => (await db.collection(col).where(campo, '==', uid).limit(2000).get().catch(() => ({ docs: [] }))).docs;
  const dia = hojeBR();
  const semana = semanaDe(dia);
  const semanaPassada = semanaDe(somaDias(dia, -7));

  const alunos = (await lista('bc_diretorio', 'coachUid')).map((d) => ({ uid: d.id, nome: limpa(d.data().nome, 60) || 'Aluno' }));
  const nome = new Map(alunos.map((a) => [a.uid, a.nome]));

  // Horários de hoje (sem os cancelados).
  const agenda = (await db.collection('bc_horarios').doc(uid).get()).data?.() || {};
  const horarios = proximos(agenda, dia, 1).filter((h) => !h.cancelado)
    .map(({ hora, duracao, local, alunoUid }) => ({ hora, duracao, local: local || '', aluno: alunoUid ? nome.get(alunoUid) || 'Aluno' : '' }));

  // Check-in: quem falta nesta semana e os sinais da última resposta (esta semana ou a passada).
  const cfg = (await db.collection('bc_checkin_cfg').doc(uid).get()).data?.();
  const checkinAtivo = !!(cfg && cfg.ativo && Array.isArray(cfg.perguntas) && cfg.perguntas.length);
  const respostas = (await lista('bc_checkins', 'coachUid')).map((d) => d.data()).filter((x) => x.semana === semana || x.semana === semanaPassada);
  const desta = new Set(respostas.filter((x) => x.semana === semana).map((x) => x.aluno));
  const ultima = new Map();
  for (const x of respostas.sort((a, b) => a.semana.localeCompare(b.semana))) ultima.set(x.aluno, x);

  // Termo: pendente ou versão antiga.
  const termoDoc = (await db.collection('bc_termos').doc(uid).get()).data?.();
  const termoAtivo = !!(termoDoc && termoDoc.ativo && termoDoc.texto);
  const aceites = new Map((await lista('bc_termo_aceites', 'coachUid')).map((d) => [d.data().aluno, d.data().versao]));

  // Hábitos: adesão dos últimos 7 dias de quem tem metas deste coach.
  const habitos = new Map((await lista('bc_habitos', 'coachUid')).map((d) => [d.id, adesao(d.data(), 7, dia)]).filter(([, v]) => v != null));

  const sinais = {};
  for (const a of alunos) {
    const s = {};
    const u = ultima.get(a.uid);
    if (u) { const c = sinaisCheckin(u.respostas); if (c.baixas.length) s.notasBaixas = c.baixas; if (c.dor) s.dor = true; }
    if (habitos.has(a.uid)) s.habitos7 = habitos.get(a.uid);
    if (checkinAtivo && !desta.has(a.uid)) s.semCheckin = true;
    if (Object.keys(s).length) sinais[a.uid] = s;
  }

  const ordem = (x, y) => x.nome.localeCompare(y.nome);
  return [200, {
    hoje: dia,
    horarios,
    checkin: { ativo: checkinAtivo, faltam: checkinAtivo ? alunos.filter((a) => !desta.has(a.uid)).sort(ordem) : [], responderam: desta.size },
    termo: { ativo: termoAtivo, pendentes: termoAtivo ? alunos.filter((a) => aceites.get(a.uid) !== termoDoc.versao).map((a) => ({ ...a, antigo: aceites.has(a.uid) })).sort(ordem) : [] },
    habitosBaixos: alunos.filter((a) => habitos.has(a.uid) && habitos.get(a.uid) < 50).map((a) => ({ ...a, adesao7: habitos.get(a.uid) })).sort((x, y) => x.adesao7 - y.adesao7),
    alertasCheckin: alunos.filter((a) => sinais[a.uid] && (sinais[a.uid].notasBaixas || sinais[a.uid].dor)).map((a) => ({ ...a, notasBaixas: sinais[a.uid].notasBaixas || [], dor: !!sinais[a.uid].dor })),
    sinais,
  }];
}

module.exports = { hoje, sinaisCheckin };
