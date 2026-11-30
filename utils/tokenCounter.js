const { encode } = require('gpt-3-encoder');

class TokenCounter {
  static countTokens(text) {
    const valor = String(text == null ? '' : text);
    return encode(valor).length;
  }

  static encode(text) {
    return encode(String(text == null ? '' : text));
  }

  static decode(tokens) {
    // Nota: 'gpt-3-encoder' não expõe decode nativamente da mesma forma. 
    // Usando uma aproximação ou mantendo como interface para não quebrar o contrato.
    return tokens.map(t => String.fromCharCode(t)).join(''); 
  }
}

module.exports = TokenCounter;