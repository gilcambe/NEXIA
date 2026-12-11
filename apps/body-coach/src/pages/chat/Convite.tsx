import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

// Link de convite do coach: guarda o código e leva para a conversa (que entra na equipe do coach sozinha, depois do login).
export default function Convite() {
  const { codigo } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  useEffect(() => {
    const c = (codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    // ?parte=dieta|treino: link de um profissional parceiro; ?c=: convite da planilha do coach (marca que a pessoa entrou)
    const parte = params.get('parte');
    const convite = (params.get('c') ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
    const extra = { ...(parte === 'dieta' || parte === 'treino' ? { parte } : {}), ...(convite ? { convite } : {}) };
    // ?cupom=: desconto do convite, aplicado sozinho na tela de pagamento
    // /c/CVXXXXXX: o código do convite do dono é o próprio link (código de coach tem 6 letras, nunca 8)
    const cupomNoCaminho = /^CV[A-Z0-9]{6}$/.test(c);
    const cupom = cupomNoCaminho ? c : (params.get('cupom') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    if (cupom) { try { localStorage.setItem('bc_cupom', cupom); } catch { /* sem armazenamento */ } }
    const parceiro = (params.get('parceiro') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (parceiro) { try { localStorage.setItem('bc_parceiro', parceiro); } catch { /* sem armazenamento */ } }
    // /c/amigo é o convite de um aluno comum (sem coach): só leva o cupom
    if (c.length >= 4 && c !== 'AMIGO' && !cupomNoCaminho) { try { localStorage.setItem('bc_convite', c); localStorage.setItem('bc_convite_extra', JSON.stringify(extra)); } catch { /* sem armazenamento */ } }
    navigate('/chat', { replace: true });
  }, [codigo, navigate, params]);
  return <p className="py-10 text-center text-sm text-foreground-500">Abrindo o seu convite…</p>;
}
