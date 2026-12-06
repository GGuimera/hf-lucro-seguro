import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { useMargem } from "../componentes/grafico/base";
import { brl, MESES, MESES_LONGO, REGIOES } from "../dados";
import { chanceAcaso, esperado, estrategias, lucroHa, precoEmpate, precoNormal, resumoSerie, resumoTeste, type Cultura } from "../analise";
import "./precos.css";
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css"; // .secao
import "./agro.css"; // .tabela-rolavel, .panorama
import "./analista.css";
import "../componentes/grafico.css";

const BarrasPlantio = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.BarrasPlantio })));
const EpocaFaixa = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.EpocaFaixa })));
const MapaCalor = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.MapaCalor })));
const BarrasAB = lazy(() => import("../componentes/GraficosAnalista").then((m) => ({ default: m.BarrasAB })));
const BarrasPct = lazy(() => import("../componentes/grafico/BarrasPct").then((m) => ({ default: m.BarrasPct })));
const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));

// Shape of analista/analise/indice.json (coleta/exportar_web.py, exportar_analise)
type Indice = { queda: number; inflacao: number; metodos: string[]; produtos: { produto: string; slug: string; nome: string }[] };
const UNIDADES: Record<string, string> = { KG: "kg", DZ: "dúzia", UN: "unidade" };
const espera = <div className="precos-espera" aria-busy="true" />;
const pct = (v: number) => (Number.isFinite(v) ? `${Math.round(v) > 0 ? "+" : ""}${Math.round(v)}%` : "—");
const r0 = (v: number) => (Number.isFinite(v) ? brl(Math.round(v)).replace(/,00$/, "") : "—");
const mil = (v: number) => `${v < 0 ? "−" : ""}${(Math.abs(v) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
const dia = (d: string) => d.split("-").reverse().join("/");
const n1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const guardada = (k: string, padrao: string) => { try { return localStorage.getItem(k) ?? padrao; } catch { return padrao; } };

const Fig = ({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) => (
  <figure className="grafico"><figcaption><h3 className="grafico-titulo">{titulo}</h3>{nota && <p className="grafico-nota">{nota}</p>}</figcaption>
    <Suspense fallback={espera}>{children}</Suspense></figure>);
function Campo({ rotulo, valor, muda, max, passo = 1, min = 0 }: { rotulo: string; valor: number; muda: (v: number) => void; max: number; passo?: number; min?: number }) {
  return <label>{rotulo}<input type="number" inputMode="decimal" value={valor} min={min} max={max} step={passo}
    onChange={(e) => muda(Math.min(max, Math.max(min, Number(e.target.value) || 0)))} /></label>;
}
function Faixa({ rotulo, valor, muda, max, passo = 1 }: { rotulo: string; valor: number; muda: (v: number) => void; max: number; passo?: number }) {
  return <label>{rotulo}: {n1(valor).replace(",0", "")}%<input type="range" min={0} max={max} step={passo} value={valor} onChange={(e) => muda(Number(e.target.value))} aria-valuetext={`${valor} por cento`} /></label>;
}

export default function Analise() {
  const { estado, dados: I, erro } = usePago<Indice>("analista/analise/indice.json", "analista");
  const [produto, setProduto] = useState("CENOURA");
  const slugP = I?.produtos.find((p) => p.produto === produto)?.slug;
  const A = usePago<Cultura>(slugP ? `analista/analise/${slugP}.json` : null, "analista");
  const C = A.dados?.produto === produto ? A.dados : null;

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade analista">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Análise por cultura</h1>
        <p className="precos-tese">Em que mês plantar para vender na melhor época, quanto o preço costuma variar, qual o risco e quanto pode sobrar por hectare depois da diferença Ceasa → produtor, das perdas e da queda de produtividade fora da época.</p>
        {estado !== "ok" || !I ? <Bloqueio estado={estado} erro={erro} plano="analista" /> : (<>
          <div className="precos-escolha tres">
            <label>Cultura<select value={produto} onChange={(e) => setProduto(e.target.value)}>{I.produtos.map((p) => <option key={p.produto} value={p.produto}>{p.nome}</option>)}</select></label>
          </div>
          {A.estado !== "ok" ? <Bloqueio estado={A.estado} erro={A.erro} plano="analista" /> : !C ? espera : <Conteudo key={produto} C={C} I={I} />}
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}

function Conteudo({ C, I }: { C: Cultura; I: Indice }) {
  const regioes = Object.keys(C.calendarios);
  const [regiao, setRegiao] = useState(() => { const r = guardada("ps.regiao", regioes[0]); return regioes.includes(r) ? r : regioes[0]; });
  const ceasas = Object.keys(C.normal).sort();
  const [ceasaEsc, setCeasa] = useState<string | null>(null);
  const ceasa = ceasaEsc && ceasas.includes(ceasaEsc) ? ceasaEsc : ceasas.includes(C.ceasa_regiao[regiao]) ? C.ceasa_regiao[regiao] : ceasas[0];
  const [metodo, setMetodo] = useState(0);
  const [margem] = useMargem();
  const desconto = margem / 100;
  const [custo, setCusto] = useState(C.custo_ha);
  const [prodT, setProdT] = useState(C.prod_t_ha);
  const [perdaTip, setPerdaTip] = useState(Math.round(C.perda_tip * 100));
  const [perdaRuim, setPerdaRuim] = useState(Math.round(C.perda_ruim * 100));
  const [queda, setQueda] = useState(I.queda);
  const [inflacao, setInflacao] = useState(I.inflacao);
  const [mesEsc, setMesEsc] = useState<number | null>(null);
  const [nMeses, setNMeses] = useState(3);
  const [area, setArea] = useState(10);

  const unCod = C.normal[ceasa]?.un ?? "KG", un = UNIDADES[unCod] ?? unCod.toLowerCase();
  const temCusto = custo > 0 && prodT > 0 && unCod === "KG";
  const cal = C.calendarios[regiao];
  const pt = perdaTip / 100, pr = perdaRuim / 100, q = queda / 100;
  const nomeCeasa = ceasa.toLowerCase().replace(/(^|[\s/-])\S/g, (s) => s.toUpperCase());
  const onde = ceasa.startsWith("BRASIL") ? "na média do Brasil (todas as Ceasas)" : `na ${nomeCeasa}`;

  const tab = useMemo(() => C.meses.filter((m) => Object.keys(m.R).length).map((m) => {
    const R = Object.values(m.R), E = esperado(R), N = precoNormal(C.normal[ceasa], metodo, m.meio, inflacao / 100, I.metodos);
    const boa = cal[m.mes - 1] === "1", prodEf = prodT * (boa ? 1 : 1 - q);
    const anos = new Map(Object.entries(m.R).map(([a, r]) => [Number(a), lucroHa(N.v * r, desconto, prodEf, pt, custo)]));
    const la = [...anos.values()];
    return { ...m, Rv: R, E, N, boa, prodEf, atacado: N.v * E, produtor: N.v * E * (1 - desconto), kAcima: R.filter((r) => r > 1).length, n: R.length, anos,
      lucro: lucroHa(N.v * E, desconto, prodEf, pt, custo), lucroRuim: lucroHa(N.v * Math.min(...R), desconto, prodEf, pr, custo),
      lucroBom: Math.max(...la), kLucro: la.filter((v) => v > 0).length };
  }), [C, ceasa, metodo, inflacao, cal, prodT, q, desconto, pt, pr, custo, I.metodos]);

  if (!tab.length) return <p className="aviso-causa">O histórico não cobre os meses de venda desta cultura.</p>;
  const chave = (t: (typeof tab)[number]) => (temCusto ? t.lucro : t.E);
  const ordem = [...(tab.some((t) => t.boa) ? tab.filter((t) => t.boa) : tab)].sort((a, b) => chave(b) - chave(a));
  const melhor = ordem[0], top3 = new Set(ordem.slice(0, 3).map((t) => t.mes));
  const r = tab.find((t) => t.mes === (mesEsc ?? melhor.mes)) ?? melhor;
  const M = C.modelo, conf = M.confianca;
  const anosPerfil = Object.keys(M.perfil).map(Number);
  const colunaPerfil = (k: number) => anosPerfil.map((a) => M.perfil[a][k]).filter((v): v is number => v != null);
  const fmtV = temCusto ? r0 : pct;

  const V = new Map(tab.map((t) => [t.mes, temCusto ? t.anos : new Map(Object.entries(t.R).map(([a, x]) => [Number(a), (x - 1) * 100]))]));
  const S = estrategias(V, (m) => cal[m - 1] === "1", nMeses);
  const T = S.B.size >= 3 ? resumoTeste(S.dif) : null;
  const anosAB = [...S.B.keys()];
  const u = temCusto ? r0 : (v: number) => `${Math.round(v) > 0 ? "+" : ""}${Math.round(v)} pontos`;
  const linhaResumo = (m: Map<number, number>) => { const x = resumoSerie(m); return [fmtV(x.media), fmtV(x.mediana), fmtV(x.min), fmtV(x.max), `${x.positivos} de ${x.n}`, temCusto ? r0(x.dp) : `${Math.round(x.dp)} pontos`]; };
  const colunasResumo = T ? [["A) Ano todo", linhaResumo(S.A)], ["B) Teste justo", linhaResumo(S.B)], ["B) Olhando todos os anos", linhaResumo(S.vista)], ["Diferença B − A", linhaResumo(S.dif)]] as const : [];
  const descs = [...new Set([0.1, desconto, 0.25])].sort((a, b) => a - b), perds = [...new Set([0, pt, pr])].sort((a, b) => a - b);
  const vend = r.prodEf * (1 - pt);

  return (<>
    <div className="precos-escolha tres">
      <label>Sua região (calendário de plantio)<select value={regiao} onChange={(e) => { setRegiao(e.target.value); try { localStorage.setItem("ps.regiao", e.target.value); } catch { /* private mode */ } }}>
        {regioes.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label>Ceasa de referência para o preço<select value={ceasa} onChange={(e) => setCeasa(e.target.value)}>{ceasas.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label>Como estimar o preço normal<select value={metodo} onChange={(e) => setMetodo(Number(e.target.value))}>{I.metodos.map((x, k) => <option key={x} value={k}>{x}</option>)}</select></label>
    </div>
    <Suspense fallback={null}><ControleMargem unidade={un} texto="O produtor recebe quanto a menos que a Ceasa (frete, comissão, embalagem)" nota="Normalmente 10% a 20%. Usado em todos os preços ao produtor e lucros desta página." /></Suspense>
    <details className="grafico-tabela ajustes" open>
      <summary>Custos, perdas, produtividade e inflação: ajuste para a sua realidade</summary>
      <div className="precos-escolha tres">
        <Campo rotulo="Custo de produção (R$ por hectare)" valor={custo} muda={setCusto} max={2_000_000} passo={5000} />
        <Campo rotulo="Produtividade na boa época (t/ha)" valor={prodT} muda={setProdT} max={300} passo={0.5} />
        <Faixa rotulo="Perda típica" valor={perdaTip} muda={setPerdaTip} max={70} />
        <Faixa rotulo="Perda num ano ruim" valor={perdaRuim} muda={setPerdaRuim} max={90} />
        <Faixa rotulo="Queda de produtividade fora da época" valor={queda} muda={setQueda} max={80} />
        <Faixa rotulo="Inflação esperada ao ano" valor={inflacao} muda={setInflacao} max={15} passo={0.5} />
      </div>
      <p className="grafico-nota">Deixe o custo em 0 se não souber: a página mostra só a análise de preço.</p>
    </details>
    {custo > 0 && unCod !== "KG" && <p className="aviso-causa">Esta cultura é vendida por {un}: o lucro por hectare precisa de preço por kg e foi desligado.</p>}

    <h2 className="secao">1. Resumo</h2>
    <p className="grafico-nota">Cenários de {melhor.n} anos ({M.anos[0]}–{M.anos[M.anos.length - 1]}), {C.ciclo_txt}, preço em R$ por {un}. Confiança na época: <b className={`selo selo-${conf.toLowerCase().replace("é", "e")}`}>{conf}</b></p>
    {conf === "Baixa" && <p className="aviso-causa"><b>Confiança baixa:</b> com {M.anos_completos} anos completos de histórico, o desenho da época (meses caros × baratos) ainda não se repete de forma confiável. Use os resultados com cautela.</p>}
    <dl className="numeros">
      <div><dt>Melhor mês para plantar</dt><dd>{MESES_LONGO[melhor.mes - 1].replace(/^./, (c) => c.toUpperCase())}</dd><span>{melhor.boa ? "boa época na sua região" : "fora da época na sua região"}, plantio em {dia(melhor.plantio)}</span></div>
      <div><dt>Venda prevista</dt><dd>{melhor.venda.map((m) => MESES[m - 1]).join(" e ")}</dd><span>colheita a partir de {dia(melhor.colheita)}</span></div>
      <div><dt>Preço esperado ao produtor</dt><dd>{brl(melhor.produtor)}</dd><span>por {un}; na Ceasa {brl(melhor.atacado)} ({pct((melhor.E - 1) * 100)} contra o preço normal)</span></div>
      {temCusto ? <div><dt>Lucro esperado por hectare</dt><dd className={melhor.lucro >= 0 ? "bom" : "ruim"}>{r0(melhor.lucro)}</dd><span>lucro em {melhor.kLucro} de {melhor.n} anos; ano ruim: {r0(melhor.lucroRuim)}</span></div>
        : <div><dt>Preço acima do normal</dt><dd>{melhor.kAcima} de {melhor.n} anos</dd><span>informe custo e produtividade para ver o lucro</span></div>}
    </dl>
    {Object.keys(melhor.N.faixa).length > 1 && <p className="grafico-nota">Preço normal pelos métodos disponíveis: {Object.entries(melhor.N.faixa).map(([k, v]) => `${k.split(" (")[0]}: ${brl(v)}/${un}`).join("; ")}. A diferença entre eles mostra quanto a escolha do preço base pesa no resultado.</p>}
    {temCusto && Math.max(...tab.map((t) => t.lucro)) < 0 && <p className="aviso-causa"><b>Com os valores atuais, todos os meses de plantio dão prejuízo</b> no cenário esperado. O "melhor mês" é só o de menor prejuízo. Para empatar, o preço na Ceasa precisaria chegar a {brl(precoEmpate(desconto, melhor.prodEf, pt, custo))}/{un}.</p>}

    <h2 className="secao">2. Em que mês plantar? Os 12 meses comparados</h2>
    <Fig titulo={temCusto ? "Lucro por hectare" : "Acima ou abaixo do preço normal"}
      nota={temCusto ? `Cada barra é um mês de plantio: o lucro esperado por hectare. O traço fino vai do ano ruim (pior ano do histórico + perda de ano ruim) ao melhor ano. Fora da época já conta ${queda}% a menos de produtividade.`
        : "Cada barra é um mês de plantio: quanto o preço na venda costuma ficar acima ou abaixo do preço normal. O traço fino vai do pior ao melhor ano."}>
      <BarrasPlantio fmt={temCusto ? mil : pct} margem={temCusto ? 64 : 50} pts={tab.map((t) => temCusto
        ? { mes: t.mes, v: t.lucro, ruim: t.lucroRuim, bom: t.lucroBom, boa: t.boa, top: top3.has(t.mes) }
        : { mes: t.mes, v: (t.E - 1) * 100, ruim: (Math.min(...t.Rv) - 1) * 100, bom: (Math.max(...t.Rv) - 1) * 100, boa: t.boa, top: top3.has(t.mes) })} />
    </Fig>
    <details className="grafico-tabela"><summary>Ver a tabela completa dos 12 meses de plantio</summary>
      <div className="tabela-rolavel"><table className="panorama">
        <thead><tr><th scope="col">Plantio</th><th scope="col">Época na região</th><th scope="col">Colheita a partir de</th><th scope="col">Venda em</th><th scope="col">Só a época</th><th scope="col">Esperado (época + anos)</th>
          <th scope="col">Anos acima do normal</th><th scope="col">Preço na Ceasa (R$/{un})</th><th scope="col">Preço ao produtor (R$/{un})</th>
          {temCusto && <><th scope="col">Produtividade (t/ha)</th><th scope="col">Lucro esperado/ha</th><th scope="col">Ano ruim/ha</th><th scope="col">Melhor ano/ha</th><th scope="col">Anos com lucro</th></>}</tr></thead>
        <tbody>{tab.map((t) => (<tr key={t.mes}><th scope="row">{MESES[t.mes - 1]} ({dia(t.plantio)})</th><td>{t.boa ? "Boa" : "Fora"}</td><td>{dia(t.colheita)}</td>
          <td>{t.venda.map((m) => MESES[m - 1]).join(" e ")}</td><td>{pct((t.epoca - 1) * 100)}</td><td>{pct((t.E - 1) * 100)}</td><td>{t.kAcima} de {t.n}</td>
          <td>{brl(t.atacado)}</td><td>{brl(t.produtor)}</td>
          {temCusto && <><td>{n1(t.prodEf)}</td><td>{r0(t.lucro)}</td><td>{r0(t.lucroRuim)}</td><td>{r0(t.lucroBom)}</td><td>{t.kLucro} de {t.n}</td></>}</tr>))}</tbody>
      </table></div>
      <p className="grafico-nota">"Só a época" = efeito dos meses de venda num ano normal. "Esperado" = média dos anos do histórico (sem o melhor e o pior quando há 5 anos ou mais), que inclui também se o ano foi caro ou barato.</p>
    </details>

    <h2 className="secao">3. Como o preço se comporta ao longo do ano</h2>
    <Fig titulo="A época" nota="Quanto cada mês costuma ficar acima ou abaixo da média dos 12 meses ao redor (0% = normal). Medir contra a média móvel tira a inflação e a tendência.">
      <EpocaFaixa indice={M.indice.map((v) => (v - 1) * 100)} baixo={MESES.map((_, k) => (Math.min(...colunaPerfil(k)) - 1) * 100)} alto={MESES.map((_, k) => (Math.max(...colunaPerfil(k)) - 1) * 100)} />
    </Fig>
    <Fig titulo="Em quantos anos cada mês ficou acima do normal" nota="50% = metade dos anos.">
      <BarrasPct pontos={MESES.map((m, k) => { const c = colunaPerfil(k); return { x: m, v: (c.filter((v) => v > 1).length / c.length) * 100 }; })}
        fmt={(v) => `${Math.round(v)}%`} rotulo="Porcentagem dos anos em que cada mês ficou acima do normal" dica={(x, v) => `${x}: acima do normal em ${Math.round(v)}% dos anos`} />
    </Fig>

    <h2 className="secao">4. Mapa de calor: cada ano, mês a mês</h2>
    <Fig titulo="Cada ano, mês a mês" nota="Cada quadrado é um mês de um ano contra a média dos 12 meses ao redor. Azul = acima; laranja = abaixo. Colunas com a mesma cor em quase todos os anos = época firme.">
      <MapaCalor celulas={anosPerfil.flatMap((a) => M.perfil[a].map((v, k) => (v == null ? null : { ano: a, mes: k + 1, v: (v - 1) * 100 })).filter((x): x is { ano: number; mes: number; v: number } => x != null))} />
    </Fig>
    <p className="grafico-nota">Repetição da época entre anos: correlação média {M.estabilidade == null ? "—" : M.estabilidade.toFixed(2).replace(".", ",")}; confiabilidade da média de {M.anos_completos} anos: {M.confiabilidade == null ? "—" : M.confiabilidade.toFixed(2).replace(".", ",")} (0 a 1), confiança {conf}.</p>

    <h2 className="secao">5. Cenários de risco para um mês de plantio</h2>
    <div className="precos-escolha tres">
      <label>Mês de plantio para analisar<select value={r.mes} onChange={(e) => setMesEsc(Number(e.target.value))}>
        {tab.map((t) => <option key={t.mes} value={t.mes}>{MESES_LONGO[t.mes - 1].replace(/^./, (c) => c.toUpperCase())} ({dia(t.plantio)})</option>)}</select></label>
    </div>
    {temCusto ? (<>
      <h3 className="grafico-titulo">Lucro por hectare no cenário esperado</h3>
      <div className="tabela-rolavel"><table className="panorama grade-lucro">
        <thead><tr><th scope="col">Produtor recebe a menos</th>{perds.map((p) => <th key={p} scope="col">Perda de {Math.round(p * 100)}%</th>)}</tr></thead>
        <tbody>{descs.map((d) => <tr key={d}><th scope="row">{Math.round(d * 100)}% a menos</th>{perds.map((p) => <td key={p}>{r0(lucroHa(r.atacado, d, r.prodEf, p, custo))}</td>)}</tr>)}</tbody>
      </table></div>
      <Fig titulo="E se o preço repetir cada ano do histórico?" nota="Lucro por hectare se a época e o nível daquele ano se repetirem (com a perda típica).">
        <BarrasPct pontos={[...r.anos].map(([a, v]) => ({ x: String(a), v }))} fmt={mil} margem={64} rotulo="Lucro por hectare em cada ano do histórico" dica={(x, v) => `Como em ${x}: ${r0(v)}/ha`} />
      </Fig>
      <dl className="numeros">
        <div><dt>Anos com lucro</dt><dd>{r.kLucro} de {r.n}</dd>{r.kLucro > r.n / 2 && <span>chance de isso ser só acaso: {Math.round(chanceAcaso(r.kLucro, r.n) * 100)}%</span>}</div>
        <div><dt>Preço mínimo na Ceasa para empatar</dt><dd>{brl(precoEmpate(desconto, r.prodEf, pt, custo))}/{un}</dd><span>com perda típica; esperado: {brl(r.atacado)}</span></div>
        <div><dt>Preço mínimo num ano de perda ruim</dt><dd>{brl(precoEmpate(desconto, r.prodEf, pr, custo))}/{un}</dd><span>com perda de {perdaRuim}%</span></div>
      </dl>
    </>) : <p className="aviso-causa">Informe o custo de produção e a produtividade no quadro de ajustes acima para ver os cenários de lucro e risco.</p>}

    <h2 className="secao">6. Passo a passo do cálculo (mês escolhido acima)</h2>
    <ol className="passos">
      <li><b>Plantio</b> em {dia(r.plantio)} + ciclo de {r.ciclo} dias = <b>colheita a partir de {dia(r.colheita)}</b>; colheita e venda por cerca de {r.janela} dias em <b>{r.venda.map((m) => MESES_LONGO[m - 1]).join(", ")}</b> (cada mês pesa pelos dias de venda que caem nele).</li>
      <li><b>Preço normal</b> {onde}: <b>{brl(r.N.v)}/{un}</b> ({r.N.txt}).</li>
      <li><b>Época</b> dos meses de venda: {pct((r.epoca - 1) * 100)} num ano normal. <b>Histórico</b> ({r.n} anos, época + nível do ano): de {pct((Math.min(...r.Rv) - 1) * 100)} a {pct((Math.max(...r.Rv) - 1) * 100)}; <b>esperado {pct((r.E - 1) * 100)}</b> (média sem o melhor e o pior ano).</li>
      <li><b>Preço esperado na Ceasa</b> = {brl(r.N.v)} × {r.E.toFixed(2).replace(".", ",")} = <b>{brl(r.atacado)}/{un}</b>.</li>
      <li><b>Preço ao produtor</b> = {brl(r.atacado)} × (1 − {margem}%) = <b>{brl(r.produtor)}/{un}</b>.</li>
      {temCusto && <>
        <li><b>Produção vendável</b> = {n1(r.prodEf)} t/ha{r.boa ? "" : ` (já com ${queda}% a menos por ser fora da época)`} × (1 − {perdaTip}% de perda) = <b>{n1(vend)} t/ha</b>.</li>
        <li><b>Receita</b> = {brl(r.produtor)} × {Math.round(vend * 1000).toLocaleString("pt-BR")} kg = <b>{r0(r.produtor * vend * 1000)}/ha</b>.</li>
        <li><b>Lucro esperado</b> = receita − custo de {r0(custo)} = <b>{r0(r.lucro)}/ha</b>.</li>
      </>}
    </ol>

    <h2 className="secao">7. Plantar o ano todo × plantar só nos melhores meses</h2>
    <p>Duas estratégias para a mesma área: <b>A) Ano todo</b> (área dividida nos 12 meses de plantio) e <b>B) Melhores meses</b> (só nos meses que vendem melhor). Comparamos ano a ano: se a época e o nível de cada ano do histórico se repetirem, quanto cada estratégia rende? Os meses fora da época já entram com {queda}% a menos de produtividade.</p>
    <div className="precos-escolha tres">
      <label>Quantos meses de plantio na estratégia B: {nMeses}<input type="range" min={1} max={6} value={nMeses} onChange={(e) => setNMeses(Number(e.target.value))} /></label>
      {temCusto && <Campo rotulo="Sua área total (hectares)" valor={area} muda={setArea} min={0.5} max={100000} passo={0.5} />}
    </div>
    {!T ? <p className="aviso-causa">São precisos pelo menos 3 anos de histórico para esta comparação.</p> : (<>
      <p>Meses escolhidos para B: <b>{S.escolhidos.map((m) => MESES_LONGO[m - 1]).join(", ")}</b>. Veredito: <b className={`selo ${T.veredito.includes("consistente") ? "selo-alta" : "selo-media"}`}>{T.veredito}</b></p>
      <dl className="numeros">
        <div><dt>A) Ano todo, média por ano</dt><dd>{fmtV(resumoSerie(S.A).media)}</dd><span>pior ano {fmtV(resumoSerie(S.A).min)}; melhor {fmtV(resumoSerie(S.A).max)}</span></div>
        <div><dt>B) Melhores meses, média (teste justo)</dt><dd>{fmtV(resumoSerie(S.B).media)}</dd><span>pior ano {fmtV(resumoSerie(S.B).min)}; melhor {fmtV(resumoSerie(S.B).max)}</span></div>
        <div><dt>Diferença B − A</dt><dd className={resumoSerie(S.dif).media >= 0 ? "bom" : "ruim"}>{temCusto ? `${r0(resumoSerie(S.dif).media)}/ha` : u(resumoSerie(S.dif).media)}</dd>
          <span>{temCusto ? `na sua área de ${area.toLocaleString("pt-BR")} ha: ${r0(resumoSerie(S.dif).media * area)} por ano; ` : ""}B foi melhor em {T.k} de {T.n} anos</span></div>
      </dl>
      <Fig titulo={temCusto ? "Lucro por hectare, ano a ano" : "Preço contra o normal, ano a ano"}>
        <BarrasAB anos={anosAB} a={anosAB.map((a) => S.A.get(a)!)} b={anosAB.map((a) => S.B.get(a)!)} fmt={temCusto ? mil : pct} margem={temCusto ? 64 : 50} nomes={["A) Ano todo", "B) Melhores meses (teste justo)"]} />
      </Fig>
      <div className="tabela-rolavel"><table className="panorama">
        <thead><tr><th scope="col"></th>{colunasResumo.map(([n]) => <th key={n} scope="col">{n}</th>)}</tr></thead>
        <tbody>{["Média por ano", "Mediana", "Pior ano", "Melhor ano", "Anos positivos", "Oscilação (desvio padrão)"].map((rot, i) => (
          <tr key={rot}><th scope="row">{rot}</th>{colunasResumo.map(([n, v]) => <td key={n}>{v[i]}</td>)}</tr>))}</tbody>
      </table></div>
      <h3 className="grafico-titulo">O quanto dá para confiar na diferença</h3>
      <ul>
        <li>Intervalo de confiança de 90% da diferença média: <b>{u(T.lo)} a {u(T.hi)}</b> {T.n < 5 ? "(com menos de 5 anos, este intervalo não é confiável)" : T.lo > 0 || T.hi < 0 ? "(não cruza o zero: diferença consistente)" : "(cruza o zero: pode ser acaso)"}.</li>
        <li>Chance de uma estratégia ganhar {Math.max(T.k, T.n - T.k)} de {T.n} anos por puro acaso: <b>{Math.round(T.p * 100)}%</b> (abaixo de 10% é um bom sinal).</li>
        {T.n > 2 && <li>Sem o ano mais extremo ({T.anoExt}), a diferença média seria <b>{u(T.semExt)}</b>.</li>}
      </ul>
      <details className="grafico-tabela"><summary>O que é o "teste justo"</summary>
        <ul>
          <li><b>Olhando todos os anos:</b> os meses de B são escolhidos com o histórico inteiro, inclusive o ano testado, como escolher o cavalo depois da corrida.</li>
          <li><b>Teste justo:</b> para cada ano, os meses de B são escolhidos só com os outros anos, como se aquele ano ainda não tivesse acontecido.</li>
          <li>Meses que mais vezes entraram em B no teste justo: {[...S.contagem].sort((a, b) => b[1] - a[1]).map(([m, n]) => `${MESES[m - 1]} (${n} vezes)`).join(", ")}.</li>
        </ul>
      </details>
      <h3 className="grafico-titulo">O que os números não mostram</h3>
      <ul>
        <li><b>Ano todo:</b> renda o ano inteiro, uso contínuo de máquinas e mão de obra, risco espalhado. A queda de produtividade fora da época está em <b>{queda}%</b>; ajuste no quadro acima se na sua região for diferente.</li>
        <li><b>Melhores meses:</b> pede mais capital e mão de obra de uma vez e deixa a área parada no resto do ano. Se muitos produtores fizerem o mesmo, a oferta nesses meses sobe e o preço pode cair; o histórico não prevê isso.</li>
      </ul>
    </>)}
    <p className="aviso-causa"><b>Como ler este resultado.</b> O modelo usa o que aconteceu nos anos do histórico para estimar o que costuma acontecer. Ele não prevê choques novos (geada, seca, excesso de área no país). Ciclo, época de plantio, perdas, produtividade, inflação e a diferença Ceasa → produtor são estimativas que você pode ajustar. Use como apoio à decisão, junto com a orientação de um agrônomo. Fonte do histórico: {M.fonte}.</p>
  </>);
}
