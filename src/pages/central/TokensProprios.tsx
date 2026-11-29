import { useState, useEffect } from \"react\";
import { Cartao, Carregando } from \"./ui\";
import { useCentral } from \"./api\";

export default function TokensProprios() {
  const { agir } = useCentral();
  const [tokens, setTokens] = useState<any>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    agir<{ cache: any; semantico: any; usoHoje: any }>({ acao: \"tokens-obter\" })
      .then((d) => { setTokens(d); setCarregando(false); })
      .catch((e) => { setErro(e.message); setCarregando(false); });
  }, []);

  if (carregando) return <Cartao titulo=\"Tokens próprios\"><Carregando /></Cartao>;
  if (erro) return <Cartao titulo=\"Tokens próprios\"><p className=\"text-sm text-red-400\">Erro ao carregar: {erro}</p></Cartao>;
  if (!tokens) return null;

  return (
    <Cartao titulo=\"Tokens próprios\">
      <div className=\"grid grid-cols-1 md:grid-cols-3 gap-4 text-sm mb-4\">
        <div className=\"p-3 bg-nexia-surface rounded-xl\">
          <div className=\"text-nexia-muted\">Respostas sem IA</div>
          <div className=\"text-xl font-bold\">{tokens.cache?.hits || 0}</div>
        </div>
        <div className=\"p-3 bg-nexia-surface rounded-xl\">
          <div className=\"text-nexia-muted\">Semântico</div>
          <div className=\"text-xl font-bold\">{tokens.semantico?.acertos || 0}</div>
        </div>
        <div className=\"p-3 bg-nexia-surface rounded-xl\">
          <div className=\"text-nexia-muted\">Tokens economizados</div>
          <div className=\"text-xl font-bold\">{(tokens.cache?.economiaTokens || 0).toLocaleString()}</div>
        </div>
      </div>
      <h4 className=\"text-xs uppercase tracking-wide text-nexia-muted mb-2\">Uso hoje</h4>
      <ul className=\"space-y-1\">
        {(tokens.usoHoje || []).map((u: any) => (
          <li key={u.provedor} className=\"flex justify-between text-sm py-1 border-b border-nexia-border last:border-0\">
            <span>{u.provedor}</span>
            <span className=\"font-medium\">{u.tokens.toLocaleString()} tokens</span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
