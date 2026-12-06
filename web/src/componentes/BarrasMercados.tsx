import { brl, mesCurto, type Mercado } from "../dados";
import { useMargem } from "./grafico/base";
import "./grafico.css";

/** Latest month that most markets share: comparing different months would mislead. */
export function mesComum(mercados: Mercado[]) {
  const conta = new Map<string, number>();
  for (const m of mercados) m.mensal.meses.forEach((mes, i) => m.mensal.precos[i] != null && conta.set(mes, (conta.get(mes) ?? 0) + 1));
  const maior = Math.max(0, ...conta.values());
  return [...conta].filter(([, n]) => n >= maior * 0.6).map(([mes]) => mes).sort().at(-1);
}

/** One bar per market for the same month; the chosen market in orange, the rest in blue. HTML bars, no chart library. */
export function BarrasMercados({ mercados, escolhido, unidade, aoEscolher }:
  { mercados: Mercado[]; escolhido: string; unidade: string; aoEscolher: (id: string) => void }) {
  const [margem] = useMargem();
  const mes = mesComum(mercados);
  if (!mes) return null;
  const linhas = mercados.map((m) => ({ m, preco: m.mensal.precos[m.mensal.meses.indexOf(mes)] ?? null }))
    .sort((a, b) => (b.preco ?? -1) - (a.preco ?? -1));
  const max = Math.max(...linhas.map((l) => l.preco ?? 0));
  return (
    <figure className="grafico" aria-label={`Preço em cada Ceasa em ${mesCurto(mes)}`}>
      <figcaption>
        <h2 className="grafico-titulo">Onde paga mais: {mesCurto(mes)}</h2>
        <p className="grafico-nota">Preço médio do mês em R$ por {unidade}. Toque numa Ceasa para ver os gráficos dela.</p>
      </figcaption>
      <ol className="barras">
        {linhas.map(({ m, preco }) => (
          <li key={m.id}>
            <button type="button" className="barra-linha" aria-pressed={m.id === escolhido} onClick={() => aoEscolher(m.id)}>
              <span className="barra-nome">{m.nome}</span>
              {preco == null ? <span className="barra-sem">Sem preço neste mês</span> : <>
                <span className="barra-trilho"><span className="barra-cheia" style={{ width: `${(preco / max) * 100}%` }} /></span>
                <span className="barra-valor">{brl(preco)}<small>você recebe ~{brl(preco * (1 - margem / 100))}</small></span>
              </>}
            </button>
          </li>
        ))}
      </ol>
    </figure>
  );
}
