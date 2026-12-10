import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { usePapel } from '@/lib/usePapel';
import { tourVisto } from '@/lib/guia';
import { dicasDo, faltam, lerEstado, proximaDica, registrarRota, rotasUsadas, salvarEstado, type DicaApp } from '@/lib/dicasApp';

const hoje = () => new Date().toISOString().slice(0, 10);
// Telas onde a dica atrapalharia (no meio do treino, escrevendo, nas perguntas iniciais).
const SEM_DICA = [/^\/workout/, /^\/chat/, /^\/onboarding/, /^\/auth/, /^\/anamnese/, /^\/ferramentas\/(contador|corrida|hyrox|dupla)/];

// Pop-up de dica: uma vez por dia, mostra UMA função que a pessoa ainda não usou. Some quando ela já usou.
export default function DicaDoApp() {
  const { user } = useAuth();
  const papel = usePapel(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [dica, setDica] = useState<DicaApp | null>(null);
  const [resta, setResta] = useState(0);

  // Toda tela aberta conta como "já usou" (com a busca, para o modo bolso e afins).
  useEffect(() => {
    registrarRota(location.pathname);
    if (location.search) registrarRota(location.pathname + location.search);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!user || !papel) return;
    const forcar = new URLSearchParams(location.search).get('dica') === '1';
    if (!forcar && (!tourVisto(papel, user.id) || SEM_DICA.some((r) => r.test(location.pathname)))) return;
    const id = setTimeout(() => {
      const e = lerEstado();
      const rotas = rotasUsadas();
      const d = proximaDica(papel, rotas, forcar ? { ...e, ultimoDia: '' } : e, hoje());
      if (!d) return;
      salvarEstado({ ...e, ultimoDia: hoje(), vezes: { ...e.vezes, [d.id]: (e.vezes[d.id] ?? 0) + 1 } });
      setResta(faltam(papel, rotas));
      setDica(d);
    }, forcar ? 800 : 6000);
    return () => clearTimeout(id);
  }, [user, papel, location.pathname, location.search]);

  if (!dica) return null;
  const total = dicasDo(papel).length;
  const fechar = () => setDica(null);
  const nunca = () => { const e = lerEstado(); salvarEstado({ ...e, nunca: [...e.nunca, dica.id] }); fechar(); };
  const desligar = () => { const e = lerEstado(); salvarEstado({ ...e, desligadas: true }); fechar(); };
  const ir = () => { fechar(); if (dica.rota !== '/') navigate(dica.rota); };

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/50 p-3 pb-28 backdrop-blur-[2px] sm:items-center sm:pb-3" role="dialog" aria-modal="true" aria-label="Dica do app" data-testid="dica-app" onClick={fechar}>
      <div className="bc-surgir w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-background-50 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative flex items-center gap-4 p-5 text-white" style={{ background: dica.cor }}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-3xl"><i className={dica.icone}></i></span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/80"><i className="ri-lightbulb-flash-line mr-1"></i>Você sabia?</p>
            <h2 className="font-heading text-xl font-extrabold leading-tight">{dica.titulo}</h2>
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar dica" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/20 text-white/90"><i className="ri-close-line"></i></button>
        </div>
        <div className="p-5 pt-4">
          <p className="text-base leading-relaxed text-foreground-800">{dica.texto}</p>
          <button type="button" onClick={ir} className="mt-4 w-full rounded-2xl bg-primary-500 py-3.5 text-base font-bold text-background-50">{dica.botao ?? 'Experimentar agora'}</button>
          <div className="mt-3 flex items-center justify-between text-sm text-foreground-500">
            <button type="button" onClick={nunca} className="py-1 font-semibold">Já conheço</button>
            <button type="button" onClick={desligar} className="py-1">Não mostrar dicas</button>
          </div>
          <div className="mt-2 flex items-center gap-2" aria-label={`${total - resta} de ${total} funções já usadas`}>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-background-200"><span className="block h-full rounded-full bg-primary-500" style={{ width: `${Math.max(4, ((total - resta) / total) * 100)}%` }} /></span>
            <span className="text-[11px] text-foreground-500">{total - resta} de {total} funções usadas</span>
          </div>
        </div>
      </div>
    </div>
  );
}
