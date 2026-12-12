'use strict';

// NEXIA Body Coach — o negócio do coach, tudo por Pix direto (sem gateway, sem taxa):
// financeiro_ver (12 meses, quem falta pagar), pagamento_lembrar (no app e no celular),
// lembretes automáticos da mensalidade (3 dias antes, no dia, 3 dias depois — pelo cron),
// programas à venda numa loja com link (programa_*, loja_ver público, compra_*): o coach confirma o Pix
// e o programa (ficha + dieta de um modelo) cai no app do comprador, que entra na equipe.
// 3ª leva do compilado (11/12/2026): além do programa, o coach vende aula avulsa em vídeo (B43), vídeo/conteúdo pago (B47)
// e desafio pago (B41: inscrição, meta de treinos no prazo e prêmio que o coach define e entrega). Aula e vídeo não
// colocam o comprador na equipe; o link do vídeo só aparece depois que o coach confirma o Pix.
// Depoimentos (aluno 30+ dias): nota 1–5 e texto até 280, coach aprova antes de aparecer na loja pública.

const { avisar, avisarConversa } = require('./push');

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const par = (a, b) => [a, b].sort().join('__');
const hojeBR = (t = Date.now()) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
const reais = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
const dinheiro = (v) => { const n = Math.round((Number(v) || 0) * 100) / 100; return n >= 0 && n <= 100000 ? n : null; };
const mesesAte = (mes, n) => {
  const [a, m] = mes.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
};
const valorDo = (aluno, pix) => (aluno.valorMensal != null ? Number(aluno.valorMensal) : Number((pix && pix.valor) || 0));

// Situação da mensalidade do aluno neste mês (dias < 0 = atrasado).
function situacaoMes(aluno, pix, t = Date.now()) {
  const hoje = hojeBR(t);
  const mes = hoje.slice(0, 7);
  const p = (aluno.pagamentos || {})[mes] || {};
  const venc = Math.min(28, Math.max(1, Number(pix && pix.vencimento) || 10));
  return { mes, pago: !!p.pago, avisou: !!p.avisou, vencimento: venc, dias: venc - Number(hoje.slice(8, 10)), valor: valorDo(aluno, pix) };
}

// Depoimento: só primeiro nome na tela, e a data em que o aluno entrou para o coach.
const primeiroNome = (nome) => limpa(nome, 60).split(/\s+/)[0] || 'Aluno';
const DIA_MS = 86400000;
function paraMillis(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v > 0 && v < 1e11 ? Math.round(v * 1000) : v;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'string') { const t = Date.parse(v); return Number.isNaN(t) ? null : t; }
  if (typeof v === 'object') {
    if (typeof v.toDate === 'function') { try { const d = v.toDate(); const t = d instanceof Date ? d.getTime() : Date.parse(d); return Number.isNaN(t) ? null : t; } catch { return null; } }
    const seg = v._seconds ?? v.seconds;
    if (typeof seg === 'number') return Math.round(seg * 1000 + (v._nanoseconds ?? v.nanoseconds ?? 0) / 1e6);
  }
  return null;
}
function desdeDoAluno(aluno) {
  if (!aluno || typeof aluno !== 'object') return null;
  const valores = [];
  for (const k of ['desde', 'desdeEm', 'entrouEm', 'entrou_em', 'vinculadoEm', 'vinculoEm', 'dataEntrada', 'inicio', 'criadoEm', 'createdAt', 'em']) {
    const t = paraMillis(aluno[k]);
    if (t != null) valores.push(t);
  }
  const prog = aluno.programa;
  if (prog && typeof prog === 'object') { const t = paraMillis(prog.em ?? prog.desde); if (t != null) valores.push(t); }
  const pags = aluno.pagamentos;
  if (pags && typeof pags === 'object') {
    for (const [mes, p] of Object.entries(pags)) {
      if (p && p.pago) { const t = Date.parse(`${mes}-01T00:00:00Z`); if (!Number.isNaN(t)) valores.push(t); }
    }
  }
  return valores.length ? Math.min(...valores) : null;
}
const alunoAntigo = (aluno, t = Date.now()) => { const d = desdeDoAluno(aluno); return d != null && t - d >= 30 * DIA_MS; };
const depoimentoPublico = (id, d) => ({ id, nome: primeiroNome(d.nome), nota: d.nota, texto: d.texto, em: d.atualizadoEm || d.criadoEm || null });

const msgCobranca = (s, pix, auto) => `🔔 ${auto ? 'Lembrete automático: ' : ''}${s.dias > 0 ? `sua mensalidade de ${reais(s.valor)} vence dia ${s.vencimento}` : s.dias === 0 ? `sua mensalidade de ${reais(s.valor)} vence hoje` : `sua mensalidade de ${reais(s.valor)} venceu dia ${s.vencimento}`}. Pague pelo app em Ferramentas › Mensalidade (Pix para ${pix.nome}). Se já pagou, toque em "Já pagou".`;

async function cobrar(db, coachUid, coach, alunoUid, aluno, auto, t) {
  const s = situacaoMes(aluno, coach.pix, t);
  const texto = msgCobranca(s, coach.pix, auto);
  await db.collection('bc_conversas').doc(par(coachUid, alunoUid)).collection('mensagens').add({ de: coachUid, texto, em: Date.now(), tipo: 'cobranca' });
  await db.collection('bc_diretorio').doc(alunoUid).set({ lembreteMensalidade: hojeBR(t) }, { merge: true });
  await Promise.race([avisar(db, alunoUid, { titulo: 'Mensalidade', corpo: texto.replace(/^🔔 (Lembrete automático: )?/, '').slice(0, 180), url: 'ferramentas/mensalidade', tag: 'mensalidade' }, 'mensalidade').catch(() => 0), new Promise((r) => setTimeout(r, 3000))]);
}

// Cron diário (09:00 de Brasília): lembra quem não pagou, 3 dias antes, no dia e 3 dias depois do vencimento.
async function rodarCobrancas(db, t = Date.now()) {
  const dir = db.collection('bc_diretorio');
  const coaches = await dir.where('papel', '==', 'coach').limit(500).get();
  let lembrados = 0;
  for (const c of coaches.docs) {
    const coach = c.data();
    if (!coach.pix || coach.pix.lembrete === false) continue;
    const alunos = await dir.where('coachUid', '==', c.id).limit(200).get();
    for (const a of alunos.docs) {
      const aluno = a.data();
      const s = situacaoMes(aluno, coach.pix, t);
      if (s.pago || s.avisou || ![3, 0, -3].includes(s.dias) || aluno.lembreteMensalidade === hojeBR(t) || !(s.valor > 0)) continue;
      await cobrar(db, c.id, coach, a.id, aluno, true, t);
      lembrados += 1;
    }
  }
  return { coaches: coaches.docs.length, lembrados };
}

const TIPOS_VENDA = ['programa', 'aula', 'video', 'desafio', 'curso'];
const urlVideo = (v) => { const u = limpa(v, 400); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
function programaLimpo(b) {
  const preco = dinheiro(b.preco);
  const tipo = TIPOS_VENDA.includes(b.tipo) ? b.tipo : 'programa';
  return {
    tipo, video: urlVideo(b.video) || null,
    dias: tipo === 'desafio' ? Math.min(90, Math.max(7, Math.round(Number(b.dias) || 30))) : null,
    metaTreinos: tipo === 'desafio' ? Math.min(90, Math.max(1, Math.round(Number(b.metaTreinos) || 20))) : null,
    premio: tipo === 'desafio' ? limpa(b.premio, 140) : '',
    titulo: limpa(b.titulo, 60), descricao: limpa(b.descricao, 600), preco: preco == null ? 0 : preco,
    semanas: Math.min(52, Math.max(1, Math.round(Number(b.semanas) || 4))), ativo: b.ativo !== false,
    ficha: limpa(b.ficha, 60).replace(/[^a-zA-Z0-9_-]/g, ''), dieta: limpa(b.dieta, 60).replace(/[^a-zA-Z0-9_-]/g, '') || null,
    // Curso (12/12/2026): módulos com aulas em vídeo; quem compra marca o que assistiu e ganha o certificado.
    modulos: tipo === 'curso' ? modulosLimpos(b.modulos) : null,
  };
}
function modulosLimpos(lista) {
  return (Array.isArray(lista) ? lista : []).slice(0, 12).map((m) => ({
    titulo: limpa(m && m.titulo, 60),
    aulas: (Array.isArray(m && m.aulas) ? m.aulas : []).slice(0, 20).map((a) => ({ titulo: limpa(a && a.titulo, 80), video: urlVideo(a && a.video) })).filter((a) => a.titulo && a.video),
  })).filter((m) => m.titulo && m.aulas.length);
}
const totalAulas = (p) => ((p && p.modulos) || []).reduce((n, m) => n + m.aulas.length, 0);
const chavesAulas = (p) => ((p && p.modulos) || []).flatMap((m, i) => m.aulas.map((_, j) => `${i}-${j}`));
const publico = (id, p, modelos) => ({ id, tipo: p.tipo || 'programa', dias: p.dias || null, metaTreinos: p.metaTreinos || null, premio: p.premio || '', temVideo: !!p.video, titulo: p.titulo, descricao: p.descricao, preco: p.preco, semanas: p.semanas, resumo: (modelos[p.ficha] && modelos[p.ficha].resumo) || '', temDieta: !!p.dieta, vendas: p.vendas || 0, ...(p.tipo === 'curso' ? { modulos: (p.modulos || []).map((m) => ({ titulo: m.titulo, aulas: m.aulas.length })) } : {}) });

/** Treinos feitos (dias diferentes) entre dois instantes, para o desafio pago. */
async function treinosEntre(db, uid, inicio, fim) {
  const snap = await db.collection('bodycoach_users').doc(uid).collection('workouts').orderBy('done_at', 'desc').limit(200).get().catch(() => ({ docs: [] }));
  const dias = new Set();
  for (const d of snap.docs) { const t = Date.parse(d.data().done_at); if (t >= inicio && t <= fim) dias.add(hojeBR(t)); }
  return dias.size;
}

async function lojaVer(body, db) {
  const codigo = limpa(body.codigo, 10).toUpperCase();
  if (codigo.length < 4) return [404, { error: 'Loja não encontrada.' }];
  const achados = await db.collection('bc_diretorio').where('codigo', '==', codigo).limit(1).get();
  const c = achados.docs[0];
  if (!c || c.data().papel !== 'coach') return [404, { error: 'Loja não encontrada.' }];
  const snap = await db.collection('bc_programas').where('coachUid', '==', c.id).limit(30).get();
  const progs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.ativo);
  const modelos = {};
  // Aula, vídeo e desafio não têm ficha: o Firestore recusa doc('') e a loja inteira caía (503).
  await Promise.all(progs.filter((p) => p.ficha).map(async (p) => { const m = (await db.collection('bc_modelos').doc(p.ficha).get()).data?.(); if (m) modelos[p.ficha] = m; }));
  const d = c.data();
  // Página pública do coach: só dados que ele mesmo escolheu mostrar (nada de e-mail nem de alunos, só quantos são).
  const alunos = (await db.collection('bc_diretorio').where('coachUid', '==', c.id).limit(500).get().catch(() => ({ docs: [] }))).docs.length;
  const m = d.marca && typeof d.marca === 'object' ? { nome: d.marca.nome || '', cor: d.marca.cor || 'laranja', logo: d.marca.logo || '' } : null;
  const whats = String(d.whats || '').replace(/\D/g, '');
  const coach = { nome: d.nome || 'Coach', foto: d.foto || '', recebePix: !!d.pix, marca: m, bio: limpa(d.bio, 300), whats, alunos, codigo };
  // Depoimentos aprovados pelo coach (só primeiro nome, nunca pendente).
  let depoimentos = [];
  try {
    const snapDep = await db.collection('bc_depoimentos').where('coachUid', '==', c.id).limit(100).get();
    depoimentos = snapDep.docs.map((x) => ({ id: x.id, ...x.data() })).filter((x) => x.aprovado && !x.apagado).sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0)).map((x) => depoimentoPublico(x.id, x));
  } catch { depoimentos = []; }
  const notaMedia = depoimentos.length ? Math.round((depoimentos.reduce((s, x) => s + x.nota, 0) / depoimentos.length) * 10) / 10 : null;
  return [200, { coach, programas: progs.sort((a, b) => a.preco - b.preco).map((p) => publico(p.id, p, modelos)), depoimentos, notaMedia }];
}

async function negocio(body, uid, db, eu, util) {
  const acao = body.acao;
  const dir = db.collection('bc_diretorio');

  if (acao === 'financeiro_ver') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach vê o financeiro.' }];
    const hoje = hojeBR();
    const meses = mesesAte(hoje.slice(0, 7), 12);
    const alunos = (await dir.where('coachUid', '==', uid).limit(200).get()).docs.map((d) => ({ uid: d.id, ...d.data() }));
    const compras = (await db.collection('bc_compras').where('coachUid', '==', uid).limit(500).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    const historico = meses.map((m) => ({
      mes: m,
      mensalidades: Math.round(alunos.reduce((s, a) => s + (((a.pagamentos || {})[m] || {}).pago ? valorDo(a, eu.pix) : 0), 0) * 100) / 100,
      vendas: Math.round(compras.filter((c) => c.status === 'pago' && hojeBR(c.confirmadoEm || c.em).slice(0, 7) === m).reduce((s, c) => s + (c.preco || 0), 0) * 100) / 100,
    }));
    const lista = alunos.map((a) => { const s = situacaoMes(a, eu.pix); return { uid: a.uid, nome: a.nome || 'Aluno', valor: s.valor, pago: s.pago, avisou: s.avisou, dias: s.dias, lembradoHoje: a.lembreteMensalidade === hoje }; })
      .sort((x, y) => Number(x.pago) - Number(y.pago) || x.dias - y.dias || x.nome.localeCompare(y.nome));
    const vendas = compras.filter((c) => c.status !== 'recusado').sort((a, b) => (a.status === 'pago') - (b.status === 'pago') || b.em - a.em).slice(0, 50)
      .map((c) => ({ id: c.id, programa: c.titulo, comprador: c.nome, preco: c.preco, status: c.status, em: c.em }));
    return [200, { hoje, pix: eu.pix || null, historico, alunos: lista, vendas, previsto: Math.round(lista.reduce((s, a) => s + a.valor, 0) * 100) / 100 }];
  }

  if (acao === 'pagamento_lembrar') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach cobra.' }];
    if (!eu.pix) return [409, { error: 'Cadastre a sua chave Pix antes (Mensalidade).' }];
    const alvos = body.todos ? (await dir.where('coachUid', '==', uid).limit(200).get()).docs.map((d) => [d.id, d.data()]) : [[limpa(body.aluno, 128), (await dir.doc(limpa(body.aluno, 128)).get()).data?.()]];
    let lembrados = 0;
    for (const [id, a] of alvos) {
      if (!a || a.coachUid !== uid) continue;
      const s = situacaoMes(a, eu.pix);
      if (s.pago) continue;
      await cobrar(db, uid, eu, id, a, false);
      lembrados += 1;
    }
    return [200, { lembrados }];
  }

  // Pendências do aluno para o Hoje: anamnese e mensalidade (uma chamada só).
  if (acao === 'aluno_pendencias') {
    if (eu.papel !== 'aluno' || !eu.coachUid) return [200, { coach: null, anamnese: null, mensalidade: null }];
    const c = (await dir.doc(eu.coachUid).get()).data?.() || {};
    const s = c.pix ? situacaoMes(eu, c.pix) : null;
    return [200, {
      coach: c.nome || 'Seu coach',
      anamnese: util.situacaoAnamnese(c, eu),
      mensalidade: s && !s.pago && s.valor > 0 && s.dias <= 3 ? { valor: s.valor, vencimento: s.vencimento, dias: s.dias, avisou: s.avisou } : null,
    }];
  }

  // ── Depoimentos sobre o coach (aluno 30+ dias, coach aprova antes da loja) ──
  if (acao === 'depoimento_salvar' || acao === 'depoimento_apagar' || acao === 'depoimento_meu') {
    const coachUid = limpa(body.coachUid || body.coach || body.com, 128);
    if (!coachUid) return [400, { error: 'Falta o coach.' }];
    if (eu.papel === 'coach') return [403, { error: 'Conta de coach não deixa depoimento.' }];
    let alunoEu = eu;
    try {
      const docAluno = (await dir.doc(uid).get()).data?.();
      if (docAluno) alunoEu = { ...docAluno, ...eu, coachUid: eu.coachUid || docAluno.coachUid, nome: eu.nome || docAluno.nome };
    } catch { alunoEu = eu; }
    if (!alunoEu.coachUid || alunoEu.coachUid !== coachUid) return [403, { error: 'Você só pode avaliar o seu coach.' }];
    const ref = db.collection('bc_depoimentos').doc(par(coachUid, uid));
    const atual = (await ref.get()).data?.() || null;
    if (atual && atual.alunoUid && atual.alunoUid !== uid) return [403, { error: 'Este depoimento não é seu.' }];
    if (acao === 'depoimento_meu') {
      if (!atual || atual.apagado) return [200, { depoimento: null }];
      return [200, { depoimento: { id: ref.id, coachUid, nome: primeiroNome(atual.nome), nota: atual.nota, texto: atual.texto, aprovado: !!atual.aprovado, em: atual.atualizadoEm || atual.criadoEm || null } }];
    }
    if (acao === 'depoimento_apagar') {
      if (!atual || atual.apagado) return [404, { error: 'Depoimento não encontrado.' }];
      if (typeof ref.delete === 'function') await ref.delete(); else await ref.set({ apagado: true, atualizadoEm: Date.now() }, { merge: true });
      return [200, { ok: true }];
    }
    if (!alunoAntigo(alunoEu)) return [403, { error: 'Você precisa estar com o coach há 30 dias para deixar depoimento.' }];
    const nota = Math.round(Number(body.nota));
    const texto = limpa(body.texto, 1000);
    if (!(nota >= 1 && nota <= 5)) return [400, { error: 'Dê uma nota de 1 a 5.' }];
    if (!texto) return [400, { error: 'Escreva o depoimento.' }];
    if (texto.length > 280) return [400, { error: 'Depoimento até 280 caracteres.' }];
    const agora = Date.now();
    const docDep = { coachUid, alunoUid: uid, nome: primeiroNome(alunoEu.nome), nota, texto, aprovado: false, apagado: false, criadoEm: (atual && atual.criadoEm) || agora, atualizadoEm: agora };
    await ref.set(docDep, { merge: true });
    return [200, { ok: true, depoimento: { id: ref.id, coachUid, nome: docDep.nome, nota, texto, aprovado: false, em: agora } }];
  }

  if (acao === 'depoimentos_pendentes' || acao === 'depoimento_aprovar') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach aprova depoimentos.' }];
    if (acao === 'depoimentos_pendentes') {
      let lista = [];
      try {
        const snap = await db.collection('bc_depoimentos').where('coachUid', '==', uid).limit(100).get();
        lista = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => !d.aprovado && !d.apagado).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0)).map((d) => ({ id: d.id, coachUid: d.coachUid, nome: primeiroNome(d.nome), nota: d.nota, texto: d.texto, aprovado: false, em: d.criadoEm || d.atualizadoEm || null }));
      } catch { lista = []; }
      return [200, { depoimentos: lista }];
    }
    let id = limpa(body.id || body.depoimento, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id && body.aluno) id = par(uid, limpa(body.aluno, 128));
    const ref = db.collection('bc_depoimentos').doc(id);
    const atual = id ? (await ref.get()).data?.() : null;
    if (!atual || atual.coachUid !== uid || atual.apagado) return [404, { error: 'Depoimento não encontrado.' }];
    if (body.ok === false) {
      if (typeof ref.delete === 'function') await ref.delete(); else await ref.set({ apagado: true, atualizadoEm: Date.now() }, { merge: true });
      return [200, { ok: true, aprovado: false }];
    }
    await ref.set({ aprovado: true, aprovadoEm: Date.now(), atualizadoEm: Date.now() }, { merge: true });
    return [200, { ok: true, aprovado: true }];
  }

  // ── Programas à venda ──
  const programas = db.collection('bc_programas');
  if (acao === 'programa_listar' || acao === 'programa_salvar' || acao === 'programa_apagar') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach vende programas.' }];
    if (acao === 'programa_listar') {
      const snap = await programas.where('coachUid', '==', uid).limit(30).get();
      return [200, { programas: snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.em - a.em), codigo: eu.codigo, recebePix: !!eu.pix }];
    }
    const id = limpa(body.id, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const atual = id ? (await programas.doc(id).get()).data?.() : null;
    if (id && (!atual || atual.coachUid !== uid)) return [404, { error: 'Programa não encontrado.' }];
    if (acao === 'programa_apagar') { await programas.doc(id).set({ ativo: false, apagado: true }, { merge: true }); return [200, { ok: true }]; }
    const p = programaLimpo(body);
    if (p.titulo.length < 3) return [400, { error: 'Dê um nome ao programa.' }];
    if (!(p.preco > 0)) return [400, { error: 'Coloque o preço.' }];
    if ((p.tipo === 'aula' || p.tipo === 'video') && !p.video) return [400, { error: 'Cole o link do vídeo (YouTube não listado, Vimeo ou Drive).' }];
    if (p.tipo === 'curso' && !totalAulas(p)) return [400, { error: 'Monte pelo menos um módulo com uma aula (título e link do vídeo).' }];
    if (p.tipo === 'desafio' && p.premio.length < 3) return [400, { error: 'Diga o prêmio de quem completar o desafio.' }];
    if (p.tipo === 'desafio' && p.metaTreinos > p.dias) return [400, { error: 'A meta de treinos não pode passar os dias do desafio.' }];
    const mf = p.ficha ? (await db.collection('bc_modelos').doc(p.ficha).get()).data?.() : null;
    if (p.tipo === 'programa' && (!mf || mf.coachUid !== uid || mf.tipo !== 'ficha')) return [400, { error: 'Escolha a ficha (um modelo seu).' }];
    if (p.ficha && (!mf || mf.coachUid !== uid || mf.tipo !== 'ficha')) return [400, { error: 'Ficha inválida.' }];
    if (p.dieta) { const md = (await db.collection('bc_modelos').doc(p.dieta).get()).data?.(); if (!md || md.coachUid !== uid || md.tipo !== 'dieta') return [400, { error: 'Dieta inválida.' }]; }
    const doc = { ...p, coachUid: uid, em: atual ? atual.em : Date.now(), atualizado: Date.now(), vendas: atual ? atual.vendas || 0 : 0 };
    if (atual) { await programas.doc(id).set(doc, { merge: true }); return [200, { id }]; }
    const ativos = (await programas.where('coachUid', '==', uid).limit(31).get()).docs.filter((d) => !d.data().apagado);
    if (ativos.length >= 30) return [409, { error: 'Máximo de 30 programas.' }];
    const r = await programas.add(doc);
    return [200, { id: r.id }];
  }

  const compras = db.collection('bc_compras');
  if (acao === 'compra_criar') {
    const pid = limpa(body.programa, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const p = pid ? (await programas.doc(pid).get()).data?.() : null;
    if (!p || !p.ativo) return [404, { error: 'Este programa não está mais à venda.' }];
    if (p.coachUid === uid) return [400, { error: 'Este programa é seu.' }];
    if (eu.papel === 'coach') return [403, { error: 'Contas de coach não compram programas. Use uma conta de aluno.' }];
    if ((p.tipo || 'programa') === 'programa' && eu.coachUid && eu.coachUid !== p.coachUid) return [409, { error: 'Você já é aluno de outro coach. Fale com ele antes de comprar.' }];
    const c = (await dir.doc(p.coachUid).get()).data?.() || {};
    if (!c.pix) return [409, { error: 'Este coach ainda não recebe por Pix no app.' }];
    const minhas = (await compras.where('comprador', '==', uid).limit(50).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    const aberta = minhas.find((x) => x.programa === pid && (x.status === 'pendente' || x.status === 'avisou'));
    const perfil = eu.nome ? null : (await db.collection('bodycoach_users').doc(uid).collection('profile').doc('main').get().catch(() => null))?.data?.();
    const nome = eu.nome || limpa(perfil && (perfil.full_name || (perfil.onboarding && perfil.onboarding.name)), 60) || 'Aluno';
    const compra = aberta || { programa: pid, tipo: p.tipo || 'programa', titulo: p.titulo, preco: p.preco, coachUid: p.coachUid, comprador: uid, nome, status: 'pendente', em: Date.now() };
    const id = aberta ? aberta.id : (await compras.add(compra)).id;
    if (!aberta) await avisar(db, p.coachUid, { titulo: '💰 Nova compra', corpo: `${compra.nome} quer o programa “${p.titulo}” (${reais(p.preco)}). Confira o Pix e confirme no Financeiro.`, url: 'coach/financeiro', tag: 'venda' }).catch(() => 0);
    const pix = { tipo: c.pix.tipo, chave: c.pix.chave, nome: c.pix.nome, cidade: c.pix.cidade };
    return [200, { compra: { id, ...compra }, pix, coach: c.nome || 'Coach' }];
  }
  if (acao === 'compra_avisar') {
    const id = limpa(body.id, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const x = id ? (await compras.doc(id).get()).data?.() : null;
    if (!x || x.comprador !== uid) return [404, { error: 'Compra não encontrada.' }];
    if (x.status === 'pendente') {
      await compras.doc(id).set({ status: 'avisou', avisouEm: Date.now() }, { merge: true });
      await avisar(db, x.coachUid, { titulo: '💸 Pix de programa', corpo: `${x.nome} disse que pagou “${x.titulo}” (${reais(x.preco)}). Confira no banco e confirme no Financeiro.`, url: 'coach/financeiro', tag: 'venda' }).catch(() => 0);
    }
    return [200, { status: x.status === 'pendente' ? 'avisou' : x.status }];
  }
  if (acao === 'compras_minhas') {
    const snap = await compras.where('comprador', '==', uid).limit(50).get();
    const lista = await Promise.all(snap.docs.map(async (d) => {
      const x = d.data(); const tipo = x.tipo || 'programa';
      const item = { id: d.id, programa: x.programa, tipo, titulo: x.titulo, preco: x.preco, status: x.status, em: x.em };
      if (x.status === 'pago' && (tipo === 'aula' || tipo === 'video')) item.video = ((await programas.doc(x.programa).get()).data?.() || {}).video || null;
      if (x.status === 'pago' && tipo === 'curso') {
        const pr = (await programas.doc(x.programa).get()).data?.() || {};
        const validas = new Set(chavesAulas(pr));
        item.curso = { modulos: pr.modulos || [], feitas: (x.feitas || []).filter((k) => validas.has(k)), total: validas.size, coach: ((await db.collection('bc_diretorio').doc(pr.coachUid || x.coachUid).get()).data?.() || {}).nome || '', concluido: x.concluido || null };
      }
      if (x.status === 'pago' && tipo === 'desafio' && x.desafio) item.desafio = { ...x.desafio, feitos: await treinosEntre(db, uid, x.desafio.inicio, x.desafio.fim) };
      return item;
    }));
    return [200, { compras: lista }];
  }
  // Curso: quem comprou marca (ou desmarca) uma aula como assistida.
  if (acao === 'curso_marcar') {
    const id = limpa(body.compra, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const x = id ? (await compras.doc(id).get()).data?.() : null;
    if (!x || x.comprador !== uid || x.status !== 'pago' || x.tipo !== 'curso') return [404, { error: 'Curso não encontrado.' }];
    const pr = (await programas.doc(x.programa).get()).data?.() || {};
    const validas = chavesAulas(pr);
    const aula = limpa(body.aula, 8);
    if (!validas.includes(aula)) return [400, { error: 'Aula inválida.' }];
    const feitas = new Set((x.feitas || []).filter((k) => validas.includes(k)));
    if (body.feita === false) feitas.delete(aula); else feitas.add(aula);
    await compras.doc(id).set({ feitas: [...feitas], ...(feitas.size === validas.length && !x.concluido ? { concluido: Date.now() } : {}) }, { merge: true });
    return [200, { feitas: [...feitas], total: validas.length, concluido: feitas.size === validas.length ? (x.concluido || Date.now()) : null }];
  }
  // B41: quem está no desafio pago e quem já completou (o coach entrega o prêmio).
  if (acao === 'desafio_participantes') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach vê os participantes.' }];
    const pid = limpa(body.programa, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const p = pid ? (await programas.doc(pid).get()).data?.() : null;
    if (!p || p.coachUid !== uid || p.tipo !== 'desafio') return [404, { error: 'Desafio não encontrado.' }];
    const pagos = (await compras.where('programa', '==', pid).limit(300).get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.status === 'pago' && x.desafio);
    const participantes = await Promise.all(pagos.map(async (x) => { const feitos = await treinosEntre(db, x.comprador, x.desafio.inicio, x.desafio.fim); return { compra: x.id, nome: x.nome, feitos, meta: x.desafio.meta, completou: feitos >= x.desafio.meta, acabou: Date.now() > x.desafio.fim, premioEntregue: !!x.premioEntregue }; }));
    return [200, { titulo: p.titulo, premio: p.premio, participantes: participantes.sort((a, b) => b.feitos - a.feitos) }];
  }
  if (acao === 'desafio_premio_entregue') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach marca.' }];
    const id = limpa(body.compra, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const x = id ? (await compras.doc(id).get()).data?.() : null;
    if (!x || x.coachUid !== uid || !x.desafio) return [404, { error: 'Inscrição não encontrada.' }];
    await compras.doc(id).set({ premioEntregue: body.ok !== false }, { merge: true });
    return [200, { ok: true }];
  }
  if (acao === 'compra_confirmar') {
    if (eu.papel !== 'coach') return [403, { error: 'Só o coach confirma.' }];
    const id = limpa(body.id, 60).replace(/[^a-zA-Z0-9_-]/g, '');
    const x = id ? (await compras.doc(id).get()).data?.() : null;
    if (!x || x.coachUid !== uid) return [404, { error: 'Venda não encontrada.' }];
    if (x.status === 'pago' || x.status === 'recusado') return [409, { error: 'Esta venda já foi resolvida.' }];
    if (!body.ok) {
      await compras.doc(id).set({ status: 'recusado', confirmadoEm: Date.now() }, { merge: true });
      await avisar(db, x.comprador, { titulo: 'Compra não confirmada', corpo: `${eu.nome || 'O coach'} não encontrou o Pix de “${x.titulo}”. Fale com ele.`, url: '', tag: 'venda' }).catch(() => 0);
      return [200, { status: 'recusado' }];
    }
    const tipoX = x.tipo || 'programa';
    if (tipoX !== 'programa') {
      const p = (await programas.doc(x.programa).get()).data?.() || {};
      const extra = tipoX === 'desafio' ? { desafio: { inicio: Date.now(), fim: Date.now() + (p.dias || 30) * 86400000, meta: p.metaTreinos || 20, premio: p.premio || '' } } : {};
      await compras.doc(id).set({ status: 'pago', confirmadoEm: Date.now(), ...extra }, { merge: true });
      await programas.doc(x.programa).set({ vendas: (p.vendas || 0) + 1 }, { merge: true });
      const corpo = tipoX === 'desafio' ? `Inscrição confirmada no desafio “${x.titulo}”: ${extra.desafio.meta} treinos em ${p.dias || 30} dias. Bora!` : `Pagamento confirmado: “${x.titulo}” já está em Minhas compras.`;
      await avisar(db, x.comprador, { titulo: '🎉 Pagamento confirmado', corpo, url: 'loja', tag: 'venda' }).catch(() => 0);
      return [200, { status: 'pago' }];
    }
    const comprador = (await dir.doc(x.comprador).get()).data?.() || null;
    if (comprador && comprador.coachUid && comprador.coachUid !== uid) return [409, { error: 'O comprador entrou na equipe de outro coach. Devolva o Pix.' }];
    if (comprador && comprador.papel === 'coach') return [409, { error: 'O comprador é uma conta de coach.' }];
    // entra na equipe (a conversa passa a funcionar) e recebe a ficha e a dieta do programa
    await dir.doc(x.comprador).set({ papel: 'aluno', nome: (comprador && comprador.nome) || x.nome, coachUid: uid, programa: { id: x.programa, titulo: x.titulo, em: Date.now() } }, { merge: true });
    const p = (await programas.doc(x.programa).get()).data?.() || {};
    const mf = p.ficha ? (await db.collection('bc_modelos').doc(p.ficha).get()).data?.() : null;
    if (mf && mf.coachUid === uid) await util.gravarPrescricao(x.comprador, 'ficha', { ...mf.dados, nome: x.titulo });
    const md = p.dieta ? (await db.collection('bc_modelos').doc(p.dieta).get()).data?.() : null;
    if (md && md.coachUid === uid) await util.gravarPrescricao(x.comprador, 'dieta', { ...md.dados, arquivo: `Plano de ${eu.nome || 'seu coach'}`, importado_em: new Date().toISOString(), do_coach: true });
    await compras.doc(id).set({ status: 'pago', confirmadoEm: Date.now() }, { merge: true });
    await programas.doc(x.programa).set({ vendas: (p.vendas || 0) + 1 }, { merge: true });
    const texto = `🎉 Pagamento confirmado! O programa “${x.titulo}” já está no seu app. Qualquer dúvida, é só falar aqui.`;
    await db.collection('bc_conversas').doc(par(uid, x.comprador)).collection('mensagens').add({ de: uid, texto, em: Date.now() });
    await avisarConversa(db, x.comprador, eu.nome, texto);
    return [200, { status: 'pago' }];
  }
  return null;
}

module.exports = { negocio, lojaVer, rodarCobrancas, situacaoMes, alunoAntigo, desdeDoAluno, primeiroNome };
