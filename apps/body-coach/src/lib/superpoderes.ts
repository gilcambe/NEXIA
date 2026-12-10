// Superpoderes do Body Coach (09/12/2026): contas puras usadas pelas telas novas.
// Aparelho pela câmera, raio-X do prato, você em 12 semanas e o ajuste semanal que a IA prepara para o coach.
import type { FichaCoach } from './coach/fichaCoach';

const num = (v: unknown, max = 1e6) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
const txt = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const lista = (v: unknown, max: number, tam = 160) => (Array.isArray(v) ? v.map((x) => txt(x, tam)).filter(Boolean).slice(0, max) : []);

// A IA às vezes cerca o JSON com texto ou ```; pega o primeiro objeto válido.
export function lerJson(texto: string): Record<string, unknown> | null {
  const limpo = texto.replace(/```(?:json)?/gi, '');
  const i = limpo.indexOf('{'), j = limpo.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { const o = JSON.parse(limpo.slice(i, j + 1)); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}

// ---------- Aparelho pela câmera ----------
export interface Aparelho { aparelho: string; musculos: string[]; exercicios: { nome: string; como: string }[]; passos: string[]; erros: string[]; seguranca: string; motivo: string }
export function normalizarAparelho(o: Record<string, unknown> | null): Aparelho {
  const ex = Array.isArray(o?.exercicios) ? (o!.exercicios as unknown[]).map((e) => ({ nome: txt((e as { nome?: unknown })?.nome, 60), como: txt((e as { como?: unknown })?.como, 200) })).filter((e) => e.nome).slice(0, 3) : [];
  return {
    aparelho: txt(o?.aparelho, 60), musculos: lista(o?.musculos, 5, 30), exercicios: ex,
    passos: lista(o?.passos, 4, 200), erros: lista(o?.erros, 3, 200), seguranca: txt(o?.seguranca, 200), motivo: txt(o?.motivo, 200),
  };
}

// ---------- Raio-X do prato ----------
export interface ItemPrato { nome: string; gramas: number; kcal: number; p: number; c: number; g: number; box: [number, number, number, number] | null }
export interface Totais { kcal: number; p: number; c: number; g: number }
export function normalizarRaioX(o: Record<string, unknown> | null): ItemPrato[] {
  if (!Array.isArray(o?.itens)) return [];
  return (o!.itens as Record<string, unknown>[]).slice(0, 8).map((i) => {
    const b = Array.isArray(i?.box) && i.box.length === 4 ? (i.box as unknown[]).map((x) => num(x, 1000)) : null;
    const box = b && b[2] > b[0] && b[3] > b[1] ? (b as [number, number, number, number]) : null;
    return { nome: txt(i?.nome, 40), gramas: Math.round(num(i?.gramas, 2000)), kcal: Math.round(num(i?.kcal, 3000)), p: Math.round(num(i?.p, 300)), c: Math.round(num(i?.c, 500)), g: Math.round(num(i?.g, 300)), box };
  }).filter((i) => i.nome && i.kcal > 0);
}
export const somar = (itens: ItemPrato[]): Totais => itens.reduce((t, i) => ({ kcal: t.kcal + i.kcal, p: t.p + i.p, c: t.c + i.c, g: t.g + i.g }), { kcal: 0, p: 0, c: 0, g: 0 });

// Proteínas fáceis para sugerir quando falta proteína no prato (por 100 g).
const PROTEINAS = [
  { nome: 'peito de frango', p: 31, kcal: 165 },
  { nome: 'ovo cozido (2 unid.)', p: 13, kcal: 155, porcao: 100 },
  { nome: 'atum em água', p: 26, kcal: 116 },
];
// O que tirar ou pôr para o prato caber no que falta do dia. `falta` = o que ainda falta antes deste prato.
export function ajustarPrato(itens: ItemPrato[], falta: { kcal: number; p: number }): string[] {
  const t = somar(itens);
  const dicas: string[] = [];
  const sobra = t.kcal - falta.kcal;
  if (sobra > 80) {
    // corta do item com mais calorias por grama de proteína (o "menos proteico"), sem zerar
    const alvo = [...itens].filter((i) => i.gramas > 0).sort((a, b) => (b.kcal / Math.max(1, b.p)) - (a.kcal / Math.max(1, a.p)))[0];
    if (alvo) {
      const kcalG = alvo.kcal / alvo.gramas;
      const tirar = Math.min(Math.round(alvo.gramas * 0.7), Math.ceil(sobra / kcalG / 10) * 10);
      if (tirar >= 10) dicas.push(`Tire ~${tirar} g de ${alvo.nome.toLowerCase()} (${Math.round(tirar * kcalG)} kcal a menos).`);
    }
  }
  const faltaP = falta.p - t.p;
  if (faltaP >= 20 && sobra < 150) {
    const pr = PROTEINAS[0];
    const g = Math.min(200, Math.ceil(((faltaP * 0.6) / pr.p) * 100 / 10) * 10);
    dicas.push(`Ponha +${g} g de ${pr.nome} (+${Math.round((g * pr.p) / 100)} g de proteína).`);
  }
  if (!dicas.length) dicas.push(sobra < -300 ? 'Prato leve para o que falta hoje: pode servir um pouco mais.' : 'Prato na medida do que falta hoje. Pode comer tranquilo!');
  return dicas;
}

// ---------- Você em 12 semanas ----------
export interface PontoPeso { data: string; kg: number }
export interface Projecao { kgHoje: number; kgFinal: number; porSemana: number; semanas: number; dataAlvo: string | null; limitada: boolean; pontosUsados: number }
// Tendência dos últimos 8 semanas (mínimos quadrados), limitada a um ritmo saudável (-1% a +0,5% do peso por semana).
export function projetar(pontos: PontoPeso[], semanas = 12, alvoKg?: number | null, agora = Date.now()): Projecao | null {
  const corte = agora - 56 * 86400000;
  const ps = pontos.map((p) => ({ t: Date.parse(p.data), kg: Number(p.kg) })).filter((p) => Number.isFinite(p.t) && p.kg > 20 && p.t >= corte && p.t <= agora + 86400000).sort((a, b) => a.t - b.t);
  if (ps.length < 2 || ps[ps.length - 1].t - ps[0].t < 7 * 86400000) return null;
  const n = ps.length, mt = ps.reduce((s, p) => s + p.t, 0) / n, mk = ps.reduce((s, p) => s + p.kg, 0) / n;
  const num_ = ps.reduce((s, p) => s + (p.t - mt) * (p.kg - mk), 0), den = ps.reduce((s, p) => s + (p.t - mt) ** 2, 0);
  const porMs = den ? num_ / den : 0;
  const kgHoje = Math.round((mk + porMs * (agora - mt)) * 10) / 10;
  let porSemana = porMs * 7 * 86400000;
  const min = -0.01 * kgHoje, max = 0.005 * kgHoje;
  const limitada = porSemana < min || porSemana > max;
  porSemana = Math.min(max, Math.max(min, porSemana));
  const kgFinal = Math.round((kgHoje + porSemana * semanas) * 10) / 10;
  let dataAlvo: string | null = null;
  if (alvoKg && Math.abs(porSemana) > 0.02 && Math.sign(alvoKg - kgHoje) === Math.sign(porSemana)) {
    const sem = (alvoKg - kgHoje) / porSemana;
    if (sem > 0 && sem < 104) dataAlvo = new Date(agora + sem * 7 * 86400000).toISOString().slice(0, 10);
  }
  return { kgHoje, kgFinal, porSemana: Math.round(porSemana * 100) / 100, semanas, dataAlvo, limitada, pontosUsados: n };
}
// Escala da silhueta projetada (largura do tronco): ~0,9% por kg, entre 0,82 e 1,15.
export const escalaSilhueta = (kgHoje: number, kgFinal: number) => Math.min(1.15, Math.max(0.82, 1 + ((kgFinal - kgHoje) / Math.max(40, kgHoje)) * 0.9));

// ---------- Ajuste semanal (IA prepara, coach aprova) ----------
export type AcaoAjuste = 'manter' | 'subir_carga' | 'reduzir_volume' | 'descarga';
export interface Ajuste { resumo: string; sinais: string[]; acao: AcaoAjuste; motivo: string; mensagem: string }
const ACOES: AcaoAjuste[] = ['manter', 'subir_carga', 'reduzir_volume', 'descarga'];
export function normalizarAjuste(o: Record<string, unknown> | null): Ajuste | null {
  if (!o) return null;
  const acao = ACOES.includes(o.acao as AcaoAjuste) ? (o.acao as AcaoAjuste) : 'manter';
  const resumo = txt(o.resumo, 400);
  if (!resumo) return null;
  return { resumo, sinais: lista(o.sinais, 3, 120), acao, motivo: txt(o.motivo, 200), mensagem: txt(o.mensagem, 300) };
}
export const NOME_ACAO: Record<AcaoAjuste, string> = { manter: 'Manter a ficha', subir_carga: 'Subir a carga (+5%)', reduzir_volume: 'Tirar 1 série de cada exercício', descarga: 'Semana leve (metade das séries, -20% de carga)' };

const mudarCarga = (carga: string, fator: number) => carga.replace(/(\d+(?:[.,]\d+)?)/g, (m) => {
  const v = Number(m.replace(',', '.')) * fator;
  const r = v >= 20 ? Math.round(v) : Math.round(v * 2) / 2;
  return String(r).replace('.', ',');
});
// Aplica a ação na ficha (nova cópia). As cargas em texto ("30 kg", "2x12 kg") têm os números ajustados.
export function aplicarAjuste(f: FichaCoach, acao: AcaoAjuste): FichaCoach {
  const dias = f.dias.map((d) => ({
    ...d,
    exercicios: d.exercicios.map((e) => {
      if (acao === 'subir_carga') return { ...e, carga: mudarCarga(e.carga, 1.05) };
      if (acao === 'reduzir_volume') return { ...e, series: Math.max(1, e.series - 1) };
      if (acao === 'descarga') return { ...e, series: Math.max(1, Math.ceil(e.series / 2)), carga: mudarCarga(e.carga, 0.8) };
      return { ...e };
    }),
  }));
  return { ...f, dias, em: Date.now() };
}

// ---------- Corpo vivo: recuperação de cada músculo pintada no boneco 3D ----------
// Regiões do boneco (lib/avaliacao/corpo) e os grupos musculares de cada uma.
export const GRUPOS_DA_REGIAO: Record<string, string[]> = {
  ombros: ['ombros', 'costas'], peito: ['peito'], abdomen: ['abdomen'], quadril: ['gluteos'],
  braco: ['biceps', 'triceps'], antebraco: ['biceps'], coxa: ['quadriceps', 'posterior'], panturrilha: ['panturrilha'],
};
// Cor de 0 (cansado, vermelho) a 100 (pronto, verde), passando pelo amarelo.
export function corRecuperacao(pct: number): string {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  const h = Math.round(p * 130); // 0 = vermelho, 130 = verde
  return `hsl(${h}, 78%, ${p > 0.5 ? 44 : 52}%)`;
}
export function coresDoCorpo(rec: Record<string, number>): Record<string, string> {
  const c: Record<string, string> = {};
  for (const [reg, grupos] of Object.entries(GRUPOS_DA_REGIAO)) {
    const vals = grupos.map((g) => rec[g]).filter((v): v is number => typeof v === 'number');
    if (vals.length) c[reg] = corRecuperacao(Math.min(...vals));
  }
  return c;
}

// ---------- Você em 12 semanas: medidas projetadas para o boneco fantasma ----------
// Perder 10% do peso afina o tronco ~10% (≈1 cm de cintura por kg) e os membros ~5%.
export function medidasFuturas<T extends Record<string, unknown>>(m: T, kgHoje: number, kgFinal: number): T {
  const d = (kgFinal - kgHoje) / Math.max(40, kgHoje);
  const tronco = 1 + d, membro = 1 + d * 0.5;
  const out: Record<string, unknown> = { ...m };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'number') continue;
    if (/^(cintura|abdomen|quadril|torax)/.test(k)) out[k] = Math.round(v * tronco * 10) / 10;
    else if (/^(braco|antebraco|coxa|panturrilha|pescoco)/.test(k)) out[k] = Math.round(v * membro * 10) / 10;
  }
  if (typeof out.peso === 'number') out.peso = kgFinal;
  return out as T;
}
// % de gordura depois da mudança de peso: ~75% do que se perde é gordura (e ~50% do que se ganha, com treino).
export function gorduraFutura(pct: number | null, kgHoje: number, kgFinal: number): number | null {
  if (pct == null || !(kgHoje > 0) || !(kgFinal > 0)) return pct;
  const d = kgFinal - kgHoje;
  const massa = (pct / 100) * kgHoje + d * (d < 0 ? 0.75 : 0.5);
  return Math.round(Math.max(4, Math.min(60, (massa / kgFinal) * 100)) * 10) / 10;
}
