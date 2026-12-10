import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import { perguntar } from '@/lib/coachAI';
import { compartilharCanvas, linkIndicacao, selo } from '@/lib/ferramentas/cartao';

interface Foto { url: string; data: string }
interface Analise { mudancas: string[]; frase: string }

// Reduz a foto (máx. 900 px) e devolve como JPEG em base64. Nada sai do celular até a pessoa pedir a análise.
async function reduzir(arquivo: File): Promise<string> {
  const img = new Image();
  img.src = URL.createObjectURL(arquivo);
  await img.decode();
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', 0.82);
}
const carregar = (src: string) => new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });

function analisarResposta(t: string): Analise | null {
  try {
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) as Partial<Analise>;
    const mudancas = Array.isArray(j.mudancas) ? j.mudancas.filter((m): m is string => typeof m === 'string' && m.trim().length > 0).slice(0, 4) : [];
    return { mudancas, frase: typeof j.frase === 'string' ? j.frase.slice(0, 120) : '' };
  } catch { return null; }
}

// Story 1080×1920: as duas fotos lado a lado, as datas, o que mudou e o selo do Body Coach com QR.
async function desenhar(c: HTMLCanvasElement, a: Foto, d: Foto, an: Analise | null, link: string) {
  c.width = 1080; c.height = 1920;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 1080, 1920);
  g.addColorStop(0, '#1a0b12'); g.addColorStop(1, '#0b0f17');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.font = '800 76px system-ui, sans-serif'; ctx.fillText('Antes e depois', 540, 150);
  ctx.fillStyle = '#fb923c'; ctx.font = '600 38px system-ui, sans-serif'; ctx.fillText('com o Body Coach', 540, 205);
  const [ia, id] = await Promise.all([carregar(a.url), carregar(d.url)]);
  const quadro = (img: HTMLImageElement, x: number, rot: string, data: string) => {
    const w = 500, h = 860, y = 260;
    const k = Math.max(w / img.width, h / img.height);
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 36); ctx.clip();
    ctx.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.roundRect(x + 20, y + 20, 200, 64, 32); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 34px system-ui, sans-serif'; ctx.fillText(rot, x + 120, y + 64);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '500 30px system-ui, sans-serif';
    ctx.fillText(data ? new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }) : '', x + w / 2, y + h + 50);
  };
  quadro(ia, 30, 'ANTES', a.data); quadro(id, 550, 'DEPOIS', d.data);
  let y = 1230;
  if (a.data && d.data) {
    const dias = Math.round((Date.parse(d.data) - Date.parse(a.data)) / 86400000);
    if (dias > 0) { ctx.fillStyle = '#ffffff'; ctx.font = '800 64px system-ui, sans-serif'; ctx.fillText(dias >= 60 ? `${Math.round(dias / 30)} meses de treino` : `${dias} dias de treino`, 540, y); y += 80; }
  }
  ctx.font = '600 38px system-ui, sans-serif'; ctx.fillStyle = '#e5e7eb';
  for (const m of an?.mudancas ?? []) { ctx.fillText(`✓ ${m}`, 540, y); y += 58; }
  if (an?.frase) { ctx.fillStyle = '#fb923c'; ctx.font = 'italic 600 36px system-ui, sans-serif'; ctx.fillText(an.frase, 540, Math.min(y + 20, 1640), 960); }
  selo(ctx, 1080, 1920, link);
}

// Antes e depois: duas fotos viram um post pronto. A IA (grátis) diz o que mudou, de um jeito gentil.
export default function AntesDepois() {
  const { user } = useAuth();
  const [antes, setAntes] = useState<Foto | null>(null);
  const [depois, setDepois] = useState<Foto | null>(null);
  const [an, setAn] = useState<Analise | null>(null);
  const [estado, setEstado] = useState<'' | 'analisando' | 'erro'>('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const link = user ? linkIndicacao(user.id) : '';

  useEffect(() => { if (antes && depois && canvas.current) void desenhar(canvas.current, antes, depois, an, link).catch(() => {}); }, [antes, depois, an, link]);

  const escolher = (quem: 'antes' | 'depois') => async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await reduzir(f);
    const data = new Date(f.lastModified || Date.now()).toISOString().slice(0, 10);
    (quem === 'antes' ? setAntes : setDepois)({ url, data });
    setAn(null);
  };
  const analisar = async () => {
    if (!antes || !depois) return;
    setEstado('analisando');
    try {
      const r = analisarResposta(await perguntar('personal', 'Compare: primeira foto ANTES, segunda DEPOIS.', {}, [antes.url, depois.url], undefined, 'espelho'));
      setAn(r); setEstado(r ? '' : 'erro');
    } catch { setEstado('erro'); }
  };

  const Escolha = ({ quem, foto }: { quem: 'antes' | 'depois'; foto: Foto | null }) => (
    <label className="relative flex aspect-[3/5] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-background-300 bg-background-100 text-center">
      {foto ? <img src={foto.url} alt={quem} className="absolute inset-0 h-full w-full object-cover" /> : <><i className="ri-image-add-line text-3xl text-foreground-500"></i><span className="mt-1 text-sm font-semibold text-foreground-700">Foto de {quem}</span></>}
      <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold uppercase text-white">{quem}</span>
      <input type="file" accept="image/*" className="hidden" onChange={(e) => void escolher(quem)(e)} />
    </label>
  );

  return (
    <div className="space-y-3" data-testid="antes-depois">
      <div className="grid grid-cols-2 gap-2"><Escolha quem="antes" foto={antes} /><Escolha quem="depois" foto={depois} /></div>
      {antes && depois && (
        <>
          {!an && <button type="button" onClick={() => void analisar()} disabled={estado === 'analisando'} className="w-full rounded-xl bg-primary-500 py-3 text-sm font-bold text-background-50">{estado === 'analisando' ? 'A IA está comparando…' : '✨ IA, o que mudou?'}</button>}
          {estado === 'erro' && <p className="text-center text-xs text-foreground-500">A IA não conseguiu comparar agora. Dá para postar mesmo assim.</p>}
          {an && an.mudancas.length > 0 && <Card><ul className="space-y-1 text-sm text-foreground-800">{an.mudancas.map((m) => <li key={m}><i className="ri-check-line mr-1 text-emerald-400"></i>{m}</li>)}</ul></Card>}
          <canvas ref={canvas} className="mx-auto w-2/3 rounded-2xl shadow-lg" aria-label="Prévia do post" />
          <button type="button" onClick={() => canvas.current && void compartilharCanvas(canvas.current, 'Meu antes e depois com o Body Coach 💪', link)} className="w-full rounded-xl bg-[linear-gradient(90deg,#ec4899,#f97316,#facc15)] py-3.5 text-sm font-bold text-white">
            <i className="ri-instagram-line mr-1"></i>Postar meu antes e depois
          </button>
        </>
      )}
      <p className="text-center text-[11px] text-foreground-500">As fotos ficam só no seu celular. Só vão para a IA se você tocar em "o que mudou?".</p>
    </div>
  );
}
