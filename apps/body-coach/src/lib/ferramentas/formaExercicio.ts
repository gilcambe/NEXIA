// Personal pela câmera: além de contar, confere a execução quadro a quadro (pontos do MediaPipe Pose)
// e devolve correções curtas para falar na hora ("peito para cima", "cotovelo colado").
// Tudo roda no celular. Cada repetição ganha uma nota de 0 a 100 pelas falhas que apareceram nela.
import type { P } from './contadorReps';

export interface Falha { id: string; frase: string; peso: number }

const vis = (p?: P) => (p ? p.visibility ?? 1 : 0);
// Ângulo (graus) entre o segmento a→b e a vertical da tela.
function inclinacao(a: P, b: P): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs((Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI);
}
function angulo(a: P, b: P, c: P): number {
  const r = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let g = Math.abs((r * 180) / Math.PI);
  if (g > 180) g = 360 - g;
  return g;
}
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

// Lado mais visível: índices [ombro, cotovelo, punho, quadril, joelho, tornozelo, ponta do pé].
const ESQ = [11, 13, 15, 23, 25, 27, 31];
const DIR = [12, 14, 16, 24, 26, 28, 32];
function lado(pts: P[]): P[] | null {
  const s = (ids: number[]) => ids.slice(0, 6).reduce((t, i) => t + vis(pts[i]), 0);
  const ids = s(ESQ) >= s(DIR) ? ESQ : DIR;
  const l = ids.map((i) => pts[i]);
  return l.slice(0, 6).every((p) => vis(p) >= 0.5) ? l : null;
}

export const FALHAS: Record<string, Falha> = {
  tronco: { id: 'tronco', frase: 'Peito para cima', peso: 20 },
  joelhoFrente: { id: 'joelhoFrente', frase: 'Quadril para trás', peso: 15 },
  quadril: { id: 'quadril', frase: 'Quadril alinhado, contrai o abdômen', peso: 25 },
  cotovelo: { id: 'cotovelo', frase: 'Cotovelo colado no corpo', peso: 20 },
  embalo: { id: 'embalo', frase: 'Sem embalar o tronco', peso: 20 },
  assimetria: { id: 'assimetria', frase: 'Sobe os dois braços juntos', peso: 15 },
  troncoAfundo: { id: 'troncoAfundo', frase: 'Tronco reto', peso: 15 },
  curta: { id: 'curta', frase: 'Desça mais', peso: 25 },
};

// Falhas vistas neste quadro. `embaixo` = o aluno está na parte baixa do movimento.
export function checarForma(exId: string, pts: P[], embaixo: boolean): Falha[] {
  const f: Falha[] = [];
  if (exId === 'desenvolvimento') {
    const [oe, od, pe, pd] = [pts[11], pts[12], pts[15], pts[16]];
    if ([oe, od, pe, pd].every((p) => vis(p) >= 0.5)) {
      const largura = dist(oe, od) || 0.2;
      if (Math.abs(pe.y - pd.y) > 0.35 * largura) f.push(FALHAS.assimetria);
    }
    return f;
  }
  const l = lado(pts);
  if (!l) return f;
  const [ombro, cotovelo, punho, quadril, joelho, tornozelo, pe] = l;
  if (exId === 'agachamento') {
    if (embaixo && inclinacao(quadril, ombro) > 50) f.push(FALHAS.tronco);
    const canela = dist(joelho, tornozelo) || 0.2;
    const ponta = vis(pe) >= 0.5 ? pe : tornozelo;
    const frente = Math.sign(ponta.x - tornozelo.x) || Math.sign(joelho.x - quadril.x) || 1;
    if (embaixo && (joelho.x - ponta.x) * frente > 0.35 * canela) f.push(FALHAS.joelhoFrente);
  } else if (exId === 'flexao') {
    if (angulo(ombro, quadril, tornozelo) < 155) f.push(FALHAS.quadril);
  } else if (exId === 'rosca') {
    if (inclinacao(ombro, cotovelo) > 35) f.push(FALHAS.cotovelo);
    if (inclinacao(quadril, ombro) > 20) f.push(FALHAS.embalo);
    void punho;
  } else if (exId === 'afundo') {
    if (embaixo && inclinacao(quadril, ombro) > 30) f.push(FALHAS.troncoAfundo);
  }
  return f;
}

// Nota da repetição: 100 menos o peso de cada falha diferente que apareceu nela (mínimo 30).
export function notaDaRep(falhas: Iterable<string>): number {
  let n = 100;
  for (const id of new Set(falhas)) n -= FALHAS[id]?.peso ?? 10;
  return Math.max(30, n);
}

export const mediaNotas = (notas: number[]) => (notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : 0);

export function rotuloNota(n: number): string {
  if (n >= 90) return 'Execução perfeita';
  if (n >= 75) return 'Boa execução';
  if (n >= 60) return 'Dá para melhorar';
  return 'Atenção à técnica';
}

// Só fala uma correção se a mesma falha persistir por alguns quadros (evita falar por ruído)
// e no máximo uma fala a cada 2,5 s; a mesma frase não se repete antes de 6 s.
export class Falador {
  private visto = new Map<string, number>();
  private ultimaFala = -Infinity;
  private ultimaPorFalha = new Map<string, number>();
  private quadrosMin: number;
  constructor(quadrosMin = 4) { this.quadrosMin = quadrosMin; }
  quadro(falhas: Falha[], agora: number): Falha | null {
    const ids = new Set(falhas.map((x) => x.id));
    for (const k of [...this.visto.keys()]) if (!ids.has(k)) this.visto.delete(k);
    let escolhida: Falha | null = null;
    for (const x of falhas) {
      const n = (this.visto.get(x.id) || 0) + 1;
      this.visto.set(x.id, n);
      if (n >= this.quadrosMin && !escolhida && agora - this.ultimaFala > 2500 && agora - (this.ultimaPorFalha.get(x.id) ?? -1e9) > 6000) escolhida = x;
    }
    if (escolhida) { this.ultimaFala = agora; this.ultimaPorFalha.set(escolhida.id, agora); }
    return escolhida;
  }
  // Falhas que já persistiram o bastante para contar na nota.
  confirmadas(): string[] {
    return [...this.visto].filter(([, n]) => n >= this.quadrosMin).map(([k]) => k);
  }
}
