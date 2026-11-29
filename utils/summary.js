/**
 * Resume o histórico de mensagens para reduzir o tamanho do contexto.
 */
function resumirHistorico(mensagens, limite) {
  if (mensagens.length <= 5) return mensagens;
  
  const sistema = mensagens.find(m => m.role === 'system');
  const outras = mensagens.filter(m => m.role !== 'system');
  
  const novas = [
    sistema,
    { role: 'assistant', content: '[... Histórico anterior resumido ...]' },
    ...outras.slice(-4)
  ].filter(Boolean);
  
  return novas;
}

module.exports = { resumirHistorico };
