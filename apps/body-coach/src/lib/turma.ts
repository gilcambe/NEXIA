// Turma: disputas entre amigos, feed de atividades, notas de academia, busca de personal e aula ao vivo.
import { chatApi } from './chat';
import { APP_URL } from './ferramentas/cartao';

export interface GrupoResumo { codigo: string; nome: string; membros: number; fim: number }
export interface Linha { uid: string; nome: string; pontos: number; minutos: number; km: number; kcal: number }
export interface Atividade { id: string; uid: string; nome: string; tipo: string; titulo: string; minutos: number; km: number; kcal: number; ritmo: string; foto: string; em: number; palmas: number; dei: boolean; meu: boolean }
export interface Grupo { codigo: string; nome: string; souDono: boolean; temporada: { n: number; inicio: number; fim: number }; campeoes: { n: number; uid: string; nome: string; pontos: number }[]; placar: Linha[]; atividades: Atividade[]; eu: string }
export interface NovaAtividade { tipo: string; titulo: string; minutos?: number; km?: number; kcal?: number; ritmo?: string; foto?: string }

const meuNome = () => { try { return localStorage.getItem('bc_nome_turma') || ''; } catch { return ''; } };
export const guardarNome = (n: string) => { try { localStorage.setItem('bc_nome_turma', n.slice(0, 40)); } catch { /* sem armazenamento */ } };

export const criarGrupo = (nomeGrupo: string) => chatApi<{ codigo: string }>({ acao: 'grupo_criar', nomeGrupo, nome: meuNome() });
export const entrarGrupo = (codigo: string) => chatApi<{ codigo: string; nome: string }>({ acao: 'grupo_entrar', codigo, nome: meuNome() });
export const meusGrupos = () => chatApi<{ grupos: GrupoResumo[] }>({ acao: 'grupo_meus' });
export const verGrupo = (codigo: string) => chatApi<Grupo>({ acao: 'grupo_ver', codigo });
export const sairGrupo = (codigo: string) => chatApi({ acao: 'grupo_sair', codigo });
export const palmas = (id: string) => chatApi<{ palmas: number; dei: boolean }>({ acao: 'grupo_palmas', id });
// Posta a atividade em todas as disputas da pessoa. Devolve em quantas entrou.
export async function postarNosGrupos(a: NovaAtividade): Promise<number> {
  try { return (await chatApi<{ postados: number }>({ acao: 'grupo_postar', ...a, nome: meuNome(), cidade: minhaCidade() })).postados; } catch { return 0; }
}

// Desafio da cidade: a pessoa escolhe a cidade uma vez; cada treino postado conta 1 ponto por dia no mês.
export const minhaCidade = () => { try { return localStorage.getItem('bc_cidade') || ''; } catch { return ''; } };
export const guardarCidade = (c: string) => { try { localStorage.setItem('bc_cidade', c.trim().slice(0, 40)); } catch { /* sem armazenamento */ } };
export interface RankingCidade { cidade: string; mes: string; top: { pos: number; nome: string; pontos: number; minutos: number; eu: boolean }[]; total: number; minhaPos: number; meusPontos: number }
export const rankingCidade = (cidade: string) => chatApi<RankingCidade>({ acao: 'cidade_ranking', cidade });
export const linkConvite = (codigo: string) => `${APP_URL}/body-coach/disputa/${codigo}`;
export const textoConvite = (nome: string, codigo: string) => `Bora disputar quem treina mais em 30 dias? Entra na "${nome}" no Body Coach: ${linkConvite(codigo)}`;

export const avaliarAcademia = (d: { id: string; nome: string; nota: number; preco: number; cheio: number[] }) => chatApi({ acao: 'academia_avaliar', ...d });
export const notasAcademias = (ids: string[]) => chatApi<{ academias: Record<string, { media: number; votos: number; preco: number; cheio: number[]; minha: number }> }>({ acao: 'academia_ver', ids });

export interface Personal { nome: string; foto: string; bio: string; cidade: string; especialidades: string[]; codigo: string; online: boolean }
export const buscarPersonais = (cidade: string, especialidade: string) => chatApi<{ personais: Personal[] }>({ acao: 'personais_buscar', cidade, especialidade });
export const criarAula = (titulo: string, quando: string) => chatApi<{ link: string; avisados: number }>({ acao: 'aula_criar', titulo, quando });

export const ICONE_TIPO: Record<string, string> = { treino: 'ri-weight-line', corrida: 'ri-run-line', pedal: 'ri-riding-line', caminhada: 'ri-walk-line', hyrox: 'ri-fire-line', natacao: 'ri-water-flash-line', luta: 'ri-boxing-fill', outro: 'ri-heart-pulse-line' };
export const NOME_TIPO: Record<string, string> = { treino: 'Musculação', corrida: 'Corrida', pedal: 'Pedal', caminhada: 'Caminhada', hyrox: 'Hyrox', natacao: 'Natação', luta: 'Luta', outro: 'Outro' };
