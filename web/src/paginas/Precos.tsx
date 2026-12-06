import { lazy, Suspense, useEffect, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Rodape } from "../componentes/Rodape";
import { brl, mesCurto, carregarIndice, carregarProduto, type ItemIndice, type PrecosProduto } from "../dados";
import "./precos.css";
import "../componentes/grafico.css"; // figure frame before the chart code arrives

// Chart code is heavy: the page shows selectors and numbers first.
const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));
const GraficoPreco = lazy(() => import("../componentes/GraficoPreco").then((m) => ({ default: m.GraficoPreco })));
const GraficoDiario = lazy(() => import("../componentes/GraficoDiario").then((m) => ({ default: m.GraficoDiario })));
const BarrasMercados = lazy(() => import("../componentes/BarrasMercados").then((m) => ({ default: m.BarrasMercados })));

const guardado = (k: string, padrao: string) => { try { return localStorage.getItem(`ps.${k}`) ?? padrao; } catch { return padrao; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(`ps.${k}`, v); } catch { /* ignore */ } };
const DIA = 864e5;
// Same rule as coleta/exportar_web.py slug(): "BATATA DOCE" -> "batata-doce"
const paraSlug = (t: string) => t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function Precos() {
  const [indice, setIndice] = useState<ItemIndice[] | null>(null);
  const [prod, setProd] = useState<PrecosProduto | null>(null);
  const [erro, setErro] = useState(false);
  const [slug, setSlug] = useState(() => paraSlug(guardado("produto", "TOMATE")));
  const [mercadoId, setMercadoId] = useState(() => guardado("precos.mercado", "ceasaminas-belo-horizonte"));

  useEffect(() => { carregarIndice().then(setIndice).catch(() => setErro(true)); }, []);
  const slugOk = indice && (indice.some((i) => i.slug === slug) ? slug : indice[0]?.slug);
  useEffect(() => {
    if (!slugOk) return;
    setProd(null);
    carregarProduto(slugOk).then((p) => { setProd(p); guardar("produto", p.produto); }).catch(() => setErro(true));
  }, [slugOk]);
  useEffect(() => guardar("precos.mercado", mercadoId), [mercadoId]);

  const mercado = prod && (prod.mercados.find((m) => m.id === mercadoId) ?? prod.mercados.find((m) => m.id.includes("belo-horizonte")) ?? prod.mercados[0]);

  // Numbers from the daily series of the chosen market
  const d = mercado?.diario;
  const ini = d ? Date.parse(`${d.inicio}T00:00:00Z`) : 0;
  const pts = d ? d.dias.flatMap((x, i) => d.precos[i] == null ? [] : [{ t: ini + x * DIA, p: d.precos[i]! }]) : [];
  const ult = pts.at(-1);
  const ref = ult && [...pts].reverse().find((x) => x.t <= ult.t - 30 * DIA);
  const ano = ult ? pts.filter((x) => x.t > ult.t - 365 * DIA).map((x) => x.p) : [];
  const variacao = ult && ref ? (ult.p / ref.p - 1) * 100 : null;
  const dataTxt = (t: number) => new Date(t).toLocaleDateString("pt-BR", { timeZone: "UTC" });
  const mensal = mercado && { unidade: prod!.unidade, meses: mercado.mensal.meses, precos: mercado.mensal.precos };
  const ultMes = mensal && mensal.meses.length ? mensal.precos.at(-1) : null;

  return (<>
    <Barra />
    <main className="pagina precos">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Preços das Ceasas</h1>
        <p className="precos-tese">Quanto está pagando cada Ceasa, dia a dia e mês a mês. Preço de atacado; o produtor costuma receber menos.</p>
        {erro && <p className="erro" role="alert">Não foi possível carregar os preços. Confira a internet e recarregue a página.</p>}
        <div className="precos-escolha">
          <label>Produto
            <select value={slugOk ?? ""} onChange={(e) => setSlug(e.target.value)} disabled={!indice}>
              {indice?.map((i) => <option key={i.slug} value={i.slug}>{i.nome}</option>)}
            </select>
          </label>
          <label>Ceasa
            <select value={mercado?.id ?? ""} onChange={(e) => setMercadoId(e.target.value)} disabled={!prod}>
              {prod?.mercados.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
        </div>

        {!prod || !mercado ? <div className="precos-espera" aria-busy="true" aria-label="Carregando preços" /> : (<>
          <dl className="numeros">
            <div><dt>Último preço</dt><dd>{ult ? brl(ult.p) : "Sem dado"}</dd><span>por {prod.unidade}{ult ? `, ${dataTxt(ult.t)}` : ""}</span></div>
            <div><dt>Em 30 dias</dt><dd className={variacao == null ? "" : variacao > 0 ? "sobe" : variacao < 0 ? "desce" : ""}>
              {variacao == null ? "Sem dado" : `${variacao > 0 ? "Subiu" : variacao < 0 ? "Caiu" : "Igual"} ${Math.abs(variacao).toFixed(1).replace(".", ",")}%`}</dd>
              <span>{ref ? `antes: ${brl(ref.p)}` : "poucos dias com preço"}</span></div>
            <div><dt>Média em 12 meses</dt><dd>{ano.length ? brl(ano.reduce((a, b) => a + b, 0) / ano.length) : "Sem dado"}</dd><span>{ano.length} dias com preço</span></div>
            <div><dt>Menor e maior</dt><dd>{ano.length ? `${brl(Math.min(...ano))} a ${brl(Math.max(...ano))}` : "Sem dado"}</dd><span>nos últimos 12 meses</span></div>
          </dl>

          <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
            <ControleMargem preco={ultMes} quando={mensal?.meses.length ? mesCurto(mensal.meses.at(-1)!) : undefined} unidade={prod.unidade} />
            {mensal && mensal.meses.length > 0 && <GraficoPreco serie={mensal} titulo={`Mês a mês: ${mercado.nome}`} controle={false} />}
            <GraficoDiario mercado={mercado} unidade={prod.unidade} />
            <BarrasMercados mercados={prod.mercados} escolhido={mercado.id} unidade={prod.unidade} aoEscolher={setMercadoId} />
          </Suspense>
          <BoletinsSP produto={prod.produto} />
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}

// São Paulo bulletins (dados/precos/ceagesp/, exportar_ceagesp): products are split by type and grade, so they are shown apart.
const GraficoBoletim = lazy(() => import("../componentes/GraficoBoletim").then((m) => ({ default: m.GraficoBoletim })));
const UNIDADES: Record<string, string> = { KG: "kg", DZ: "dúzia", UN: "unidade" };
let cacheSP: Promise<{ produto: string; slug: string }[]> | null = null;
const jsonSP = <T,>(arq: string): Promise<T> => fetch(`${import.meta.env.BASE_URL}dados/precos/ceagesp/${arq}`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });

function BoletinsSP({ produto }: { produto: string }) {
  const [lista, setLista] = useState<{ produto: string; slug: string }[] | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [b, setB] = useState<import("../componentes/GraficoBoletim").Boletim | null>(null);
  const [classe, setClasse] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => { (cacheSP ??= jsonSP("indice.json")).then(setLista).catch(() => setErro(true)); }, []);
  // Suggest the first bulletin product that starts like the chosen product (TOMATE -> TOMATE CAQUI), as on the old page
  const sugerido = lista?.find((p) => p.produto.startsWith(produto.split(" ")[0]))?.slug ?? lista?.[0]?.slug;
  const slug = escolhido ?? sugerido;
  useEffect(() => {
    if (!slug) return;
    setB(null); setClasse(null);
    jsonSP<NonNullable<typeof b>>(`${slug}.json`).then(setB).catch(() => setErro(true));
  }, [slug]);
  useEffect(() => setEscolhido(null), [produto]);
  if (erro) return null; // the rest of the page still works without the bulletins
  const classes = b ? Object.keys(b.classes).sort() : [];
  const cl = classe && classes.includes(classe) ? classe : classes[0];
  const un = b && cl ? UNIDADES[b.classes[cl].un] ?? b.classes[cl].un.toLowerCase() : "kg";
  return (<>
    <h2 className="secao">São Paulo: boletins da Ceagesp</h2>
    <p className="grafico-nota">Preços dos boletins de São Paulo (segunda, quarta e sexta){b ? `, de ${b.datas[0].split("-").reverse().join("/")} a ${b.datas.at(-1)!.split("-").reverse().join("/")}` : ""}. Aqui os produtos são separados por tipo e classificação, por isso os valores não se comparam direto com os gráficos acima.</p>
    <div className="precos-escolha">
      <label>Produto (São Paulo)<select value={slug ?? ""} onChange={(e) => setEscolhido(e.target.value)} disabled={!lista}>
        {lista?.map((p) => <option key={p.slug} value={p.slug}>{p.produto}</option>)}</select></label>
      <label>Tipo ou classificação<select value={cl ?? ""} onChange={(e) => setClasse(e.target.value)} disabled={!b}>
        {classes.map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    {!b || !cl ? <div className="precos-espera" aria-busy="true" /> : (
      <figure className="grafico"><figcaption><h3 className="grafico-titulo">{b.produto}, {cl}</h3><p className="grafico-nota">R$ por {un}. A linha verde usa o mesmo controle do atravessador acima.</p></figcaption>
        <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><GraficoBoletim b={b} classe={cl} unidade={un} /></Suspense></figure>)}
  </>);
}
