import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { chegou, minhaAcademia } from '@/lib/ferramentas/minhaAcademia';

// Check-in automático: se a pessoa já deixou o app ver a localização e está na academia dela, o Hoje sugere começar.
// Não pede permissão sozinho (só usa se já estiver liberada) e não guarda onde a pessoa está.
export default function ChegouAcademia({ treinouHoje }: { treinouHoje: boolean }) {
  const navigate = useNavigate();
  const [nome, setNome] = useState('');
  useEffect(() => {
    const a = minhaAcademia();
    if (!a || treinouHoje || !navigator.geolocation || !navigator.permissions) return;
    let vivo = true;
    void navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((st) => {
      if (st.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition((g) => { if (vivo && chegou(a, { lat: g.coords.latitude, lon: g.coords.longitude })) setNome(a.nome); }, () => {}, { maximumAge: 120000, timeout: 10000 });
    }).catch(() => {});
    return () => { vivo = false; };
  }, [treinouHoje]);
  if (!nome) return null;
  return (
    <button type="button" onClick={() => navigate('/workout')} className="bc-surgir flex w-full items-center gap-3 rounded-[20px] bg-gradient-to-r from-emerald-500 to-teal-600 p-3 text-left text-white" data-testid="chegou-academia">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-xl"><i className="ri-map-pin-user-fill"></i></span>
      <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white/85">Chegou na {nome}!</span><span className="block font-heading text-base font-extrabold">Começar o treino agora</span></span>
      <i className="ri-arrow-right-line text-xl"></i>
    </button>
  );
}
