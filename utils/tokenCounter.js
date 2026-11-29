/**
 * Conta tokens de um prompt (mensagens + system) para fins de monitoramento e corte.
 */
function contarTokens(req) {
  let tokens = 0;
  if (!req || typeof req !== 'object') return tokens;
  if (req.system) tokens += Math.ceil(req.system.length / 4);
  if (req.messages) {
    for (const msg of req.messages) {
      if (typeof msg.content === 'string') tokens += Math.ceil(msg.content.length / 4);
      else if (Array.isArray(msg.content)) {
        for (const part of msg.content) {
          if (part && typeof part.text === 'string') tokens += Math.ceil(part.text.length / 4);
        }
      }
    }
  }
  return tokens;
}

module.exports = { contarTokens };
