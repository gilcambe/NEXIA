import { useCallback, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { gerarQR } from "../../../../sites/splash/agenda/qr.js";
import { useAuth } from "../../components/feature/AuthContext";

export default function CartaoVisita() {
  const { codigo } = useParams<{ codigo?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [modo, setModo] = useState<"story" | "quadrado">("story");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pronto, setPronto] = useState(false);

  const codigoConvite = codigo || user?.codigoConvite || user?.uid || "";
  const linkConvite = `${window.location.origin}/convite/${codigoConvite}`;
  const nome = user?.nome || "Seu nome";
  const especialidades = user?.especialidades || "Personal trainer";
  const cidade = user?.cidade || "Sua cidade";
  const foto = user?.fotoUrl || "";

  const desenhar = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const largura = modo === "story" ? 1080 : 1080;
    const altura = modo === "story" ? 1920 : 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = largura;
    canvas.height = altura;

    // Fundo branco
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, largura, altura);

    // Foto / logo (círculo)
    if (foto) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const tamanho = Math.min(largura, altura) * 0.3;
        const x = (largura - tamanho) / 2;
        const y = altura * 0.16;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x + tamanho / 2, y + tamanho / 2, tamanho / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, x, y, tamanho, tamanho);
        ctx.restore();
        desenharConteudo(ctx, largura, altura);
        setPronto(true);
      };
      img.onerror = () => {
        desenharConteudo(ctx, largura, altura);
        setPronto(true);
      };
      img.src = foto;
    } else {
      desenharConteudo(ctx, largura, altura);
      setPronto(true);
    }
  }, [modo, foto, nome, especialidades, cidade, linkConvite]);

  const desenharConteudo = (
    ctx: CanvasRenderingContext2D,
    largura: number,
    altura: number
  ) => {
    ctx.fillStyle = "#111827";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font = "bold 64px sans-serif";
    ctx.fillText(nome, largura / 2, altura * 0.42);

    ctx.font = "36px sans-serif";
    ctx.fillStyle = "#4b5563";
    ctx.fillText(especialidades, largura / 2, altura * 0.5);

    ctx.font = "32px sans-serif";
    ctx.fillText(cidade, largura / 2, altura * 0.57);

    ctx.font = "28px sans-serif";
    ctx.fillStyle = "#6b7280";
    ctx.fillText(linkConvite, largura / 2, altura * 0.84);

    // QR Code do convite
    try {
      const qrTamanho = Math.min(largura, altura) * 0.42;
      const qrCanvas = gerarQR(linkConvite, qrTamanho);
      const qrX = (largura - qrTamanho) / 2;
      const qrY = altura * 0.66;
      ctx.drawImage(qrCanvas, qrX, qrY, qrTamanho, qrTamanho);
    } catch {
      // Se o QR falhar, deixa espaço em branco
    }
  };

  const baixar = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.download = `cartao-visita-${modo}.png`;
    link.href = dataUrl;
    link.click();
  }, [modo]);

  const compartilhar = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, "image/png")
      );
      if (!blob) return;
      const file = new File([blob], `cartao-visita-${modo}.png`, {
        type: "image/png",
      });
      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: "Meu cartão de visita",
          text: linkConvite,
        });
      } else {
        await navigator.clipboard.writeText(linkConvite);
      }
    } catch {
      // ignore
    }
  }, [modo, linkConvite]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-nexia-muted p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg overflow-hidden flex flex-col">
        <div className="p-6 border-b border-nexia-border">
          <h2 className="text-lg font-semibold text-nexia-foreground">
            Cartão de visita
          </h2>
          <p className="text-sm text-nexia-muted mt-1">
            Escolha o tamanho e gere a imagem para Instagram ou impressão.
          </p>
        </div>

        <div className="relative flex-1 bg-nexia-background-100 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="max-w-full max-h-[80vh] object-contain"
          />
          {!pronto && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 text-white">
              <p className="text-sm animate-pulse">Gerando cartão…</p>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-nexia-border flex gap-2">
          <button
            type="button"
            onClick={() => setModo("story")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
              modo === "story"
                ? "bg-nexia-primary text-white"
                : "bg-nexia-background-200 text-nexia-foreground"
            }`}
          >
            Story 1080×1920
          </button>
          <button
            type="button"
            onClick={() => setModo("quadrado")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
              modo === "quadrado"
                ? "bg-nexia-primary text-white"
                : "bg-nexia-background-200 text-nexia-foreground"
            }`}
          >
            Quadrado 1080×1080
          </button>
        </div>

        <div className="p-4 border-t border-nexia-border flex gap-2">
          <button
            type="button"
            onClick={baixar}
            disabled={!pronto}
            className="flex-1 py-3 rounded-lg bg-nexia-primary text-white text-sm font-medium disabled:opacity-50"
          >
            Baixar imagem
          </button>
          <button
            type="button"
            onClick={compartilhar}
            disabled={!pronto}
            className="flex-1 py-3 rounded-lg bg-nexia-background-200 text-nexia-foreground text-sm font-medium disabled:opacity-50"
          >
            Compartilhar
          </button>
        </div>

        <div className="p-4 text-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="text-sm text-nexia-muted underline"
          >
            Voltar
          </button>
        </div>
      </div>
    </div>
  );
}
