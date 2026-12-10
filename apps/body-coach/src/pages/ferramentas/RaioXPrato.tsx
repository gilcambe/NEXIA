import { useEffect, useRef, useState } from 'react';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import { useNutrition } from '@/components/feature/NutritionContext';
import { compressImageToDataUrl } from '@/lib/userData';
import { perguntar } from '@/lib/coachAI';
import { ajustarPrato, lerJson, normalizarRaioX, somar, type ItemPrato } from '@/lib/superpoderes';

const CORES = ['#f97316', '#22c55e', '#3b82f6', '#eab308', '#ec4899', '#14b8a6', '#a855f7', '#ef4444'];

// Raio-X do prato: câmera ao vivo -> toca -> cada comida ganha uma etiqueta por cima (gramas e kcal)
// e o app diz o que tirar ou pôr para caber no que falta do dia. Registra a refeição com um toque.
export default function RaioXPrato() {
  const { totals, targets, addMeal } = useNutrition();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const arq = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<'desligada' | 'ligando' | 'ligada'>('desligada');
  const [foto, setFoto] = useState('');
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const [itens, setItens] = useState<ItemPrato[] | null>(null);
  const [salvo, setSalvo] = useState(false);
  const falta = { kcal: Math.max(0, Math.round(targets.calories - totals.calories)), p: Math.max(0, Math.round(targets.protein - totals.protein)) };
  // Uma refeição principal = ~30% do dia (sem passar do que ainda falta).
  const meta = { kcal: Math.min(falta.kcal, Math.round(targets.calories * 0.3)), p: Math.min(falta.p, Math.round(targets.protein * 0.3)) };

  const desligar = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setCamera('desligada'); };
  useEffect(() => desligar, []);

  const ligar = async () => {
    setErro(''); setItens(null); setFoto(''); setSalvo(false);
    if (!navigator.mediaDevices?.getUserMedia) { arq.current?.click(); return; }
    setCamera('ligando');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play(); }
      setCamera('ligada');
    } catch { setCamera('desligada'); arq.current?.click(); }
  };

  const analisar = async (img: string) => {
    setFoto(img); setLendo(true); setErro(''); setItens(null);
    try {
      const txt = await perguntar('nutrologo', 'Faça o raio-X deste prato.', { meta_kcal_refeicao: meta.kcal, meta_proteina_refeicao: meta.p }, img, undefined, 'raiox');
      const l = normalizarRaioX(lerJson(txt));
      if (!l.length) setErro('Não achei comida na foto. Tente de cima, com o prato inteiro aparecendo.');
      setItens(l);
    } catch (e) { setErro((e as Error).message); } finally { setLendo(false); }
  };

  const capturar = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    const esc = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight));
    c.width = Math.round(v.videoWidth * esc); c.height = Math.round(v.videoHeight * esc);
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    desligar();
    await analisar(c.toDataURL('image/jpeg', 0.8));
  };

  const t = itens ? somar(itens) : null;
  const dicas = itens?.length ? ajustarPrato(itens, meta) : [];
  const registrar = async () => {
    if (!itens?.length || !t) return;
    const hora = new Date().toTimeString().slice(0, 5);
    await addMeal({ id: '', name: itens.map((i) => `${i.nome} (${i.gramas} g)`).join(' + ').slice(0, 190), time: hora, calories: t.kcal, protein: t.p, carbs: t.c, fat: t.g, fiber: 0 });
    setSalvo(true);
  };

  return (
    <div className="space-y-3" data-testid="raio-x">
      <input ref={arq} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void compressImageToDataUrl(f, 1024, 220_000).then(analisar).catch((x) => setErro((x as Error).message)); }} />
      <div className="relative overflow-hidden rounded-[24px] bg-[#0b0f17]" style={{ aspectRatio: '3 / 4' }}>
        <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${camera === 'ligada' ? '' : 'hidden'}`} />
        {foto && camera !== 'ligada' && <img src={foto} alt="Seu prato" className="absolute inset-0 h-full w-full object-cover" />}
        {lendo && <div className="absolute inset-0 overflow-hidden"><div className="raiox-varredura absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-[#22d3ee]/40 to-transparent" /></div>}
        {itens?.map((i, k) => i.box && (
          <div key={k} className="absolute" style={{ top: `${i.box[0] / 10}%`, left: `${i.box[1] / 10}%`, height: `${(i.box[2] - i.box[0]) / 10}%`, width: `${(i.box[3] - i.box[1]) / 10}%` }}>
            <div className="absolute inset-0 rounded-2xl border-2" style={{ borderColor: CORES[k % CORES.length], boxShadow: `0 0 18px ${CORES[k % CORES.length]}66` }} />
            <span data-testid="etiqueta-comida" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-xl px-2.5 py-1 text-center text-[11px] font-bold leading-tight text-white shadow-lg" style={{ background: CORES[k % CORES.length] }}>
              {i.nome}<br /><span className="font-semibold opacity-90">{i.gramas} g · {i.kcal} kcal</span>
            </span>
          </div>
        ))}
        {!foto && camera !== 'ligada' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
            <i className="ri-scan-2-line text-5xl text-[#fb923c]"></i>
            <p className="mt-3 font-heading text-2xl font-extrabold">Raio-X do prato</p>
            <p className="mt-1 text-sm text-white/75">Aponte para o prato. Cada comida ganha gramas e calorias, e o app diz o que tirar ou pôr para bater a sua meta.</p>
          </div>
        )}
        {camera === 'ligada' && <div className="pointer-events-none absolute inset-8 rounded-[28px] border-2 border-dashed border-white/60" />}
        {lendo && <p className="absolute inset-x-0 bottom-4 text-center text-sm font-semibold text-white drop-shadow">Analisando cada comida…</p>}
      </div>
      <style>{'@keyframes raiox{0%{top:-25%}100%{top:100%}}.raiox-varredura{animation:raiox 1.4s linear infinite}'}</style>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {camera === 'ligada' ? (
        <button type="button" onClick={() => void capturar()} data-testid="raiox-capturar" className="w-full rounded-2xl bg-primary-500 py-4 text-base font-bold text-background-50"><i className="ri-focus-3-line mr-2"></i>Fazer o raio-X</button>
      ) : (
        <button type="button" onClick={() => void ligar()} disabled={lendo || camera === 'ligando'} data-testid="raiox-ligar" className="w-full rounded-2xl bg-primary-500 py-4 text-base font-bold text-background-50 disabled:opacity-60"><i className="ri-camera-line mr-2"></i>{itens ? 'Outro prato' : 'Abrir a câmera'}</button>
      )}
      {t && itens && itens.length > 0 && (
        <>
          <Card>
            <div className="flex items-end justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">Este prato</p><p className="font-heading text-3xl font-extrabold text-foreground-950" data-testid="raiox-kcal">{t.kcal} <span className="text-base font-semibold text-foreground-500">kcal</span></p></div>
              <p className="text-right text-xs text-foreground-500">Meta desta refeição<br /><b className="text-foreground-900">{meta.kcal.toLocaleString('pt-BR')} kcal · {meta.p} g prot.</b></p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[['Proteína', t.p], ['Carbo', t.c], ['Gordura', t.g]].map(([n, v]) => <div key={n} className="rounded-xl bg-background-100 py-2"><p className="font-heading text-lg font-bold text-foreground-950">{v} g</p><p className="text-[11px] text-foreground-500">{n}</p></div>)}
            </div>
          </Card>
          <Card>
            <h3 className="flex items-center gap-2 font-heading text-base font-bold text-foreground-950"><i className="ri-magic-line text-primary-500"></i>Ajuste para a sua meta</h3>
            <ul className="mt-2 space-y-1.5" data-testid="raiox-dicas">{dicas.map((d) => <li key={d} className="text-sm text-foreground-800">{d}</li>)}</ul>
          </Card>
          <CompartilharCartao rotulo="Postar o raio-X do prato" texto="Fiz o raio-X do meu prato no Body Coach 🍽️" dados={{ titulo: 'Raio-X do prato', data: new Date(), destaque: `${t.kcal} kcal · ${t.p} g de proteína`, itens: itens.slice(0, 4).map((i) => ({ rotulo: i.nome.toLowerCase(), valor: `${i.gramas} g` })) }} />
          <button type="button" onClick={() => void registrar()} disabled={salvo} className="w-full rounded-2xl border border-primary-500 py-3.5 text-sm font-bold text-primary-500 disabled:opacity-60">{salvo ? 'Refeição registrada' : 'Registrar esta refeição'}</button>
        </>
      )}
      <p className="text-xs text-foreground-400">Valores estimados pela foto (IA grátis). A foto não fica salva.</p>
    </div>
  );
}
