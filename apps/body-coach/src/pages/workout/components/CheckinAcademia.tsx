import { APPS_ACADEMIA, linkAppAcademia } from '@/lib/academiaApps';

// Antes do treino: atalho para fazer o check-in na academia pelo Wellhub ou TotalPass do aluno.
export default function CheckinAcademia() {
  return (
    <div className="rounded-2xl border border-background-200 bg-background-50 p-3" data-testid="checkin-academia">
      <p className="text-sm font-semibold text-foreground-900"><i className="ri-building-2-line mr-1 text-primary-600"></i>Vai treinar na academia?</p>
      <p className="text-xs text-foreground-500">Abra seu app de benefício para fazer o check-in.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {APPS_ACADEMIA.map((a) => (
          <a key={a.id} href={linkAppAcademia(a)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: a.cor }} data-testid={`checkin-${a.id}`}>
            <i className="ri-qr-scan-2-line"></i>{a.nome}
          </a>
        ))}
      </div>
    </div>
  );
}
