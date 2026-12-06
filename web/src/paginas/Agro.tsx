import { lazy, Suspense, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { MESES, MESES_LONGO, mesCurto } from "../dados";
import "./precos.css";
import "./formulario.css"; // .consentimento
import "./confiabilidade.css"; // .secao
import "./agro.css";
import "../componentes/grafico.css";

const graficos = () => import("../componentes/GraficosAgro");
const SerieMensal = lazy(() => graficos().then((m) => ({ default: m.SerieMensal })));
const Relacao = lazy(() => graficos().then((m) => ({ default: m.Relacao })));
const BarrasPct = lazy(() => import("../componentes/grafico/BarrasPct").then((m) => ({ default: m.BarrasPct })));
const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));

// Shape of agronomo/agro.json (coleta/exportar_web.py, exportar_agro)
type Epoca = { m: number; acima: number; n: number } | null;
type Regiao = { nome: string; tmin: [number, number]; tmax: [number, number]; chuva: [number, number]; alertas: string[] };
type Produto = { produto: string; nome: string; grupo: string; tipo: "estocavel" | "fluxo" | "insumo" | "referencia"; unidade: string;
  inicio: string; nominal: (number | null)[]; real: (number | null)[]; epoca: Epoca[]; diario: { data: string; valor: number } | null;
  polos: boolean; regioes: Regiao[] | null };
type Troca = { inicio: string; valores: (number | null)[]; media: number; melhor: number; melhor_pct: number; pior: number };
type Dados = { ipca_ate: string; previsao_em: string | null; produtos: Produto[]; ferts: string[]; graos: string[]; trocas: Record<string, Troca> };

const pct = (v: number | null) => (v == null || !isFinite(v) ? "Sem dado" : `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`);
/** One decimal, as the old page showed it: +4,7%. */
const sinal = (v: number) => `${v > 0 ? "+" : ""}${dec(v * 100)}%`;
const dec = (v: number, c = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: c, minimumFractionDigits: c });
const un = (p: Produto) => p.unidade.replace(/^R\$\/?\s*/, "");
const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0, minimumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`;
const mesDe = (inicio: string, i: number) => { const [a, m] = inicio.split("-").map(Number); const d = new Date(Date.UTC(a, m - 1 + i, 1)); return d.toISOString().slice(0, 7); };
const ultimo = (vs: (number | null)[]) => { for (let i = vs.length - 1; i >= 0; i--) if (vs[i] != null) return i; return -1; };
const media = (vs: (number | null)[]) => { const ok = vs.filter((v): v is number => v != null); return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : NaN; };

/** The numbers the old page showed for one product, computed from its monthly series. */
function contas(p: Produto) {
  const L = ultimo(p.nominal), Lr = ultimo(p.real);
  const v12 = L >= 12 && p.nominal[L - 12] ? p.nominal[L]! / p.nominal[L - 12]! - 1 : null;
  const m5 = media(p.real.slice(Math.max(0, Lr - 59), Lr + 1));
  const reais_ok = p.real.filter((v): v is number => v != null);
  const ep = p.epoca.map((e, i) => ({ mes: i + 1, m: e?.m ?? NaN, acima: e?.acima ?? NaN }));
  const validos = ep.filter((e) => !isNaN(e.m)).sort((a, b) => b.m - a.m);
  return { L, mes: mesDe(p.inicio, L), preco: p.nominal[L]!, v12, vs5: p.real[Lr]! / m5 - 1,
    posicao: reais_ok.filter((v) => v < p.real[Lr]!).length / reais_ok.length, desde: p.inicio.slice(0, 4),
    ep, caros: validos.slice(0, 2).map((e) => e.mes), baratos: validos.slice(-2).reverse().map((e) => e.mes),
    caro: validos[0], barato: validos.at(-1)!, forca: validos[0].m - validos.at(-1)!.m };
}

export default function Agro() {
  const { estado, dados, erro } = usePago<Dados>("agronomo/agro.json", "agronomo");
  const [produto, setProduto] = useState("SOJA");
  const [real, setReal] = useState(true);
  const [fert, setFert] = useState("KCL");
  const [grao, setGrao] = useState("SOJA");
  const ps = dados?.produtos ?? [];
  const grupos = [...new Set(ps.map((p) => p.grupo))];
  const p = ps.find((x) => x.produto === produto) ?? ps[0];
  const nome = (cod: string) => ps.find((x) => x.produto === cod)?.nome ?? cod;
  const vende = p && (p.tipo === "estocavel" || p.tipo === "fluxo");
  const c = p && contas(p);
  const troca = dados?.trocas[`${fert}|${grao}`];
  const gr = ps.find((x) => x.produto === grao);
  const unG = gr ? un(gr) : "";
  const tUlt = troca ? ultimo(troca.valores) : -1;

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade agro">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Commodities</h1>
        <p className="precos-tese">Grãos, café, açúcar e etanol, pecuária, petróleo e adubos: em que meses o preço costuma ser melhor, quantas sacas pagam o adubo e o clima nas regiões produtoras.</p>
        {estado !== "ok" || !dados || !p || !c ? <Bloqueio estado={estado} erro={erro} plano="agronomo" /> : (<>
          <p className="grafico-nota">Valores "de hoje" = corrigidos pela inflação (IPCA) até {mesCurto(dados.ipca_ate)}. Preços mundiais e de adubos vêm em dólar e são convertidos pelo dólar do mês.</p>

          <h2 className="secao">Panorama: todas as commodities</h2>
          <div className="tabela-rolavel">
            <table className="panorama">
              <thead><tr><th scope="col">Produto</th><th scope="col">Preço (média do mês)</th><th scope="col">Em 12 meses</th><th scope="col">Contra 5 anos</th>
                <th scope="col">Mais caros</th><th scope="col">Mais baratos</th><th scope="col">Força da época</th></tr></thead>
              {grupos.map((g) => (
                <tbody key={g}>
                  <tr><th colSpan={7} scope="colgroup" className="grupo">{g}</th></tr>
                  {ps.filter((x) => x.grupo === g).map((x) => { const k = contas(x); return (
                    <tr key={x.produto}>
                      <th scope="row"><button type="button" className="link-botao" onClick={() => { setProduto(x.produto); document.getElementById("produto")?.scrollIntoView({ block: "start" }); }}>{x.nome}</button></th>
                      <td>{reais(k.preco)}/{un(x)}<small>{mesCurto(k.mes)}</small></td><td>{pct(k.v12)}</td><td>{pct(k.vs5)}</td>
                      <td>{k.caros.map((m) => MESES[m - 1]).join(", ")}</td><td>{k.baratos.map((m) => MESES[m - 1]).join(", ")}</td>
                      <td><span className="forca"><span style={{ width: `${Math.min(100, (k.forca / 0.4) * 100)}%` }} /></span>{Math.round(k.forca * 100)}%</td>
                    </tr>); })}
                </tbody>
              ))}
            </table>
          </div>
          <p className="grafico-nota">Força da época: quanto o mês mais caro costuma ficar acima do mais barato, sem a tendência de longo prazo. Nas hortaliças chega a 50% a 100%; nas commodities costuma ser 5% a 20%. "Contra 5 anos" já tira a inflação. Toque num produto para ver os detalhes.</p>

          <h2 className="secao" id="produto">{p.nome}: o preço ao longo do tempo</h2>
          <div className="precos-escolha">
            <label>Grupo
              <select value={p.grupo} onChange={(e) => setProduto(ps.find((x) => x.grupo === e.target.value)!.produto)}>
                {grupos.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            <label>Produto
              <select value={p.produto} onChange={(e) => setProduto(e.target.value)}>
                {ps.filter((x) => x.grupo === p.grupo).map((x) => <option key={x.produto} value={x.produto}>{x.nome}</option>)}
              </select>
            </label>
          </div>
          <dl className="numeros">
            {p.diario ? <div><dt>Último preço</dt><dd>{reais(p.diario.valor)}</dd><span>por {un(p)}, {p.diario.data.split("-").reverse().join("/")}</span></div>
              : <div><dt>Média de {mesCurto(c.mes)}</dt><dd>{reais(c.preco)}</dd><span>por {un(p)}</span></div>}
            <div><dt>Em 12 meses</dt><dd>{pct(c.v12)}</dd><span>contra o mesmo mês do ano passado</span></div>
            <div><dt>Contra a média de 5 anos</dt><dd>{pct(c.vs5)}</dd><span>já sem a inflação</span></div>
            <div><dt>Posição no histórico</dt><dd>{Math.round(c.posicao * 100)}%</dd><span>dos meses desde {c.desde} foram mais baratos (sem inflação)</span></div>
          </dl>
          <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
            {vende && <ControleMargem unidade={un(p)} texto="Desconto do preço de referência até a fazenda (frete, base)" origem="Referência"
              nota="Estimativa: o preço de referência (porto ou praça) menos a porcentagem escolhida. O valor é o mesmo da barra das outras páginas." />}
            <figure className="grafico">
              <figcaption>
                <h3 className="grafico-titulo">{p.nome}, R$ por {un(p)}{real ? " (R$ de hoje)" : ""}</h3>
                <ul className="grafico-legenda"><li><i className="traco traco-1" />Preço de referência</li>{vende && <li><i className="traco traco-3" />Na fazenda (estimativa)</li>}</ul>
              </figcaption>
              <SerieMensal inicio={p.inicio} valores={real ? p.real : p.nominal} nome={p.nome} estimativa={!!vende} />
            </figure>
          </Suspense>
          <label className="consentimento"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /><span>Mostrar em R$ de hoje (sem a inflação)</span></label>

          <h2 className="secao">Em que meses o preço costuma ser melhor</h2>
          <figure className="grafico">
            <figcaption>
              <h3 className="grafico-titulo">Preço de cada mês contra a média do ano</h3>
              <ul className="grafico-legenda"><li><i className="caixa-cor serie-2" />Acima da média</li><li><i className="caixa-cor serie-1" />Abaixo da média</li></ul>
            </figcaption>
            <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
              <BarrasPct pontos={c.ep.filter((e) => !isNaN(e.m)).map((e) => ({ x: MESES[e.mes - 1], v: (e.m - 1) * 100 }))} rotulo={`${p.nome}: preço de cada mês contra a média do ano`}
                dica={(x, v) => { const e = c.ep[MESES.indexOf(x)]; return `${x}: ${v > 0 ? "+" : ""}${dec(v)}% contra a média do ano, acima dela em ${Math.round(e.acima * 100)}% dos anos`; }} />
            </Suspense>
          </figure>
          <p>Em média, <b>{MESES_LONGO[c.caro.mes - 1]}</b> é o mês mais caro ({sinal(c.caro.m - 1)}, acima da média em {Math.round(c.caro.acima * 100)}% dos anos) e <b>{MESES_LONGO[c.barato.mes - 1]}</b> o mais barato ({sinal(c.barato.m - 1)}). Força da época: <b>{Math.round(c.forca * 100)}%</b>{c.forca < 0.1 ? ", fraca: a tendência e os choques (dólar, safra mundial, clima) pesam mais que o mês" : ""}.</p>

          <h2 className="secao">Relação de troca: quantas sacas pagam o adubo</h2>
          <div className="precos-escolha">
            <label>Adubo
              <select value={fert} onChange={(e) => setFert(e.target.value)}>{dados.ferts.map((f) => <option key={f} value={f}>{nome(f)}</option>)}</select>
            </label>
            <label>Pago com
              <select value={grao} onChange={(e) => setGrao(e.target.value)}>{dados.graos.map((g) => <option key={g} value={g}>{nome(g)}</option>)}</select>
            </label>
          </div>
          {!troca || tUlt < 0 ? <p className="grafico-vazio">Poucos meses com os dois preços para comparar.</p> : (<>
            <dl className="numeros">
              <div><dt>Hoje ({mesCurto(mesDe(troca.inicio, tUlt))})</dt><dd>{dec(troca.valores[tUlt]!)}</dd><span>{unG} para 1 tonelada de {nome(fert).split(" (")[0].toLowerCase()}</span></div>
              <div><dt>Média de 10 anos</dt><dd>{dec(troca.media)}</dd><span>hoje está {pct(troca.valores[tUlt]! / troca.media - 1)} da média ({troca.valores[tUlt]! < troca.media ? "melhor" : "pior"} para o produtor)</span></div>
              <div><dt>Melhor mês para trocar</dt><dd>{MESES_LONGO[troca.melhor - 1]}</dd><span>{pct(troca.melhor_pct)} contra a média do ano; pior: {MESES_LONGO[troca.pior - 1]}</span></div>
            </dl>
            <figure className="grafico">
              <figcaption><h3 className="grafico-titulo">{unG[0]?.toUpperCase() + unG.slice(1)} por tonelada de adubo</h3>
                <p className="grafico-nota">Quanto menor, melhor para o produtor.</p></figcaption>
              <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><Relacao inicio={troca.inicio} valores={troca.valores} media={troca.media} unidade={unG} /></Suspense>
            </figure>
            <p className="grafico-nota">Adubo: preço internacional convertido em reais, sem frete e impostos até a fazenda. Serve para comparar épocas, não como preço de compra.</p>
          </>)}

          <h2 className="secao">Clima nas regiões produtoras (próximos 16 dias)</h2>
          {!p.polos ? <p className="grafico-vazio">Este produto não tem região produtora ligada (preço mundial ou insumo).</p>
            : !p.regioes ? <p className="grafico-vazio">A previsão destas regiões aparece depois da próxima coleta de clima.</p> : (<>
              <ul className="regioes">
                {p.regioes.map((r) => (
                  <li key={r.nome} className={r.alertas.length ? "com-alerta" : ""}>
                    <h3>{r.nome}</h3>
                    <p>Mínima {r.tmin[0]} a {r.tmin[1]} °C, máxima {r.tmax[0]} a {r.tmax[1]} °C, chuva em 16 dias {r.chuva[0]} a {r.chuva[1]} mm.</p>
                    <p className="regiao-alerta">{r.alertas.length ? r.alertas.join(". ") + "." : "Nada fora do comum."}</p>
                  </li>
                ))}
              </ul>
              <p className="grafico-nota">Previsão de {dados.previsao_em?.split("-").reverse().join("/")}. Faixa = do modelo mais otimista ao mais pessimista (europeu, americano e alemão).</p>
            </>)}

          <details className="grafico-tabela">
            <summary>Fontes e limites</summary>
            <ul className="fontes">
              <li>Cepea/Esalq-USP (pela biblioteca aberta agrobr): indicadores diários de soja, milho, trigo, arroz, café, açúcar, etanol, boi, bezerro, frango, suíno e leite. Licença CC BY-NC 4.0: uso com citação e sem fins comerciais.</li>
              <li>Banco Mundial, Pink Sheet (CC BY 4.0): petróleo, gás natural, ureia, cloreto de potássio, DAP, TSP, rocha fosfática, óleos e preços mundiais, em dólar.</li>
              <li>ANP (pela agrobr): diesel S10, média do Brasil. Banco Central: dólar e IPCA.</li>
              <li>Clima: Open-Meteo (modelos ECMWF, GFS e ICON) nas regiões produtoras.</li>
              <li>Limites: o preço de referência (porto, praça) não é o preço na sua fazenda; adubo internacional não inclui frete e impostos; o histórico não garante o futuro.</li>
            </ul>
          </details>
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
