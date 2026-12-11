'use strict';
// Fase 4 do épico #4013 / #3953 (manual CFO Pessoal, seções 13 e 14): importar extrato do banco em arquivo OFX ou CSV,
// sem senha de banco. Reusa o fluxo da aba Documentos: lê -> mostra -> "Confirmar e gravar" (doc_confirmar).
// Reimportar o mesmo arquivo não duplica (mesmo id do documentos.idDe).
const MAX = 2000000;
const r2 = (n) => Math.round(n * 100) / 100;
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Valor "1.234,56", "-1234.56", "R$ 10,00" -> número com sinal. */
function numero(v) {
  let t = String(v == null ? '' : v).replace(/[R$\s]/g, '');
  if (!t) return NaN;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  return Number(t);
}

/** "AAAA-MM-DD", "DD/MM/AAAA" ou "AAAAMMDD..." -> "AAAA-MM-DD"; data impossível -> ''. */
function data(v) {
  const t = String(v == null ? '' : v).trim();
  let a, m, d;
  let x = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (x) [, a, m, d] = x;
  else if ((x = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(t))) { [, d, m, a] = x; if (a.length === 2) a = '20' + a; }
  else if ((x = /^(\d{4})(\d{2})(\d{2})/.exec(t))) [, a, m, d] = x;
  else return '';
  const mm = Number(m), dd = Number(d);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
  return `${a}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/** OFX 1.x (SGML, tags sem fechamento) e 2.x (XML). */
function lerOFX(texto) {
  const out = [];
  const blocos = String(texto || '').split(/<STMTTRN>/i).slice(1);
  for (const b0 of blocos) {
    const b = b0.split(/<\/STMTTRN>/i)[0];
    const tag = (n) => { const m = new RegExp(`<${n}>([^<\\r\\n]*)`, 'i').exec(b); return m ? m[1].trim() : ''; };
    const valor = numero(tag('TRNAMT'));
    const item = { data: data(tag('DTPOSTED')), valor: Number.isFinite(valor) ? r2(valor) : NaN, descricao: tag('MEMO') || tag('NAME'), id_banco: tag('FITID') };
    out.push(item);
  }
  return out;
}

/** Divide uma linha CSV respeitando aspas ("" = aspas dentro). */
function celulas(linha, sep) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (q) { if (ch === '"') { if (linha[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function lerCSV(texto) {
  const linhas = String(texto || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return [];
  const sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length && linhas[0].includes(';') ? ';' : ',';
  const cab = celulas(linhas[0], sep).map(sem);
  const acha = (nomes) => cab.findIndex((c) => nomes.some((n) => c === n || c.startsWith(n)));
  const iD = acha(['data', 'date']);
  const iT = acha(['descricao', 'historico', 'lancamento', 'title', 'description']);
  const iV = acha(['valor', 'amount', 'value']);
  if (iD < 0 || iT < 0 || iV < 0) return [];
  return linhas.slice(1).map((l) => {
    const c = celulas(l, sep);
    const v = numero(c[iV]);
    return { data: data(c[iD]), valor: Number.isFinite(v) ? r2(v) : NaN, descricao: c[iT] || '' };
  });
}

/** QIF: blocos separados por "^"; D data, T/U valor com sinal, P descrição (ou M). Cabeçalho "!Type" ignorado. */
function lerQIF(texto) {
  const out = [];
  for (const bloco of String(texto || '').split(/^\^\s*$/m)) {
    let d = '', v = NaN, p = '', m = '';
    for (const linha of bloco.split(/\r?\n/)) {
      const k = linha.charAt(0); const x = linha.slice(1).trim();
      if (k === 'D') { const us = /^(\d{1,2})\/(\d{1,2})'(\d{2,4})$/.exec(x); d = us ? data(`${us[2]}/${us[1]}/${us[3]}`) : data(x); }
      else if (k === 'T' || k === 'U') { if (!Number.isFinite(v)) v = numero(x); }
      else if (k === 'P') p = x;
      else if (k === 'M') m = x;
    }
    if (d && Number.isFinite(v)) out.push({ data: d, valor: r2(v), descricao: p || m });
  }
  return out;
}

/** CAMT.053 (XML ISO 20022): cada <Ntry>; CRDT = +, DBIT = -. Sem DTD (XML com DOCTYPE é recusado antes). */
function lerCAMT(texto) {
  const tag = (x, n) => { const r = new RegExp('<(?:[\\w-]+:)?' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?' + n + '>', 'i').exec(x); return r ? r[1].trim() : ''; };
  const out = [];
  for (const e of String(texto || '').match(/<(?:[\w-]+:)?Ntry[\s>][\s\S]*?<\/(?:[\w-]+:)?Ntry>/gi) || []) {
    const v = Number(tag(e, 'Amt'));
    if (!Number.isFinite(v)) continue;
    const d = data(tag(tag(e, 'BookgDt'), 'Dt') || tag(tag(e, 'ValDt'), 'Dt') || tag(tag(e, 'BookgDt'), 'DtTm'));
    if (!d) continue;
    const item = { data: d, valor: r2(tag(e, 'CdtDbtInd').toUpperCase() === 'DBIT' ? -v : v), descricao: (tag(e, 'Ustrd') || tag(e, 'AddtlNtryInf')).replace(/\s+/g, ' ') };
    const id = tag(e, 'AcctSvcrRef') || tag(e, 'NtryRef');
    if (id) item.id_banco = id;
    out.push(item);
  }
  return out;
}

/** XLSX (planilha do banco): abre o zip sem biblioteca (DecompressionStream, grátis) e vira o mesmo texto do CSV. */
async function xlsxParaCsv(base64) {
  const bin = Uint8Array.from(typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary'), (ch) => ch.charCodeAt(0));
  const dv = new DataView(bin.buffer);
  let fim = -1;
  for (let i = bin.length - 22; i >= Math.max(0, bin.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) return null;
  const arquivos = {};
  let p = dv.getUint32(fim + 16, true);
  const total = dv.getUint16(fim + 10, true);
  for (let n = 0; n < total && dv.getUint32(p, true) === 0x02014b50; n++) {
    const metodo = dv.getUint16(p + 10, true); const tam = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true); const le = dv.getUint16(p + 30, true); const lc = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(bin.subarray(p + 46, p + 46 + ln));
    if (/^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/.test(nome)) {
      const ini = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const dados = bin.subarray(ini, ini + tam);
      if (dados.length > MAX * 10) return null;
      arquivos[nome] = metodo === 0 ? new TextDecoder().decode(dados)
        : await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + ln + le + lc;
  }
  const folha = arquivos['xl/worksheets/sheet1.xml'];
  if (!folha) return null;
  const des = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const textos = [...String(arquivos['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => des([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  const coluna = (ref) => { let n = 0; for (const ch of String(ref).replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const serial = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5).toISOString().slice(0, 10);
  const linhas = [];
  for (const row of folha.match(/<row[\s\S]*?<\/row>/g) || []) {
    const cel = [];
    for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
      const ref = (/\br="([A-Z]+)\d+"/.exec(c) || [])[1]; const t = (/\bt="(\w+)"/.exec(c) || [])[1]; const s = (/\bs="(\d+)"/.exec(c) || [])[1];
      const v = (/<v>([\s\S]*?)<\/v>/.exec(c) || /<t[^>]*>([\s\S]*?)<\/t>/.exec(c) || [])[1];
      let val = v === undefined ? '' : t === 's' ? (textos[Number(v)] || '') : des(v);
      // Número com cara de data (estilo de data e valor entre 1990 e 2100) vira AAAA-MM-DD.
      if (!t && s && /^\d{5}(\.\d+)?$/.test(val) && Number(val) > 32874 && Number(val) < 73051) val = serial(Number(val));
      if (ref) cel[coluna(ref)] = val;
    }
    linhas.push(Array.from(cel, (x) => { const z = String(x == null ? '' : x); return /[;"\n]/.test(z) ? '"' + z.replace(/"/g, '""') + '"' : z; }).join(';'));
  }
  return linhas.join('\n');
}

async function agirExtrato(acao, body, c) {
  if (acao !== 'extrato_ler') return null;
  let conteudo = typeof body.conteudo === 'string' ? body.conteudo : '';
  if (conteudo.length > MAX) return [400, { error: 'Arquivo grande demais. Exporte um período menor (até 2 MB).' }];
  const nome = sem(body.nome);
  if (/<(?:[\w-]+:)?(infNFe|infNFSe|InfNfse)[\s>]/i.test(conteudo.slice(0, 20000))) return [400, { error: 'Isto é uma nota fiscal, não extrato: mande na aba "MEI e notas" ou na Conversa.' }];
  const ehOFX = /\.ofx$/.test(nome) || /<OFX|OFXHEADER/i.test(conteudo.slice(0, 2000));
  const ehQIF = !ehOFX && (/\.qif$/.test(nome) || /^!Type:/i.test(conteudo.trim()));
  const ehCAMT = !ehOFX && !ehQIF && (/camt\.053|<(?:[\w-]+:)?BkToCstmrStmt/i.test(conteudo.slice(0, 5000)) || (/\.xml$/.test(nome) && /<(?:[\w-]+:)?Ntry[\s>]/.test(conteudo)));
  const ehXLSX = !ehOFX && !ehQIF && !ehCAMT && /\.xlsx$/.test(nome);
  const ehCSV = !ehOFX && !ehQIF && !ehCAMT && !ehXLSX && /\.csv$/.test(nome);
  if (!ehOFX && !ehQIF && !ehCAMT && !ehXLSX && !ehCSV) return [400, { error: 'Mande o extrato em arquivo OFX, CSV, QIF, CAMT (XML) ou XLSX (o banco gera no app ou no site).' }];
  if (ehCAMT && /<!DOCTYPE|<!ENTITY/i.test(conteudo)) return [400, { error: 'XML recusado: tem DOCTYPE/ENTITY.' }];
  if (ehXLSX) {
    const b64 = (/^data:[^,]*;base64,(.*)$/s.exec(conteudo) || [null, conteudo])[1].replace(/\s/g, '');
    let csv = null; try { csv = await xlsxParaCsv(b64); } catch { csv = null; }
    if (!csv) return [400, { error: 'Não consegui abrir esta planilha. Salve como CSV no Excel e mande de novo.' }];
    conteudo = csv;
  }
  const linhas = ehOFX ? lerOFX(conteudo) : ehQIF ? lerQIF(conteudo) : ehCAMT ? lerCAMT(conteudo) : lerCSV(conteudo);
  if (!linhas.length) return [400, { error: 'Não achei lançamentos neste arquivo. Confira se é o extrato em OFX, CSV, QIF, CAMT ou XLSX.' }];
  const doc = require('./documentos');
  const gravados = await c.listar(c.base.collection('lancamentos'));
  const existentes = new Set(gravados.map((x) => x.id));
  // F02 (10/12/2026): o mesmo movimento lido antes por outra fonte (print, e-mail) tem outra descrição e escapava
  // do id exato. Mesmo valor, mesmo sentido e data a até 1 dia de algo já gravado vai para conferir, não entra sozinho.
  const porValor = new Map();
  for (const g of gravados) { if (g.tipo !== 'despesa' && g.tipo !== 'receita' && g.tipo !== 'pagamento_fatura') continue; const k = Math.round(Math.abs(Number(g.valor) || 0) * 100); if (!porValor.has(k)) porValor.set(k, []); porValor.get(k).push(g); }
  const dia = (d) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 86400000;
  const saida = (t) => t === 'despesa' || t === 'pagamento_fatura';
  const pareceGravado = (it) => (porValor.get(Math.round(it.valor * 100)) || []).find((g) => saida(g.tipo) === saida(it.tipo) && Math.abs(dia(g.data) - dia(it.data)) <= 1);
  const prontos = []; const conferir = []; let jaLancados = 0; const vistos = new Set();
  const regras = await doc.lerRegras(c.base); // categorias que a pessoa já corrigiu
  for (const l of linhas) {
    const v = doc.normalizarLancamento({ data: l.data, descricao: l.descricao, valor: Number.isFinite(l.valor) ? Math.abs(l.valor) : l.valor,
      tipo: l.valor < 0 ? 'despesa' : 'receita', documento: 'extrato' }, { tipo_documento: 'extrato' });
    if (!v.ok) { conferir.push({ ...l, motivo: v.motivo }); continue; }
    const id = doc.idDe(v.item);
    if (existentes.has(id)) { jaLancados++; continue; }
    if (vistos.has(id)) continue; // mesma linha repetida no arquivo
    vistos.add(id);
    const parecido = pareceGravado(v.item);
    if (parecido) { conferir.push({ ...v.item, motivo: 'parece já lançado: ' + String(parecido.descricao || parecido.estabelecimento || 'lançamento').slice(0, 50) + ' em ' + String(parecido.data).slice(8, 10) + '/' + String(parecido.data).slice(5, 7) }); continue; }
    doc.aplicarRegras([v.item], regras);
    prontos.push(v.item);
  }
  const soma = (t) => r2(prontos.filter((x) => x.tipo === t).reduce((s, x) => s + x.valor, 0));
  return [200, { documento: 'extrato', imagens_lidas: 1, imagens_total: 1, prontos, conferir, ja_lancados: jaLancados, receitas: soma('receita'), despesas: soma('despesa') }];
}

module.exports = { lerOFX, lerCSV, lerQIF, lerCAMT, xlsxParaCsv, agirExtrato };
