'use strict';
// F71 (3ª leva do compilado de 10/12/2026): radar de preço de voos em dinheiro e em milhas.
// Não existe fonte grátis e confiável de preço de passagem (nem de milhas Smiles), então o radar trabalha com o que a
// pessoa anota: rota salva com preço-base, links de busca já preenchidos (Google Voos, Smiles, LATAM Pass, TudoAzul),
// histórico de cada consulta e aviso quando o preço anotado fica abaixo da base. Também diz se vale usar milhas pelo
// valor do milheiro. Só acompanha: nunca reserva nem compra.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const texto = (s, n = 60) => String(s == null ? '' : s).trim().slice(0, n);
const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const data = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : null;
const iata = (s) => { const t = String(s || '').trim().toUpperCase(); return /^[A-Z]{3}$/.test(t) ? t : null; };

function links(r) {
  const q = `voos de ${r.origem} para ${r.destino}${r.ida ? ' em ' + r.ida : ''}${r.volta ? ' volta ' + r.volta : ''}`;
  return [
    { nome: 'Google Voos', url: `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}` },
    { nome: 'Smiles', url: 'https://www.smiles.com.br/home' },
    { nome: 'LATAM Pass', url: 'https://www.latamairlines.com/br/pt' },
    { nome: 'TudoAzul', url: 'https://www.voeazul.com.br/br/pt/home' },
  ];
}

/** Resumo de uma rota: menor preço anotado, último, se está abaixo da base e se vale usar milhas. */
function resumoRota(r, valorMilheiro) {
  const hist = (r.precos || []).slice().sort((a, b) => String(b.em).localeCompare(String(a.em)));
  const din = hist.filter((p) => p.dinheiro > 0); const mil = hist.filter((p) => p.milhas > 0);
  const ultimo = hist[0] || null;
  const menorDin = din.length ? Math.min(...din.map((p) => p.dinheiro)) : null;
  const menorMil = mil.length ? Math.min(...mil.map((p) => p.milhas)) : null;
  const alertaDin = ultimo && ultimo.dinheiro > 0 && r.base_dinheiro > 0 && ultimo.dinheiro < r.base_dinheiro;
  const alertaMil = ultimo && ultimo.milhas > 0 && r.base_milhas > 0 && ultimo.milhas < r.base_milhas;
  let milhas = null;
  if (ultimo && ultimo.dinheiro > 0 && ultimo.milhas > 0) {
    const pagoPorMil = (ultimo.dinheiro - (ultimo.taxas || 0)) / (ultimo.milhas / 1000);
    milhas = { valor_por_milheiro: r2(pagoPorMil), referencia: valorMilheiro || null,
      vale: valorMilheiro ? pagoPorMil >= valorMilheiro : null,
      frase: valorMilheiro ? (pagoPorMil >= valorMilheiro ? `Vale usar milhas: cada mil milhas "paga" R$ ${r2(pagoPorMil).toFixed(2).replace('.', ',')}, acima do seu milheiro (R$ ${Number(valorMilheiro).toFixed(2).replace('.', ',')}).` : `Melhor pagar em dinheiro: cada mil milhas renderia só R$ ${r2(pagoPorMil).toFixed(2).replace('.', ',')} (seu milheiro vale R$ ${Number(valorMilheiro).toFixed(2).replace('.', ',')}).`) : `Cada mil milhas "paga" R$ ${r2(pagoPorMil).toFixed(2).replace('.', ',')}. Cadastre o valor do milheiro em Milhas para comparar.` };
  }
  return { ...r, historico: hist.slice(0, 20), ultimo, menor_dinheiro: menorDin, menor_milhas: menorMil, alerta: !!(alertaDin || alertaMil),
    alerta_texto: alertaDin ? `Preço em dinheiro abaixo da base: R$ ${ultimo.dinheiro.toFixed(2).replace('.', ',')} (base R$ ${Number(r.base_dinheiro).toFixed(2).replace('.', ',')}).` : alertaMil ? `Milhas abaixo da base: ${ultimo.milhas.toLocaleString('pt-BR')} (base ${Number(r.base_milhas).toLocaleString('pt-BR')}).` : '',
    milhas, links: links(r) };
}

function validarRota(b) {
  const origem = iata(b.origem), destino = iata(b.destino);
  if (!origem || !destino || origem === destino) return { erro: 'Use o código de 3 letras do aeroporto (ex.: VCP e FOR).' };
  const ida = data(b.ida), volta = data(b.volta);
  if (ida && volta && volta < ida) return { erro: 'A volta é antes da ida.' };
  const bd = num(b.base_dinheiro), bm = num(b.base_milhas);
  return { item: { nome: texto(b.nome, 60) || `${origem} → ${destino}`, origem, destino, ida, volta, flexivel: !!b.flexivel, base_dinheiro: bd > 0 ? r2(bd) : null, base_milhas: bm > 0 ? Math.round(bm) : null, programa: texto(b.programa, 30) || null } };
}

const ACOES = ['voos_listar', 'voo_rota_salvar', 'voo_rota_apagar', 'voo_preco_anotar', 'voo_preco_apagar'];
async function agirVoos(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const col = c.base.collection('voos_rotas'); const b = body || {};
  if (acao === 'voos_listar') {
    const [rotas, pontos] = await Promise.all([c.listar(col), c.listar(c.base.collection('pontos'))]);
    const milheiro = (prog) => { const p = pontos.find((x) => prog && String(x.programa || '').toLowerCase().includes(String(prog).toLowerCase())) || pontos.find((x) => Number(x.valor_milheiro) > 0); return p ? Number(p.valor_milheiro) || null : null; };
    const itens = rotas.map((r) => resumoRota(r, milheiro(r.programa)));
    return [200, { rotas: itens.sort((a, z) => Number(z.alerta) - Number(a.alerta) || String(a.ida || '9').localeCompare(String(z.ida || '9'))), aviso: 'O app não consulta preço sozinho (não há fonte grátis). Abra o link, anote o preço e eu acompanho e aviso quando cair. Nunca compra nada.' }];
  }
  const id = texto(b.id, 80);
  if (acao === 'voo_rota_apagar') { if (!id) return [400, { error: 'Diga qual rota apagar.' }]; await col.doc(id).delete(); return [200, { ok: true }]; }
  if (acao === 'voo_rota_salvar') {
    const v = validarRota(b); if (v.erro) return [400, { error: v.erro }];
    const atual = id ? await col.doc(id).get() : null;
    const novoId = id || `rota_${Date.parse(c.agoraIso)}`;
    await col.doc(novoId).set({ ...(atual && atual.exists ? atual.data() : { precos: [] }), ...v.item, id: novoId, atualizado_em: c.agoraIso });
    return [200, { ok: true, id: novoId }];
  }
  const s = await col.doc(id).get(); if (!s || !s.exists) return [404, { error: 'Rota não encontrada.' }];
  const r = s.data();
  if (acao === 'voo_preco_apagar') { const precos = (r.precos || []).filter((p) => p.em !== b.em); await col.doc(id).set({ ...r, precos }); return [200, { ok: true }]; }
  const dinheiro = num(b.dinheiro), milhas = num(b.milhas), taxas = num(b.taxas);
  if (!(dinheiro > 0) && !(milhas > 0)) return [400, { error: 'Anote o preço em reais, em milhas ou os dois.' }];
  const p = { em: c.agoraIso, dinheiro: dinheiro > 0 ? r2(dinheiro) : null, milhas: milhas > 0 ? Math.round(milhas) : null, taxas: taxas > 0 ? r2(taxas) : null, onde: texto(b.onde, 40) || null };
  const precos = [...(r.precos || []), p].slice(-60);
  await col.doc(id).set({ ...r, precos });
  const res = resumoRota({ ...r, precos }, null);
  return [200, { ok: true, alerta: res.alerta, alerta_texto: res.alerta_texto }];
}

module.exports = { agirVoos, resumoRota, validarRota, links };
