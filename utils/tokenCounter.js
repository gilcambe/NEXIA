const { encode } = require('gpt-3-encoder');

class TokenCounter {
  static countTokens(text) {
    const valor = String(text == null ? '' : text);
    const tokens = encode(valor).length;
    return tokens;
  }
}

module.exports = TokenCounter;