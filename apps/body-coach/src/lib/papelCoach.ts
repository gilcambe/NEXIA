// Papel do usuário na conversa com o coach e os contatos (para o aluno: os coaches dele).
// Uma chamada só por abertura do app; quem não tem coach fica como "nenhum" e as telas não insistem.
import { chatApi, type Contato } from './chat';
import { aplicarMarca, type Marca } from './coach/profissionais';
import { getFirebase } from './firebaseClient';

type Papel = 'coach' | 'aluno' | 'nenhum';
// Guardado no aparelho: o menu certo aparece na hora, mesmo antes da resposta ou sem internet.
export function papelGuardado(): Papel | null {
  try { const p = localStorage.getItem('bc_papel'); return p === 'coach' || p === 'aluno' || p === 'nenhum' ? p : null; } catch { return null; }
}
function guardarPapel(p: Papel | null) {
  try { if (p) localStorage.setItem('bc_papel', p); else localStorage.removeItem('bc_papel'); } catch { /* sem armazenamento */ }
  if (p) window.dispatchEvent(new CustomEvent('bc-papel-salvo', { detail: p }));
}

let papelConhecido: 'coach' | 'aluno' | 'nenhum' | undefined;
let contatosConhecidos: Contato[] = [];
let papelPromessa: Promise<void> | undefined;
let papelDoUid = ''; // de qual conta é o papel que está na memória
function descobrirPapel(uid: string) {
  // Outra conta entrou neste aparelho sem recarregar o app: descobre de novo (não usa o papel da conta anterior).
  if (uid !== papelDoUid) { papelPromessa = undefined; papelConhecido = undefined; contatosConhecidos = []; papelDoUid = uid; }
  papelPromessa ??= chatApi<{ papel: 'coach' | 'aluno'; contatos: Contato[]; marca?: Marca | null }>({ acao: 'contatos' })
    .then((r) => {
      papelConhecido = r.papel === 'aluno' && !r.contatos.length ? 'nenhum' : r.papel; contatosConhecidos = r.contatos ?? [];
      aplicarMarca(r.marca ?? null); // a cor e o logo do coach (ou o tema padrão)
      guardarPapel(papelConhecido);
    })
    .catch(() => {
      // Falhou (sem internet, servidor lento, ainda sem login): usa o que está guardado agora, mas não
      // prende essa resposta: a próxima tela pergunta de novo (antes ficava "aluno" até fechar o app).
      papelConhecido = papelGuardado() ?? 'nenhum';
      papelPromessa = undefined;
    });
  return papelPromessa;
}

export async function papelEContatos(): Promise<{ papel: 'coach' | 'aluno' | 'nenhum'; contatos: Contato[] }> {
  const fb = await getFirebase().catch(() => null);
  await descobrirPapel(fb?.auth.currentUser?.uid ?? '');
  return { papel: papelConhecido ?? 'nenhum', contatos: contatosConhecidos };
}

export const papelSalvo = () => papelConhecido;

// Depois de entrar numa equipe, mudar a marca ou sair da conta: descobre de novo na próxima vez.
// Avisa o menu (evento bc-papel) para trocar entre as telas do coach e as do aluno.
export function esquecerPapel() {
  papelPromessa = undefined; papelConhecido = undefined; contatosConhecidos = []; papelDoUid = '';
  guardarPapel(null);
  window.dispatchEvent(new Event('bc-papel'));
}

// Virar coach (#4449). Quem já está na equipe de alguém recebe a pergunta se quer sair dela;
// antes o servidor ignorava o pedido e a pessoa ficava presa como aluno sem aviso.
// Devolve true se virou coach, false se a pessoa desistiu.
export async function virarCoach(nome: string, foto = ''): Promise<boolean> {
  try {
    await chatApi({ acao: 'perfil', papel: 'coach', nome, foto });
  } catch (e) {
    const msg = (e as Error).message;
    if (!/sair dessa equipe/i.test(msg)) throw e;
    if (!window.confirm(`${msg}\n\nVocê deixa de ser aluno dessa equipe. Suas mensagens e seu histórico continuam.`)) return false;
    await chatApi({ acao: 'perfil', papel: 'coach', nome, foto, sairDaEquipe: true });
  }
  esquecerPapel();
  return true;
}
