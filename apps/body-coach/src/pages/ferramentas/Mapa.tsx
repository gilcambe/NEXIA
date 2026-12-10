import { useEffect, useState } from 'react';
import { avaliarAcademia, notasAcademias } from '@/lib/turma';
import { guardarMinhaAcademia, minhaAcademia } from '@/lib/ferramentas/minhaAcademia';
import Card from '@/components/base/Card';
import { TIPOS_LUGAR, buscarLugares, linkOsm, linkRota, mapaEmbutido, type Lugar, type TipoLugar } from '@/lib/ferramentas/mapa';

const RAIOS = [1, 3, 5, 10];
const km = (n: number) => (n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1).replace('.', ',')} km`);

// Onde treinar por perto: academias, parques, pistas e aparelhos ao ar livre (OpenStreetMap, grátis).
export default function Mapa() {
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [raio, setRaio] = useState(3);
  const [lugares, setLugares] = useState<Lugar[] | null>(null);
  const [filtro, setFiltro] = useState<TipoLugar | 'todos'>('todos');
  const [sel, setSel] = useState<Lugar | null>(null);
  const [estado, setEstado] = useState<'parado' | 'local' | 'buscando'>('parado');
  const [erro, setErro] = useState('');
  const [notas, setNotas] = useState<Record<string, { media: number; votos: number; preco: number; cheio: number[]; minha: number }>>({});
  const [avaliando, setAvaliando] = useState<string | null>(null);
  const [voto, setVoto] = useState({ nota: 0, preco: 2, cheio: [] as number[] });
  const [minha, setMinha] = useState(minhaAcademia);
  const chaveNota = (id: string) => id.replace(/\//g, '_');
  // Notas dadas pelos usuários do Body Coach às academias da lista.
  useEffect(() => {
    const ids = (lugares ?? []).filter((l) => l.tipo === 'academia').slice(0, 30).map((l) => l.id);
    if (ids.length) void notasAcademias(ids).then((r) => setNotas(r.academias)).catch(() => {});
  }, [lugares]);
  const enviarVoto = async (l: Lugar) => {
    if (!voto.nota) return;
    try {
      await avaliarAcademia({ id: l.id, nome: l.nome, ...voto });
      setAvaliando(null);
      setNotas((n) => ({ ...n, [chaveNota(l.id)]: { media: n[chaveNota(l.id)]?.media || voto.nota, votos: (n[chaveNota(l.id)]?.votos || 0) + 1, preco: voto.preco, cheio: voto.cheio, minha: voto.nota } }));
    } catch (e) { setErro((e as Error).message); }
  };
  const cifrao = (n: number) => '$'.repeat(Math.max(1, n));

  const buscar = async (p: { lat: number; lon: number }, r: number) => {
    setEstado('buscando'); setErro('');
    try { setLugares(await buscarLugares(p.lat, p.lon, r * 1000)); setSel(null); }
    catch { setErro('O mapa gratuito está ocupado agora. Tente de novo em instantes.'); }
    finally { setEstado('parado'); }
  };

  const localizar = () => {
    if (!navigator.geolocation) { setErro('Este aparelho não informa a localização.'); return; }
    setEstado('local'); setErro('');
    navigator.geolocation.getCurrentPosition(
      (g) => { const p = { lat: g.coords.latitude, lon: g.coords.longitude }; setPos(p); void buscar(p, raio); },
      () => { setEstado('parado'); setErro('Permita a localização para achar lugares perto de você.'); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  };

  const lista = (lugares ?? []).filter((l) => filtro === 'todos' || l.tipo === filtro);
  const tipos = TIPOS_LUGAR.filter((t) => (lugares ?? []).some((l) => l.tipo === t.id));

  return (
    <div className="space-y-3">
      {!pos && (
        <Card>
          <p className="text-sm text-foreground-700">Ache academias, parques para correr, pistas e academias ao ar livre perto de você, em casa ou viajando.</p>
          <button type="button" onClick={localizar} disabled={estado !== 'parado'} className="mt-3 w-full rounded-xl bg-primary-500 px-4 py-3 text-sm font-semibold text-background-50 disabled:opacity-60">
            <i className="ri-map-pin-line mr-1"></i>{estado === 'local' ? 'Pegando sua localização…' : 'Usar minha localização'}
          </button>
        </Card>
      )}
      {pos && (
        <>
          <iframe title="Mapa" src={mapaEmbutido(pos.lat, pos.lon, raio, sel ?? undefined)} className="h-56 w-full rounded-2xl border border-background-200" loading="lazy" />
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs text-foreground-500">Raio</span>
            {RAIOS.map((r) => (
              <button key={r} type="button" onClick={() => { setRaio(r); void buscar(pos, r); }} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${raio === r ? 'bg-primary-500 text-background-50' : 'border border-background-200 bg-background-50 text-foreground-700'}`}>{r} km</button>
            ))}
          </div>
          {tipos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button type="button" onClick={() => setFiltro('todos')} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${filtro === 'todos' ? 'bg-foreground-900 text-background-50' : 'border border-background-200 bg-background-50'}`}>Todos</button>
              {tipos.map((t) => (
                <button key={t.id} type="button" onClick={() => setFiltro(t.id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${filtro === t.id ? 'bg-foreground-900 text-background-50' : 'border border-background-200 bg-background-50'}`}><i className={`${t.icone} mr-1`}></i>{t.nome}</button>
              ))}
            </div>
          )}
          {estado === 'buscando' && <p className="text-sm text-foreground-500">Procurando lugares…</p>}
          {lugares && estado === 'parado' && lista.length === 0 && <p className="text-sm text-foreground-500">Nada encontrado nesse raio. Tente um raio maior.</p>}
          <ul className="space-y-2">
            {lista.slice(0, 60).map((l) => {
              const t = TIPOS_LUGAR.find((x) => x.id === l.tipo);
              return (
                <li key={l.id} className={`rounded-2xl border bg-background-50 p-3 ${sel?.id === l.id ? 'border-primary-400' : 'border-background-200'}`}>
                  <button type="button" onClick={() => setSel(l)} className="flex w-full items-start gap-3 text-left">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-lg text-primary-700"><i className={t?.icone}></i></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-foreground-950">{l.nome}</span>
                      <span className="block text-xs text-foreground-500">{t?.nome.replace(/s$/, '')} · {km(l.km)}{l.endereco ? ` · ${l.endereco}` : ''}</span>
                      {l.horario && <span className="block text-xs text-foreground-500">Horário: {l.horario}</span>}
                      {notas[chaveNota(l.id)] && <span className="mt-0.5 block text-xs font-semibold text-amber-600" data-testid="nota-academia">★ {String(notas[chaveNota(l.id)].media).replace('.', ',')} ({notas[chaveNota(l.id)].votos}) · {cifrao(notas[chaveNota(l.id)].preco)}{notas[chaveNota(l.id)].cheio.length ? ` · cheia às ${notas[chaveNota(l.id)].cheio.map((h) => `${h}h`).join(' e ')}` : ''}</span>}
                      {minha?.id === l.id && <span className="mt-0.5 inline-block rounded-full bg-primary-500/15 px-2 py-0.5 text-[11px] font-bold text-primary-500">Minha academia</span>}
                    </span>
                  </button>
                  <div className="mt-2 flex gap-2">
                    <a href={linkRota(l)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-semibold text-background-50"><i className="ri-direction-line mr-1"></i>Como chegar</a>
                    <a href={linkOsm(l)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-background-200 px-3 py-1.5 text-xs font-semibold">Ver no mapa</a>
                    {l.site && <a href={l.site} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-background-200 px-3 py-1.5 text-xs font-semibold">Site</a>}
                  </div>
                  {l.tipo === 'academia' && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => { setAvaliando(avaliando === l.id ? null : l.id); setVoto({ nota: notas[chaveNota(l.id)]?.minha || 0, preco: 2, cheio: [] }); }} className="rounded-lg border border-background-200 px-3 py-1.5 text-xs font-semibold"><i className="ri-star-line mr-1"></i>Avaliar</button>
                      <button type="button" onClick={() => { const m = { id: l.id, nome: l.nome, lat: l.lat, lon: l.lon }; const nova = minha?.id === l.id ? null : m; guardarMinhaAcademia(nova); setMinha(nova); }} className="rounded-lg border border-background-200 px-3 py-1.5 text-xs font-semibold">{minha?.id === l.id ? 'Não é mais a minha' : 'É a minha academia'}</button>
                    </div>
                  )}
                  {avaliando === l.id && (
                    <div className="mt-2 space-y-2 rounded-xl bg-background-100 p-3" data-testid="avaliar-academia">
                      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setVoto((v) => ({ ...v, nota: n }))} aria-label={`${n} estrelas`} className={`text-2xl ${n <= voto.nota ? 'text-amber-400' : 'text-foreground-300'}`}>★</button>)}</div>
                      <div className="flex gap-1">{[1, 2, 3].map((n) => <button key={n} type="button" onClick={() => setVoto((v) => ({ ...v, preco: n }))} className={`rounded-lg px-3 py-1 text-xs font-bold ${voto.preco === n ? 'bg-primary-500 text-background-50' : 'bg-background-50 text-foreground-600'}`}>{cifrao(n)}</button>)}<span className="self-center text-xs text-foreground-500">preço</span></div>
                      <div className="flex flex-wrap gap-1">{[6, 7, 8, 12, 17, 18, 19, 20].map((h) => <button key={h} type="button" onClick={() => setVoto((v) => ({ ...v, cheio: v.cheio.includes(h) ? v.cheio.filter((x) => x !== h) : [...v.cheio, h].slice(0, 4) }))} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${voto.cheio.includes(h) ? 'bg-red-500 text-white' : 'bg-background-50 text-foreground-600'}`}>{h}h</button>)}<span className="self-center text-[11px] text-foreground-500">horário cheio</span></div>
                      <button type="button" onClick={() => void enviarVoto(l)} disabled={!voto.nota} className="w-full rounded-lg bg-primary-500 py-2 text-xs font-bold text-background-50 disabled:opacity-50">Enviar nota</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-foreground-400">Dados do OpenStreetMap (colaborativo). Confira horário e acesso antes de ir.</p>
        </>
      )}
      {erro && <p className="text-sm text-red-600" role="alert">{erro}</p>}
    </div>
  );
}
