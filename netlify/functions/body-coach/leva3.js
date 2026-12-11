'use strict';

// NEXIA Body Coach — 3ª leva do compilado (11/12/2026). Tudo grátis, sem gateway: o dinheiro vai por Pix direto.
// B42 produtos no fim do treino: os links de afiliado do próprio coach (ou o catálogo do app, com o afiliado da NEXIA).
// B45 parcerias: academia que indica alunas (comissão por aluna, o coach marca quando pagou) e loja parceira em destaque.
// B46 treino para empresas: grupo de alunos de uma empresa e relatório mensal para o RH (só números, sem dado de saúde).
// B48 bônus de fidelidade: a cada N meses de mensalidade paga seguida, o aluno ganha o bônus que o coach definiu.

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const https = (u) => { const s = limpa(u, 500); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
const id8 = (s) => limpa(s, 60).replace(/[^a-zA-Z0-9_-]/g, '');
const dinheiro = (v) => { const n = Math.round((Number(v) || 0) * 100) / 100; return n >= 0 && n <= 100000 ? n : 0; };
const hojeBR = (t = Date.now()) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
const mesAnterior = (m, n = 1) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b - 1 - n, 1)).toISOString().slice(0, 7); };
const codigoNovo = () => Math.random().toString(36).slice(2, 8).toUpperCase();

/** Meses de mensalidade paga seguidos, contando para trás a partir do mês atual (ou do anterior, se o atual ainda não venceu). */
function mesesSeguidos(pagamentos, mesAtual) {
  const pg = pagamentos || {};
  let m = (pg[mesAtual] || {}).pago ? mesAtual : mesAnterior(mesAtual);
  let n = 0;
  while ((pg[m] || {}).pago && n < 120) { n += 1; m = mesAnterior(m); }
  return n;
}
function fidelidade(cfg, pagamentos, mesAtual) {
  if (!cfg || !(cfg.meses > 0) || !cfg.bonus) return null;
  const seguidos = mesesSeguidos(pagamentos, mesAtual);
  const ganhos = Math.floor(seguidos / cfg.meses);
  return { meses: cfg.meses, bonus: cfg.bonus, seguidos, faltam: cfg.meses - (seguidos % cfg.meses), ganhou: ganhos > 0 && seguidos % cfg.meses === 0, ganhos };
}

/** Dias com treino de um aluno num mês (AAAA-MM). */
async function treinosNoMes(db, uid, mes) {
  const snap = await db.collection('bodycoach_users').doc(uid).collection('workouts').orderBy('done_at', 'desc').limit(120).get().catch(() => ({ docs: [] }));
  const dias = new Set();
  for (const d of snap.docs) { const t = Date.parse(d.data().done_at); if (Number.isFinite(t) && hojeBR(t).slice(0, 7) === mes) dias.add(hojeBR(t)); }
  return dias.size;
}

function produtosLimpos(lista) {
  return (Array.isArray(lista) ? lista : []).slice(0, 12).map((p) => ({ nome: limpa(p && p.nome, 60), link: https(p && p.link), porque: limpa(p && p.porque, 120) })).filter((p) => p.nome && p.link);
}

async function leva3(body, uid, db, eu) {
  const acao = body.acao;
  const dir = db.collection('bc_diretorio');
  const souCoach = eu && eu.papel === 'coach';
  const exigeCoach = () => (souCoach ? null : [403, { error: 'Só o coach.' }]);

  // ── Perfil do personal para o aluno: foto, nome, bio, cidade, especialidades, quantos alunos e a loja ──
  // Só o que o próprio personal preencheu para mostrar (nada de e-mail, Pix ou dados dos outros alunos).
  if (acao === 'meu_personal') {
    if (!eu || eu.papel !== 'aluno' || !eu.coachUid) return [200, { personal: null }];
    const c = (await dir.doc(eu.coachUid).get()).data?.() || {};
    if (c.papel !== 'coach') return [200, { personal: null }];
    const alunos = (await dir.where('coachUid', '==', eu.coachUid).limit(500).get().catch(() => ({ docs: [] }))).docs.length;
    const progs = (await db.collection('bc_programas').where('coachUid', '==', eu.coachUid).limit(30).get().catch(() => ({ docs: [] }))).docs.filter((d) => d.data().ativo).length;
    const m = c.marca && typeof c.marca === 'object' ? c.marca : null;
    return [200, { personal: {
      nome: (m && m.nome) || c.nome || 'Seu personal',
      foto: typeof c.foto === 'string' ? c.foto : '',
      logo: (m && typeof m.logo === 'string' && m.logo) || '',
      bio: limpa(c.bio, 300),
      cidade: limpa(c.cidade, 60),
      especialidades: Array.isArray(c.especialidades) ? c.especialidades.map((e) => limpa(e, 30)).filter(Boolean).slice(0, 6) : [],
      atendeOnline: !!c.atendeOnline,
      whats: String(c.whats || '').replace(/\D/g, '').slice(0, 15),
      alunos, programas: progs, codigo: limpa(c.codigo, 10),
    } }];
  }

  // ── B42: produtos recomendados ──
  if (acao === 'produtos_salvar') {
    const x = exigeCoach(); if (x) return x;
    const produtos = produtosLimpos(body.produtos);
    await dir.doc(uid).set({ produtos }, { merge: true });
    return [200, { produtos }];
  }
  if (acao === 'produtos_ver') {
    const coachUid = souCoach ? uid : eu && eu.coachUid;
    if (!coachUid) return [200, { coach: null, produtos: [], parceiros: [] }];
    const c = souCoach ? eu : (await dir.doc(coachUid).get()).data?.() || {};
    const parceiros = (await db.collection('bc_parceiros').where('coachUid', '==', coachUid).limit(30).get()).docs.map((d) => d.data()).filter((p) => p.tipo === 'loja' && p.destaque && p.link && !p.apagado)
      .map((p) => ({ nome: p.nome, link: p.link, oferta: p.oferta || '' }));
    return [200, { coach: c.nome || 'Seu coach', produtos: produtosLimpos(c.produtos), parceiros }];
  }

  // ── B45: parcerias ──
  const parceiros = db.collection('bc_parceiros');
  if (acao === 'parceiro_salvar' || acao === 'parceiro_apagar' || acao === 'parceiros_listar' || acao === 'parceiro_pago') {
    const x = exigeCoach(); if (x) return x;
    if (acao === 'parceiros_listar') {
      const lista = (await parceiros.where('coachUid', '==', uid).limit(30).get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => !p.apagado);
      const alunos = (await dir.where('coachUid', '==', uid).limit(500).get()).docs.map((d) => d.data());
      return [200, { parceiros: lista.map((p) => { const ind = alunos.filter((a) => a.parceiro === p.codigo).length; const devido = Math.round((ind * (p.comissaoPorAluna || 0) - (p.pagoTotal || 0)) * 100) / 100; return { ...p, indicadas: ind, devido: Math.max(0, devido) }; }) }];
    }
    const id = id8(body.id);
    const atual = id ? (await parceiros.doc(id).get()).data?.() : null;
    if (id && (!atual || atual.coachUid !== uid)) return [404, { error: 'Parceiro não encontrado.' }];
    if (acao === 'parceiro_apagar') { await parceiros.doc(id).set({ apagado: true }, { merge: true }); return [200, { ok: true }]; }
    if (acao === 'parceiro_pago') { const v = dinheiro(body.valor); if (!(v > 0)) return [400, { error: 'Informe o valor pago.' }]; await parceiros.doc(id).set({ pagoTotal: Math.round(((atual.pagoTotal || 0) + v) * 100) / 100, ultimoPagamento: Date.now() }, { merge: true }); return [200, { ok: true }]; }
    const nome = limpa(body.nome, 60); const tipo = body.tipo === 'loja' ? 'loja' : 'academia';
    if (nome.length < 2) return [400, { error: 'Dê o nome do parceiro.' }];
    const doc = { coachUid: uid, nome, tipo, comissaoPorAluna: tipo === 'academia' ? dinheiro(body.comissaoPorAluna) : 0, link: https(body.link) || null, oferta: limpa(body.oferta, 120), destaque: tipo === 'loja' && body.destaque !== false, valorMensal: tipo === 'loja' ? dinheiro(body.valorMensal) : 0, codigo: atual ? atual.codigo : codigoNovo(), em: atual ? atual.em : Date.now() };
    if (tipo === 'loja' && doc.destaque && !doc.link) return [400, { error: 'A loja em destaque precisa de um link https.' }];
    if (atual) { await parceiros.doc(id).set(doc, { merge: true }); return [200, { id, codigo: doc.codigo }]; }
    const r = await parceiros.add(doc); return [200, { id: r.id, codigo: doc.codigo }];
  }
  if (acao === 'parceiro_registrar') { // o aluno entrou pelo link do parceiro: grava uma vez só
    if (!eu || eu.papel !== 'aluno' || !eu.coachUid) return [409, { error: 'Entre na equipe do coach antes.' }];
    if (eu.parceiro) return [200, { ok: true, ja: true }];
    const codigo = limpa(body.codigo, 10).toUpperCase();
    const p = (await parceiros.where('codigo', '==', codigo).limit(1).get()).docs[0];
    if (!p || p.data().coachUid !== eu.coachUid || p.data().apagado) return [404, { error: 'Código de parceiro não encontrado.' }];
    await dir.doc(uid).set({ parceiro: codigo }, { merge: true });
    return [200, { ok: true }];
  }

  // ── B46: empresas ──
  const empresas = db.collection('bc_empresas');
  if (['empresa_salvar', 'empresa_apagar', 'empresas_listar', 'empresa_relatorio'].includes(acao)) {
    const x = exigeCoach(); if (x) return x;
    if (acao === 'empresas_listar') return [200, { empresas: (await empresas.where('coachUid', '==', uid).limit(30).get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => !e.apagado) }];
    const id = id8(body.id);
    const atual = id ? (await empresas.doc(id).get()).data?.() : null;
    if (id && (!atual || atual.coachUid !== uid)) return [404, { error: 'Empresa não encontrada.' }];
    if (acao === 'empresa_apagar') { await empresas.doc(id).set({ apagado: true }, { merge: true }); return [200, { ok: true }]; }
    if (acao === 'empresa_relatorio') {
      const mes = /^\d{4}-\d{2}$/.test(String(body.mes || '')) ? body.mes : mesAnterior(hojeBR().slice(0, 7));
      const linhas = await Promise.all((atual.alunos || []).map(async (a) => { const d = (await dir.doc(a).get()).data?.(); if (!d || d.coachUid !== uid) return null; return { nome: d.nome || 'Aluno', treinos: await treinosNoMes(db, a, mes) }; }));
      const ok = linhas.filter(Boolean);
      const ativos = ok.filter((l) => l.treinos >= 4).length;
      const media = ok.length ? Math.round((ok.reduce((t, l) => t + l.treinos, 0) / ok.length) * 10) / 10 : 0;
      const texto = [`Relatório ${mes.slice(5)}/${mes.slice(0, 4)} — ${atual.nome}`, `Participantes: ${ok.length} · ativos (4+ treinos): ${ativos} · média de ${String(media).replace('.', ',')} treinos por pessoa`, '', ...ok.sort((a, b) => b.treinos - a.treinos).map((l) => `• ${l.nome}: ${l.treinos} treino(s)`), '', `${eu.nome || 'Coach'} · Body Coach`].join('\n');
      return [200, { mes, empresa: atual.nome, linhas: ok, ativos, media, texto }];
    }
    const nome = limpa(body.nome, 60); if (nome.length < 2) return [400, { error: 'Dê o nome da empresa.' }];
    const meus = new Set((await dir.where('coachUid', '==', uid).limit(500).get()).docs.map((d) => d.id));
    const alunos = (Array.isArray(body.alunos) ? body.alunos : []).map((a) => limpa(a, 128)).filter((a) => meus.has(a)).slice(0, 200);
    const doc = { coachUid: uid, nome, contato: limpa(body.contato, 80), valorMensal: dinheiro(body.valorMensal), alunos, em: atual ? atual.em : Date.now() };
    if (atual) { await empresas.doc(id).set(doc, { merge: true }); return [200, { id }]; }
    const r = await empresas.add(doc); return [200, { id: r.id }];
  }

  // ── B48: fidelidade ──
  if (acao === 'fidelidade_salvar') {
    const x = exigeCoach(); if (x) return x;
    const meses = Math.round(Number(body.meses) || 0); const bonus = limpa(body.bonus, 120);
    const cfg = meses >= 2 && meses <= 24 && bonus.length >= 3 ? { meses, bonus } : null;
    if (body.desligar !== true && !cfg) return [400, { error: 'Informe de 2 a 24 meses e o bônus.' }];
    await dir.doc(uid).set({ fidelidade: body.desligar === true ? null : cfg }, { merge: true });
    return [200, { fidelidade: body.desligar === true ? null : cfg }];
  }
  if (acao === 'fidelidade_ver') {
    const mes = hojeBR().slice(0, 7);
    if (souCoach) {
      const alunos = (await dir.where('coachUid', '==', uid).limit(500).get()).docs.map((d) => ({ uid: d.id, ...d.data() }));
      return [200, { fidelidade: eu.fidelidade || null, alunos: eu.fidelidade ? alunos.map((a) => ({ uid: a.uid, nome: a.nome || 'Aluno', ...fidelidade(eu.fidelidade, a.pagamentos, mes) })).sort((a, b) => b.seguidos - a.seguidos) : [] }];
    }
    if (!eu || !eu.coachUid) return [200, { fidelidade: null }];
    const c = (await dir.doc(eu.coachUid).get()).data?.() || {};
    return [200, { fidelidade: fidelidade(c.fidelidade, eu.pagamentos, mes) }];
  }
  return null;
}

module.exports = { leva3, mesesSeguidos, fidelidade, produtosLimpos };
