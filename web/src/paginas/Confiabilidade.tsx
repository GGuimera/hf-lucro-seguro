import { lazy, Suspense, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { brl, MESES, mesCurto } from "../dados";
import "./precos.css";
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css";
import "../componentes/grafico.css";

const graficos = () => import("../componentes/GraficosConfianca");
const BarrasPct = lazy(() => import("../componentes/grafico/BarrasPct").then((m) => ({ default: m.BarrasPct })));
const ProdutorCeasa = lazy(() => graficos().then((m) => ({ default: m.ProdutorCeasa })));
const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));

// Shape of agronomo/confiabilidade.json (coleta/exportar_web.py, exportar_confiabilidade)
type Ano = { ano: number; treino: number; previstos: number[]; caros: number[]; ganho: number; acertos: number };
type Cultura = { produto: string; nome: string; fonte: string | null; acaso: number | null; anos: Ano[] };
type Dados = { atualizado_em: string; desconto_padrao: number; culturas: Cultura[];
  alho: { meses: string[]; ceasa: number[]; produtor: number[]; ultimo: { mes: string; preco: number }; pico: number } | null };

const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
const meses = (ms: number[]) => ms.map((m) => MESES[m - 1]).join(", ");
const mediana = (vs: number[]) => { const s = [...vs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const PRIMEIRAS = ["CENOURA", "ALHO", "CEBOLA"];

export default function Confiabilidade() {
  const { estado, dados, erro } = usePago<Dados>("agronomo/confiabilidade.json", "agronomo");
  const [produto, setProduto] = useState("CENOURA");
  const ordem = (p: string) => (PRIMEIRAS.includes(p) ? PRIMEIRAS.indexOf(p) : PRIMEIRAS.length);
  const lista = [...(dados?.culturas ?? [])].sort((a, b) => ordem(a.produto) - ordem(b.produto) || a.nome.localeCompare(b.nome));
  const c = dados?.culturas.find((x) => x.produto === produto) ?? lista[0];
  const n = c?.anos.length ?? 0, k = c ? c.anos.filter((a) => a.ganho > 0).length : 0;
  const al = dados?.alho;
  const dif = al ? al.meses.map((_, i) => 1 - al.produtor[i] / al.ceasa[i]) : [];

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Dá para confiar?</h1>
        <p className="precos-tese">Esta página mostra se o sistema funciona, sem esconder os pontos fracos: se o modelo teria acertado nos anos passados, quanto o produtor recebe de fato a menos que a Ceasa e o que já foi conferido nos dados.</p>
        {estado !== "ok" || !dados || !c ? <Bloqueio estado={estado} erro={erro} plano="agronomo" /> : (<>
          <h2 className="secao">1. Seguindo o modelo nos anos passados, você teria vendido melhor?</h2>
          <p className="precos-tese">Teste sem trapaça: para cada ano, o modelo escolhe os 3 meses mais caros usando só os anos anteriores, o que você teria em mãos naquela época. Depois comparamos com o que aconteceu naquele ano. 0% = o mesmo que vender em qualquer mês.</p>
          <div className="precos-escolha">
            <label>Cultura
              <select value={c.produto} onChange={(e) => setProduto(e.target.value)}>
                {lista.map((x) => <option key={x.produto} value={x.produto}>{x.nome}</option>)}
              </select>
            </label>
          </div>
          {!n ? <p className="grafico-vazio"><b>{c.nome}: ainda não dá para fazer este teste.</b> São precisos pelo menos 3 anos completos antes do ano testado, e a base desta cultura ({c.fonte ?? "sem dados"}) ainda é curta. É por isso que a confiança é baixa; mais anos de dados resolvem.</p> : (<>
            {n < 3 && <p className="aviso-causa"><b>Só {n} {n === 1 ? "ano testável" : "anos testáveis"} para {c.nome}.</b> Isso não prova nada, pode ter sido sorte.</p>}
            <dl className="numeros">
              <div><dt>Anos testados</dt><dd>{n}</dd><span>{c.anos[0].ano} a {c.anos[n - 1].ano}, base: {c.fonte}</span></div>
              <div><dt>Vendeu acima da média</dt><dd>{k} de {n}</dd><span>chance de ser só sorte: {Math.round((c.acaso ?? 1) * 100)}%</span></div>
              <div><dt>Ganho médio no preço</dt><dd>{pct(c.anos.reduce((s, a) => s + a.ganho, 0) / n)}</dd>
                <span>mediana {pct(mediana(c.anos.map((a) => a.ganho)))}, pior ano {pct(Math.min(...c.anos.map((a) => a.ganho)))}</span></div>
              <div><dt>Meses certos</dt><dd>{(c.anos.reduce((s, a) => s + a.acertos, 0) / n).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 3</dd>
                <span>dos 3 meses indicados, quantos estavam entre os 6 mais caros do ano</span></div>
            </dl>
            <figure className="grafico">
              <figcaption>
                <h3 className="grafico-titulo">Preço dos meses indicados contra a média do ano</h3>
                <ul className="grafico-legenda"><li><i className="caixa-cor serie-2" />Vendeu acima</li><li><i className="caixa-cor serie-1" />Vendeu abaixo</li></ul>
              </figcaption>
              <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><BarrasPct pontos={c.anos.map((a) => ({ x: String(a.ano), v: a.ganho * 100 }))} rotulo={`${c.nome}: ganho de preço em cada ano testado`}
                dica={(x, v) => `${x}: vendeu ${pct(v / 100)} contra a média do ano`} /></Suspense>
            </figure>
            <details className="grafico-tabela" open>
              <summary>Ano a ano</summary>
              <table>
                <thead><tr><th scope="col">Ano</th><th scope="col">Anos usados</th><th scope="col">Meses indicados</th><th scope="col">Mais caros de verdade</th><th scope="col">Ganho</th></tr></thead>
                <tbody>{c.anos.map((a) => (
                  <tr key={a.ano}><th scope="row">{a.ano}</th><td>{a.treino}</td><td>{meses(a.previstos)}</td><td>{meses(a.caros)}</td><td>{pct(a.ganho)}</td></tr>))}</tbody>
              </table>
            </details>
            <p className="grafico-nota">O teste mede só o preço (a época). Não inclui custo, perdas nem o risco de muitos produtores plantarem juntos.</p>
          </>)}

          <h2 className="secao">2. Quanto o produtor recebe de fato a menos que a Ceasa?</h2>
          {!al || !al.meses.length ? <p className="grafico-vazio">Ainda sem preço ao produtor para comparar com a Ceasa.</p> : (<>
            <p className="precos-tese">Alho em Minas Gerais: o preço que o produtor recebeu contra o preço na CeasaMinas BH, mês a mês. É o caso em que as duas séries são comparáveis (mesmo produto e região). Mexa na barra para ver o quanto a estimativa do sistema chega perto do real.</p>
            <dl className="numeros">
              <div><dt>Diferença típica</dt><dd>{Math.round(mediana(dif) * 100)}%</dd><span>mediana de {dif.length} meses, alho MG</span></div>
              <div><dt>Faixa mês a mês</dt><dd>{Math.round(Math.min(...dif) * 100)}% a {Math.round(Math.max(...dif) * 100)}%</dd><span>varia com a época e a classificação</span></div>
              <div><dt>Valor padrão do sistema</dt><dd>{dados.desconto_padrao}%</dd><span>dentro do medido e do que o produtor relata (10% a 20%)</span></div>
            </dl>
            <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
              <ControleMargem unidade="kg" />
              <figure className="grafico">
                <figcaption>
                  <h3 className="grafico-titulo">Alho em Minas, R$ por kg</h3>
                  <ul className="grafico-legenda">
                    <li><i className="traco traco-1" />CeasaMinas BH</li>
                    <li><i className="traco traco-2" />Produtor recebeu (Conab)</li>
                    <li><i className="traco traco-3" />Estimativa do sistema</li>
                  </ul>
                </figcaption>
                <ProdutorCeasa meses={al.meses} ceasa={al.ceasa} produtor={al.produtor} />
              </figure>
            </Suspense>
            <p className="aviso-causa"><b>Alerta de {al.ultimo.mes.slice(0, 4)}:</b> o alho em MG foi pago ao produtor a {brl(al.ultimo.preco)}/kg em {mesCurto(al.ultimo.mes)}, contra {brl(al.pico)}/kg no pico de 2025. Quando a Ceasa ainda não tem o mês, a realidade do alho tende a ser pior do que a análise mostra.</p>
          </>)}

          <h2 className="secao">3. O que já foi conferido nos dados</h2>
          <div className="conferencias">
            <div>
              <h3>Conferido</h3>
              <ul>
                <li>Sem registros repetidos (mesma Ceasa, produto e dia) e sem preço zero ou vazio.</li>
                <li>Cada produto usa sempre a mesma unidade (kg, dúzia ou unidade) em todas as Ceasas.</li>
                <li>Só 0,02% dos preços diários fogem do padrão; o modelo usa a mediana do mês, que não se deixa levar por eles.</li>
                <li>A planilha de BH acompanha a série de referência; o nível é 8% a 16% diferente, mas o modelo usa só a variação.</li>
                <li>Auditoria independente do modelo (14 pontos); os erros encontrados foram corrigidos na versão 2.</li>
                <li>Teste justo: o ano testado nunca é usado para escolher os meses.</li>
              </ul>
            </div>
            <div>
              <h3>Pontos fracos</h3>
              <ul>
                <li>Pouco histórico para a maioria das culturas (de jun/2022 a dez/2025), por isso a confiança baixa.</li>
                <li>O modelo não prevê choques novos: geada, seca, excesso de área plantada no país, mudança de câmbio.</li>
              </ul>
            </div>
          </div>
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
