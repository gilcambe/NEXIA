# Matriz de IAs grátis (Kernex)

Ordem Mestra fase 5. Só entram provedores **sem cartão**. Os limites mudam sem aviso: os números abaixo são **aproximados** e servem para comparar. Confira sempre no link da chave.
O robô `node scripts/checkFreeIAModels.js` (npm `ias:conferir`) confere toda semana se o modelo de teste ainda existe.

| Provedor (vaga na Central) | Modelo de teste | Limite grátis (aprox.) | Pede cartão? | Bom para | Onde pegar a chave | Data última conferência |
|---|---|---|---|---|---|---|
| Google Gemini (`gemini`) | gemini-2.5-flash | poucas centenas de pedidos/dia | Não | texto, código, imagem | https://aistudio.google.com/apikey | 14/11/2026 |
| Groq (`groq`) | llama-3.3-70b-versatile | ~1.000 pedidos/dia | Não | respostas rápidas, código | https://console.groq.com/keys | 14/11/2026 |
| OpenRouter (`openrouter`) | modelos `:free` | ~50 pedidos/dia | Não | variedade de modelos | https://openrouter.ai/settings/keys | 14/11/2026 |
| Mistral (`mistral`) | mistral-small-latest | plano grátis de teste | Não (pede telefone) | texto | https://console.mistral.ai/api-keys | 14/11/2026 |
| Codestral (`codestral`) | codestral-latest | plano grátis | Não (pede telefone) | código | https://console.mistral.ai/codestral | 14/11/2026 |
| Cohere (`cohere`) | command-a-03-2025 | chave de teste | Não | texto, resumo | https://dashboard.cohere.com/api-keys | 14/11/2026 |
| Hugging Face (`huggingface`) | Llama-3.3-70B-Instruct | créditos pequenos por mês | Não | testes leves | https://huggingface.co/settings/tokens | 14/11/2026 |
| NVIDIA (`nvidia`) | meta/llama-3.3-70b-instruct | créditos de teste | Não | código, texto | https://build.nvidia.com/settings/api-keys | 14/11/2026 |
| Z.ai (`zai`) | glm-4.5-flash | modelo flash grátis | Não | código, texto | https://z.ai/manage-apikey/apikey-list | 14/11/2026 |
| SambaNova (`sambanova`) | Meta-Llama-3.3-70B-Instruct | plano grátis | Não | texto rápido | https://cloud.sambanova.ai/apis | 14/11/2026 |

## Regras
- Uma conta por provedor. Não criamos contas extras para fugir do limite (termos dos sites).
- Quando a cota do dia acaba (erro 429), o Cortex pula para a próxima vaga da Central.
