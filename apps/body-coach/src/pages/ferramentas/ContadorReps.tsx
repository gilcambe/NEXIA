import { useEffect, useRef, useState } from 'react';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import { setUserDoc } from '@/lib/userData';
import { useWakeLock } from '@/lib/useWakeLock';
import { EXERCICIOS_CAMERA, anguloDoExercicio, estadoInicial, passo, type EstadoReps, type ExercicioCamera, type P } from '@/lib/ferramentas/contadorReps';
import { detectorVideo } from '@/lib/ferramentas/poseVideo';
import { Falador, checarForma, mediaNotas, notaDaRep, rotuloNota } from '@/lib/ferramentas/formaExercicio';
import { Link } from 'react-router-dom';
import CompartilharCartao from '@/components/feature/CompartilharCartao';

const FRASES: Record<string, string> = { tronco: 'peito para cima', joelhoFrente: 'quadril para trás', quadril: 'quadril alinhado', cotovelo: 'cotovelo colado', embalo: 'sem embalar o tronco', assimetria: 'braços juntos', troncoAfundo: 'tronco reto', curta: 'descer mais' };
const LIGACOES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function falar(t: string, ligado: boolean) {
  if (!ligado || !('speechSynthesis' in window)) return;
  try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'pt-BR'; u.rate = 1.2; window.speechSynthesis.speak(u); } catch { /* sem voz */ }
}

export default function ContadorReps() {
  const { user } = useAuth();
  const [ex, setEx] = useState<ExercicioCamera>(EXERCICIOS_CAMERA[0]);
  const [estado, setEstado] = useState<EstadoReps>(estadoInicial());
  const [status, setStatus] = useState<'parado' | 'carregando' | 'rodando' | 'fim'>('parado');
  const [erro, setErro] = useState('');
  const [ang, setAng] = useState<number | null>(null);
  const [voz, setVoz] = useState(true);
  const [carga, setCarga] = useState('');
  const [salvo, setSalvo] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const loop = useRef<number | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const est = useRef(estado);
  // Personal pela câmera: falhas da repetição atual, notas de cada repetição e a correção na tela.
  const falador = useRef(new Falador());
  const falhasRep = useRef(new Set<string>());
  const [notas, setNotas] = useState<number[]>([]);
  const [correcao, setCorrecao] = useState('');
  const [falhasSerie, setFalhasSerie] = useState<Record<string, number>>({});
  useWakeLock(status === 'rodando');
  const notasRef = useRef<number[]>([]);
  useEffect(() => { notasRef.current = notas; }, [notas]);

  const parar = () => {
    if (loop.current) cancelAnimationFrame(loop.current);
    loop.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => parar, []);

  const iniciar = async () => {
    setErro(''); setSalvo(false);
    est.current = estadoInicial(); setEstado(est.current);
    falador.current = new Falador(); falhasRep.current = new Set(); setNotas([]); setCorrecao(''); setFalhasSerie({});
    if (!navigator.mediaDevices?.getUserMedia) { setErro('Este navegador não libera a câmera.'); return; }
    setStatus('carregando');
    try {
      const [s, det] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        detectorVideo(),
      ]);
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      setStatus('rodando');
      falar(`${ex.nome}. Pode começar.`, voz);
      let ultimoT = -1;
      const tick = () => {
        if (!video.current || !stream.current) return;
        const t = performance.now();
        if (v.readyState >= 2 && t !== ultimoT) {
          ultimoT = t;
          const r = det.detectForVideo(v, t);
          const pts: P[] | undefined = r.landmarks?.[0];
          desenhar(pts);
          if (pts) {
            const a = anguloDoExercicio(ex, pts);
            setAng(a);
            if (a != null) {
              const novo = passo(est.current, a, ex);
              const embaixo = novo.fase === 'baixo' || a < (ex.parcial + ex.flexionado) / 2;
              const dita = falador.current.quadro(est.current.fase === 'cima' ? [] : checarForma(ex.id, pts, embaixo), t);
              for (const id of falador.current.confirmadas()) falhasRep.current.add(id);
              const fechou = novo.reps !== est.current.reps || novo.parciais !== est.current.parciais;
              if (fechou) {
                if (novo.parciais !== est.current.parciais) falhasRep.current.add('curta');
                const nota = notaDaRep(falhasRep.current);
                const ids = [...falhasRep.current];
                setNotas((n) => [...n, nota]);
                setFalhasSerie((m) => { const c = { ...m }; for (const id of ids) c[id] = (c[id] || 0) + 1; return c; });
                falhasRep.current = new Set();
                if (novo.reps !== est.current.reps) falar(nota >= 90 ? `${novo.reps}, perfeita` : String(novo.reps), voz);
                else falar('Desça mais', voz);
              } else if (dita) { falar(dita.frase, voz); setCorrecao(dita.frase); setTimeout(() => setCorrecao(''), 2200); }
              est.current = novo;
              setEstado(novo);
            }
          } else setAng(null);
        }
        loop.current = requestAnimationFrame(tick);
      };
      loop.current = requestAnimationFrame(tick);
    } catch (e) {
      parar();
      setStatus('parado');
      setErro((e as Error).name === 'NotAllowedError' ? 'Permita o uso da câmera para contar as repetições.' : 'Não consegui ligar a câmera ou carregar a detecção. Verifique a internet na primeira vez e tente de novo.');
    }
  };

  const desenhar = (pts?: P[]) => {
    const c = tela.current, v = video.current;
    if (!c || !v) return;
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!pts) return;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(249,115,22,0.9)'; ctx.fillStyle = '#fff';
    for (const [a, b] of LIGACOES) {
      const pa = pts[a], pb = pts[b];
      if (!pa || !pb || (pa.visibility ?? 1) < 0.4 || (pb.visibility ?? 1) < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(pa.x * c.width, pa.y * c.height); ctx.lineTo(pb.x * c.width, pb.y * c.height); ctx.stroke();
    }
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
      const p = pts[i];
      if (!p || (p.visibility ?? 1) < 0.4) continue;
      ctx.beginPath(); ctx.arc(p.x * c.width, p.y * c.height, 6, 0, Math.PI * 2); ctx.fill();
    }
  };

  const terminar = () => {
    parar(); setStatus('fim');
    const m = mediaNotas(notasRef.current);
    falar(`${est.current.reps} repetições.${m ? ` Nota de execução ${m}. ${rotuloNota(m)}.` : ' Muito bem!'}`, voz);
  };
  const salvar = async () => {
    if (!user || !estado.reps) return;
    const kg = Number(carga.replace(',', '.')) || 0;
    const w = {
      user_id: user.id, title: `${ex.nome} (contado pela câmera)`, done_at: new Date().toISOString(), duration_min: 1, exercises: 1, sets: 1,
      volume_kg: kg * estado.reps, series_por_grupo: {}, melhores: kg ? { [ex.nome]: { weight: kg, reps: estado.reps } } : {}, origem: 'camera', cardio: [],
    };
    try {
      const key = `bc_workouts_${user.id}`;
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([...(Array.isArray(list) ? list : []), w]));
    } catch { /* sem armazenamento */ }
    await setUserDoc(user.id, 'workouts', `camera-${Date.now()}`, w).catch(() => {});
    setSalvo(true);
  };

  return (
    <div className="space-y-3">
      {status !== 'rodando' && status !== 'carregando' && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {EXERCICIOS_CAMERA.map((e) => <button key={e.id} type="button" onClick={() => setEx(e)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${ex.id === e.id ? 'bg-primary-500 text-background-50 dark:text-foreground-950' : 'border border-background-200 bg-background-50 text-foreground-600'}`}>{e.nome}</button>)}
        </div>
      )}
      <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: '3 / 4' }}>
        <video ref={video} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas ref={tela} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">{ex.nome}</span>
          {status === 'rodando' && <span className="rounded-full bg-black/60 px-3 py-1 text-xs text-white">{ang != null ? `${Math.round(ang)}°` : 'Apareça inteiro na tela'}</span>}
        </div>
        {status === 'parado' && (
          <div className="absolute inset-x-0 top-12 flex flex-col items-center gap-3 px-6 text-center text-white" data-testid="personal-intro">
            <i className="ri-user-voice-line text-5xl text-[#fb923c]"></i>
            <p className="font-heading text-2xl font-extrabold leading-tight">Um personal olhando<br />cada repetição</p>
            <ul className="w-full space-y-2 text-left text-sm">
              <li className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5"><span className="font-heading text-2xl font-extrabold text-[#fb923c]">12</span>Conta as repetições sozinho</li>
              <li className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5"><span className="shrink-0 whitespace-nowrap rounded-xl bg-[#ffffff] px-2 py-1 text-xs font-bold text-[#c2410c]">Peito para cima</span>Corrige em voz alta, na hora</li>
              <li className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5"><span className="font-heading text-xl font-extrabold text-emerald-400">92</span>Nota de execução de cada série</li>
            </ul>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center p-4">
          {(status === 'rodando' || status === 'fim') && <span className="font-heading text-8xl font-bold text-white drop-shadow-lg">{estado.reps}</span>}
          {status === 'rodando' && estado.aviso && <span className="mt-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-black">{estado.aviso}</span>}
          {status === 'rodando' && correcao && <span data-testid="correcao" className="mt-2 rounded-2xl bg-[#ffffff] px-4 py-2 text-base font-bold text-[#c2410c] shadow-lg">{correcao}</span>}
          {status === 'rodando' && notas.length > 0 && <span className="mt-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">Última: {notas[notas.length - 1]}/100</span>}
          {status === 'parado' && <p className="max-w-xs text-center text-sm text-white/90">{ex.dica}</p>}
          {status === 'carregando' && <p className="text-sm text-white">Ligando a câmera e a inteligência…</p>}
        </div>
      </div>
      {erro && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{erro}</p>}
      {status === 'parado' && <button type="button" onClick={() => void iniciar()} className="w-full rounded-xl bg-primary-500 py-3.5 font-semibold text-background-50 dark:text-foreground-950"><i className="ri-camera-line mr-1"></i>Começar: conto e corrijo</button>}
      {status === 'rodando' && <button type="button" onClick={terminar} className="w-full rounded-xl bg-red-500 py-3.5 font-semibold text-white"><i className="ri-stop-fill mr-1"></i>Terminar série</button>}
      {status === 'fim' && (
        <Card>
          <p className="text-center font-heading text-lg font-bold text-foreground-950">{estado.reps} repetições completas{estado.parciais ? ` · ${estado.parciais} curtas` : ''}</p>
          {estado.parciais > 0 && <p className="mt-1 text-center text-xs text-amber-700">Nas repetições curtas, a amplitude não chegou ao fundo. Desça mais na próxima série.</p>}
          {notas.length > 0 && (
            <div data-testid="nota-execucao" className="mt-3 rounded-2xl bg-background-100 p-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">Nota de execução</p>
              <p className="font-heading text-4xl font-extrabold text-primary-500">{mediaNotas(notas)}<span className="text-base text-foreground-400">/100</span></p>
              <p className="text-sm font-semibold text-foreground-800">{rotuloNota(mediaNotas(notas))}</p>
              <div className="mt-2 flex justify-center gap-1">{notas.map((n, i) => <span key={i} title={`Repetição ${i + 1}: ${n}`} className={`h-6 w-2 rounded-full ${n >= 90 ? 'bg-emerald-500' : n >= 70 ? 'bg-amber-400' : 'bg-red-500'}`} />)}</div>
              {Object.keys(falhasSerie).length > 0 && <p className="mt-2 text-xs text-foreground-600">Para a próxima: {Object.entries(falhasSerie).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => FRASES[id] || id).join(' · ')}</p>}
            </div>
          )}
          {notas.length > 0 && <div className="mt-2"><CompartilharCartao rotulo="Postar minha nota" texto="O personal da câmera do Body Coach avaliou a minha execução 🎯" dados={{ titulo: ex.nome, data: new Date(), destaque: `Nota de execução: ${mediaNotas(notas)}/100`, itens: [{ rotulo: 'repetições', valor: String(estado.reps) }, { rotulo: 'nota', valor: String(mediaNotas(notas)) }, { rotulo: 'perfeitas', valor: String(notas.filter((n) => n >= 90).length) }, { rotulo: 'carga (kg)', valor: carga || '—' }] }} /></div>}
          <Link to="/chat?video=1" className="mt-2 block w-full rounded-xl border border-background-200 py-2.5 text-center text-sm font-semibold text-foreground-800"><i className="ri-video-upload-line mr-1"></i>Gravar 10 s e mandar ao coach</Link>
          <div className="mt-3 flex gap-2">
            <input inputMode="decimal" type="number" placeholder="Carga (kg)" value={carga} onChange={(e) => setCarga(e.target.value)} className="w-28 rounded-lg border border-background-200 bg-background-50 px-3 py-2.5 text-sm" aria-label="Carga usada" />
            <button type="button" onClick={() => void salvar()} disabled={salvo || !estado.reps} className="flex-1 rounded-xl bg-foreground-900 py-2.5 text-sm font-semibold text-background-50 disabled:opacity-60">{salvo ? 'Salvo no histórico' : 'Salvar série'}</button>
          </div>
          <button type="button" onClick={() => void iniciar()} className="mt-2 w-full rounded-xl bg-primary-500 py-3 font-semibold text-background-50 dark:text-foreground-950">Próxima série</button>
          <button type="button" onClick={() => setStatus('parado')} className="mt-1 w-full py-2 text-sm text-foreground-500">Trocar exercício</button>
        </Card>
      )}
      <button type="button" onClick={() => setVoz((v) => !v)} aria-pressed={voz} className="w-full py-1 text-xs font-medium text-foreground-500"><i className={voz ? 'ri-volume-up-line mr-1' : 'ri-volume-mute-line mr-1'}></i>{voz ? 'O personal fala as repetições e as correções' : 'Sem voz'}</button>
      <p className="text-xs text-foreground-400">A imagem é processada no seu celular e não é gravada nem enviada. Funciona melhor com boa luz e o corpo inteiro aparecendo.</p>
    </div>
  );
}
