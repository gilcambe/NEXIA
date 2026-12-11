// 3ª leva do compilado (11/12/2026): produtos do coach (B42), parcerias (B45), empresas (B46) e fidelidade (B48).
import { chatApi } from '../chat';

export interface ProdutoCoach { nome: string; link: string; porque: string }
export interface Parceiro { id: string; nome: string; tipo: 'academia' | 'loja'; codigo: string; comissaoPorAluna: number; link: string | null; oferta: string; destaque: boolean; valorMensal: number; indicadas: number; devido: number; pagoTotal?: number }
export interface Empresa { id: string; nome: string; contato: string; valorMensal: number; alunos: string[] }
export interface Fidelidade { meses: number; bonus: string; seguidos: number; faltam: number; ganhou: boolean; ganhos: number }

export const verProdutos = () => chatApi<{ coach: string | null; produtos: ProdutoCoach[]; parceiros: { nome: string; link: string; oferta: string }[] }>({ acao: 'produtos_ver' });
export const salvarProdutos = (produtos: ProdutoCoach[]) => chatApi<{ produtos: ProdutoCoach[] }>({ acao: 'produtos_salvar', produtos });
export const listarParceiros = () => chatApi<{ parceiros: Parceiro[] }>({ acao: 'parceiros_listar' }).then((r) => r.parceiros);
export const salvarParceiro = (p: Partial<Parceiro>) => chatApi<{ id: string; codigo: string }>({ acao: 'parceiro_salvar', ...p });
export const apagarParceiro = (id: string) => chatApi({ acao: 'parceiro_apagar', id });
export const parceiroPago = (id: string, valor: number) => chatApi({ acao: 'parceiro_pago', id, valor });
export const registrarParceiro = (codigo: string) => chatApi({ acao: 'parceiro_registrar', codigo });
export const listarEmpresas = () => chatApi<{ empresas: Empresa[] }>({ acao: 'empresas_listar' }).then((r) => r.empresas);
export const salvarEmpresa = (e: Partial<Empresa>) => chatApi<{ id: string }>({ acao: 'empresa_salvar', ...e });
export const apagarEmpresa = (id: string) => chatApi({ acao: 'empresa_apagar', id });
export const relatorioEmpresa = (id: string, mes?: string) => chatApi<{ mes: string; empresa: string; linhas: { nome: string; treinos: number }[]; ativos: number; media: number; texto: string }>({ acao: 'empresa_relatorio', id, mes });
export const salvarFidelidade = (meses: number, bonus: string, desligar = false) => chatApi<{ fidelidade: { meses: number; bonus: string } | null }>({ acao: 'fidelidade_salvar', meses, bonus, desligar });
export const verFidelidadeCoach = () => chatApi<{ fidelidade: { meses: number; bonus: string } | null; alunos: ({ uid: string; nome: string } & Fidelidade)[] }>({ acao: 'fidelidade_ver' });
export const verFidelidadeAluno = () => chatApi<{ fidelidade: Fidelidade | null }>({ acao: 'fidelidade_ver' });
export const linkParceiro = (codigoCoach: string, codigoParceiro: string) => `${location.origin}${import.meta.env.BASE_URL}c/${codigoCoach}?parceiro=${codigoParceiro}`;
