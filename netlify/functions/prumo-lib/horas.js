'use strict';
/**
 * Kernex Finance: controle de horas de consultoria PJ (dono 10/12/2026).
 *
 * O que faz: clientes com valor/hora, cronômetro (o início fica gravado no servidor, então
 * sobrevive a fechar o app), lançamento manual de horas, totais do mês por cliente e
 * estimativa de quanto cai na conta PJ.
 * O que NÃO faz: não mistura horas com lançamentos. Horas vivem nas coleções próprias
 * `horas_clientes` e `horas_sessoes`; só viram lançamento no momento do faturamento
 * (`horas_sessao_faturar`), como receita, categoria 'renda', perfil 'pj', com `sessao_id`.
 *
 * Estimativa PJ (MEI): bruto − DAS fixo mensal − custos fixos mensais configurados.
 * O MEI paga o DAS, um valor fixo por mês, e NÃO uma alíquota % sobre cada nota
 * (primeira NFS-e do dono, 04/12/2026, PO36082: 17h × R$ 50 = R$ 850, líquido R$ 850,
 * sem retenção; XML opSimpNac=2 = optante MEI). Por isso não há alíquota aqui:
 * o DAS vem da configuração da MEI (`mei/config`, campo `das_valor`, já existente) ou,
 * se não estiver lá, da configuração de horas. Sem DAS configurado, o líquido não é
 * mostrado — só o bruto, com aviso. Premissas são sempre devolvidas em `premissas`.
 * Dinheiro: somas em centavos inteiros.
 */
const crypto = require('crypto');
const prv = require('./previsto');

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MES = /^\d{4}-\d{2}$/;
const VALOR_HORA_PADRAO = 50;
const STATUS_SESSAO = ['pendente', 'faturado', 'pago'];
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const dig = (s) => String(s || '').replace(/\D/g, '');
const cent = (v) => Math.round(Number(v) * 100);
const reais = (c) => Math.round(c) / 100;
const numero = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : NaN);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fmtMin = (m) => { const h = Math.floor(m / 60); const mm = m % 60; return h ? `${h}h${mm ? ` ${mm}min` : ''}` : `${mm}min`; };

/** Valor da sessão em centavos: minutos × valor/hora, arredondado uma vez. */
function valorSessaoCentavos(minutos, valorHora) {
  return Math.round((minutos * cent(valorHora)) / 60);
}
function valorHoraDe(cliente, cfg) {
  const v = cliente && Number(cliente.valor_hora) > 0 ? Number(cliente.valor_hora)
    : cfg && Number(cfg.valor_hora_padrao) > 0 ? Number(cfg.valor_hora_padrao) : VALOR_HORA_PADRAO;
  return reais(cent(v));
}

function validarCliente(o) {
  const nome = texto(o && o.nome, 80);
  if (!nome) return { ok: false, erro: 'Dê um nome para o cliente.' };
  const vh = o.valor_hora === undefined || o.valor_hora === null || o.valor_hora === '' ? null : numero(o.valor_hora);
  if (vh !== null && (!Number.isFinite(vh) || vh <= 0 || vh > 10000)) return { ok: false, erro: 'O valor da hora precisa ser maior que zero.' };
  return { ok: true, item: { nome, valor_hora: vh === null ? null : reais(cent(vh)), ativo: o.ativo !== false, contato: texto(o.contato, 120) || null } };
}

function validarCustosFixos(lista) {
  const out = [];
  for (const f of Array.isArray(lista) ? lista.slice(0, 50) : []) {
    const nome = texto(f && f.nome, 60); const valor = numero(f && f.valor);
    if (!nome) continue;
    if (!Number.isFinite(valor) || valor <= 0) return { ok: false, erro: `Valor inválido em "${nome}".` };
    out.push({ nome, valor: reais(cent(valor)) });
  }
  return { ok: true, custos: out };
}

function validarConfig(o) {
  const vh = o.valor_hora_padrao === undefined || o.valor_hora_padrao === null || o.valor_hora_padrao === '' ? VALOR_HORA_PADRAO : numero(o.valor_hora_padrao);
  if (!Number.isFinite(vh) || vh <= 0 || vh > 10000) return { ok: false, erro: 'O valor padrão da hora precisa ser maior que zero.' };
  const das = o.das_valor === undefined || o.das_valor === null || o.das_valor === '' ? null : numero(o.das_valor);
  if (das !== null && (!Number.isFinite(das) || das <= 0 || das > 10000)) return { ok: false, erro: 'Valor do DAS inválido.' };
  const cf = validarCustosFixos(o.custos_fixos);
  if (!cf.ok) return cf;
  return { ok: true, item: { valor_hora_padrao: reais(cent(vh)), das_valor: das === null ? null : reais(cent(das)), custos_fixos: cf.custos } };
}

function validarSessaoManual(o, cliente) {
  const data = texto(o && o.data, 10);
  if (!DATA.test(data)) return { ok: false, erro: 'A data precisa estar no formato AAAA-MM-DD.' };
  const inicio = texto(o.inicio, 5); const fim = texto(o.fim, 5);
  const hm = /^([01]\d|2[0-3]):[0-5]\d$/;
  let minutos = null;
  if (inicio && fim) {
    if (!hm.test(inicio) || !hm.test(fim)) return { ok: false, erro: 'Horário inválido (use HH:MM).' };
    const [hi, mi] = inicio.split(':').map(Number); const [hf, mf] = fim.split(':').map(Number);
    minutos = (hf * 60 + mf) - (hi * 60 + mi);
    if (minutos <= 0) return { ok: false, erro: 'O fim precisa ser depois do início.' };
    if (minutos > 24 * 60) return { ok: false, erro: 'Uma sessão pode ter no máximo 24 horas.' };
  } else if (o.minutos !== undefined && o.minutos !== null && o.minutos !== '') {
    minutos = Math.round(Number(o.minutos));
    if (!Number.isInteger(minutos) || minutos <= 0 || minutos > 24 * 60) return { ok: false, erro: 'Os minutos precisam ser de 1 a 1440.' };
  } else return { ok: false, erro: 'Informe início e fim ou a quantidade de minutos.' };
  const vh = valorHoraDe(cliente, null);
  return { ok: true, item: { cliente_id: cliente.id, data, inicio: inicio || null, fim: fim || null, minutos, descricao: texto(o.descricao, 120) || null, origem: 'manual', status: 'pendente', perfil: 'pj', valor_hora: vh, valor_bruto: reais(valorSessaoCentavos(minutos, vh)) } };
}

/** DAS do mês: primeiro `mei/config.das_valor`, senão `config/horas.das_valor`. */
async function lerDas(base, cfgHoras) {
  try {
    const s = await base.collection('mei').doc('config').get();
    const v = s && s.exists && Number(s.data().das_valor);
    if (v > 0) return { valor: reais(cent(v)), fonte: 'mei' };
  } catch { /* sem MEI cadastrada: usa a configuração de horas */ }
  const v = cfgHoras && Number(cfgHoras.das_valor);
  return v > 0 ? { valor: reais(cent(v)), fonte: 'horas' } : { valor: null, fonte: null };
}

function resumoDoMes(sessoes, clientes, das, custosFixos, mes) {
  const porCliente = new Map();
  let minutosTotal = 0; let brutoCent = 0;
  for (const s of sessoes) {
    if (!String(s.data).startsWith(mes) || s.status === 'em_andamento') continue;
    const c = clientes.find((x) => x.id === s.cliente_id) || { nome: 'Cliente removido' };
    const e = porCliente.get(s.cliente_id) || { cliente_id: s.cliente_id, cliente: c.nome, valor_hora: s.valor_hora || null, minutos: 0, bruto_cent: 0, sessoes: 0, faturado_cent: 0, pago_cent: 0 };
    e.minutos += Number(s.minutos) || 0; e.bruto_cent += cent(s.valor_bruto); e.sessoes += 1;
    if (s.status === 'faturado' || s.status === 'pago') e.faturado_cent += cent(s.valor_bruto);
    if (s.status === 'pago') e.pago_cent += cent(s.valor_bruto);
    porCliente.set(s.cliente_id, e);
    minutosTotal += Number(s.minutos) || 0; brutoCent += cent(s.valor_bruto);
  }
  const por_cliente = [...porCliente.values()].map((e) => ({ ...e, horas: fmtMin(e.minutos), bruto: reais(e.bruto_cent), faturado: reais(e.faturado_cent), pago: reais(e.pago_cent) }));
  const custosCent = (custosFixos || []).reduce((t, f) => t + cent(f.valor), 0);
  const dasCent = das && das.valor ? cent(das.valor) : 0;
  const liquido = das && das.valor ? reais(brutoCent - dasCent - custosCent) : null;
  const premissas = ['MEI: o DAS é um valor fixo por mês — não há alíquota % sobre cada nota.'];
  if (das && das.valor) premissas.push(`DAS de ${reais(dasCent).toFixed(2).replace('.', ',')} (configurado em ${das.fonte === 'mei' ? 'MEI e notas' : 'Horas > Configuração'}).`);
  else premissas.push('DAS ainda não configurado: o líquido estimado não aparece até você informar o valor do DAS.');
  for (const f of custosFixos || []) premissas.push(`Custo fixo: ${f.nome} R$ ${Number(f.valor).toFixed(2).replace('.', ',')}/mês.`);
  if (!por_cliente.length) premissas.push('Nenhuma sessão neste mês.');
  return {
    mes, minutos: minutosTotal, horas: fmtMin(minutosTotal), bruto: reais(brutoCent),
    deducoes: [{ nome: 'DAS (MEI)', valor: das && das.valor ? reais(dasCent) : null }, ...(custosFixos || []).map((f) => ({ nome: f.nome, valor: f.valor }))],
    liquido_estimado: liquido, por_cliente,
    premissas,
    aviso: 'Estimativa, não valor certo: o DAS é fixo, mas pode mudar; confira com seu contador.',
  };
}

const celula = (v) => { let s = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const br = (n) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',');

const ACOES = ['horas_config', 'horas_config_salvar', 'horas_cliente_salvar', 'horas_cliente_listar', 'horas_cliente_apagar',
  'horas_timer_iniciar', 'horas_timer_parar', 'horas_timer_ativo', 'horas_sessao_salvar', 'horas_sessao_apagar',
  'horas_sessao_faturar', 'horas_sessao_pago', 'horas_resumo', 'horas_exportar', 'horas_relatorio', 'horas_nfse_salvar'];

async function agirHoras(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const hoje = prv.hojeDe(agoraIso);
  const lerCfg = async () => { const s = await base.collection('config').doc('horas').get(); return s && s.exists ? s.data() : null; };
  const lerClientes = async () => (await listar(base.collection('horas_clientes'))).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const lerSessoes = async () => await listar(base.collection('horas_sessoes'));

  if (acao === 'horas_config') return [200, { config: await lerCfg(), valor_hora_padrao: VALOR_HORA_PADRAO }];

  if (acao === 'horas_config_salvar') {
    const v = validarConfig(body);
    if (!v.ok) return [400, { error: v.erro }];
    const cfg = { ...v.item, atualizado_em: agoraIso };
    await base.collection('config').doc('horas').set(cfg);
    return [200, { ok: true, config: cfg }];
  }

  if (acao === 'horas_cliente_salvar') {
    const v = validarCliente(body);
    if (!v.ok) return [400, { error: v.erro }];
    const id = texto(body.id, 60) || 'hc-' + novoId();
    const antes = await base.collection('horas_clientes').doc(id).get();
    await base.collection('horas_clientes').doc(id).set({ ...(antes && antes.exists ? antes.data() : {}), ...v.item, atualizado_em: agoraIso });
    return [200, { ok: true, id, item: { id, ...v.item } }];
  }
  if (acao === 'horas_cliente_listar') return [200, { clientes: await lerClientes() }];
  if (acao === 'horas_cliente_apagar') {
    const id = texto(body.id, 60);
    if (!id) return [400, { error: 'Diga qual cliente apagar.' }];
    const tem = (await lerSessoes()).some((s) => s.cliente_id === id);
    if (tem) return [409, { error: 'Este cliente tem sessões registradas. Desative-o em vez de apagar.' }];
    await base.collection('horas_clientes').doc(id).delete();
    return [200, { ok: true }];
  }

  if (acao === 'horas_timer_ativo') {
    const emAndamento = (await lerSessoes()).find((s) => s.status === 'em_andamento');
    if (!emAndamento) return [200, { ativo: null }];
    const clientes = await lerClientes();
    return [200, { ativo: { ...emAndamento, cliente: (clientes.find((x) => x.id === emAndamento.cliente_id) || {}).nome || null, minutos_decorridos: Math.max(0, Math.floor((Date.parse(agoraIso) - Date.parse(emAndamento.inicio)) / 60000)) } }];
  }

  if (acao === 'horas_timer_iniciar') {
    const clienteId = texto(body.cliente_id, 60);
    const clientes = await lerClientes();
    const cliente = clientes.find((x) => x.id === clienteId && x.ativo !== false);
    if (!cliente) return [400, { error: 'Escolha um cliente ativo.' }];
    const emAndamento = (await lerSessoes()).find((s) => s.status === 'em_andamento');
    if (emAndamento) return [409, { error: 'Já há um cronômetro rodando. Pare ele antes de começar outro.', sessao_id: emAndamento.id }];
    const id = 'hs-' + novoId();
    const cfg = await lerCfg();
    const item = { cliente_id: cliente.id, data: hoje, inicio: agoraIso, fim: null, minutos: null, descricao: texto(body.descricao, 120) || null, origem: 'timer', status: 'em_andamento', perfil: 'pj', valor_hora: valorHoraDe(cliente, cfg), valor_bruto: null, criado_em: agoraIso };
    await base.collection('horas_sessoes').doc(id).set(item);
    return [200, { ok: true, id, sessao: { id, ...item } }];
  }

  if (acao === 'horas_timer_parar') {
    const id = texto(body.id, 60);
    const sessoes = await lerSessoes();
    const alvo = id ? sessoes.find((s) => s.id === id) : sessoes.find((s) => s.status === 'em_andamento');
    if (!alvo || alvo.status !== 'em_andamento') return [404, { error: 'Nenhum cronômetro rodando.' }];
    const minutos = Math.max(1, Math.round((Date.parse(agoraIso) - Date.parse(alvo.inicio)) / 60000));
    const fim = new Date(Date.parse(agoraIso) - 3 * 3600000).toISOString().slice(11, 16); // hora de Brasília, como hojeDe (agoraIso é UTC)
    const item = { ...alvo, fim, minutos, status: 'pendente', valor_bruto: reais(valorSessaoCentavos(minutos, alvo.valor_hora || VALOR_HORA_PADRAO)), atualizado_em: agoraIso };
    await base.collection('horas_sessoes').doc(alvo.id).set(item);
    return [200, { ok: true, id: alvo.id, sessao: { id: alvo.id, ...item } }];
  }

  if (acao === 'horas_sessao_salvar') {
    const clientes = await lerClientes();
    const cliente = clientes.find((x) => x.id === texto(body.cliente_id, 60) && x.ativo !== false);
    if (!cliente) return [400, { error: 'Escolha um cliente ativo.' }];
    const v = validarSessaoManual(body, cliente);
    if (!v.ok) return [400, { error: v.erro }];
    const id = texto(body.id, 60) || 'hs-' + novoId();
    const antes = await base.collection('horas_sessoes').doc(id).get();
    const anterior = antes && antes.exists ? antes.data() : {};
    if (anterior.status === 'faturado' || anterior.status === 'pago') return [409, { error: 'Sessão já faturada: não dá para editar. Cancele o faturamento antes.' }];
    await base.collection('horas_sessoes').doc(id).set({ ...anterior, ...v.item, criado_em: anterior.criado_em || agoraIso, atualizado_em: agoraIso });
    return [200, { ok: true, id, item: { id, ...v.item } }];
  }

  if (acao === 'horas_sessao_apagar') {
    const id = texto(body.id, 60);
    if (!id) return [400, { error: 'Diga qual sessão apagar.' }];
    const s = await base.collection('horas_sessoes').doc(id).get();
    if (!s || !s.exists) return [404, { error: 'Sessão não encontrada.' }];
    if (s.data().status === 'faturado' || s.data().status === 'pago') return [409, { error: 'Sessão já faturada: não dá para apagar.' }];
    await base.collection('horas_sessoes').doc(id).delete();
    return [200, { ok: true }];
  }

  if (acao === 'horas_sessao_faturar') {
    // Só aqui a hora vira lançamento: receita PJ, categoria renda, com sessao_id. Nunca antes.
    const id = texto(body.id, 60);
    if (!id) return [400, { error: 'Diga qual sessão faturar.' }];
    const s = await base.collection('horas_sessoes').doc(id).get();
    if (!s || !s.exists) return [404, { error: 'Sessão não encontrada.' }];
    const sess = s.data();
    if (sess.status === 'em_andamento') return [409, { error: 'Pare o cronômetro antes de faturar.' }];
    if (sess.status === 'faturado' || sess.status === 'pago') return [409, { error: 'Esta sessão já foi faturada.', lancamento_id: sess.lancamento_id || null }];
    const clientes = await lerClientes();
    const cliente = clientes.find((x) => x.id === sess.cliente_id) || {};
    const lid = 'hr-' + id;
    const lanc = { data: sess.data, descricao: `Consultoria ${cliente.nome || ''} — ${fmtMin(sess.minutos)}`.slice(0, 120), estabelecimento: (cliente.nome || 'Consultoria').slice(0, 120), valor: sess.valor_bruto, moeda: 'BRL', tipo: 'receita', categoria: 'renda', documento: 'horas', perfil: 'pj', origem: 'horas', sessao_id: id, status: prv.statusInicial(sess.data, hoje), criado_em: agoraIso };
    await base.collection('lancamentos').doc(lid).set(lanc);
    await base.collection('horas_sessoes').doc(id).set({ ...sess, status: 'faturado', lancamento_id: lid, faturado_em: agoraIso });
    return [200, { ok: true, lancamento_id: lid }];
  }

  if (acao === 'horas_sessao_pago') {
    const id = texto(body.id, 60);
    if (!id) return [400, { error: 'Diga qual sessão.' }];
    const s = await base.collection('horas_sessoes').doc(id).get();
    if (!s || !s.exists) return [404, { error: 'Sessão não encontrada.' }];
    if (s.data().status !== 'faturado') return [409, { error: 'Só sessão faturada pode ser marcada como paga.' }];
    await base.collection('horas_sessoes').doc(id).set({ ...s.data(), status: 'pago', pago_em: agoraIso });
    return [200, { ok: true }];
  }

  // F07 (10/12/2026): fechar o ciclo horas → nota → recebimento. Dados da última nota guardados por cliente
  // (tomador, CNPJ, descrição, código do serviço); o app só monta o rascunho — quem emite é a pessoa, no site da prefeitura.
  if (acao === 'horas_nfse_salvar') {
    const id = texto(body.cliente_id, 60);
    if (!id) return [400, { error: 'Diga qual cliente.' }];
    const snap = await base.collection('horas_clientes').doc(id).get();
    if (!snap || !snap.exists) return [404, { error: 'Cliente não encontrado.' }];
    const nfse = { tomador: texto(body.tomador, 120) || null, documento: texto(body.documento, 20) || null, descricao: texto(body.descricao, 600) || null,
      codigo_servico: texto(body.codigo_servico, 20) || null, municipio: texto(body.municipio, 60) || null, referencia: texto(body.referencia, 60) || null };
    await base.collection('horas_clientes').doc(id).set({ ...snap.data(), nfse, atualizado_em: agoraIso });
    return [200, { ok: true, nfse }];
  }
  if (acao === 'horas_relatorio') {
    const mes = texto(body.mes, 7) || hoje.slice(0, 7);
    const id = texto(body.cliente_id, 60);
    if (!MES.test(mes)) return [400, { error: 'O mês precisa estar no formato AAAA-MM.' }];
    if (!id) return [400, { error: 'Diga qual cliente.' }];
    const [clientes, sessoes] = await Promise.all([lerClientes(), lerSessoes()]);
    const cl = clientes.find((x) => x.id === id);
    if (!cl) return [404, { error: 'Cliente não encontrado.' }];
    const doMes = sessoes.filter((x) => x.cliente_id === id && String(x.data).startsWith(mes) && x.status !== 'em_andamento').sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const porDia = new Map();
    for (const x of doMes) { const d = porDia.get(x.data) || { data: x.data, minutos: 0, bruto_cent: 0, descricoes: [] }; d.minutos += Number(x.minutos) || 0; d.bruto_cent += cent(x.valor_bruto); if (x.descricao) d.descricoes.push(x.descricao); porDia.set(x.data, d); }
    const dias = [...porDia.values()].map((d) => ({ data: d.data, horas: fmtMin(d.minutos), minutos: d.minutos, bruto: reais(d.bruto_cent), descricao: [...new Set(d.descricoes)].join('; ') }));
    const minutos = dias.reduce((t, d) => t + d.minutos, 0);
    const totalCent = doMes.reduce((t, x) => t + cent(x.valor_bruto), 0);
    const valoresHora = [...new Set(doMes.map((x) => Number(x.valor_hora) || 0))].filter((v) => v > 0);
    const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
    const brl = (v) => 'R$ ' + br(v);
    const periodo = dias.length ? dm(dias[0].data) + ' a ' + dm(dias[dias.length - 1].data) : '—';
    const vh = valoresHora.length === 1 ? brl(valoresHora[0]) + '/h' : valoresHora.length ? valoresHora.map((v) => brl(v)).join(', ') + ' por hora (varia por sessão)' : '—';
    const texto_relatorio = [`Relatório de horas — ${cl.nome} — ${mes.slice(5)}/${mes.slice(0, 4)}`, `Período: ${periodo}`, '',
      ...dias.map((d) => `${dm(d.data)}  ${d.horas}  ${brl(d.bruto)}${d.descricao ? '  — ' + d.descricao : ''}`), '',
      `Total: ${fmtMin(minutos)} · valor/hora ${vh} · ${brl(reais(totalCent))}`].join('\n');
    const n = cl.nfse || {};
    const rascunho_nfse = { tomador: n.tomador || cl.nome, documento: n.documento || null, codigo_servico: n.codigo_servico || null, municipio: n.municipio || null,
      valor: reais(totalCent), descricao: (n.descricao ? n.descricao + ' — ' : 'Serviços de consultoria — ') + `período ${periodo}: ${fmtMin(minutos)} × ${vh}${n.referencia ? ' — ' + n.referencia : ''}`,
      aviso: 'Rascunho para conferir. O app não emite a nota: copie os dados no site da prefeitura.' };
    return [200, { cliente: cl.nome, mes, periodo, dias, horas: fmtMin(minutos), minutos, total: reais(totalCent), valores_hora: valoresHora, texto: texto_relatorio, rascunho_nfse, nfse_salva: cl.nfse || null }];
  }
  if (acao === 'horas_resumo' || acao === 'horas_exportar') {
    const mes = texto(body.mes, 7) || hoje.slice(0, 7);
    if (!MES.test(mes)) return [400, { error: 'O mês precisa estar no formato AAAA-MM.' }];
    const [clientes, sessoes, cfg] = await Promise.all([lerClientes(), lerSessoes(), lerCfg()]);
    const das = await lerDas(base, cfg);
    const resumo = resumoDoMes(sessoes, clientes, das, (cfg && cfg.custos_fixos) || [], mes);
    const doMes = sessoes.filter((s) => String(s.data).startsWith(mes)).sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.criado_em || '').localeCompare(String(a.criado_em || '')));
    if (acao === 'horas_resumo') {
      const emAndamento = sessoes.find((s) => s.status === 'em_andamento');
      return [200, { ...resumo, clientes, sessoes: doMes, timer_ativo: emAndamento ? { id: emAndamento.id, cliente_id: emAndamento.cliente_id, inicio: emAndamento.inicio } : null, config: cfg, das_valor: das.valor }];
    }
    const linhas = [['Data', 'Cliente', 'Descrição', 'Início', 'Fim', 'Minutos', 'Valor/hora (R$)', 'Bruto (R$)', 'Status']];
    for (const s of doMes) {
      const cl = clientes.find((x) => x.id === s.cliente_id) || {};
      linhas.push([s.data, cl.nome || '', s.descricao || '', s.inicio || '', s.fim || '', s.minutos == null ? '' : s.minutos, br(s.valor_hora), br(s.valor_bruto), s.status]);
    }
    const topo = [[`Horas de consultoria — ${mes}`], [`Bruto: R$ ${br(resumo.bruto)}${resumo.liquido_estimado != null ? ` · Líquido estimado (MEI): R$ ${br(resumo.liquido_estimado)}` : ' · Líquido estimado: configure o DAS'}`], []];
    return [200, { csv: [...topo, ...linhas].map((r) => r.map(celula).join(';')).join('\r\n'), nome_arquivo: `horas-consultoria-${mes}.csv`, resumo }];
  }
  return null;
}

module.exports = { agirHoras, validarCliente, validarSessaoManual, validarConfig, valorSessaoCentavos, valorHoraDe, resumoDoMes, fmtMin, VALOR_HORA_PADRAO };
