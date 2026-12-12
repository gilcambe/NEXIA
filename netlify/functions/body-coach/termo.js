'use strict';

// NEXIA Body Coach — termo de responsabilidade e contrato assinados no app (12/12/2026).
// O coach escreve (ou usa o modelo) e o aluno aceita digitando o nome completo. Fica guardado o texto exato que foi
// aceito, o nome digitado, a data/hora e o aparelho: prova simples de ciência e concordância (aceite eletrônico).
// Mudou o texto? Vira uma nova versão e o aluno precisa aceitar de novo. Grátis: bc_termos e bc_termo_aceites.

const crypto = require('crypto');
const { avisarConversa } = require('./push');

const limpa = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const MODELO = `TERMO DE RESPONSABILIDADE E CONTRATO DE ACOMPANHAMENTO

1. Saúde: declaro que estou apto(a) a praticar atividade física. Informei ao meu personal todas as doenças, lesões, cirurgias, remédios e limitações que tenho, e vou avisar se algo mudar. Se tiver dúvida, procuro um médico antes de treinar.
2. Execução: vou seguir as orientações de execução e carga. Paro o exercício e aviso o personal se sentir dor, tontura, falta de ar ou mal-estar.
3. Resultados: entendo que os resultados dependem da minha dedicação, sono, alimentação e frequência, e que não há garantia de resultado.
4. Pagamento: a mensalidade vence no dia combinado. Atraso pode suspender o acompanhamento até o pagamento.
5. Faltas e remarcação: aulas presenciais devem ser desmarcadas com pelo menos 12 horas de antecedência; sem aviso, a aula conta como dada.
6. Imagem: fotos e vídeos de evolução são só para acompanhamento e não serão publicados sem minha autorização.
7. Cancelamento: qualquer uma das partes pode encerrar o acompanhamento avisando com 30 dias de antecedência.`;

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);

async function termo(body, uid, db, eu) {
  const acao = body.acao;
  if (!['termo_ver', 'termo_salvar', 'termo_meu', 'termo_aceitar', 'termo_painel'].includes(acao)) return null;
  const col = db.collection('bc_termos');
  const aceites = db.collection('bc_termo_aceites');
  const dir = db.collection('bc_diretorio');

  if (acao === 'termo_meu' || acao === 'termo_aceitar') {
    if (!eu || eu.papel !== 'aluno' || !eu.coachUid) return [200, { termo: null }];
    const t = (await col.doc(eu.coachUid).get()).data?.();
    if (!t || !t.ativo || !t.texto) return [200, { termo: null }];
    const ref = aceites.doc(`${uid}__${eu.coachUid}`);
    const atual = (await ref.get()).data?.();
    const aceito = !!(atual && atual.versao === t.versao);
    if (acao === 'termo_aceitar') {
      const nome = limpa(body.nome, 80);
      if (nome.split(/\s+/).filter(Boolean).length < 2) return [400, { error: 'Digite o seu nome completo.' }];
      if (body.versao !== t.versao) return [409, { error: 'O termo mudou. Leia de novo antes de aceitar.' }];
      const reg = { coachUid: eu.coachUid, aluno: uid, versao: t.versao, texto: t.texto, nome, em: Date.now(), aparelho: limpa(body.aparelho, 200) };
      await ref.set(reg);
      await avisarConversa(db, eu.coachUid, nome, `✍️ ${nome} aceitou o termo de responsabilidade.`).catch(() => {});
      return [200, { aceito: true, em: reg.em }];
    }
    return [200, { termo: { texto: t.texto, versao: t.versao, titulo: t.titulo }, aceito, em: aceito ? atual.em : null }];
  }

  if (!eu || eu.papel !== 'coach') return [403, { error: 'Só o coach.' }];
  const atual = (await col.doc(uid).get()).data?.();
  if (acao === 'termo_ver') return [200, { ativo: !!(atual && atual.ativo), texto: (atual && atual.texto) || MODELO, versao: atual ? atual.versao : null, modelo: !atual }];
  if (acao === 'termo_salvar') {
    const texto = limpa(body.texto, 8000);
    if (body.ativo !== false && texto.length < 50) return [400, { error: 'O termo está curto demais.' }];
    const versao = hash(texto);
    await col.doc(uid).set({ ativo: body.ativo !== false, texto, versao, titulo: 'Termo de responsabilidade', em: Date.now() });
    return [200, { ativo: body.ativo !== false, versao, mudou: !atual || atual.versao !== versao }];
  }
  // termo_painel: situação de cada aluno e o registro do aceite (para imprimir).
  const alunos = (await dir.where('coachUid', '==', uid).limit(500).get().catch(() => ({ docs: [] }))).docs.map((d) => ({ uid: d.id, nome: limpa(d.data().nome, 60) || 'Aluno' }));
  const regs = new Map((await aceites.where('coachUid', '==', uid).limit(1000).get().catch(() => ({ docs: [] }))).docs.map((d) => [d.data().aluno, d.data()]));
  const lista = alunos.map((a) => {
    const r = regs.get(a.uid);
    const situacao = !r ? 'pendente' : atual && r.versao === atual.versao ? 'aceito' : 'versao_antiga';
    return { ...a, situacao, ...(r ? { aceite: { nome: r.nome, em: r.em, versao: r.versao, texto: r.texto, aparelho: r.aparelho || '' } } : {}) };
  }).sort((x, y) => Number(x.situacao === 'aceito') - Number(y.situacao === 'aceito') || x.nome.localeCompare(y.nome));
  return [200, { alunos: lista, versao: atual ? atual.versao : null }];
}

module.exports = { termo, MODELO, hash };
