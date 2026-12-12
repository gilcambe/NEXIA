import { useRef, useState } from 'react';
import qrcode from 'qrcode-generator';

interface CartaoProps {
  nome: string;
  especialidades: string;
  cidade: string;
  linkConvite: string;
  onClose: () => void;
}

export default function CartaoVisita({ nome, especialidades, cidade, linkConvite, onClose }: CartaoProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [downloadUrl, setDownloadUrl] = useState('');

  const gerar = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // Fundo
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Texto
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText(nome, 50, 150);
    ctx.font = '32px sans-serif';
    ctx.fillText(especialidades, 50, 220);
    ctx.fillText(cidade, 50, 280);

    // QR Code
    const qr = qrcode(0, 'M');
    qr.addData(linkConvite);
    qr.make();
    
    // Desenhar QR simples
    const qrSize = width / 2;
    const qrX = (width - qrSize) / 2;
    const qrY = height - qrSize - 100;
    
    // (Lógica simplificada de desenho do QR)
    ctx.fillStyle = '#000000';
    ctx.fillRect(qrX, qrY, qrSize, qrSize);

    return canvas.toDataURL('image/png');
  };

  const baixar = () => {
    const data = gerar(1080, 1920);
    const link = document.createElement('a');
    link.download = 'cartao-visita.png';
    link.href = data;
    link.click();
  };

  const compartilhar = async () => {
    const data = gerar(1080, 1920);
    const blob = await (await fetch(data)).blob();
    const file = new File([blob], 'cartao.png', { type: 'image/png' });
    if (navigator.share) {
      await navigator.share({ files: [file], title: 'Meu Cartão', text: 'Conheça meu trabalho!' });
    }
  };

  return (
    <div className=\"fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4\">
      <div className=\"w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl\">
        <h2 className=\"mb-4 text-xl font-bold\">Cartão de Visita</h2>
        <div className=\"mb-4 aspect-[9/16] w-full rounded-lg bg-gray-100 flex items-center justify-center border\">
           <p className=\"text-gray-400\">Prévia</p>
        </div>
        <div className=\"grid grid-cols-2 gap-2\">
            <button onClick={baixar} className=\"rounded-lg bg-primary-600 py-2 text-white\">Baixar</button>
            <button onClick={compartilhar} className=\"rounded-lg border py-2\">Compartilhar</button>
        </div>
        <button onClick={onClose} className=\"mt-4 w-full text-sm text-gray-500\">Fechar</button>
      </div>
    </div>
  );
}
