import { lazy, Suspense, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { mesCurto, mesesDe } from "../dados";
import { acaso, n2, pct, type Teste } from "../analista";
import "./precos.css";
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css"; // .secao
import "./agro.css"; // .tabela-rolavel, .panorama
import "./analista.css";
import "../componentes/grafico.css";

const LinhaSerie = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.LinhaSerie })));

// Shape of analista/fatores.json (coleta/exportar_web.py, exportar_fatores)
type Dados = { testes: (Teste & { fator: string; produto: string })[]; series: Record<string, { inicio: string; valores: (number | null)[] } | null> };

export default function Fatores() {
  const { estado, dados: D, erro } = usePago<Dados>("analista/fatores.json", "analista");
  const [serie, setSerie] = useState("ENSO_ONI");
  const T = D?.testes ?? [];
  const aprovados = T.filter((t) => t.q != null && t.q < 0.1);
  const nomes = Object.keys(D?.series ?? {});
  const s = D?.series[nomes.includes(serie) ? serie : nomes[0]];

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade analista">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Fatores de mercado explicam o preço?</h1>
        <p className="precos-tese">Aqui testamos se El Niño, importação, dólar, diesel e a safra estimada antecipam o preço. É a mesma prova da página do clima: o preço sem o efeito da época, comparado com a média dos 3 meses anteriores, contra cada fator, com teste contra o acaso e correção para muitos testes. As combinações foram escolhidas antes de olhar os resultados.</p>
        {estado !== "ok" || !D ? <Bloqueio estado={estado} erro={erro} plano="analista" /> : (<>
          <dl className="numeros">
            <div><dt>Combinações testadas</dt><dd>{T.length}</dd></div>
            <div><dt>Deram "forte"</dt><dd>{T.filter((t) => t.p < 0.05).length}</dd><span>chance de acaso menor que 5%; por puro acaso seriam uns {Math.round(0.05 * T.length)}</span></div>
            <div><dt>Aprovadas depois da correção</dt><dd>{aprovados.length}</dd></div>
          </dl>
          {!aprovados.length ? <p className="aviso-causa"><b>Conclusão honesta:</b> com os dados de hoje, nenhum destes fatores antecipa o preço com segurança. Os primeiros da tabela são sinais para acompanhar, não previsão.</p>
            : <p className="aviso-causa"><b>Aprovadas mesmo depois da correção:</b> {aprovados.map((t) => `${t.fator} → ${t.produto} (${t.k} meses depois)`).join("; ")}.</p>}

          <h2 className="secao">Todas as combinações (as mais fortes primeiro)</h2>
          <div className="tabela-rolavel"><table className="panorama">
            <thead><tr><th scope="col">Fator</th><th scope="col">Preço de</th><th scope="col">Meses depois</th><th scope="col">Meses testados</th><th scope="col">Correlação</th>
              <th scope="col">Chance de acaso</th><th scope="col">Depois da correção</th><th scope="col">Após os 15% meses mais altos</th><th scope="col">Nos outros meses</th><th scope="col">Período</th></tr></thead>
            <tbody>{[...T].sort((a, b) => a.p - b.p).map((t) => (
              <tr key={`${t.fator}${t.produto}${t.k}`}><th scope="row">{t.fator}</th><td>{t.produto}</td><td>{t.k}</td><td>{t.n}</td><td>{n2(t.rho)}</td>
                <td>{acaso(t.p)}</td><td>{acaso(t.q)}</td><td>{pct(t.ext)}</td><td>{pct(t.resto)}</td><td>{mesCurto(t.ini)} a {mesCurto(t.fim)}</td></tr>))}</tbody>
          </table></div>
          <p className="grafico-nota">As duas colunas de preço mostram a variação contra a média dos 3 meses anteriores.</p>

          <h2 className="secao">Ver uma série ao longo do tempo</h2>
          <div className="precos-escolha">
            <label>Série<select value={nomes.includes(serie) ? serie : nomes[0]} onChange={(e) => setSerie(e.target.value)}>{nomes.map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
          {s && <figure className="grafico"><figcaption><h3 className="grafico-titulo">{serie}</h3>
            <p className="grafico-nota">O valor de cada mês da safra é a estimativa da safra do ano inteiro.</p></figcaption>
            <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><LinhaSerie pts={mesesDe(s.inicio, s.valores)} rotulo={`Série ${serie} mês a mês`} /></Suspense></figure>}
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
