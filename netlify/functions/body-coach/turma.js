'use strict';

// NEXIA Body Coach — turma (09/12/2026): disputas entre amigos (estilo "1 ponto por dia treinado"),
// feed de atividades com tempo, km e calorias (palmas dos amigos), notas das academias,
// busca de personal por cidade e aula ao vivo do coach. Chamado por body-coach-chat.js.
// Grátis: tudo no banco que o app já usa. Ninguém vê grupo do qual não faz parte.

const { avisarConversa } = require('./push');

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, max) => Math.min(max, Math.max(0, Math.round((Number(v) || 0) * 10) / 10));
const codigoNovo = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
const diaBR = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
const semAcento = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const par = (a, b) => [a, b].sort().join('__');
const FOTO_MAX = 160000;
const fotoOk = (f) => typeof f === 'string' && f.length < FOTO_MAX && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f);
const TEMPORADA_DIAS = 30;
const MAX_MEMBROS = 50;
const TIPOS = ['treino', 'corrida', 'pedal', 'caminhada', 'hyrox', 'natacao', 'luta', 'outro'];

// Placar da temporada: 1 ponto por dia com atividade; desempate por minutos.
function placar(grupo, atividades) {
  const t = grupo.temporada || { inicio: 0, fim: Infinity };
  const por = {};
  for (const a of atividades) {
    if (a.em < t.inicio || a.em > t.fim) continue;
    const p = (por[a.uid] ||= { uid: a.uid, nome: a.nome, dias: new Set(), minutos: 0, km: 0, kcal: 0 });
    p.dias.add(a.dia); p.minutos += a.minutos || 0; p.km += a.km || 0; p.kcal += a.kcal || 0;
  }
  for (const [uid, m] of Object.entries(grupo.membros || {})) por[uid] ||= { uid, nome: m.nome, dias: new Set(), minutos: 0, km: 0, kcal: 0 };
  return Object.values(por)
    .map((p) => ({ uid: p.uid, nome: (grupo.membros?.[p.uid]?.nome) || p.nome, pontos: p.dias.size, minutos: Math.round(p.minutos), km: Math.round(p.km * 10) / 10, kcal: Math.round(p.kcal) }))
    .sort((a, b) => b.pontos - a.pontos || b.minutos - a.minutos);
}

async function meusGrupos(db, uid) {
  const d = (await db.collection('bc_grupo_membros').doc(uid).get()).data?.() || {};
  return Array.isArray(d.grupos) ? d.grupos : [];
}
async function guardarMeus(db, uid, lista) {
  await db.collection('bc_grupo_membros').doc(uid).set({ grupos: lista.slice(0, 20) }, { merge: true });
}

// Desafio da cidade: um placar por cidade e por mês (1 ponto por dia treinado). Só o primeiro nome + inicial aparece.
const MAX_CIDADE = 400;
const chaveCidade = (c) => semAcento(c).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
const nomeCurto = (n) => { const p = String(n || 'Atleta').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1].charAt(0)}.` : p[0]; };
async function pontuarCidade(db, uid, nome, cidade, minutos, agora = Date.now()) {
  const k = chaveCidade(cidade);
  if (!k) return false;
  const ref = db.collection('bc_cidades').doc(`${diaBR(agora).slice(0, 7)}_${k.replace(/ /g, '-')}`);
  const c = (await ref.get()).data?.() || {};
  const m = c.membros || {};
  if (!m[uid] && Object.keys(m).length >= MAX_CIDADE) return false;
  const eu = m[uid] || { dias: [], minutos: 0 };
  const dia = diaBR(agora);
  m[uid] = { nome: nomeCurto(nome), dias: eu.dias.includes(dia) ? eu.dias : [...eu.dias, dia].slice(-31), minutos: Math.min(99999, (eu.minutos || 0) + minutos) };
  await ref.set({ cidade: limpa(cidade, 40) || c.cidade || k, membros: m }, { merge: true });
  return true;
}
function rankingCidade(membros, uid) {
  const linhas = Object.entries(membros || {}).map(([u, v]) => ({ uid: u, nome: v.nome, pontos: (v.dias || []).length, minutos: v.minutos || 0 }))
    .sort((a, b) => b.pontos - a.pontos || b.minutos - a.minutos);
  const pos = linhas.findIndex((l) => l.uid === uid);
  return { top: linhas.slice(0, 20).map((l, i) => ({ pos: i + 1, nome: l.nome, pontos: l.pontos, minutos: l.minutos, eu: l.uid === uid })), total: linhas.length, minhaPos: pos >= 0 ? pos + 1 : 0, meusPontos: pos >= 0 ? linhas[pos].pontos : 0 };
}

async function acoesTurma(body, uid, db, eu) {
  const acao = body.acao;
  const nomeEu = (eu && eu.nome) || limpa(body.nome, 40) || 'Atleta';
  const grupos = db.collection('bc_grupos');
  const ativ = db.collection('bc_grupo_ativ');

  // ── Disputas entre amigos ──
  if (acao === 'grupo_criar') {
    const nome = limpa(body.nomeGrupo, 40) || `Disputa de ${nomeEu}`;
    const meus = await meusGrupos(db, uid);
    if (meus.length >= 20) return [400, { error: 'Você já está em 20 disputas. Saia de uma para criar outra.' }];
    const codigo = codigoNovo();
    const agora = Date.now();
    await grupos.doc(codigo).set({ nome, dono: uid, membros: { [uid]: { nome: nomeEu, entrou: agora } }, temporada: { n: 1, inicio: agora, fim: agora + TEMPORADA_DIAS * 86400000 }, campeoes: [], criado: agora });
    await guardarMeus(db, uid, [codigo, ...meus]);
    return [200, { codigo }];
  }
  if (acao === 'grupo_meus') {
    const meus = await meusGrupos(db, uid);
    const lista = [];
    for (const c of meus) {
      const g = (await grupos.doc(c).get()).data?.();
      if (g && g.membros && g.membros[uid]) lista.push({ codigo: c, nome: g.nome, membros: Object.keys(g.membros).length, fim: g.temporada?.fim || 0 });
    }
    return [200, { grupos: lista }];
  }
  if (acao === 'grupo_postar') {
    const tipo = TIPOS.includes(body.tipo) ? body.tipo : 'treino';
    const foto = body.foto && fotoOk(body.foto) ? body.foto : '';
    if (body.foto && !foto) return [400, { error: 'Foto grande demais. Tente outra.' }];
    const agora = Date.now();
    const base = { uid, nome: nomeEu, tipo, titulo: limpa(body.titulo, 80) || 'Treino', minutos: num(body.minutos, 600), km: num(body.km, 500), kcal: num(body.kcal, 6000), ritmo: limpa(body.ritmo, 12), foto, em: agora, dia: diaBR(agora), palmas: {} };
    const alvo = Array.isArray(body.codigos) ? body.codigos.map((c) => limpa(c, 10).toUpperCase()) : await meusGrupos(db, uid);
    let n = 0;
    for (const c of alvo.slice(0, 20)) {
      const g = (await grupos.doc(c).get()).data?.();
      if (!g || !g.membros || !g.membros[uid]) continue;
      await ativ.add({ ...base, grupo: c });
      n += 1;
    }
    if (body.cidade) await pontuarCidade(db, uid, nomeEu, body.cidade, base.minutos, agora).catch(() => {});
    return [200, { postados: n }];
  }
  if (acao === 'grupo_palmas') {
    const id = limpa(body.id, 60);
    const ref = ativ.doc(id);
    const a = (await ref.get()).data?.();
    if (!a) return [404, { error: 'Atividade não encontrada.' }];
    const g = (await grupos.doc(a.grupo).get()).data?.();
    if (!g || !g.membros || !g.membros[uid]) return [403, { error: 'Você não está nessa disputa.' }];
    const palmas = { ...(a.palmas || {}) };
    if (palmas[uid]) delete palmas[uid]; else palmas[uid] = true;
    await ref.set({ palmas }, { merge: true });
    return [200, { palmas: Object.keys(palmas).length, dei: !!palmas[uid] }];
  }

  const codigo = limpa(body.codigo, 10).toUpperCase();
  if (acao && acao.startsWith('grupo_')) {
    if (codigo.length < 4) return [400, { error: 'Digite o código da disputa.' }];
    const ref = grupos.doc(codigo);
    const g = (await ref.get()).data?.();
    if (!g) return [404, { error: 'Essa disputa não existe.' }];
    if (acao === 'grupo_entrar') {
      if (!g.membros[uid]) {
        if (Object.keys(g.membros).length >= MAX_MEMBROS) return [409, { error: 'Essa disputa já está cheia (50 pessoas).' }];
        g.membros[uid] = { nome: nomeEu, entrou: Date.now() };
        await ref.set({ membros: g.membros }, { merge: true });
        const meus = await meusGrupos(db, uid);
        if (!meus.includes(codigo)) await guardarMeus(db, uid, [codigo, ...meus]);
      }
      return [200, { codigo, nome: g.nome }];
    }
    if (!g.membros[uid]) return [403, { error: 'Você não está nessa disputa. Entre pelo convite.' }];
    if (acao === 'grupo_ver') {
      const docs = (await ativ.where('grupo', '==', codigo).limit(400).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
      docs.sort((a, b) => b.em - a.em);
      const agora = Date.now();
      // Temporada vencida: registra o campeão e começa outra sozinha.
      if (g.temporada && agora > g.temporada.fim) {
        const top = placar(g, docs)[0];
        const campeoes = [...(g.campeoes || []), ...(top && top.pontos ? [{ n: g.temporada.n, uid: top.uid, nome: top.nome, pontos: top.pontos }] : [])].slice(-12);
        g.temporada = { n: (g.temporada.n || 1) + 1, inicio: agora, fim: agora + TEMPORADA_DIAS * 86400000 };
        g.campeoes = campeoes;
        await ref.set({ temporada: g.temporada, campeoes }, { merge: true });
      }
      const atividades = docs.slice(0, 60).map((a) => ({ id: a.id, uid: a.uid, nome: (g.membros[a.uid]?.nome) || a.nome, tipo: a.tipo, titulo: a.titulo, minutos: a.minutos, km: a.km, kcal: a.kcal, ritmo: a.ritmo, foto: a.foto || '', em: a.em, palmas: Object.keys(a.palmas || {}).length, dei: !!(a.palmas || {})[uid], meu: a.uid === uid }));
      return [200, { codigo, nome: g.nome, souDono: g.dono === uid, temporada: g.temporada, campeoes: g.campeoes || [], placar: placar(g, docs), atividades, eu: uid }];
    }
    if (acao === 'grupo_sair') {
      delete g.membros[uid];
      await ref.set({ membros: g.membros }, { merge: true });
      await guardarMeus(db, uid, (await meusGrupos(db, uid)).filter((c) => c !== codigo));
      return [200, { ok: true }];
    }
    return [400, { error: 'Pedido inválido.' }];
  }

  // ── Desafio da cidade ──
  if (acao === 'cidade_ranking') {
    const k = chaveCidade(body.cidade);
    if (!k) return [400, { error: 'Diga a sua cidade.' }];
    const mes = diaBR(Date.now()).slice(0, 7);
    const c = (await db.collection('bc_cidades').doc(`${mes}_${k.replace(/ /g, '-')}`).get()).data?.() || {};
    return [200, { cidade: c.cidade || limpa(body.cidade, 40), mes, ...rankingCidade(c.membros, uid) }];
  }

  // ── Notas das academias (id do mapa aberto OpenStreetMap) ──
  if (acao === 'academia_avaliar') {
    const id = limpa(body.id, 40).replace(/[^a-zA-Z0-9_/-]/g, '');
    if (!id) return [400, { error: 'Academia inválida.' }];
    const nota = Math.min(5, Math.max(1, Math.round(Number(body.nota) || 0)));
    const preco = Math.min(3, Math.max(1, Math.round(Number(body.preco) || 2)));
    const cheio = Array.isArray(body.cheio) ? body.cheio.map((h) => Math.round(Number(h))).filter((h) => h >= 5 && h <= 23).slice(0, 4) : [];
    const ref = db.collection('bc_academias').doc(id.replace(/\//g, '_'));
    const a = (await ref.get()).data?.() || {};
    const notas = { ...(a.notas || {}), [uid]: { nota, preco, cheio, em: Date.now() } };
    await ref.set({ nome: limpa(body.nome, 80) || a.nome || 'Academia', notas }, { merge: true });
    return [200, { ok: true }];
  }
  if (acao === 'academia_ver') {
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 30).map((x) => limpa(x, 40).replace(/[^a-zA-Z0-9_/-]/g, '').replace(/\//g, '_')) : [];
    const out = {};
    for (const id of ids) {
      const a = (await db.collection('bc_academias').doc(id).get()).data?.();
      if (!a || !a.notas) continue;
      const ns = Object.values(a.notas);
      const horas = {};
      for (const n of ns) for (const h of n.cheio || []) horas[h] = (horas[h] || 0) + 1;
      out[id] = { media: Math.round((ns.reduce((s, n) => s + n.nota, 0) / ns.length) * 10) / 10, votos: ns.length, preco: Math.round(ns.reduce((s, n) => s + n.preco, 0) / ns.length), cheio: Object.entries(horas).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([h]) => Number(h)), minha: a.notas[uid]?.nota || 0 };
    }
    return [200, { academias: out }];
  }

  // ── Encontre um personal (só coach que escolheu aparecer na busca) ──
  if (acao === 'personais_buscar') {
    const cidade = semAcento(body.cidade);
    const esp = semAcento(body.especialidade);
    const docs = (await db.collection('bc_diretorio').where('buscavel', '==', true).limit(300).get()).docs.map((d) => d.data());
    const lista = docs
      .filter((d) => d.papel === 'coach' && d.codigo)
      .filter((d) => !cidade || semAcento(d.cidade).includes(cidade) || d.atendeOnline)
      .filter((d) => !esp || (Array.isArray(d.especialidades) && d.especialidades.some((e) => semAcento(e).includes(esp))))
      .slice(0, 40)
      .map((d) => ({ nome: d.marca?.nome || d.nome || 'Personal', foto: d.foto || '', bio: limpa(d.bio, 200), cidade: d.cidade || '', especialidades: (d.especialidades || []).slice(0, 5), codigo: d.codigo, online: !!d.atendeOnline }));
    return [200, { personais: lista }];
  }

  // ── Aula ao vivo: o coach abre uma sala de vídeo grátis e avisa todos os alunos ──
  if (acao === 'aula_criar') {
    if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach abre aula ao vivo.' }];
    const sala = `BodyCoach-${codigoNovo()}${codigoNovo()}`;
    const link = `https://meet.jit.si/${sala}`;
    const titulo = limpa(body.titulo, 60) || 'Aula ao vivo';
    const quando = limpa(body.quando, 40) || 'agora';
    const alunos = (await db.collection('bc_diretorio').where('coachUid', '==', uid).limit(200).get()).docs;
    const texto = `🔴 ${titulo} — ${quando}. Entre pelo link: ${link}`;
    for (const a of alunos) {
      await db.collection('bc_conversas').doc(par(uid, a.id)).collection('mensagens').add({ de: uid, texto, em: Date.now() });
      await avisarConversa(db, a.id, eu.nome || 'Seu coach', `🔴 ${titulo}`).catch(() => {});
    }
    return [200, { link, avisados: alunos.length }];
  }
  if (acao === 'recado_enviar') {
    if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach pode enviar recados.' }];
    if (eu.ultimaAcao && Date.now() - eu.ultimaAcao < 60000) return [429, { error: 'Aguarde 1 minuto para o próximo envio.' }];
    const texto = limpa(body.texto, 500);
    if (!texto) return [400, { error: 'Escreva uma mensagem de até 500 caracteres.' }];
    const alunosIds = Array.isArray(body.alunos) ? body.alunos.map((id) => limpa(id, 40)) : [];
    if (!alunosIds.length) return [400, { error: 'Escolha pelo menos um aluno.' }];
    const alunos = (await db.collection('bc_diretorio').where('coachUid', '==', uid).get()).docs;
    const alvos = alunos.filter((a) => alunosIds.includes(a.id));
    for (const a of alvos) {
      await db.collection('bc_conversas').doc(par(uid, a.id)).collection('mensagens').add({ de: uid, texto, em: Date.now() });
      await avisarConversa(db, a.id, eu.nome || 'Seu coach', 'Novo recado').catch(() => {});
    }
    await db.collection('bc_diretorio').doc(uid).set({ ultimaAcao: Date.now() }, { merge: true });
    return [200, { enviados: alvos.length }];
  }
  return null;
}

module.exports = { acoesTurma, placar, rankingCidade, chaveCidade };
