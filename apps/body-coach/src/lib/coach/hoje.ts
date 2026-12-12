// "Hoje" do coach (12/12/2026): horários, check-in, termo e hábitos numa resposta só (ação coach_hoje, só leitura).
import { chatApi } from '@/lib/chat';

export interface SinaisAluno { notasBaixas?: string[]; dor?: boolean; habitos7?: number; semCheckin?: boolean }
export interface AlunoNome { uid: string; nome: string }
export interface HojeCoach {
  hoje: string;
  horarios: { hora: string; duracao?: number; local: string; aluno: string }[];
  checkin: { ativo: boolean; faltam: AlunoNome[]; responderam: number };
  termo: { ativo: boolean; pendentes: (AlunoNome & { antigo: boolean })[] };
  habitosBaixos: (AlunoNome & { adesao7: number })[];
  alertasCheckin: (AlunoNome & { notasBaixas: string[]; dor: boolean })[];
  sinais: Record<string, SinaisAluno>;
}

export const coachHoje = () => chatApi<HojeCoach>({ acao: 'coach_hoje' });

const NOME_NOTA: Record<string, string> = { sono: 'sono', dieta: 'dieta', treino: 'treino', energia: 'energia' };
/** "sono e energia baixos · relatou dor" */
export function textoAlerta(a: { notasBaixas: string[]; dor: boolean }): string {
  const partes: string[] = [];
  const n = a.notasBaixas.map((x) => NOME_NOTA[x] || x);
  if (n.length) partes.push(`${n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0]} ${n.length > 1 ? 'baixos' : 'baixo'}`);
  if (a.dor) partes.push('relatou dor');
  return partes.join(' · ');
}
