// O lado do coach: painel dos alunos e a ficha/dieta que ele monta para cada um (tudo pela API do app).
import { chatApi } from '../chat';
import type { PlanoAlimentar } from '../planoAlimentar';
import type { FichaCoach } from './fichaCoach';
import type { AnamneseDoAluno, Situacao } from './equipe';
import type { Parte } from './profissionais';

export interface LinhaAluno {
  uid: string; nome: string; foto: string;
  ultimoTreino: number | null; treinouHoje: boolean; diasSemTreinar: number | null; treinosSemana: number;
  refeicoesHoje: number; temFicha: boolean; temDieta: boolean; pago: boolean; avisou: boolean;
  anamnese: Situacao;
  vinculo?: 'principal' | 'parceiro';
  equipe?: { nome: string; parte: Parte } | null;
}

export interface ResumoMesAluno {
  presencas: number;
  faltasAvisadas: number;
  canceladosCoach: number;
}

export interface Painel { alunos: LinhaAluno[]; hoje: string; mes: string; cobra: boolean }
export interface Prescricao { nome: string; foto: string; respostas: Record<string, unknown>; ficha: FichaCoach | null; fichaDia: number; plano: PlanoAlimentar | null; anamnese: AnamneseDoAluno | null;
  vinculo?: 'principal' | 'parceiro'; pode?: { ficha: boolean; dieta: boolean }; equipe?: { nome: string; parte: Parte; principal: boolean } | null;
  resumoMes?: ResumoMesAluno;
}

export const painelAlunos = () => chatApi<Painel>({ acao: 'alunos_painel' });
export const prescricaoDo = (aluno: string) => chatApi<Prescricao>({ acao: 'prescricao_ver', com: aluno });
export const salvarFicha = (aluno: string, ficha: FichaCoach | null) =>
  chatApi<{ ok: true }>(ficha ? { acao: 'ficha_salvar', com: aluno, ficha } : { acao: 'ficha_salvar', com: aluno, remover: true });
export const salvarDieta = (aluno: string, plano: Pick<PlanoAlimentar, 'refeicoes' | 'totais' | 'extras'> | null) =>
  chatApi<{ ok: true }>(plano ? { acao: 'dieta_salvar', com: aluno, plano } : { acao: 'dieta_salvar', com: aluno, remover: true });

// Depoimento do aluno sobre o coach: nota 1–5, texto até 280, só aparece na loja depois que o coach aprova.
export interface Depoimento {
  id?: string; coachUid?: string; nome: string; nota: number; texto: string;
  aprovado?: boolean; em?: number | null;
}
export const meuDepoimento = (coachUid: string) => chatApi<{ depoimento: Depoimento | null }>({ acao: 'depoimento_meu', coachUid });
export const salvarDepoimento = (coachUid: string, nota: number, texto: string) =>
  chatApi<{ ok: true; depoimento: Depoimento }>({ acao: 'depoimento_salvar', coachUid, nota, texto });
export const apagarDepoimento = (coachUid: string) => chatApi<{ ok: true }>({ acao: 'depoimento_apagar', coachUid });
export const depoimentosPendentes = () => chatApi<{ depoimentos: Depoimento[] }>({ acao: 'depoimentos_pendentes' });
export const aprovarDepoimento = (id: string, ok = true) => chatApi<{ ok: true; aprovado: boolean }>({ acao: 'depoimento_aprovar', id, ok });

// Quem precisa de atenção: 3 dias ou mais sem treinar (ou nunca treinou).
export const sumiu = (a: LinhaAluno) => a.diasSemTreinar == null || a.diasSemTreinar >= 3;
