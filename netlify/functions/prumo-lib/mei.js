'use strict';
/**
 * Kernex Finance: MEI e notas fiscais (dono 04/12/2026: "tenho uma empresa MEI, emito nota e quero que inclua no Finance";
 * PDF "Projeto Completo v2.0", seções 6 e 7: central fiscal + conciliação explicável).
 *
 * O que faz: guarda os dados da MEI, importa XML de NF-e / NFC-e / NFS-e (nacional e ABRASF), lança nota à mão,
 * soma o faturamento do ano contra o limite do MEI, mostra o calendário do DAS e da DASN-SIMEI, gera o Relatório
 * Mensal das Receitas Brutas (CSV) e sugere qual lançamento corresponde a cada nota, explicando o porquê.
 * O que NÃO faz: não emite nota, não paga DAS, não transmite declaração e não consulta a SEFAZ/ADN (exige
 * certificado e habilitação: PDF, "fora do escopo inicial"). Valor do DAS e limite vêm da configuração da pessoa.
 * Dinheiro: somas em centavos inteiros (nunca soma de float). Dados em prumo_users/{uid}/(mei|notas|mei_das|mei_receitas).
 */
const crypto = require('crypto');

// SUPOSIÇÃO (04/12/2026): limite anual do MEI = R$ 81.000 (R$ 6.750 por mês no ano de abertura). Editável na configuração.
const LIMITE_PADRAO = 81000;
const LIMITE_MES = 6750;
const ATIVIDADES = ['comercio', 'industria', 'servicos'];
const TIPOS_NOTA = ['nfe', 'nfce', 'nfse', 'outro'];
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const ANO = /^\d{4}$/;
const MAX_XML = 1_500_000;
const AVISO = 'Organização para você e seu contador. O Finance não emite nota, não paga o DAS e não entrega a declaração: isso é feito no Portal do Empreendedor / Emissor Nacional.';

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const dig = (s) => String(s || '').replace(/\D/g, '');
const cent = (v) => Math.round(Number(v) * 100);
const reais = (c) => Math.round(c) / 100;
const numero = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : NaN);

function cnpjValido(c) {
  const n = dig(c);
  if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
  const dv = (base, pesos) => { const s = base.split('').reduce((t, d, i) => t + Number(d) * pesos[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(n.slice(0, 12), p1) === Number(n[12]) && dv(n.slice(0, 13), [6, ...p1]) === Number(n[13]);
}

// ---------- Leitura de XML (sem DTD/entidades: XXE impossível; só expressões, nada é executado) ----------
const desesc = (s) => String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const reTag = (nome) => new RegExp(`<(?:[\\w-]+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${nome}>`, 'i');
function tag(xml, ...caminho) {
  let atual = xml;
  for (const nome of caminho) { const m = reTag(nome).exec(atual || ''); if (!m) return ''; atual = m[1]; }
  return desesc(atual);
}
const bloco = (xml, nome) => { const m = reTag(nome).exec(xml || ''); return m ? m[1] : ''; };
const atributo = (xml, nome, attr) => { const m = new RegExp(`<(?:[\\w-]+:)?${nome}\\s[^>]*\\b${attr}="([^"]*)"`, 'i').exec(xml || ''); return m ? m[1] : ''; };
const doc = (b) => dig(tag(b, 'CNPJ') || tag(b, 'Cnpj') || tag(b, 'CPF') || tag(b, 'Cpf'));
const dataDe = (s) => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(s || '').trim()); return m ? m[1] : ''; };

/** Lê um XML fiscal. Devolve { ok, nota } ou { ok:false, erro }. */
function lerXml(conteudo) {
  const xml = String(conteudo || '');
  if (!xml.trim()) return { ok: false, erro: 'Arquivo vazio.' };
  if (xml.length > MAX_XML) return { ok: false, erro: 'Arquivo grande demais (máximo 1,5 MB por nota).' };
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return { ok: false, erro: 'XML recusado: tem declaração DOCTYPE/ENTITY (risco de segurança).' };
  if (!/^\s*(<\?xml[^>]*\?>\s*)?</.test(xml)) return { ok: false, erro: 'Isto não parece um XML.' };

  // NF-e (modelo 55) e NFC-e (modelo 65)
  if (/<(?:[\w-]+:)?infNFe[\s>]/i.test(xml)) {
    const inf = bloco(xml, 'infNFe');
    const chave = dig(atributo(xml, 'infNFe', 'Id'));
    const ide = bloco(inf, 'ide'); const emit = bloco(inf, 'emit'); const dest = bloco(inf, 'dest');
    const mod = tag(ide, 'mod');
    const cStat = tag(bloco(xml, 'infProt'), 'cStat');
    const itens = [...inf.matchAll(/<(?:[\w-]+:)?xProd>([\s\S]*?)<\/(?:[\w-]+:)?xProd>/gi)].map((m) => desesc(m[1])).slice(0, 3);
    return {
      ok: true,
      nota: {
        tipo: mod === '65' ? 'nfce' : 'nfe', chave: chave.length === 44 ? chave : '', numero: tag(ide, 'nNF'), serie: tag(ide, 'serie'),
        data: dataDe(tag(ide, 'dhEmi') || tag(ide, 'dEmi')), emitente_doc: doc(emit), emitente_nome: tag(emit, 'xNome'),
        destinatario_doc: doc(dest), destinatario_nome: tag(dest, 'xNome'), valor: numero(tag(inf, 'ICMSTot', 'vNF')),
        descricao: itens.join('; '), status: ['101', '135', '151', '155'].includes(cStat) ? 'cancelada' : 'autorizada', atividade: 'comercio',
      },
    };
  }
  // NFS-e padrão nacional (Emissor Nacional / ADN): é o que o MEI usa desde 2023.
  if (/<(?:[\w-]+:)?infNFSe[\s>]/i.test(xml)) {
    const inf = bloco(xml, 'infNFSe'); const dps = bloco(xml, 'infDPS');
    const emit = bloco(inf, 'emit'); const prest = bloco(dps, 'prest'); const toma = bloco(dps, 'toma');
    const id = atributo(xml, 'infNFSe', 'Id').replace(/^NFS/i, '');
    const valor = numero(tag(inf, 'valores', 'vLiq')) || numero(tag(dps, 'vServPrest', 'vServ')) || numero(tag(dps, 'vServ'));
    return {
      ok: true,
      nota: {
        tipo: 'nfse', chave: /^\d{20,60}$/.test(id) ? id : '', numero: tag(inf, 'nNFSe'), serie: tag(dps, 'serie'),
        data: dataDe(tag(dps, 'dCompet')) || dataDe(tag(inf, 'dhProc')) || dataDe(tag(dps, 'dhEmi')),
        emitente_doc: doc(emit) || doc(prest), emitente_nome: tag(emit, 'xNome') || tag(prest, 'xNome'),
        destinatario_doc: doc(toma), destinatario_nome: tag(toma, 'xNome'), valor,
        descricao: tag(dps, 'xDescServ'), status: /cancel/i.test(tag(inf, 'xSitNFSe') || '') ? 'cancelada' : 'autorizada', atividade: 'servicos',
      },
    };
  }
  // NFS-e municipal padrão ABRASF (CompNfse / InfNfse)
  if (/<(?:[\w-]+:)?InfNfse[\s>]/i.test(xml)) {
    const inf = bloco(xml, 'InfNfse');
    const prest = bloco(inf, 'PrestadorServico') || bloco(inf, 'Prestador') || bloco(xml, 'Prestador');
    const toma = bloco(inf, 'TomadorServico') || bloco(inf, 'Tomador') || bloco(xml, 'Tomador');
    const valor = numero(tag(inf, 'ValorLiquidoNfse')) || numero(tag(inf, 'ValorServicos')) || numero(tag(xml, 'ValorServicos'));
    return {
      ok: true,
      nota: {
        tipo: 'nfse', chave: '', numero: tag(inf, 'Numero'), serie: '', codigo_verificacao: tag(inf, 'CodigoVerificacao'),
        data: dataDe(tag(inf, 'Competencia')) || dataDe(tag(inf, 'DataEmissao')), emitente_doc: doc(prest), emitente_nome: tag(prest, 'RazaoSocial'),
        destinatario_doc: doc(toma), destinatario_nome: tag(toma, 'RazaoSocial'), valor,
        descricao: tag(xml, 'Discriminacao'), status: /NfseCancelamento|<(?:[\w-]+:)?Cancelamento[\s>]/i.test(xml) ? 'cancelada' : 'autorizada', atividade: 'servicos',
      },
    };
  }
  return { ok: false, erro: 'Formato de nota não reconhecido (aceito NF-e, NFC-e, NFS-e nacional e NFS-e ABRASF). Lance esta nota à mão.' };
}

// ---------- Validação ----------
function validarNota(o, cnpjMei) {
  if (!o || typeof o !== 'object') return { ok: false, erro: 'Dados da nota faltando.' };
  const tipo = TIPOS_NOTA.includes(o.tipo) ? o.tipo : 'outro';
  const valor = numero(o.valor);
  if (!Number.isFinite(valor) || valor <= 0 || valor > 1e8) return { ok: false, erro: 'O valor da nota precisa ser maior que zero.' };
  const data = texto(o.data, 10);
  if (!DATA.test(data)) return { ok: false, erro: 'A data da nota precisa estar no formato AAAA-MM-DD.' };
  const emitente_doc = dig(o.emitente_doc).slice(0, 14);
  let direcao = o.direcao === 'emitida' || o.direcao === 'recebida' ? o.direcao : '';
  if (!direcao) direcao = cnpjMei && emitente_doc === cnpjMei ? 'emitida' : (cnpjMei && emitente_doc ? 'recebida' : 'emitida');
  const item = {
    tipo, direcao, numero: texto(String(o.numero ?? ''), 20), serie: texto(String(o.serie ?? ''), 5), chave: dig(o.chave).slice(0, 60),
    codigo_verificacao: texto(o.codigo_verificacao, 30) || null, data, valor: reais(cent(valor)),
    emitente_doc, emitente_nome: texto(o.emitente_nome, 120), destinatario_doc: dig(o.destinatario_doc).slice(0, 14), destinatario_nome: texto(o.destinatario_nome, 120),
    descricao: texto(o.descricao, 300), status: o.status === 'cancelada' ? 'cancelada' : 'autorizada',
    atividade: ATIVIDADES.includes(o.atividade) ? o.atividade : (tipo === 'nfse' ? 'servicos' : 'comercio'),
    origem: o.origem === 'xml' ? 'xml' : 'mao',
  };
  if (!item.numero && !item.chave) { if (item.origem === 'xml') return { ok: false, erro: 'Nota sem número.' }; item.numero = 'S/N'; } // à mão ou pela Conversa: pode vir sem número
  return { ok: true, item };
}

/** Chave de deduplicação: chave fiscal; sem ela, tipo + emitente + série + número. Mesmo arquivo 2x = mesma nota.
 *  Sem número (S/N): data + valor + cliente, para duas notas S/N diferentes não virarem uma só. */
function idDaNota(n) {
  const k = n.chave ? `chave:${n.chave}` : n.numero === 'S/N' ? `${n.tipo}:${n.emitente_doc || '-'}:sn:${n.data}:${n.valor}:${n.destinatario_nome || n.emitente_nome || ''}`
    : `${n.tipo}:${n.emitente_doc || '-'}:${n.serie || '-'}:${n.numero}`;
  return 'n' + crypto.createHash('sha1').update(k).digest('hex').slice(0, 20);
}

// ---------- Cálculos ----------
function limiteDoAno(cfg, ano) {
  const base = Number(cfg && cfg.limite_anual) > 0 ? Number(cfg.limite_anual) : LIMITE_PADRAO;
  const ab = cfg && DATA.test(String(cfg.abertura || '')) ? cfg.abertura : '';
  if (ab && ab.slice(0, 4) === ano) { const meses = 13 - Number(ab.slice(5, 7)); return { valor: reais(cent((base / 12) * meses)), proporcional: true, meses }; }
  return { valor: base, proporcional: false, meses: 12 };
}

function faturamento(notas, receitas, ano) {
  const meses = {};
  const m = (k) => (meses[k] = meses[k] || { mes: k, comercio_com_nota: 0, comercio_sem_nota: 0, industria_com_nota: 0, industria_sem_nota: 0, servicos_com_nota: 0, servicos_sem_nota: 0 });
  for (const n of notas) {
    if (n.direcao !== 'emitida' || n.status === 'cancelada' || !String(n.data).startsWith(ano + '-')) continue;
    m(n.data.slice(0, 7))[`${n.atividade}_com_nota`] += cent(n.valor);
  }
  for (const r of receitas) {
    if (!String(r.mes).startsWith(ano + '-')) continue;
    for (const a of ATIVIDADES) if (Number(r[a]) > 0) m(r.mes)[`${a}_sem_nota`] += cent(r[a]);
  }
  const lista = Object.values(meses).sort((a, b) => a.mes.localeCompare(b.mes));
  const tot = { comercio: 0, industria: 0, servicos: 0, com_nota: 0, sem_nota: 0 };
  for (const x of lista) for (const a of ATIVIDADES) { tot[a] += x[`${a}_com_nota`] + x[`${a}_sem_nota`]; tot.com_nota += x[`${a}_com_nota`]; tot.sem_nota += x[`${a}_sem_nota`]; }
  const total = tot.comercio + tot.industria + tot.servicos;
  return {
    total: reais(total), com_nota: reais(tot.com_nota), sem_nota: reais(tot.sem_nota),
    comercio_industria: reais(tot.comercio + tot.industria), servicos: reais(tot.servicos),
    por_mes: lista.map((x) => { const o = { mes: x.mes }; for (const k of Object.keys(x)) if (k !== 'mes') o[k] = reais(x[k]); o.total = reais(Object.keys(x).filter((k) => k !== 'mes').reduce((s, k) => s + x[k], 0)); return o; }),
  };
}

const proxMes = (mes) => { const [a, m] = mes.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };

/** DAS: vence dia 20 do mês seguinte à competência. Lista desde a abertura (ou janeiro) até o mês atual. */
function calendarioDas(cfg, pagos, ano, hoje) {
  const ab = cfg && DATA.test(String(cfg.abertura || '')) ? cfg.abertura.slice(0, 7) : '';
  let mes = ab && ab.slice(0, 4) === ano ? ab : `${ano}-01`;
  if (ab && ab > `${ano}-12`) return [];
  const fim = `${ano}-12` < hoje.slice(0, 7) ? `${ano}-12` : hoje.slice(0, 7);
  const out = [];
  while (mes <= fim) {
    const venc = `${proxMes(mes)}-20`;
    const p = pagos.find((x) => x.competencia === mes);
    const status = p && p.pago ? 'pago' : (venc < hoje ? 'atrasado' : 'a_vencer');
    out.push({ competencia: mes, vencimento: venc, status, valor: p && Number(p.valor) > 0 ? p.valor : (Number(cfg && cfg.das_valor) > 0 ? cfg.das_valor : null), pago_em: (p && p.pago_em) || null });
    mes = proxMes(mes);
  }
  return out;
}

function alertas(fat, lim, das, dasn, hoje) {
  const out = [];
  const pct = lim.valor > 0 ? fat.total / lim.valor : 0;
  if (pct > 1.2) out.push({ nivel: 'alto', texto: `Faturamento passou mais de 20% do limite do MEI. Pela regra, o desenquadramento pode valer desde o início do ano: fale com seu contador já.` });
  else if (pct > 1) out.push({ nivel: 'alto', texto: `Faturamento passou do limite do MEI (até 20% a mais). Haverá DAS complementar sobre o excesso e a empresa sai do MEI no ano que vem: fale com seu contador.` });
  else if (pct >= 0.8) out.push({ nivel: 'medio', texto: `Você já usou ${Math.round(pct * 100)}% do limite do MEI neste ano.` });
  // Vários atrasados viram UM alerta (quem acabou de cadastrar a MEI não leva 10 avisos de uma vez).
  const atrasados = das.filter((d) => d.status === 'atrasado');
  if (atrasados.length === 1) out.push({ nivel: 'alto', tipo: 'das_atrasado', texto: `DAS de ${atrasados[0].competencia} venceu em ${atrasados[0].vencimento} e não está marcado como pago.` });
  else if (atrasados.length > 1) out.push({ nivel: 'alto', tipo: 'das_atrasado', texto: `${atrasados.length} DAS sem marcar como pagos (${atrasados[0].competencia} a ${atrasados[atrasados.length - 1].competencia}). Se já pagou, marque abaixo.` });
  for (const d of das) {
    if (d.status === 'atrasado') continue;
    if (d.status === 'a_vencer') { const dias = Math.round((Date.parse(d.vencimento) - Date.parse(hoje)) / 864e5); if (dias <= 5) out.push({ nivel: 'medio', texto: `DAS de ${d.competencia} vence ${dias <= 0 ? 'hoje' : 'em ' + dias + ' dia(s)'} (${d.vencimento}).` }); }
  }
  if (dasn && !dasn.entregue && hoje <= dasn.prazo && hoje >= `${dasn.prazo.slice(0, 4)}-01-01`) out.push({ nivel: 'medio', texto: `Declaração anual (DASN-SIMEI) de ${dasn.ano}: prazo até ${dasn.prazo}.` });
  if (dasn && !dasn.entregue && hoje > dasn.prazo) out.push({ nivel: 'alto', texto: `Declaração anual (DASN-SIMEI) de ${dasn.ano} passou do prazo (${dasn.prazo}) e não está marcada como entregue.` });
  return out;
}

// ---------- Conciliação explicável (PDF seção 7): score ordena, não prova; a pessoa aprova ----------
function candidatos(nota, lancs) {
  const tipo = nota.direcao === 'emitida' ? 'receita' : 'despesa';
  const nomes = [nota.destinatario_nome, nota.emitente_nome].join(' ').toLowerCase().split(/[^a-zà-ú0-9]+/).filter((p) => p.length >= 4);
  const out = [];
  for (const l of lancs) {
    if (l.tipo !== tipo || l.nota_id) continue;
    const motivos = []; let score = 0;
    const dv = Math.abs(cent(l.valor) - cent(nota.valor));
    if (dv === 0) { score += 50; motivos.push('mesmo valor'); } else if (dv <= Math.max(100, cent(nota.valor) * 0.01)) { score += 25; motivos.push('valor quase igual'); } else continue;
    const dias = Math.abs(Date.parse(l.data) - Date.parse(nota.data)) / 864e5;
    if (dias <= 3) { score += 25; motivos.push('data até 3 dias'); } else if (dias <= 30) { score += 10; motivos.push(`data a ${Math.round(dias)} dias`); } else continue;
    const desc = String(l.descricao || '').toLowerCase();
    if (nomes.some((p) => desc.includes(p))) { score += 15; motivos.push('nome parecido na descrição'); }
    if (l.perfil === 'pj') { score += 10; motivos.push('lançado como empresa'); }
    out.push({ lancamento_id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, score, motivos, confianca: score >= 85 ? 'alta' : score >= 60 ? 'media' : 'baixa' });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

const celula = (v) => { let s = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const br = (n) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',');

/** Relatório Mensal das Receitas Brutas (modelo do MEI): um CSV com os 12 meses do ano. */
function relatorioMensal(fat, cfg, ano) {
  const cab = ['Mês', 'Comércio com nota', 'Comércio sem nota', 'Indústria com nota', 'Indústria sem nota', 'Serviços com nota', 'Serviços sem nota', 'Total'];
  const linhas = [];
  for (let i = 1; i <= 12; i++) {
    const mes = `${ano}-${String(i).padStart(2, '0')}`;
    const x = fat.por_mes.find((p) => p.mes === mes) || {};
    linhas.push([mes, br(x.comercio_com_nota), br(x.comercio_sem_nota), br(x.industria_com_nota), br(x.industria_sem_nota), br(x.servicos_com_nota), br(x.servicos_sem_nota), br(x.total)]);
  }
  const topo = [[`Relatório Mensal das Receitas Brutas ${ano}`], [`CNPJ: ${cfg && cfg.cnpj ? cfg.cnpj : '(informe na aba MEI)'}`], [`Empresa: ${(cfg && cfg.razao) || ''}`], []];
  return [...topo, cab, ...linhas, [], ['Total do ano', '', '', '', '', '', '', br(fat.total)]].map((r) => r.map(celula).join(';')).join('\r\n');
}

// ---------- Ações ----------
const ACOES = ['mei_config', 'mei_config_salvar', 'mei_painel', 'nota_listar', 'nota_salvar', 'nota_importar', 'nota_apagar', 'nota_candidatos', 'nota_vincular', 'nota_lancar', 'mei_das_marcar', 'mei_dasn_marcar', 'mei_receita_salvar', 'mei_relatorio'];

async function agirMei(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const hoje = agoraIso.slice(0, 10);
  const lerCfg = async () => { const s = await base.collection('mei').doc('config').get(); return s && s.exists ? s.data() : null; };
  const anoDe = () => { const a = String(body.ano || hoje.slice(0, 4)); return ANO.test(a) ? a : null; };

  if (acao === 'mei_config') return [200, { config: await lerCfg(), limite_padrao: LIMITE_PADRAO, aviso: AVISO }];

  if (acao === 'mei_config_salvar') {
    const cnpj = dig(body.cnpj);
    if (!cnpjValido(cnpj)) return [400, { error: 'CNPJ inválido: confira os 14 números.' }];
    const abertura = texto(body.abertura, 10);
    if (abertura && !DATA.test(abertura)) return [400, { error: 'A data de abertura precisa estar no formato AAAA-MM-DD.' }];
    const lim = body.limite_anual === undefined || body.limite_anual === '' ? LIMITE_PADRAO : numero(body.limite_anual);
    if (!Number.isFinite(lim) || lim <= 0) return [400, { error: 'Limite anual inválido.' }];
    const das = body.das_valor === undefined || body.das_valor === '' || body.das_valor === null ? null : numero(body.das_valor);
    if (das !== null && (!Number.isFinite(das) || das <= 0 || das > 10000)) return [400, { error: 'Valor do DAS inválido.' }];
    const atividade = ATIVIDADES.includes(body.atividade) ? body.atividade : 'servicos';
    const cfg = { cnpj, razao: texto(body.razao, 120), atividade, abertura: abertura || null, municipio: texto(body.municipio, 80) || null, limite_anual: reais(cent(lim)), das_valor: das === null ? null : reais(cent(das)), tem_empregado: body.tem_empregado === true, atualizado_em: agoraIso };
    await base.collection('mei').doc('config').set(cfg);
    return [200, { ok: true, config: cfg }];
  }

  if (acao === 'nota_importar') {
    const cfg = await lerCfg();
    const arquivos = Array.isArray(body.arquivos) ? body.arquivos.slice(0, 50) : [{ nome: body.nome, conteudo: body.conteudo }];
    const existentes = new Set((await listar(base.collection('notas'))).map((n) => n.id));
    const resultado = { importadas: [], repetidas: [], rejeitadas: [] };
    for (const a of arquivos) {
      const nome = texto(a && a.nome, 120) || 'arquivo';
      const lido = lerXml(a && a.conteudo);
      if (!lido.ok) { resultado.rejeitadas.push({ nome, motivo: lido.erro }); continue; }
      const v = validarNota({ ...lido.nota, origem: 'xml' }, cfg && cfg.cnpj);
      if (!v.ok) { resultado.rejeitadas.push({ nome, motivo: v.erro }); continue; }
      const id = idDaNota(v.item);
      if (existentes.has(id)) { resultado.repetidas.push({ nome, id, numero: v.item.numero }); continue; }
      existentes.add(id);
      await base.collection('notas').doc(id).set({ ...v.item, arquivo: nome, hash_arquivo: crypto.createHash('sha256').update(String(a.conteudo)).digest('hex'), importado_em: agoraIso });
      resultado.importadas.push({ nome, id, ...v.item });
    }
    return [200, { ok: true, ...resultado }];
  }

  if (acao === 'nota_salvar') {
    const cfg = await lerCfg();
    const v = validarNota({ ...body, origem: 'mao' }, cfg && cfg.cnpj);
    if (!v.ok) return [400, { error: v.erro }];
    const id = texto(body.id, 60) || idDaNota(v.item);
    const ref = base.collection('notas').doc(id);
    const antes = await ref.get();
    if (!body.id && antes && antes.exists) return [409, { error: 'Esta nota já está cadastrada.', id }];
    const anterior = antes && antes.exists ? antes.data() : {};
    await ref.set({ ...anterior, ...v.item, atualizado_em: agoraIso });
    return [200, { ok: true, id, item: { id, ...v.item } }];
  }

  if (acao === 'nota_apagar') {
    const id = texto(body.id, 60);
    if (!id) return [400, { error: 'Diga qual nota apagar.' }];
    await base.collection('notas').doc(id).delete();
    return [200, { ok: true }];
  }

  if (acao === 'nota_listar') {
    const ano = anoDe(); if (!ano) return [400, { error: 'O ano precisa ter 4 números.' }];
    const busca = texto(body.busca, 60).toLowerCase();
    const buscaNum = cent(numero(busca));
    let notas = (await listar(base.collection('notas'))).filter((n) => String(n.data).startsWith(ano + '-'));
    if (body.direcao === 'emitida' || body.direcao === 'recebida') notas = notas.filter((n) => n.direcao === body.direcao);
    if (busca) notas = notas.filter((n) => [n.numero, n.chave, n.emitente_nome, n.destinatario_nome, n.descricao, n.emitente_doc, n.destinatario_doc].join(' ').toLowerCase().includes(busca) || (buscaNum > 0 && cent(n.valor) === buscaNum));
    notas.sort((a, b) => String(b.data).localeCompare(String(a.data)));
    return [200, { notas, total: reais(notas.filter((n) => n.status !== 'cancelada').reduce((s, n) => s + cent(n.valor), 0)), fonte: 'notas importadas (XML) e lançadas à mão', atualizado_em: agoraIso }];
  }

  if (acao === 'mei_receita_salvar') {
    const mes = texto(body.mes, 7);
    if (!MES.test(mes)) return [400, { error: 'O mês precisa estar no formato AAAA-MM.' }];
    const r = { mes, atualizado_em: agoraIso };
    for (const a of ATIVIDADES) { const n = body[a] === undefined || body[a] === '' ? 0 : numero(body[a]); if (!Number.isFinite(n) || n < 0) return [400, { error: 'Valores precisam ser números iguais ou maiores que zero.' }]; r[a] = reais(cent(n)); }
    await base.collection('mei_receitas').doc(mes).set(r);
    return [200, { ok: true, item: r }];
  }

  if (acao === 'mei_das_marcar') {
    const comps = Array.isArray(body.competencias) ? body.competencias.slice(0, 120).map((x) => texto(x, 7)) : [texto(body.competencia, 7)];
    if (!comps.length || !comps.every((x) => MES.test(x))) return [400, { error: 'A competência precisa estar no formato AAAA-MM.' }];
    const valor = body.valor === undefined || body.valor === '' ? null : numero(body.valor);
    if (valor !== null && (!Number.isFinite(valor) || valor <= 0)) return [400, { error: 'Valor do DAS inválido.' }];
    const pago = body.pago !== false;
    for (const comp of comps) await base.collection('mei_das').doc(comp).set({ competencia: comp, pago, valor: valor === null ? null : reais(cent(valor)), pago_em: pago ? (DATA.test(texto(body.pago_em, 10)) ? body.pago_em : hoje) : null, atualizado_em: agoraIso });
    return [200, { ok: true, marcados: comps.length }];
  }

  if (acao === 'mei_dasn_marcar') {
    const ano = anoDe(); if (!ano) return [400, { error: 'O ano precisa ter 4 números.' }];
    await base.collection('mei').doc('dasn_' + ano).set({ ano, entregue: body.entregue !== false, entregue_em: body.entregue !== false ? hoje : null });
    return [200, { ok: true }];
  }

  if (acao === 'nota_candidatos' || acao === 'nota_vincular' || acao === 'nota_lancar') {
    const id = texto(body.nota_id, 60);
    const s = id ? await base.collection('notas').doc(id).get() : null;
    if (!s || !s.exists) return [404, { error: 'Nota não encontrada.' }];
    const nota = { id, ...s.data() };
    if (acao === 'nota_candidatos') {
      const lancs = await listar(base.collection('lancamentos'));
      return [200, { nota, candidatos: candidatos(nota, lancs), aviso: 'A pontuação só ordena as sugestões: confira e confirme você mesmo.' }];
    }
    if (nota.lancamento_id) return [409, { error: 'Esta nota já está ligada a um lançamento.' }];
    if (acao === 'nota_vincular') {
      const lid = texto(body.lancamento_id, 60);
      const ls = lid ? await base.collection('lancamentos').doc(lid).get() : null;
      if (!ls || !ls.exists) return [404, { error: 'Lançamento não encontrado.' }];
      await base.collection('lancamentos').doc(lid).set({ ...ls.data(), nota_id: id, perfil: 'pj' });
      await base.collection('notas').doc(id).set({ ...s.data(), lancamento_id: lid, conciliado_em: agoraIso });
      return [200, { ok: true }];
    }
    // nota_lancar: a pessoa confirmou na tela; cria o lançamento da empresa a partir da nota.
    if (nota.status === 'cancelada') return [400, { error: 'Nota cancelada não vira lançamento.' }];
    const emitida = nota.direcao === 'emitida';
    const quem = emitida ? nota.destinatario_nome : nota.emitente_nome;
    const lid = 'nl' + crypto.createHash('sha1').update(id).digest('hex').slice(0, 18);
    const l = { data: nota.data, descricao: `${emitida ? 'Nota emitida' : 'Nota recebida'} ${nota.numero || ''}${quem ? ' · ' + quem : ''}`.slice(0, 120), estabelecimento: (quem || '').slice(0, 120), valor: nota.valor, moeda: 'BRL', tipo: emitida ? 'receita' : 'despesa', categoria: 'outros', documento: 'nota_fiscal', perfil: 'pj', origem: 'mei', nota_id: id, status: nota.data > hoje ? 'previsto' : 'realizado', criado_em: agoraIso };
    await base.collection('lancamentos').doc(lid).set(l);
    await base.collection('notas').doc(id).set({ ...s.data(), lancamento_id: lid, conciliado_em: agoraIso });
    return [200, { ok: true, lancamento_id: lid }];
  }

  // mei_painel e mei_relatorio
  const ano = anoDe(); if (!ano) return [400, { error: 'O ano precisa ter 4 números.' }];
  const [cfg, notas, receitas, pagos] = await Promise.all([lerCfg(), listar(base.collection('notas')), listar(base.collection('mei_receitas')), listar(base.collection('mei_das'))]);
  const fat = faturamento(notas, receitas, ano);
  if (acao === 'mei_relatorio') return [200, { csv: relatorioMensal(fat, cfg, ano), nome_arquivo: `relatorio-mensal-receitas-mei-${ano}.csv`, resumo: fat }];
  const lim = limiteDoAno(cfg, ano);
  const das = calendarioDas(cfg, pagos, ano, hoje);
  const anoDasn = String(Number(hoje.slice(0, 4)) - 1);
  const dasnSnap = await base.collection('mei').doc('dasn_' + anoDasn).get();
  const fatAnt = faturamento(notas, receitas, anoDasn);
  const dasn = cfg ? { ano: anoDasn, prazo: `${hoje.slice(0, 4)}-05-31`, entregue: !!(dasnSnap && dasnSnap.exists && dasnSnap.data().entregue), receita_total: fatAnt.total, receita_comercio_industria: fatAnt.comercio_industria, receita_servicos: fatAnt.servicos, tem_empregado: !!cfg.tem_empregado } : null;
  const emitidasAno = notas.filter((n) => n.direcao === 'emitida' && String(n.data).startsWith(ano + '-'));
  return [200, {
    config: cfg, ano, faturamento: fat, limite: lim, usado_pct: lim.valor > 0 ? Math.round((fat.total / lim.valor) * 1000) / 10 : 0, disponivel: reais(Math.max(0, cent(lim.valor) - cent(fat.total))),
    das, dasn, alertas: cfg ? alertas(fat, lim, das, dasn, hoje) : [{ nivel: 'medio', texto: 'Cadastre o CNPJ da sua MEI para começar.' }],
    notas_emitidas: emitidasAno.length, notas_recebidas: notas.filter((n) => n.direcao === 'recebida' && String(n.data).startsWith(ano + '-')).length,
    sem_conciliar: emitidasAno.filter((n) => !n.lancamento_id && n.status !== 'cancelada').length,
    fonte: 'notas importadas/lançadas e receitas sem nota informadas por você', atualizado_em: agoraIso, aviso: AVISO,
  }];
}

module.exports = { agirMei, lerXml, validarNota, idDaNota, limiteDoAno, faturamento, calendarioDas, candidatos, relatorioMensal, cnpjValido, LIMITE_PADRAO, AVISO };
