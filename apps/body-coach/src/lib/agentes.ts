// Agentes de IA (09/12/2026): o "agente do dia" do aluno e o "agente da carteira" do coach.
// Respostas da IA viram dados limpos aqui; sem IA, o agente do dia monta um plano simples sozinho. Puro.
import { lerJson } from './superpoderes';

export interface PassoDia { hora: 'manhã' | 'tarde' | 'noite'; texto: string }
export interface PlanoDia { titulo: string; passos: PassoDia[]; alerta: string; ia: boolean }
const HORAS = ['manhã', 'tarde', 'noite'] as const;
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function planoDaIA(resposta: string): PlanoDia | null {
  const o = lerJson(resposta);
  if (!o) return null;
  const passos = Array.isArray(o.passos) ? (o.passos as Record<string, unknown>[]).map((p) => ({ hora: (HORAS as readonly string[]).includes(String(p?.hora)) ? (p.hora as PassoDia['hora']) : 'tarde', texto: txt(p?.texto, 140) })).filter((p) => p.texto).slice(0, 4) : [];
  if (passos.length < 2) return null;
  return { titulo: txt(o.titulo, 60) || 'Seu dia está pronto', passos, alerta: txt(o.alerta, 160), ia: true };
}

export interface ContextoDia { treino?: string | null; prontidao?: number | null; dor?: number | null; sonoH?: number | null; kcalFalta: number; protFalta: number; aguaFaltaL: number; fezCheckin: boolean }
// Plano de reserva (sem internet ou sem IA): regras simples, nunca vazio.
export function planoLocal(c: ContextoDia): PlanoDia {
  const ruim = (c.prontidao != null && c.prontidao < 50) || (c.dor != null && c.dor >= 6) || (c.sonoH != null && c.sonoH < 5.5);
  const passos: PassoDia[] = [];
  if (!c.fezCheckin) passos.push({ hora: 'manhã', texto: 'Faça o check-in de 1 minuto para o app ajustar o treino.' });
  passos.push({ hora: 'manhã', texto: `Comece com 500 ml de água (faltam ${String(Math.round(c.aguaFaltaL * 10) / 10).replace('.', ',')} L hoje).` });
  passos.push(ruim ? { hora: 'tarde', texto: 'Hoje é dia leve: 30 min de caminhada ou mobilidade.' } : { hora: 'tarde', texto: c.treino ? `Treino de hoje: ${c.treino}.` : 'Treine 40 minutos: o app monta o treino para você.' });
  passos.push({ hora: 'noite', texto: c.protFalta > 30 ? `Feche a proteína: faltam ${Math.round(c.protFalta)} g (frango, ovos ou whey).` : 'Jantar leve e celular longe 30 min antes de dormir.' });
  return { titulo: ruim ? 'Dia de cuidar da recuperação' : 'Dia de evoluir', passos: passos.slice(0, 4), alerta: ruim ? 'Seu check-in mostrou cansaço ou dor: pegue leve hoje.' : '', ia: false };
}

export interface Prioridade { uid: string; nome: string; motivo: string; mensagem: string }
export interface Carteira { resumo: string; prioridades: Prioridade[] }
export function carteiraDaIA(resposta: string, uids: Set<string>): Carteira | null {
  const o = lerJson(resposta);
  if (!o || !txt(o.resumo, 10)) return null;
  const prioridades = Array.isArray(o.prioridades) ? (o.prioridades as Record<string, unknown>[]).map((p) => ({ uid: txt(p?.uid, 128), nome: txt(p?.nome, 40), motivo: txt(p?.motivo, 80), mensagem: txt(p?.mensagem, 400) })).filter((p) => uids.has(p.uid) && p.mensagem).slice(0, 5) : [];
  return { resumo: txt(o.resumo, 400), prioridades };
}
