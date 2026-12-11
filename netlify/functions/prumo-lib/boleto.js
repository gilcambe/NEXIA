'use strict';
// F20 (2ª leva do compilado de 10/12/2026): ler boleto pela linha digitável (47 dígitos, bancário; 48, contas de
// consumo e impostos) ou pelo código de barras de 44 dígitos (câmera). Confere os dígitos verificadores, tira valor,
// vencimento e banco, e lança como conta a pagar (lançamento futuro). O app não paga nada.
const prv = require('./previsto');
const so = (s) => String(s || '').replace(/\D/g, '');
const BANCOS = { '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '070': 'BRB', '077': 'Inter', '104': 'Caixa', '208': 'BTG Pactual', '212': 'Original', '237': 'Bradesco', '260': 'Nubank', '290': 'PagBank', '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay', '422': 'Safra', '748': 'Sicredi', '756': 'Sicoob' };
const SEGMENTOS = { 1: 'Prefeitura', 2: 'Saneamento', 3: 'Energia elétrica e gás', 4: 'Telecomunicações', 5: 'Órgão do governo', 6: 'Carnê / empresa', 7: 'Multa de trânsito', 9: 'Uso do banco' };

/** Módulo 10 (pesos 2,1 da direita; soma os algarismos do produto). */
function mod10(n) { let s = 0, p = 2; for (let i = n.length - 1; i >= 0; i--) { const x = Number(n[i]) * p; s += x > 9 ? x - 9 : x; p = p === 2 ? 1 : 2; } return (10 - (s % 10)) % 10; }
/** Módulo 11 (pesos 2..9 da direita). Bancário: 0, 10 e 11 viram 1. Arrecadação: resto 0 ou 1 vira 0. */
function mod11(n, arrecadacao = false) {
  let s = 0, p = 2; for (let i = n.length - 1; i >= 0; i--) { s += Number(n[i]) * p; p = p === 9 ? 2 : p + 1; }
  const r = s % 11;
  if (arrecadacao) return r === 0 || r === 1 ? 0 : 11 - r;
  const d = 11 - r; return d === 0 || d === 10 || d === 11 ? 1 : d;
}
const somarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/** Fator de vencimento: conta dias desde 07/10/1997; em 22/02/2025 voltou a 1000 (regra FEBRABAN). Fica a data mais perto de hoje. */
function vencimentoDoFator(fator, hoje) {
  if (!fator) return null;
  const cands = [somarDias('1997-10-07', fator)]; if (fator >= 1000) cands.push(somarDias('2025-02-22', fator - 1000));
  const dist = (d) => Math.abs(Date.parse(d) - Date.parse(hoje));
  return cands.sort((a, b) => dist(a) - dist(b))[0];
}

/** Lê linha digitável ou código de barras. Devolve { ok, tipo, valor, vencimento, banco, ... } ou { ok:false, erro }. */
function lerBoleto(entrada, hoje) {
  const d = so(entrada);
  if (d.length === 47) { // bancário: 3 campos com DV mod10 + DV geral + fator + valor
    const campos = [[0, 9], [10, 20], [21, 31]];
    for (const [i, f] of campos) if (mod10(d.slice(i, f)) !== Number(d[f])) return { ok: false, erro: 'A linha digitável tem um número errado. Confira e digite de novo.' };
    return deBarrasBancario(d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31), hoje, d);
  }
  if (d.length === 48 && d[0] === '8') { // arrecadação: 4 blocos de 11 + DV
    const ref = d[2]; const m11 = ref === '8' || ref === '9';
    const blocos = [0, 1, 2, 3].map((k) => d.slice(k * 12, k * 12 + 11));
    for (let k = 0; k < 4; k++) { const dv = m11 ? mod11(blocos[k], true) : mod10(blocos[k]); if (dv !== Number(d[k * 12 + 11])) return { ok: false, erro: 'A linha digitável tem um número errado. Confira e digite de novo.' }; }
    return deBarrasArrecadacao(blocos.join(''), hoje, d);
  }
  if (d.length === 44) return d[0] === '8' ? deBarrasArrecadacao(d, hoje, null) : deBarrasBancario(d, hoje, null);
  return { ok: false, erro: 'Digite os 47 ou 48 números da linha digitável (ou leia o código de barras).' };
}
function deBarrasBancario(b, hoje, linha) {
  if (mod11(b.slice(0, 4) + b.slice(5)) !== Number(b[4])) return { ok: false, erro: 'Código do boleto inválido (dígito verificador não confere).' };
  const fator = Number(b.slice(5, 9)); const valor = Number(b.slice(9, 19)) / 100;
  return { ok: true, tipo: 'bancario', codigo_barras: b, linha: linha || null, banco_codigo: b.slice(0, 3), banco: BANCOS[b.slice(0, 3)] || `Banco ${b.slice(0, 3)}`, valor: valor || null, vencimento: vencimentoDoFator(fator, hoje) };
}
function deBarrasArrecadacao(b, hoje, linha) {
  const ref = b[2]; const m11 = ref === '8' || ref === '9';
  if ((m11 ? mod11(b.slice(0, 3) + b.slice(4), true) : mod10(b.slice(0, 3) + b.slice(4))) !== Number(b[3])) return { ok: false, erro: 'Código da conta inválido (dígito verificador não confere).' };
  const valorReal = ref === '6' || ref === '8';
  return { ok: true, tipo: 'arrecadacao', codigo_barras: b, linha: linha || null, segmento: SEGMENTOS[b[1]] || 'Conta / tributo', valor: valorReal ? Number(b.slice(4, 15)) / 100 || null : null, vencimento: null,
    observacao: 'Conta de consumo ou imposto: o vencimento não vem no código; confira na conta.' };
}

const ACOES = ['boleto_ler', 'boleto_lancar'];
async function agirBoleto(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = prv.hojeDe(c.agoraIso);
  const r = lerBoleto(body.codigo, hoje);
  if (!r.ok) return [400, { error: r.erro }];
  if (acao === 'boleto_ler') return [200, r];
  const D = require('./documentos');
  const valor = Number(String(body.valor == null || body.valor === '' ? r.valor : body.valor).replace(',', '.'));
  const data = /^\d{4}-\d{2}-\d{2}$/.test(String(body.vencimento || '')) ? body.vencimento : r.vencimento;
  if (!(valor > 0)) return [400, { error: 'Informe o valor do boleto.' }];
  if (!data) return [400, { error: 'Informe o vencimento do boleto.' }];
  const descricao = String(body.descricao || '').trim().slice(0, 80) || (r.tipo === 'bancario' ? `Boleto ${r.banco}` : r.segmento);
  const v = D.normalizarLancamento({ tipo: 'despesa', descricao, valor, data, categoria: String(body.categoria || '') || undefined }, { tipo_documento: 'boleto' });
  if (!v.ok) return [400, { error: 'Não deu para lançar: ' + v.motivo + '.' }];
  const col = c.base.collection('lancamentos'); const id = D.idDe(v.item);
  const ja = await col.doc(id).get();
  if (ja && ja.exists) return [409, { error: 'Esse boleto já foi lançado.' }];
  await col.doc(id).set({ ...v.item, id, boleto: { codigo_barras: r.codigo_barras, banco: r.banco || null }, status: prv.statusInicial(data, hoje), origem: 'boleto', criado_em: c.agoraIso });
  return [200, { ok: true, id, valor, vencimento: data, descricao }];
}

module.exports = { agirBoleto, lerBoleto, mod10, mod11, vencimentoDoFator };
