'use strict';

// NEXIA Body Coach — check-in semanal (12/12/2026): o coach monta as perguntas (peso, sono, fome, dieta, treino,
// energia, texto livre) e todo aluno responde uma vez por semana. O coach vê quem respondeu e o histórico.
// Grátis: bc_checkin_cfg (um doc por coach) e bc_checkins (um doc por aluno e semana).

const { avisarConversa } = require('./push');

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const hojeBR = (t = Date.now()) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
const semanaDe = (data) => { const t = Date.parse(`${data}T12:00:00Z`); const d = new Date(t).getUTCDay(); return new Date(t - ((d + 6) % 7) * 86400000).toISOString().slice(0, 10); };
const TIPOS = ['nota', 'numero', 'texto'];
const PADRAO = [
  { id: 'peso', texto: 'Seu peso hoje (kg)', tipo: 'numero' },
  { id: 'sono', texto: 'Como foi o sono?', tipo: 'nota' },
  { id: 'dieta', texto: 'Quanto seguiu a dieta?', tipo: 'nota' },
  { id: 'treino', texto: 'Quanto seguiu o treino?', tipo: 'nota' },
  { id: 'energia', texto: 'Energia na semana', tipo: 'nota' },
  { id: 'fome', texto: 'Fome na semana (1 = pouca, 5 = muita)', tipo: 'nota' },
  { id: 'dor', texto: 'Alguma dor ou incômodo?', tipo: 'texto' },
  { id: 'recado', texto: 'Recado para o coach', tipo: 'texto' },
];

function perguntasLimpas(lista) {
  const vistos = new Set();
  return (Array.isArray(lista) ? lista : []).slice(0, 12).map((p) => ({
    id: limpa(p && p.id, 16).replace(/[^a-z0-9_]/gi, '') || Math.random().toString(36).slice(2, 10),
    texto: limpa(p && p.texto, 80),
    tipo: TIPOS.includes(p && p.tipo) ? p.tipo : 'texto',
  })).filter((p) => p.texto && !vistos.has(p.id) && vistos.add(p.id));
}

function respostasLimpas(perguntas, r) {
  const out = {};
  for (const p of perguntas) {
    const v = r && r[p.id];
    if (p.tipo === 'nota') { const n = Math.round(Number(v)); if (n >= 1 && n <= 5) out[p.id] = n; }
    else if (p.tipo === 'numero') { const n = Number(String(v ?? '').replace(',', '.')); if (Number.isFinite(n) && n > 0 && n < 1000) out[p.id] = Math.round(n * 10) / 10; }
    else { const t = limpa(v, 500); if (t) out[p.id] = t; }
  }
  return out;
}

async function checkin(body, uid, db, eu) {
  const acao = body.acao;
  if (!['checkin_config_ver', 'checkin_config_salvar', 'checkin_meu', 'checkin_responder', 'checkin_painel', 'checkin_do_aluno'].includes(acao)) return null;
  const cfgCol = db.collection('bc_checkin_cfg');
  const col = db.collection('bc_checkins');
  const dir = db.collection('bc_diretorio');
  const semana = semanaDe(hojeBR());
  const cfgDe = async (coachUid) => { const c = (await cfgCol.doc(coachUid).get()).data?.(); return c && Array.isArray(c.perguntas) ? c : null; };

  // ── Aluno ──
  if (acao === 'checkin_meu' || acao === 'checkin_responder') {
    if (!eu || eu.papel !== 'aluno' || !eu.coachUid) return [200, { perguntas: [], respondido: false }];
    const cfg = await cfgDe(eu.coachUid);
    if (!cfg || !cfg.ativo || !cfg.perguntas.length) return [200, { perguntas: [], respondido: false }];
    const ref = col.doc(`${uid}__${semana}`);
    if (acao === 'checkin_responder') {
      const respostas = respostasLimpas(cfg.perguntas, body.respostas);
      if (!Object.keys(respostas).length) return [400, { error: 'Responda pelo menos uma pergunta.' }];
      await ref.set({ coachUid: eu.coachUid, aluno: uid, semana, respostas, em: Date.now() });
      await avisarConversa(db, eu.coachUid, eu.nome || 'Aluno', `📋 ${eu.nome || 'Um aluno'} respondeu o check-in da semana.`).catch(() => {});
      return [200, { respondido: true, respostas }];
    }
    const atual = (await ref.get()).data?.();
    return [200, { perguntas: cfg.perguntas, respondido: !!atual, respostas: atual ? atual.respostas : {}, semana }];
  }

  // ── Coach ──
  if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach.' }];
  if (acao === 'checkin_config_ver') {
    const cfg = await cfgDe(uid);
    return [200, { ativo: !!(cfg && cfg.ativo), perguntas: cfg ? cfg.perguntas : PADRAO, padrao: !cfg }];
  }
  if (acao === 'checkin_config_salvar') {
    const perguntas = perguntasLimpas(body.perguntas);
    if (body.ativo !== false && !perguntas.length) return [400, { error: 'Ponha pelo menos uma pergunta.' }];
    await cfgCol.doc(uid).set({ ativo: body.ativo !== false, perguntas, em: Date.now() });
    return [200, { ativo: body.ativo !== false, perguntas }];
  }
  const alunos = (await dir.where('coachUid', '==', uid).limit(500).get().catch(() => ({ docs: [] }))).docs.map((d) => ({ uid: d.id, nome: limpa(d.data().nome, 60) || 'Aluno' }));
  if (acao === 'checkin_painel') {
    const desta = (await col.where('coachUid', '==', uid).limit(2000).get().catch(() => ({ docs: [] }))).docs.map((d) => d.data()).filter((x) => x.semana === semana);
    const resp = new Map(desta.map((x) => [x.aluno, x]));
    const lista = alunos.map((a) => ({ ...a, respondeu: resp.has(a.uid), em: resp.get(a.uid)?.em || null })).sort((x, y) => Number(x.respondeu) - Number(y.respondeu) || x.nome.localeCompare(y.nome));
    return [200, { semana, alunos: lista, responderam: desta.length }];
  }
  // checkin_do_aluno: últimas 8 semanas de um aluno.
  const alvo = limpa(body.aluno, 80);
  if (!alunos.some((a) => a.uid === alvo)) return [403, { error: 'Esse aluno não é seu.' }];
  const cfg = await cfgDe(uid);
  const hist = (await col.where('aluno', '==', alvo).limit(200).get().catch(() => ({ docs: [] }))).docs.map((d) => d.data())
    .filter((x) => x.coachUid === uid).sort((a, b) => b.semana.localeCompare(a.semana)).slice(0, 8)
    .map(({ semana: s, respostas, em }) => ({ semana: s, respostas, em }));
  return [200, { perguntas: cfg ? cfg.perguntas : PADRAO, historico: hist }];
}

module.exports = { checkin, semanaDe, perguntasLimpas, respostasLimpas, PADRAO };
