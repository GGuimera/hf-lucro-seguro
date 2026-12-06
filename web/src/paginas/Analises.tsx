import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { useMargem } from "../componentes/grafico/base";
import { brl, mesCurto, MESES } from "../dados";
import { faixa12, indiceEpoca, precoEmpate, risco, tendencia, type Serie } from "../analises";
import "./precos.css";
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css"; // .secao
import "./analista.css";
import "../componentes/grafico.css";

const MapaCalor = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.MapaCalor })));
const Caixas = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.Caixas })));
const Linhas = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.Linhas })));
const BarrasTempo = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.BarrasTempo })));
const BarrasPct = lazy(() => import("../componentes/grafico/BarrasPct").then((m) => ({ default: m.BarrasPct })));
const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));

// Shapes of analista/analises/*.json (coleta/exportar_web.py, exportar_analises)
type Indice = { ceasa_padrao: string; produtos: { produto: string; slug: string; nome: string }[] };
type Produto = { produto: string; ceasas: Record<string, Serie>; perda: number; custo_ha: number | null; prod_t_ha: number | null };

const espera = <div className="precos-espera" aria-busy="true" />;
const pct0 = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`;
const Fig = ({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) => (
  <figure className="grafico"><figcaption><h3 className="grafico-titulo">{titulo}</h3>{nota && <p className="grafico-nota">{nota}</p>}</figcaption>
    <Suspense fallback={espera}>{children}</Suspense></figure>);
function Campo({ rotulo, valor, muda, max, passo = 1 }: { rotulo: string; valor: number; muda: (v: number) => void; max: number; passo?: number }) {
  return <label>{rotulo}<input type="number" inputMode="decimal" value={valor} min={0} max={max} step={passo}
    onChange={(e) => muda(Math.min(max, Math.max(0, Number(e.target.value) || 0)))} /></label>;
}
function Faixa({ rotulo, valor, muda, max }: { rotulo: string; valor: number; muda: (v: number) => void; max: number }) {
  return <label>{rotulo}: {valor}%<input type="range" min={0} max={max} value={valor} onChange={(e) => muda(Number(e.target.value))} aria-valuetext={`${valor} por cento`} /></label>;
}

export default function Analises() {
  const { estado, dados: I, erro } = usePago<Indice>("analista/analises/indice.json", "analista");
  const [produto, setProduto] = useState("ALHO");
  const [outro, setOutro] = useState("CEBOLA");
  const [ceasaEscolhida, setCeasa] = useState<string | null>(null);
  const slugDe = (p: string) => I?.produtos.find((x) => x.produto === p)?.slug;
  const A = usePago<Produto>(I && slugDe(produto) ? `analista/analises/${slugDe(produto)}.json` : null, "analista");
  const B = usePago<Produto>(I && slugDe(outro) ? `analista/analises/${slugDe(outro)}.json` : null, "analista");
  const P = A.dados?.produto === produto ? A.dados : null;
  const ceasas = Object.keys(P?.ceasas ?? {}).sort();
  const ceasa = ceasaEscolhida && ceasas.includes(ceasaEscolhida) ? ceasaEscolhida : ceasas.includes(I?.ceasa_padrao ?? "") ? I!.ceasa_padrao : ceasas[0];
  const s = P && ceasa ? P.ceasas[ceasa] : null;

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade analista">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Análises avançadas</h1>
        <p className="precos-tese">Gráficos e contas sobre o preço mensal de uma Ceasa: a época, o risco e o retorno de cada produto.</p>
        {estado !== "ok" || !I ? <Bloqueio estado={estado} erro={erro} plano="analista" /> : (<>
          <div className="precos-escolha tres">
            <label>Produto<select value={produto} onChange={(e) => setProduto(e.target.value)}>{I.produtos.map((p) => <option key={p.produto} value={p.produto}>{p.nome}</option>)}</select></label>
            <label>Ceasa<select value={ceasa ?? ""} onChange={(e) => setCeasa(e.target.value)} disabled={!P}>{ceasas.map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          {A.estado !== "ok" ? <Bloqueio estado={A.estado} erro={A.erro} plano="analista" />
            : !s ? espera
            : s.precos.length < 24 ? <p className="aviso-causa">Este produto e esta Ceasa têm menos de 2 anos de preço mensal. Escolha outra combinação.</p>
            : <Conteudo key={`${produto}|${ceasa}`} P={P!} s={s} ceasa={ceasa!} produtos={I.produtos} outro={outro} setOutro={setOutro}
                B={B.dados?.produto === outro ? B.dados.ceasas[ceasa!] ?? null : undefined} />}
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}

function Conteudo({ P, s, ceasa, produtos, outro, setOutro, B }: { P: Produto; s: Serie; ceasa: string; produtos: Indice["produtos"];
  outro: string; setOutro: (p: string) => void; B: Serie | null | undefined }) {
  const [margem] = useMargem();
  const nome = (p: string) => produtos.find((x) => x.produto === p)?.nome ?? p;
  const ultimo = s.precos[s.precos.length - 1];
  const [custo, setCusto] = useState(P.custo_ha ?? 100000);
  const [prodT, setProdT] = useState(P.prod_t_ha ?? 10);
  const [perda, setPerda] = useState(Math.round(P.perda * 100));
  const [alvoPct, setAlvoPct] = useState(20);
  const [limite, setLimite] = useState(Math.round(ultimo * 0.8 * 100) / 100);

  const C = useMemo(() => {
    const mes = s.meses.map((m) => Number(m.slice(5)));
    const soma = Array(13).fill(0), n = Array(13).fill(0);
    mes.forEach((m, i) => { soma[m] += s.precos[i]; n[m]++; });
    const celulas = s.meses.map((m, i) => ({ ano: Number(m.slice(0, 4)), mes: mes[i], v: (s.precos[i] / (soma[mes[i]] / n[mes[i]]) - 1) * 100 }));
    const variacao = s.precos.slice(1).map((p, i) => ({ mes: s.meses[i + 1], v: (p / s.precos[i] - 1) * 100 })).slice(-36);
    const ep = indiceEpoca(s), tr = tendencia(s);
    const ruidos = s.precos.map((p, i) => { const e = ep[mes[i] - 1]; return tr[i] != null && e != null ? Math.abs(p / (tr[i]! * e) - 1) * 100 : null; }).filter((x): x is number => x != null);
    return { mes, celulas, variacao, faixa: faixa12(s), ep, tr, ruido: ruidos.reduce((a, b) => a + b, 0) / ruidos.length };
  }, [s]);
  const recebe = useMemo(() => s.precos.map((p) => p * (1 - margem / 100)), [s, margem]);
  const comp = useMemo(() => {
    if (!B) return null;
    const pos = new Map(B.meses.map((m, i) => [m, B.precos[i]])), meses = s.meses.filter((m) => pos.has(m));
    if (meses.length < 2) return null;
    const a = meses.map((m) => s.precos[s.meses.indexOf(m)]), b = meses.map((m) => pos.get(m)!);
    return { meses, a: a.map((v) => (v / a[0]) * 100), b: b.map((v) => (v / b[0]) * 100) };
  }, [s, B]);
  const minimo = precoEmpate(margem / 100, prodT, perda / 100, custo), alvo = minimo * (1 + alvoPct / 100);
  const R = risco(s, limite);

  return (<>
    <Suspense fallback={null}><ControleMargem unidade="kg" preco={ultimo} quando={mesCurto(s.meses[s.meses.length - 1])} /></Suspense>

    <h2 className="secao">Época e variação</h2>
    <Fig titulo="Mapa de calor: mês × ano" nota="Azul: o preço ficou acima da média daquele mês. Laranja: abaixo. Mostra a época do ano e como ela mudou de um ano para outro.">
      <MapaCalor celulas={C.celulas} /></Fig>
    <Fig titulo="Faixa de preço por mês" nota="Cada caixa mostra os preços daquele mês em todos os anos: a faixa do meio (25% a 75%), a linha é a mediana e os traços vão do menor ao maior preço. Caixas altas = mês de risco.">
      <Caixas pts={C.mes.map((m, i) => ({ mes: m, preco: s.precos[i] }))} /></Fig>
    <Fig titulo="Variação mensal" nota="Quanto o preço mudou sobre o mês anterior, nos últimos 36 meses.">
      <BarrasTempo pts={C.variacao} unidade="%" rotulo="Variação do preço sobre o mês anterior" /></Fig>
    <Fig titulo="Média de 12 meses com faixa" nota="Média dos últimos 12 meses e a faixa entre o preço baixo (10%) e o alto (90%) do ano. A linha verde é o preço da Ceasa menos a porcentagem do controle acima.">
      <Linhas meses={s.meses} faixa={{ baixo: C.faixa.p10, alto: C.faixa.p90 }} rotulo="Preço mensal, média de 12 meses e faixa de 10% a 90%"
        linhas={[{ nome: "Preço mensal", cor: "--tinta-2", v: s.precos }, { nome: "Média de 12 meses", cor: "--serie-1", v: C.faixa.m12, grossa: true },
          { nome: "Você recebe (estimativa)", cor: "--serie-3", v: recebe }]} /></Fig>

    <h2 className="secao">Ferramentas</h2>
    <div className="precos-escolha tres">
      <label>Comparar com<select value={outro} onChange={(e) => setOutro(e.target.value)}>{produtos.filter((p) => p.produto !== P.produto).map((p) => <option key={p.produto} value={p.produto}>{p.nome}</option>)}</select></label>
    </div>
    {B === undefined ? espera : !comp ? <p className="aviso-causa">Os dois produtos não têm meses em comum nesta Ceasa.</p> : (
      <Fig titulo="Dois produtos na mesma base" nota="Base 100 no primeiro mês em comum.">
        <Linhas meses={comp.meses} reais={false} rotulo={`${nome(P.produto)} e ${nome(outro)} em base 100`}
          linhas={[{ nome: nome(P.produto), cor: "--serie-2", v: comp.a, grossa: true }, { nome: nome(outro), cor: "--serie-1", v: comp.b, grossa: true }]} />
        <p className="grafico-nota">No período, {nome(P.produto)} variou {pct0(comp.a[comp.a.length - 1] - 100).replace("%", " pontos")} e {nome(outro)} {pct0(comp.b[comp.b.length - 1] - 100).replace("%", " pontos")}.</p>
      </Fig>)}

    <h3 className="grafico-titulo">Ponto de equilíbrio e margem</h3>
    <div className="precos-escolha tres">
      <Campo rotulo="Custo total (R$/ha)" valor={custo} muda={setCusto} max={10_000_000} passo={1000} />
      <Campo rotulo="Produtividade (t/ha)" valor={prodT} muda={setProdT} max={1000} passo={0.5} />
      <Faixa rotulo="Perda" valor={perda} muda={setPerda} max={60} />
      <Faixa rotulo="Margem desejada" valor={alvoPct} muda={setAlvoPct} max={100} />
    </div>
    <p className="grafico-nota">O desconto até a fazenda é o do controle no topo da página ({margem}%).</p>
    <dl className="numeros">
      <div><dt>Preço mínimo na Ceasa</dt><dd>{Number.isFinite(minimo) ? `${brl(minimo)}/kg` : "—"}</dd><span>cobre o custo, sem lucro</span></div>
      <div><dt>Preço com a margem desejada</dt><dd>{Number.isFinite(alvo) ? `${brl(alvo)}/kg` : "—"}</dd><span>margem de {alvoPct}%</span></div>
      <div><dt>Último preço da série</dt><dd className={ultimo >= alvo ? "bom" : "ruim"}>{brl(ultimo)}/kg</dd><span>{ultimo >= alvo ? "acima do alvo" : "abaixo do alvo"}</span></div>
    </dl>

    <h3 className="grafico-titulo">Risco e volatilidade</h3>
    <div className="precos-escolha tres"><Campo rotulo="Chance de o preço ficar abaixo de (R$/kg)" valor={limite} muda={setLimite} max={1000} passo={0.5} /></div>
    <dl className="numeros">
      <div><dt>Volatilidade anual</dt><dd>{Math.round(R.vol * 100)}%</dd><span>quanto o preço oscila por ano</span></div>
      <div><dt>Pior queda do pico</dt><dd>{Math.round(R.pior)}%</dd><span>maior queda até o próximo pico</span></div>
      <div><dt>Meses abaixo do limite</dt><dd>{Math.round(R.chance)}%</dd><span>de {s.precos.length} meses de histórico</span></div>
    </dl>

    <h2 className="secao">Tendência, época e ruído</h2>
    <p>Separa o preço em três partes: a tendência (longo prazo), o efeito da época (o que se repete todo ano) e o ruído (o que sobra, sem padrão).</p>
    <Fig titulo="Preço e tendência">
      <Linhas meses={s.meses} rotulo="Preço mensal e tendência de longo prazo"
        linhas={[{ nome: "Preço", cor: "--tinta-2", v: s.precos }, { nome: "Tendência", cor: "--serie-1", v: C.tr, grossa: true }, { nome: "Você recebe (estimativa)", cor: "--serie-3", v: recebe }]} /></Fig>
    <Fig titulo="Efeito da época">
      <BarrasPct pontos={C.ep.map((e, k) => ({ x: MESES[k], v: e == null ? 0 : e * 100 - 100 }))} rotulo="Efeito da época em cada mês" dica={(x, v) => `${x}: ${pct0(v)}`} /></Fig>
    <p className="grafico-nota">Ruído: o preço fica em média {Math.round(C.ruido)}% longe do que a tendência e a época explicam.</p>
  </>);
}
