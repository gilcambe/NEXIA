import { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link, NavLink, Outlet } from 'react-router-dom';
import { CoachProvider, useCoach } from './CoachContext';
import { NutritionProvider } from './NutritionContext';
import { ReadinessProvider } from './ReadinessContext';
import { useAuth } from './AuthContext';
import CoachPanel from './CoachPanel';
import InstallButton from './InstallButton';
import { setUserDoc } from '@/lib/userData';
import { codigoIndicacao } from '@/lib/ferramentas/cartao';
import { usePapel } from '@/lib/usePapel';
import { ehDonoGuardado, guardarEhDono, mudarVerComo, verComo } from '@/lib/verComo';
import { verAcesso } from '@/lib/acesso';

// G2 (12/11): o servidor diz se a conta é do dono (acesso_ver.master). Sem login: nunca é dono.
function useEhDono(logado: boolean): boolean {
  const [dono, setDono] = useState<boolean>(() => logado && ehDonoGuardado());
  useEffect(() => {
    if (!logado) { setDono(false); return; }
    const ler = () => setDono(ehDonoGuardado());
    window.addEventListener('bc-eh-dono', ler);
    verAcesso().then((a) => guardarEhDono(!!a.master)).catch(() => { /* sem internet: fica o que estava guardado */ });
    return () => window.removeEventListener('bc-eh-dono', ler);
  }, [logado]);
  return dono;
}
import { enviarPendentes } from '@/lib/pendentes';
import { marcaGuardada, type Marca } from '@/lib/coach/profissionais';
import PortaoAcesso from './PortaoAcesso';
import TourGuiado from './TourGuiado';
import DicaDoApp from './DicaDoApp';
import { guardarUltimaTela, telaParaVoltar } from '@/lib/ultimaTela';

// Menu enxuto: só as telas principais. As outras (Respirar, Equipe, Exames, Anti-Doping...) ficam em Ferramentas.
const navItems = [
  { to: '/', label: 'Hoje', icon: 'ri-sun-line' },
  { to: '/nutrition', label: 'Nutrição', icon: 'ri-restaurant-line' },
  { to: '/evolution', label: 'Evolução', icon: 'ri-line-chart-line' },
  { to: '/ferramentas/loja', label: 'Loja', icon: 'ri-store-2-line' },
  { to: '/plan', label: 'Ficha de treino', icon: 'ri-calendar-line' },
  { to: '/chat', label: 'Conversa', icon: 'ri-chat-3-line' },
  { to: '/feed', label: 'Feed da equipe', icon: 'ri-group-line' },
  { to: '/ferramentas', label: 'Ferramentas', icon: 'ri-apps-2-line' },
  { to: '/avisos', label: 'Avisos no celular', icon: 'ri-notification-3-line' },
  { to: '/guia', label: 'Guia do app', icon: 'ri-book-open-line' },
  { to: '/profile', label: 'Perfil', icon: 'ri-user-3-line' },
];

// Menu do coach/personal: só as funções de quem cuida dos alunos.
const coachItems = [
  { to: '/coach/alunos', label: 'Meus alunos', icon: 'ri-team-line' },
  { to: '/coach/agenda', label: 'Agenda', icon: 'ri-calendar-schedule-line' },
  { to: '/coach/checkin', label: 'Check-in semanal', icon: 'ri-survey-line' },
  { to: '/coach/termo', label: 'Termo e contrato', icon: 'ri-quill-pen-line' },
  { to: '/chat', label: 'Conversa', icon: 'ri-chat-3-line' },
  { to: '/coach/evolucao', label: 'Evolução dos alunos', icon: 'ri-line-chart-line' },
  { to: '/coach/modelos', label: 'Modelos de ficha e dieta', icon: 'ri-file-copy-2-line' },
  { to: '/coach/anamnese', label: 'Anamnese', icon: 'ri-questionnaire-line' },
  { to: '/coach/demonstracoes', label: 'Vídeos de execução', icon: 'ri-video-add-line' },
  { to: '/coach/convites', label: 'Convidar alunos', icon: 'ri-user-add-line' },
  { to: '/feed', label: 'Feed da equipe', icon: 'ri-group-line' },
  { to: '/coach/financeiro', label: 'Financeiro', icon: 'ri-money-dollar-circle-line' },
  { to: '/ferramentas/mensalidade', label: 'Mensalidade por Pix', icon: 'ri-qr-code-line' },
  { to: '/coach/programas', label: 'Programas à venda', icon: 'ri-store-2-line' },
  { to: '/coach/marca', label: 'Minha marca', icon: 'ri-palette-line' },
  { to: '/coach/plano', label: 'Meu plano', icon: 'ri-vip-crown-line' },
  { to: '/avisos', label: 'Avisos no celular', icon: 'ri-notification-3-line' },
  { to: '/guia', label: 'Guia do app', icon: 'ri-book-open-line' },
  { to: '/profile', label: 'Perfil', icon: 'ri-user-3-line' },
];

// Botão de feedback sempre à mão (piloto com os primeiros alunos): leva a tela de onde veio.
function FeedbackLink({ onNavigate, compact = false }: { onNavigate?: () => void; compact?: boolean }) {
  const location = useLocation();
  if (location.pathname === '/feedback') return null;
  return compact ? (
    <Link
      to="/feedback"
      state={{ de: location.pathname }}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground-600 hover:bg-background-100"
      aria-label="Enviar feedback"
      title="Enviar feedback"
    >
      <i className="ri-feedback-line text-xl"></i>
    </Link>
  ) : (
    <Link
      to="/feedback"
      state={{ de: location.pathname }}
      onClick={onNavigate}
      className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground-600 transition hover:bg-background-100"
    >
      <i className="ri-feedback-line text-lg"></i>
      Enviar feedback
    </Link>
  );
}

// Marca no topo: a do coach (logo, nome e cor) quando ele configurou; senão a do NEXIA.
function useMarca() {
  const [m, setM] = useState<Marca | null>(() => marcaGuardada());
  useEffect(() => {
    const ouvir = (e: Event) => setM((e as CustomEvent<Marca | null>).detail ?? null);
    window.addEventListener('bc-marca', ouvir);
    return () => window.removeEventListener('bc-marca', ouvir);
  }, []);
  return m;
}

function BrandMark({ size = 'md' }: { size?: 'md' | 'sm' }) {
  const marca = useMarca();
  const caixa = size === 'md' ? 'h-9 w-9 rounded-xl' : 'h-8 w-8 rounded-lg';
  return (
    <div className="flex items-center gap-2.5" data-testid="marca-topo">
      {marca?.logo ? (
        <img src={marca.logo} alt="" className={`${caixa} object-contain`} />
      ) : (
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className={caixa} />
      )}
      <div className="min-w-0 leading-none">
        <p className="max-w-[11rem] truncate font-heading font-bold tracking-tight text-foreground-950">
          {marca?.nome || 'Body Coach'}
        </p>
        {size === 'md' && (
          <p className="mt-0.5 text-xs font-medium tracking-[0.08em] text-foreground-400">
            {marca?.nome ? 'com Body Coach' : 'Seu treino, do seu jeito'}
          </p>
        )}
      </div>
    </div>
  );
}

function CoachFab() {
  const { setOpen, unread } = useCoach();
  if (usePapel(false) === 'coach') return null;
  return (
    <button
      onClick={() => setOpen(true)}
      className="fixed bottom-6 right-6 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-primary-500 text-background-50 shadow-none transition hover:bg-primary-600 lg:flex"
      aria-label="Abrir coach"
    >
      <i className="ri-robot-2-line text-2xl"></i>
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-500 px-1 text-xs font-semibold text-background-50">
          {unread}
        </span>
      )}
    </button>
  );
}

// Barra de abas do celular (como app nativo): as telas principais ficam a um toque.
// Barra de baixo do redesign (blueprint, 09/12/2026): 4 destinos + ação central, sem "Mais" e sem menu lateral.
// Aluno/solo: Hoje · Nutrição · [Treino] · Progresso · Coach. Coach: Alunos · Evolução · [Criar] · Mensagens · Negócio.
// O Perfil (e tudo o que ficava no "Mais") abre pelo avatar no canto de cima.
const CRIAR = [
  { to: '/coach/alunos', label: 'Ficha ou dieta para um aluno', desc: 'Escolha o aluno e monte', icon: 'ri-file-list-3-line' },
  { to: '/coach/modelos', label: 'Modelo de ficha ou dieta', desc: 'Para usar com vários alunos', icon: 'ri-file-copy-2-line' },
  { to: '/coach/convites', label: 'Convidar aluno', desc: 'Link para o WhatsApp', icon: 'ri-user-add-line' },
  { to: '/coach/programas', label: 'Programa para vender', desc: 'Na sua loja', icon: 'ri-store-2-line' },
  { to: '/feed', label: 'Aviso para a equipe', desc: 'Todos os alunos veem', icon: 'ri-megaphone-line' },
  { to: '/ferramentas/aula', label: 'Aula ao vivo', desc: 'Vídeo para todos os alunos', icon: 'ri-live-line' },
];

function BottomTabs() {
  const { setOpen, unread } = useCoach();
  const navigate = useNavigate();
  const papel = usePapel(false);
  const [criando, setCriando] = useState(false);
  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition active:scale-95 ${isActive ? 'text-white' : 'text-white/55'}`;
  const centro = 'flex flex-1 flex-col items-center gap-0.5 text-[11px] font-semibold text-white active:scale-95';
  const bola = 'flex h-14 w-14 -mt-7 items-center justify-center rounded-full bg-primary-500 text-white shadow-lg shadow-primary-500/40 ring-4 ring-[oklch(var(--page))]';
  const barra = 'fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 rounded-[26px] border border-white/10 bg-[oklch(0.21_0.014_265/0.92)] shadow-2xl shadow-black/40 backdrop-blur-xl lg:hidden';
  if (papel === 'coach') {
    return (
      <>
        {criando && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Criar">
            <div className="absolute inset-0 bg-foreground-950/40" onClick={() => setCriando(false)} />
            <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-background-50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="folha-criar">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-background-300"></div>
              <h2 className="mb-2 font-heading text-lg font-bold text-foreground-950">Criar</h2>
              <ul className="divide-y divide-background-200">
                {CRIAR.map((c) => (
                  <li key={c.to}>
                    <button type="button" onClick={() => { setCriando(false); navigate(c.to); }} className="flex w-full items-center gap-3 py-3 text-left">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-lg text-primary-700"><i className={c.icon}></i></span>
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground-950">{c.label}</span><span className="block text-xs text-foreground-500">{c.desc}</span></span>
                      <i className="ri-arrow-right-s-line text-xl text-foreground-400"></i>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <nav className={barra} aria-label="Navegação principal">
          <div className="mx-auto flex max-w-md items-end px-1">
            <NavLink to="/coach/alunos" className={tab}><i className="ri-team-line text-xl"></i>Alunos</NavLink>
            <NavLink to="/coach/evolucao" className={tab}><i className="ri-line-chart-line text-xl"></i>Evolução</NavLink>
            <button type="button" onClick={() => setCriando(true)} className={centro} aria-label="Criar" data-testid="botao-criar">
              <span className={bola}><i className="ri-add-line text-2xl"></i></span>Criar
            </button>
            <NavLink to="/chat" className={tab}><i className="ri-chat-3-line text-xl"></i>Mensagens</NavLink>
            <NavLink to="/coach/financeiro" className={tab}><i className="ri-store-3-line text-xl"></i>Negócio</NavLink>
          </div>
        </nav>
      </>
    );
  }
  return (
    <nav className={barra} aria-label="Navegação principal">
      <div className="mx-auto flex max-w-md items-end px-1">
        <NavLink to="/" end className={tab}><i className="ri-sun-line text-xl"></i>Hoje</NavLink>
        <NavLink to="/nutrition" className={tab}><i className="ri-restaurant-line text-xl"></i>Nutrição</NavLink>
        <button onClick={() => navigate('/workout')} className={centro} aria-label="Ir para o treino">
          <span className={bola}><i className="ri-play-fill text-2xl"></i></span>Treino
        </button>
        <NavLink to="/evolution" className={tab}><i className="ri-line-chart-line text-xl"></i>Progresso</NavLink>
        <button onClick={() => setOpen(true)} className="relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold text-white/55 active:scale-95" aria-label="Abrir coach">
          <span className="relative"><i className="ri-robot-2-line text-xl"></i>{unread > 0 && <span className="absolute -right-2 -top-1 h-2.5 w-2.5 rounded-full bg-accent-500"></span>}</span>
          Coach
        </button>
      </div>
    </nav>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { setOpen } = useCoach();
  const navigate = useNavigate();
  const { profile, user, signOut } = useAuth();

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Atleta';
  // Coach vê só o menu de coach; aluno ganha "Minha equipe" (o papel fica guardado no aparelho).
  const papel = usePapel(!!user);
  const ehCoach = papel === 'coach';
  const itens = ehCoach
    ? coachItems
    : papel === 'aluno' ? [...navItems.slice(0, 5), { to: '/equipe', label: 'Minha equipe', icon: 'ri-user-heart-line' }, ...navItems.slice(5)]
    // Sem coach (treina sozinho): sem Conversa e Feed da equipe; quem tiver um personal entra pelo link de convite dele.
    : [...navItems.filter((i) => i.to !== '/chat' && i.to !== '/feed'), { to: '/acesso', label: 'Minha assinatura', icon: 'ri-vip-crown-line' }]
  const ehAdmin = useEhDono(!!user);
  // Na gaveta do celular (aberta pelo "Mais" de baixo) não repete o que já está na barra de baixo.
  const naGaveta = !!onNavigate;
  const naBarra = ehCoach ? ['/coach/alunos', '/chat', '/coach/evolucao', '/coach/financeiro'] : ['/', '/nutrition', '/evolution'];
  const itensMenu = naGaveta ? itens.filter((i) => !naBarra.includes(i.to)) : itens;
  const comAdmin = ehAdmin ? [...itensMenu, { to: '/admin/painel', label: 'Painel do dono', icon: 'ri-dashboard-line' }, { to: '/admin/acessos', label: 'Acessos (admin)', icon: 'ri-shield-user-line' }] : itensMenu;


  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-6 pb-5">
        <BrandMark />
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {comAdmin.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-primary-100 text-primary-700'
                  : 'text-foreground-600 hover:bg-background-100'
              }`
            }
          >
            <i className={`${item.icon} text-lg`}></i>
            {item.label}
          </NavLink>
        ))}

        {!ehCoach && !naGaveta && <button
          onClick={() => {
            navigate('/workout');
            onNavigate?.();
          }}
          className="mt-3 flex w-full items-center gap-3 rounded-lg bg-primary-500 px-3 py-3 text-sm font-semibold text-background-50 transition hover:bg-primary-600"
        >
          <i className="ri-play-circle-line text-lg"></i>
          Iniciar treino
        </button>}

        <InstallButton />

{!ehCoach && !naGaveta && <button
          onClick={() => setOpen(true)}
          className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground-600 transition hover:bg-background-100"
        >
          <i className="ri-mic-line text-lg"></i>
          Falar com o Coach
        </button>}

        <FeedbackLink onNavigate={onNavigate} />
      </nav>

      <div className="px-4 py-4">
        <div className="rounded-xl border border-background-200 bg-background-100/60 p-3">
          <div className="flex items-center gap-2">
            {profile?.photo_data ? <img src={profile.photo_data} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-700">{displayName.charAt(0).toUpperCase()}</span>}
            <p className="truncate text-xs font-semibold text-foreground-700">{profile?.nickname || displayName}</p>
          </div>
          <p className="mt-0.5 text-xs text-foreground-400">{user?.email}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full bg-accent-500`}></span>
            <span className={`text-xs text-accent-700`}>
              Conectado
            </span>
          </div>
          <button
            onClick={handleSignOut}
            className="mt-3 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-xs font-medium text-foreground-600 transition hover:bg-background-100"
          >
            <i className="ri-logout-box-r-line"></i>
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}

// Perfil substitui o menu lateral (blueprint A10): tudo o que ficava no "Mais" vira uma lista aqui, sem repetir a barra de baixo.
export function MenuDoPerfil() {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const papel = usePapel(!!user);
  const ehCoach = papel === 'coach';
  const ehAdmin = useEhDono(!!user);
  const nome = profile?.nickname || profile?.full_name || user?.email?.split('@')[0] || 'Você';
  const naBarra = ehCoach ? ['/coach/alunos', '/coach/evolucao', '/chat', '/coach/financeiro', '/profile'] : ['/', '/nutrition', '/evolution', '/profile'];
  const base = ehCoach
    ? coachItems
    : papel === 'aluno' ? [...navItems.slice(0, 5), { to: '/equipe', label: 'Minha equipe', icon: 'ri-user-heart-line' }, ...navItems.slice(5)]
    : [...navItems.filter((i) => i.to !== '/chat' && i.to !== '/feed'), { to: '/acesso', label: 'Minha assinatura', icon: 'ri-vip-crown-line' }];
  const itens = [
    ...base.filter((i) => !naBarra.includes(i.to)),
    { to: '/feedback', label: 'Enviar feedback', icon: 'ri-feedback-line' },
    ...(ehAdmin ? [{ to: '/admin/painel', label: 'Painel do dono', icon: 'ri-dashboard-line' }, { to: '/admin/acessos', label: 'Acessos (admin)', icon: 'ri-shield-user-line' }] : []),
  ];
  return (
    <div className="space-y-3">
    <div className="flex items-center gap-3 rounded-[20px] border border-background-200/70 bg-background-50 p-3" data-testid="cartao-conta">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-100 font-heading text-xl font-bold text-primary-700">{profile?.photo_data ? <img src={profile.photo_data} alt="" className="h-full w-full object-cover" /> : nome.charAt(0).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-heading text-lg font-bold text-foreground-950">{nome}</span>
        <span className="block truncate text-xs text-foreground-500">{user?.email}</span>
        <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>{ehCoach ? 'Coach' : papel === 'aluno' ? 'Aluno' : 'Conectado'}</span>
      </span>
    </div>
    <div className="rounded-[20px] border border-background-200/70 bg-background-50" data-testid="menu-perfil">
      <ul className="divide-y divide-background-200">
        {itens.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex items-center gap-3 px-3 py-3 active:opacity-70">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-background-100 text-lg text-foreground-700"><i className={i.icon}></i></span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground-900">{i.label}</span>
              <i className="ri-arrow-right-s-line text-lg text-foreground-400"></i>
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => { void signOut().then(() => navigate('/auth')); }} className="flex w-full items-center justify-center gap-2 px-3 py-3 text-sm font-semibold text-foreground-700">
            <i className="ri-logout-box-r-line"></i>Sair
          </button>
        </li>
      </ul>
    </div>
    </div>
  );
}

// Telas principais (sem botão de voltar) e o avatar que abre o Perfil em qualquer tela.
const RAIZES = ['/', '/nutrition', '/workout', '/evolution', '/coach/alunos', '/coach/evolucao', '/chat', '/coach/financeiro'];
function AvatarPerfil() {
  const { profile, user } = useAuth();
  const nome = profile?.full_name || user?.email || '?';
  return (
    <Link to="/profile" aria-label="Abrir perfil" className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
      {profile?.photo_data ? <img src={profile.photo_data} alt="" className="h-full w-full object-cover" /> : nome.charAt(0).toUpperCase()}
    </Link>
  );
}

function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  // Veio de um link de convite do coach: depois do login/cadastro, vai para a conversa que conclui a entrada na equipe.
  // Entrou por um link de indicação: grava no perfil quem indicou (uma vez só, nunca a si mesmo).
  const { user, profile } = useAuth();
  // O dono usa o app no dia a dia como quem treina sozinho (e troca a visão no Painel do dono).
  const ehDono = useEhDono(!!user);
  useEffect(() => { if (ehDono && !verComo()) mudarVerComo('nenhum'); }, [ehDono]);
  useEffect(() => {
    if (!user || !profile || profile.indicado_por) return;
    let ref: string | null = null;
    try { ref = localStorage.getItem('bc_indicado_por'); } catch { /* sem armazenamento */ }
    if (!ref) return;
    try { localStorage.removeItem('bc_indicado_por'); } catch { /* sem armazenamento */ }
    if (ref === codigoIndicacao(user.id)) return;
    void setUserDoc(user.id, 'profile', 'main', { indicado_por: ref, indicado_em: new Date().toISOString() }, true).catch(() => {});
  }, [user, profile]);
  // Abertura instantânea: reaberto na tela inicial pouco depois, volta para a última tela (uma vez por abertura).
  useEffect(() => {
    if (location.pathname !== '/') return;
    try { if (sessionStorage.getItem('bc_voltou')) return; sessionStorage.setItem('bc_voltou', '1'); } catch { return; }
    const ultima = telaParaVoltar();
    if (ultima) navigate(ultima, { replace: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { guardarUltimaTela(location.pathname + location.search); }, [location.pathname, location.search]);
  // Treinos salvos sem internet vão sozinhos quando a conexão volta.
  useEffect(() => {
    if (!user) return;
    const enviar = () => { void enviarPendentes(user.id); };
    enviar();
    window.addEventListener('online', enviar);
    return () => window.removeEventListener('online', enviar);
  }, [user]);
  useEffect(() => {
    try { if (localStorage.getItem('bc_convite') && location.pathname !== '/chat') navigate('/chat', { replace: true }); } catch { /* sem armazenamento */ }
  }, [location.pathname, navigate]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[oklch(var(--page))]">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 overflow-y-auto border-r border-background-200 bg-background-50 lg:block">
        <SidebarContent />
      </aside>

      {/* barra de cima do celular (redesign): sem logo repetido; voltar nas subtelas e avatar que abre o Perfil. Some na Hoje. */}
      {location.pathname !== '/' && (
        <header className="sticky top-0 z-30 flex items-center justify-between bg-[oklch(var(--page)/0.9)] px-3 py-1.5 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            {!RAIZES.includes(location.pathname) && (
              <button onClick={() => navigate(-1)} className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground-600 hover:bg-background-100" aria-label="Voltar">
                <i className="ri-arrow-left-line text-xl"></i>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <InstallButton compact />
            {location.pathname !== '/profile' && <AvatarPerfil />}
          </div>
        </header>
      )}

      {/* main */}
      <main className="min-w-0 break-words lg:min-h-screen lg:pl-60">
        {/* Coluna da altura da tela (menos o cabeçalho): cada página pode crescer até o menu de baixo, sem sobrar vazio. */}
        <div className="mx-auto flex min-h-[calc(100dvh-52px)] max-w-6xl flex-col px-3 [&>*]:w-full pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-4 md:px-6 md:py-8 lg:min-h-screen lg:pb-8">
          <PortaoAcesso><Outlet /></PortaoAcesso>
        </div>
      </main>

      <CoachFab />
      <BottomTabs />
      <CoachPanel />
      <TourGuiado />
      <DicaDoApp />
    </div>
  );
}

export default function AppShell() {
  return (
    <ReadinessProvider>
      <CoachProvider>
        <NutritionProvider>
          <Shell />
        </NutritionProvider>
      </CoachProvider>
    </ReadinessProvider>
  );
}