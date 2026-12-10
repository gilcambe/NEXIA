import { useCallback, useEffect, useRef, useState } from 'react';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import { useAuth } from '@/components/feature/AuthContext';
import { compressImageToDataUrl } from '@/lib/userData';
import { ICONE_TIPO, NOME_TIPO, criarGrupo, entrarGrupo, guardarNome, linkConvite, meusGrupos, palmas, postarNosGrupos, sairGrupo, textoConvite, verGrupo, type Grupo, type GrupoResumo } from '@/lib/turma';

const PENDENTE = 'bc_disputa_pendente';
const quando = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  if (m < 1440) return `há ${Math.round(m / 60)} h`;
  return new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
};
const MEDALHA = ['🥇', '🥈', '🥉'];

// Disputas com amigos: 1 ponto por dia treinado, temporada de 30 dias, feed com tempo, km e calorias,
// palmas dos amigos e convite pelo WhatsApp. Cada convite é um usuário novo para o app.
export default function Disputas() {
  const { profile } = useAuth();
  const [lista, setLista] = useState<GrupoResumo[] | null>(null);
  const [aberto, setAberto] = useState<Grupo | null>(null);
  const [erro, setErro] = useState('');
  const [nomeNovo, setNomeNovo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [postando, setPostando] = useState(false);
  const [nova, setNova] = useState({ tipo: 'treino', titulo: '', minutos: '', km: '', kcal: '' });
  const [foto, setFoto] = useState('');
  const arq = useRef<HTMLInputElement>(null);
  useEffect(() => { const n = profile?.nickname || profile?.full_name?.split(' ')[0]; if (n) guardarNome(n); }, [profile]);

  const abrir = useCallback(async (c: string) => {
    setErro('');
    try { setAberto(await verGrupo(c)); window.scrollTo({ top: 0 }); } catch (e) { setErro((e as Error).message); }
  }, []);
  const carregar = useCallback(async () => {
    try { setLista((await meusGrupos()).grupos); } catch (e) { setErro((e as Error).message); setLista([]); }
  }, []);
  useEffect(() => {
    void (async () => {
      let p = '';
      try { p = localStorage.getItem(PENDENTE) || ''; localStorage.removeItem(PENDENTE); } catch { /* sem armazenamento */ }
      if (p) { try { await entrarGrupo(p); await abrir(p); } catch (e) { setErro((e as Error).message); } }
      await carregar();
    })();
  }, [abrir, carregar]);

  const criar = async () => {
    setErro('');
    try { const { codigo: c } = await criarGrupo(nomeNovo.trim()); setNomeNovo(''); await carregar(); await abrir(c); } catch (e) { setErro((e as Error).message); }
  };
  const entrar = async () => {
    setErro('');
    try { const c = codigo.trim().toUpperCase(); await entrarGrupo(c); setCodigo(''); await carregar(); await abrir(c); } catch (e) { setErro((e as Error).message); }
  };
  const postar = async () => {
    if (!aberto) return;
    setPostando(true);
    const n = await postarNosGrupos({ tipo: nova.tipo, titulo: nova.titulo || NOME_TIPO[nova.tipo], minutos: Number(nova.minutos) || 0, km: Number(nova.km.replace(',', '.')) || 0, kcal: Number(nova.kcal) || 0, foto });
    setPostando(false);
    if (!n) { setErro('Não consegui postar agora. Tente de novo.'); return; }
    try { navigator.vibrate?.(30); } catch { /* sem vibração */ }
    setNova({ tipo: 'treino', titulo: '', minutos: '', km: '', kcal: '' }); setFoto('');
    await abrir(aberto.codigo);
  };
  const convidar = async (g: { nome: string; codigo: string }) => {
    const texto = textoConvite(g.nome, g.codigo);
    try { if (navigator.share) { await navigator.share({ title: 'Body Coach', text: texto }); return; } } catch { return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  };

  if (aberto) {
    const diasFaltam = Math.max(0, Math.ceil((aberto.temporada.fim - Date.now()) / 86400000));
    const eu = aberto.placar.find((l) => l.uid === aberto.eu);
    const pos = aberto.placar.findIndex((l) => l.uid === aberto.eu) + 1;
    return (
      <div className="space-y-3" data-testid="disputa">
        <button type="button" onClick={() => { setAberto(null); void carregar(); }} className="text-sm font-semibold text-primary-500"><i className="ri-arrow-left-line"></i> Minhas disputas</button>
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7c3aed] via-[#db2777] to-[#f97316] p-5 text-white">
          <p className="text-xs font-bold uppercase tracking-wider text-white/80">Temporada {aberto.temporada.n} · faltam {diasFaltam} dias</p>
          <p className="font-heading text-2xl font-extrabold">{aberto.nome}</p>
          {eu && <p className="mt-1 text-sm text-white/90">Você está em <b>{pos}º</b> com <b>{eu.pontos}</b> {eu.pontos === 1 ? 'dia' : 'dias'} treinados</p>}
          <button type="button" onClick={() => void convidar(aberto)} className="mt-3 w-full rounded-2xl bg-[#ffffff] py-3 text-sm font-bold text-[#be185d]" data-testid="disputa-convidar"><i className="ri-whatsapp-line mr-1"></i>Chamar amigos</button>
        </div>

        <Card>
          <h3 className="font-heading text-base font-bold text-foreground-950">Placar</h3>
          <p className="text-xs text-foreground-500">1 ponto por dia com treino postado.</p>
          <ol className="mt-2 divide-y divide-background-200/70" data-testid="disputa-placar">
            {aberto.placar.map((l, i) => (
              <li key={l.uid} className={`flex items-center gap-3 py-2 ${l.uid === aberto.eu ? 'font-bold' : ''}`}>
                <span className="w-7 text-center text-lg">{MEDALHA[i] ?? <span className="text-sm text-foreground-500">{i + 1}º</span>}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground-900">{l.nome}{l.uid === aberto.eu ? ' (você)' : ''}</span>
                <span className="text-xs text-foreground-500">{l.minutos} min{l.km ? ` · ${String(l.km).replace('.', ',')} km` : ''}</span>
                <span className="w-10 text-right font-heading text-lg font-extrabold text-primary-500">{l.pontos}</span>
              </li>
            ))}
          </ol>
          {aberto.campeoes.length > 0 && <p className="mt-2 text-xs text-foreground-600">🏆 Campeões: {aberto.campeoes.map((c) => `T${c.n} ${c.nome} (${c.pontos})`).join(' · ')}</p>}
        </Card>
        {aberto.campeoes.filter((c) => c.uid === aberto.eu).slice(-1).map((c) => (
          <div key={c.n} className="bc-surgir rounded-[20px] bg-gradient-to-br from-amber-300 to-amber-600 p-4 text-center text-amber-950" data-testid="campeao">
            <p className="text-4xl">🏆</p>
            <p className="font-heading text-lg font-extrabold">Você foi campeão da temporada {c.n}!</p>
            <p className="text-sm">{c.pontos} dias treinados. Poste o certificado e desafie mais gente.</p>
            <div className="mt-2"><CompartilharCartao rotulo="Postar meu certificado" texto={`Campeão da disputa "${aberto.nome}" no Body Coach 🏆`} dados={{ titulo: 'Certificado de campeão', data: new Date(), destaque: `Campeão da temporada ${c.n}: ${aberto.nome}`, itens: [{ rotulo: 'dias treinados', valor: String(c.pontos) }, { rotulo: 'temporada', valor: String(c.n) }, { rotulo: 'pessoas', valor: String(aberto.placar.length) }, { rotulo: 'lugar', valor: '1º' }] }} /></div>
          </div>
        ))}
        {eu && <CompartilharCartao rotulo="Postar o placar" texto={`Estou em ${pos}º na disputa "${aberto.nome}" do Body Coach. Entra pra me desafiar:`} dados={{ titulo: aberto.nome, data: new Date(), destaque: `${pos}º lugar · temporada ${aberto.temporada.n}`, itens: [{ rotulo: 'dias treinados', valor: String(eu.pontos) }, { rotulo: 'minutos', valor: String(eu.minutos) }, { rotulo: 'km', valor: String(eu.km).replace('.', ',') }, { rotulo: 'kcal', valor: String(eu.kcal) }] }} />}

        <Card>
          <h3 className="font-heading text-base font-bold text-foreground-950">Postar atividade</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">{Object.keys(NOME_TIPO).map((t) => <button key={t} type="button" onClick={() => setNova((n) => ({ ...n, tipo: t }))} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${nova.tipo === t ? 'bg-primary-500 text-background-50' : 'border border-background-200 text-foreground-700'}`}><i className={`${ICONE_TIPO[t]} mr-1`}></i>{NOME_TIPO[t]}</button>)}</div>
          <input value={nova.titulo} onChange={(e) => setNova((n) => ({ ...n, titulo: e.target.value }))} placeholder="Título (ex.: Treino de pernas)" className="mt-2 w-full rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />
          <div className="mt-2 grid grid-cols-3 gap-2">
            {([['minutos', 'Minutos'], ['km', 'Km'], ['kcal', 'Kcal']] as const).map(([k, r]) => <input key={k} inputMode="decimal" value={nova[k]} onChange={(e) => setNova((n) => ({ ...n, [k]: e.target.value }))} placeholder={r} className="rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />)}
          </div>
          <input ref={arq} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void compressImageToDataUrl(f, 720, 150_000).then(setFoto).catch(() => setErro('Foto grande demais.')); }} />
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => arq.current?.click()} className="flex-1 rounded-xl border border-background-200 py-2.5 text-sm font-semibold text-foreground-800">{foto ? <><i className="ri-check-line text-emerald-500"></i> Foto pronta</> : <><i className="ri-camera-line"></i> Foto do treino</>}</button>
            <button type="button" onClick={() => void postar()} disabled={postando} className="flex-1 rounded-xl bg-primary-500 py-2.5 text-sm font-bold text-background-50 disabled:opacity-60" data-testid="disputa-postar">{postando ? 'Postando…' : 'Postar'}</button>
          </div>
          <p className="mt-1 text-[11px] text-foreground-500">Vai para todas as suas disputas. Treinos do app e corridas também podem ser postados direto do fim do treino.</p>
        </Card>

        <div className="space-y-2" data-testid="disputa-feed">
          {aberto.atividades.length === 0 && <p className="py-6 text-center text-sm text-foreground-500">Ninguém postou ainda. Seja o primeiro!</p>}
          {aberto.atividades.map((a) => (
            <Card key={a.id} padding="p-0" className="overflow-hidden">
              <div className="flex items-center gap-3 px-4 pt-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-500/15 font-bold text-primary-500">{a.nome.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-foreground-950">{a.nome}</p><p className="text-xs text-foreground-500"><i className={`${ICONE_TIPO[a.tipo] || 'ri-heart-pulse-line'} mr-1`}></i>{NOME_TIPO[a.tipo] || 'Atividade'} · {quando(a.em)}</p></div>
              </div>
              <p className="px-4 pt-2 font-heading text-lg font-bold text-foreground-950">{a.titulo}</p>
              <div className="grid grid-cols-3 gap-2 px-4 py-2 text-center">
                {[['Tempo', a.minutos ? `${a.minutos} min` : '—'], ['Distância', a.km ? `${String(a.km).replace('.', ',')} km` : '—'], ['Calorias', a.kcal ? `${a.kcal}` : '—']].map(([r, v]) => <div key={r}><p className="text-[11px] text-foreground-500">{r}</p><p className="font-heading text-base font-bold text-foreground-950">{v}</p></div>)}
              </div>
              {a.foto && <img src={a.foto} alt={`Foto de ${a.nome}`} className="max-h-80 w-full object-cover" loading="lazy" />}
              <div className="flex items-center gap-2 border-t border-background-200/70 px-4 py-2">
                <button type="button" onClick={() => void palmas(a.id).then((r) => setAberto((g) => g && { ...g, atividades: g.atividades.map((x) => (x.id === a.id ? { ...x, palmas: r.palmas, dei: r.dei } : x)) }))} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${a.dei ? 'bg-primary-500/15 text-primary-500' : 'text-foreground-600'}`} aria-pressed={a.dei}>
                  <span className={a.dei ? 'bc-surgir' : ''}>👏</span>{a.palmas || ''} Palmas
                </button>
              </div>
            </Card>
          ))}
        </div>
        <button type="button" onClick={() => void sairGrupo(aberto.codigo).then(() => { setAberto(null); void carregar(); })} className="w-full py-2 text-xs text-foreground-500">Sair desta disputa</button>
        <p className="text-center text-[11px] text-foreground-400">Código: {aberto.codigo} · {linkConvite(aberto.codigo)}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="disputas">
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7c3aed] via-[#db2777] to-[#f97316] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Disputas</p>
        <p className="font-heading text-2xl font-extrabold leading-tight">Quem treina mais em 30 dias?</p>
        <p className="mt-1 text-sm text-white/85">Chame os amigos, cada dia treinado vale 1 ponto. Postem tempo, km e calorias e deem palmas.</p>
      </div>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {lista && lista.length > 0 && (
        <div className="space-y-2">{lista.map((g) => (
          <button key={g.codigo} type="button" onClick={() => void abrir(g.codigo)} className="flex w-full items-center gap-3 rounded-2xl border border-background-200 bg-background-50 p-3 text-left">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#f97316] text-xl text-white"><i className="ri-trophy-line"></i></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-foreground-950">{g.nome}</span><span className="block text-xs text-foreground-500">{g.membros} {g.membros === 1 ? 'pessoa' : 'pessoas'} · faltam {Math.max(0, Math.ceil((g.fim - Date.now()) / 86400000))} dias</span></span>
            <i className="ri-arrow-right-s-line text-xl text-foreground-400"></i>
          </button>
        ))}</div>
      )}
      <Card>
        <h3 className="font-heading text-base font-bold text-foreground-950">Criar disputa</h3>
        <input value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} placeholder="Nome (ex.: Galera da academia)" className="mt-2 w-full rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />
        <button type="button" onClick={() => void criar()} className="mt-2 w-full rounded-xl bg-primary-500 py-3 text-sm font-bold text-background-50" data-testid="disputa-criar">Criar e chamar amigos</button>
      </Card>
      <Card>
        <h3 className="font-heading text-base font-bold text-foreground-950">Entrar com código</h3>
        <div className="mt-2 flex gap-2">
          <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ex.: K7MP2Q" maxLength={8} className="min-w-0 flex-1 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 font-mono text-sm uppercase" />
          <button type="button" onClick={() => void entrar()} className="rounded-xl border border-primary-500 px-4 text-sm font-bold text-primary-500">Entrar</button>
        </div>
      </Card>
    </div>
  );
}

// Link de convite (/disputa/CODIGO): guarda o código e abre a tela das disputas (entra sozinho).
export function guardarConviteDisputa(codigo: string) {
  try { localStorage.setItem(PENDENTE, codigo.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)); } catch { /* sem armazenamento */ }
}
