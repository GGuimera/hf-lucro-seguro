import { lazy, Suspense, useState } from "react";
import { Barra } from "../componentes/Barra";
import { useMargem } from "../componentes/grafico/base";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { brl, MESES, MESES_LONGO, REGIOES } from "../dados";
import "./precos.css";
import "./formulario.css"; // .consentimento
import "./noticias.css"; // .aviso-causa
import "./plantar.css";
import "../componentes/grafico.css"; // slider

const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));
const GraficoEpoca = lazy(() => import("../componentes/GraficoEpoca").then((m) => ({ default: m.GraficoEpoca })));

// Shape of agronomo/plantar.json (coleta/exportar_web.py, exportar_plantar)
type Mes = { plantio: string; colheita: string; venda: number[]; E: number; k: number; n: number; seguro: number; acaso: number;
  normal: Record<string, { valor: number; unidade: string }> };
type Cultura = { produto: string; nome: string; confianca: "Alta" | "Média" | "Baixa"; fonte: string; indice: (number | null)[];
  calendarios: Record<string, string>; meses: (Mes | null)[];
  custo: { custo_ha: number; min: number; max: number; custo_2017: number; prod_t_ha: number; perda: number; qualidade: string } | null };
type Dados = { atualizado_em: string; modelo: string; inflacao: number; culturas: Cultura[] };

const CRITERIOS = { preco: "Preço mais alto na venda", estavel: "Mais estável (menos risco)", lucro: "Maior lucro por hectare" } as const;
const MERCADOS = ["Ceasa BH", "Ceagesp SP", "Ceasa RJ", "Média Brasil"];
const RANK = { Alta: 2, Média: 1, Baixa: 0 };
const data = (s: string) => s.split("-").reverse().join("/");
const guardado = (k: string, padrao: string) => { try { return localStorage.getItem(`ps.${k}`) ?? padrao; } catch { return padrao; } };

export default function Plantar() {
  const { estado, dados, erro } = usePago<Dados>("agronomo/plantar.json", "agronomo");
  const [regiao, setRegiao] = useState(() => guardado("regiao", Object.keys(REGIOES)[0]));
  const [mes, setMes] = useState(new Date().getMonth());
  const [mercado, setMercado] = useState(() => REGIOES[guardado("regiao", Object.keys(REGIOES)[0])] ?? "Ceasa BH");
  const [criterio, setCriterio] = useState<keyof typeof CRITERIOS>("preco");
  const [perdas, setPerdas] = useState(true);
  const [soBoas, setSoBoas] = useState(true);
  const [comparar, setComparar] = useState<string[]>([]);
  const [margem] = useMargem();

  const linhas = (dados?.culturas ?? []).flatMap((c) => {
    const m = c.meses[mes];
    if (!m) return [];
    const pn = m.normal[mercado];
    const esperado = pn ? pn.valor * m.E : null;
    const perda = perdas && c.custo ? c.custo.perda : 0;
    const kgKg = pn?.unidade === "kg";
    const lucro = c.custo && esperado != null && kgKg ? esperado * (1 - margem / 100) * c.custo.prod_t_ha * 1000 * (1 - perda) - c.custo.custo_ha : null;
    const custoKg = c.custo && kgKg ? c.custo.custo_ha / (c.custo.prod_t_ha * 1000 * (1 - perda)) : null;
    return [{ c, m, pn, esperado, lucro, custoKg, boa: (c.calendarios[regiao] ?? "")[mes] === "1" }];
  }).sort((a, b) => criterio === "preco" ? b.m.E - a.m.E
    : criterio === "estavel" ? RANK[b.c.confianca] - RANK[a.c.confianca] || b.m.seguro - a.m.seguro || b.m.E - a.m.E
    : (b.lucro ?? -Infinity) - (a.lucro ?? -Infinity) || b.m.E - a.m.E);
  const lista = soBoas ? linhas.filter((l) => l.boa) : linhas;
  const escolhidas = (comparar.length ? comparar : linhas.filter((l) => l.boa).slice(0, 3).map((l) => l.c.produto))
    .map((p) => linhas.find((l) => l.c.produto === p)).filter((l) => !!l);
  const baixa = linhas.filter((l) => l.c.confianca === "Baixa").length;

  return (<>
    <Barra />
    <main className="pagina precos plantar">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">O que plantar agora</h1>
        <p className="precos-tese">Escolha onde e quando vai plantar. O sistema calcula quando cada cultura estará pronta e mostra, pelo histórico de preços, quais costumam valer mais nessa época e o quanto dá para confiar nisso.</p>
        {estado !== "ok" || !dados ? <Bloqueio estado={estado} erro={erro} plano="agronomo" /> : (<>
          <div className="precos-escolha">
            <label>Sua região
              <select value={regiao} onChange={(e) => { setRegiao(e.target.value); setMercado(REGIOES[e.target.value]); }}>
                {Object.keys(REGIOES).map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label>Mês do plantio
              <select value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                {MESES_LONGO.map((m, i) => <option key={m} value={i}>{m[0].toUpperCase() + m.slice(1)}</option>)}
              </select>
            </label>
            <label>Comparar o preço na
              <select value={mercado} onChange={(e) => setMercado(e.target.value)}>
                {MERCADOS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label>O que é compensar para você
              <select value={criterio} onChange={(e) => setCriterio(e.target.value as keyof typeof CRITERIOS)}>
                {Object.entries(CRITERIOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <Suspense fallback={null}><ControleMargem unidade="kg" /></Suspense>
          <div className="opcoes">
            <label className="consentimento"><input type="checkbox" checked={soBoas} onChange={(e) => setSoBoas(e.target.checked)} /><span>Só culturas em boa época de plantio na minha região</span></label>
            <label className="consentimento"><input type="checkbox" checked={perdas} onChange={(e) => setPerdas(e.target.checked)} /><span>Descontar as perdas típicas de cada cultura</span></label>
          </div>

          <p className="grafico-nota">{lista.length} culturas, plantio em 15 de {MESES_LONGO[mes]}, ordenadas por {CRITERIOS[criterio].toLowerCase()}.</p>
          {!lista.length && <p className="grafico-vazio">Nenhuma cultura em boa época neste mês. Desmarque o filtro acima para ver todas.</p>}
          <ol className="ranking">
            {lista.map(({ c, m, pn, esperado, lucro, custoKg, boa }) => {
              const acima = Math.round((m.E - 1) * 100);
              const marcada = escolhidas.some((e) => e.c.produto === c.produto);
              return (
                <li key={c.produto} className="cultura">
                  <div className="cultura-topo">
                    <h2>{c.nome}</h2>
                    <span className={`selo conf-${c.confianca === "Média" ? "media" : c.confianca.toLowerCase()}`}>Confiança {c.confianca.toLowerCase()}</span>
                    {!boa && <span className="selo fora">Fora da época na região</span>}
                  </div>
                  <p className="cultura-grande"><b className={acima > 0 ? "sobe" : acima < 0 ? "desce" : ""}>{acima > 0 ? `+${acima}%` : `${acima}%`}</b> do preço normal nos meses de venda</p>
                  <dl className="cultura-dados">
                    <div><dt>Colheita a partir de</dt><dd>{data(m.colheita)}</dd></div>
                    <div><dt>Venda em</dt><dd>{m.venda.map((v) => MESES[v - 1]).join(", ")}</dd></div>
                    <div><dt>Anos acima do normal</dt><dd>{m.k} de {m.n}</dd></div>
                    <div><dt>Preço esperado ({mercado})</dt><dd>{esperado != null ? `${brl(esperado)}/${pn!.unidade}` : "Sem dado"}</dd></div>
                    <div><dt>Custo por kg vendido</dt><dd>{custoKg != null ? brl(custoKg) : "Sem custo público"}</dd></div>
                    <div><dt>Lucro esperado por hectare</dt><dd className={lucro == null ? "" : lucro >= 0 ? "lucro" : "prejuizo"}>{lucro != null ? brl(Math.round(lucro)) : "Sem custo público"}</dd></div>
                  </dl>
                  <label className="consentimento"><input type="checkbox" checked={marcada} disabled={!marcada && escolhidas.length >= 3}
                    onChange={() => setComparar((cs) => { const base = cs.length ? cs : escolhidas.map((e) => e.c.produto);
                      return marcada ? base.filter((p) => p !== c.produto) : [...base, c.produto].slice(0, 3); })} /><span>Comparar no gráfico</span></label>
                </li>
              );
            })}
          </ol>

          {escolhidas.length > 0 && <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
            <GraficoEpoca culturas={escolhidas.map((e) => ({ nome: e.c.nome, indice: e.c.indice, venda: e.m.venda }))} />
          </Suspense>}

          <details className="grafico-tabela">
            <summary>Custos de produção usados</summary>
            <table>
              <thead><tr><th scope="col">Cultura</th><th scope="col">Custo 2026 (R$/ha)</th><th scope="col">Faixa</th><th scope="col">Produtividade</th><th scope="col">Qualidade</th></tr></thead>
              <tbody>{dados.culturas.filter((c) => c.custo).map((c) => (
                <tr key={c.produto}><th scope="row">{c.nome}</th><td>{brl(c.custo!.custo_ha)}</td><td>{brl(c.custo!.min)} a {brl(c.custo!.max)}</td>
                  <td>{c.custo!.prod_t_ha.toLocaleString("pt-BR")} t/ha</td><td>{c.custo!.qualidade}</td></tr>))}</tbody>
            </table>
            <p className="grafico-nota">Qualidade: A = fonte oficial ou do produtor, recente; B = fonte antiga corrigida pela inflação; C = estimativa, confira com a sua realidade.</p>
          </details>
          <p className="grafico-nota">Preço esperado = preço normal na Ceasa (sem época, corrigido por {dados.inflacao.toLocaleString("pt-BR")}% de inflação ao ano) × média dos anos do histórico nos meses de venda. Lucro = preço esperado × (1 − {margem}%) × produtividade × (1 − perdas) − custo por hectare. {dados.modelo}.</p>
          <p className="aviso-causa"><b>Versão de teste.</b> {baixa} de {linhas.length} culturas têm confiança baixa: pouco histórico para firmar a época. Ciclos, épocas de plantio, produtividade e perdas são estimativas; confira com um agrônomo.</p>
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
