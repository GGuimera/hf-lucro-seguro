import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { alertas, normalDoPeriodo, normalMensal, porDia, prepararHist, previsaoAoVivo, TIPOS, type Alerta } from "../clima";
import { Barra } from "../componentes/Barra";
import { Rodape } from "../componentes/Rodape";
import { carregarClima, carregarPolos, type HistoricoClima, type Limite, type Polo, type Previsao } from "../dados";
import "./precos.css";
import "../componentes/grafico.css"; // figure frame before the chart code arrives
import "./clima.css";
import "../componentes/pacote.css"; // .chip
import "./agro.css"; // .tabela-rolavel, .panorama

const graficos = () => import("../componentes/GraficosClima");
const ChuvaPrevista = lazy(() => graficos().then((m) => ({ default: m.ChuvaPrevista })));
const TemperaturaPrevista = lazy(() => graficos().then((m) => ({ default: m.TemperaturaPrevista })));
const NormalMensal = lazy(() => graficos().then((m) => ({ default: m.NormalMensal })));
const MapaRelevo = lazy(() => graficos().then((m) => ({ default: m.MapaRelevo })));

const guardado = (k: string, padrao: string) => { try { return localStorage.getItem(`ps.${k}`) ?? padrao; } catch { return padrao; } };
const arquivo = (polo: string) => polo.toLowerCase().replace(/_/g, "-");
const n0 = (v: number | null) => (v == null ? "Sem dado" : v.toLocaleString("pt-BR", { maximumFractionDigits: 0 }));
const n1 = (v: number | null) => (v == null ? "Sem dado" : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaTxt = (s: string) => { const d = new Date(`${s}T12:00:00Z`); return `${SEMANA[d.getUTCDay()]} ${s.slice(8, 10)}/${s.slice(5, 7)}`; };
const pct = (f: number) => `${Math.round(f * 100)}%`;

export default function Clima() {
  const [base, setBase] = useState<{ polos: Polo[]; limites: Record<string, Limite> } | null>(null);
  const [polo, setPolo] = useState(() => guardado("clima.polo", "SAO_GOTARDO"));
  const [hist, setHist] = useState<HistoricoClima | null>(null);
  const [prev, setPrev] = useState<{ dados: Previsao; origem: string } | null>(null);
  const [extras, setExtras] = useState<string[]>([]);
  const [erro, setErro] = useState(false);

  useEffect(() => { carregarPolos().then(setBase).catch(() => setErro(true)); }, []);
  const P = base?.polos.find((p) => p.polo === polo) ?? base?.polos[0];
  useEffect(() => {
    if (!P) return;
    try { localStorage.setItem("ps.clima.polo", P.polo); } catch { /* ignore */ }
    setHist(null); setPrev(null); setExtras([]);
    let vivo = true;
    carregarClima(arquivo(P.polo)).then((h) => {
      if (!vivo) return;
      setHist(h);
      previsaoAoVivo(P).then((d) => vivo && setPrev({ dados: d, origem: "ao vivo" }))
        .catch(() => vivo && setPrev({ dados: h.previsao.modelos, origem: h.previsao.coletado_em ? `guardada em ${h.previsao.coletado_em.split("-").reverse().join("/")}` : "indisponível" }));
    }).catch(() => setErro(true));
    return () => { vivo = false; };
  }, [P?.polo]); // eslint-disable-line react-hooks/exhaustive-deps

  const h = useMemo(() => (hist ? prepararHist(hist) : null), [hist]);
  const dias = useMemo(() => (prev ? porDia(prev.dados) : []), [prev]);
  const doPolo = P ? P.culturas.map((c) => c.produto).filter((p) => base!.limites[p]) : [];
  const culturas = [...doPolo, ...extras.filter((e) => !doPolo.includes(e))];
  const lista: Alerta[] = useMemo(() => (prev && base ? alertas(prev.dados, culturas, base.limites, h) : []), [prev, h, culturas.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const normal = useMemo(() => (h ? normalMensal(h) : null), [h]);
  const datas = dias.map((d) => d.data);
  const np = h && datas.length ? normalDoPeriodo(h, datas) : null;
  const chuvaPrev = dias.length ? dias.reduce((a, d) => a + (d.chuva ?? 0), 0) : null;
  const totais = prev ? Object.values(prev.dados).map((m) => m.chuva.reduce<number>((a, v) => a + (v ?? 0), 0)) : [];
  const minPrev = dias.length ? Math.min(...dias.flatMap((d) => (d.faixa ? [d.faixa.tmin[0]] : []))) : null;
  const fortes = lista.filter((a) => a.k >= 2);

  return (<>
    <Barra />
    <main className="pagina precos clima">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Alertas de clima</h1>
        <p className="precos-tese">Chuva, geada e calor nas regiões que mais produzem mudam o preço da Ceasa semanas depois. Previsão de 16 dias dos 3 principais modelos do mundo.</p>
        {erro && <p className="erro" role="alert">Não foi possível carregar o clima. Confira a internet e recarregue a página.</p>}
        <div className="precos-escolha uma">
          <label>Região produtora
            <select value={P?.polo ?? ""} onChange={(e) => setPolo(e.target.value)} disabled={!base}>
              {base?.polos.map((p) => <option key={p.polo} value={p.polo}>{p.nome}, {p.uf}</option>)}
            </select>
          </label>
        </div>
        {P && <p className="polo-ficha">{P.altitude.toLocaleString("pt-BR")} m de altitude, perto de {P.municipio}. Produz {P.culturas.length
          ? P.culturas.map((c) => c.participacao ? `${c.nome} (${pct(c.participacao)} do Brasil)` : c.nome).join(", ") : "culturas ainda sem levantamento"}.</p>}

        {!prev ? <div className="precos-espera" aria-busy="true" aria-label="Buscando a previsão" /> : !dias.length ? (
          <p className="grafico-vazio">Não foi possível buscar a previsão agora e não há previsão guardada para esta região.</p>
        ) : (<>
          <h2 className="secao">Próximos 16 dias</h2>
          <p className="grafico-nota">Previsão {prev.origem}. Quando os 3 modelos concordam, a previsão é mais segura. Depois de 7 a 10 dias ela erra bem mais.</p>
          <dl className="numeros">
            <div><dt>Chuva prevista</dt><dd>{n0(chuvaPrev)} mm</dd><span>valor do meio dos 3 modelos</span></div>
            <div><dt>Comparado ao normal</dt><dd>{np?.chuva && chuvaPrev != null ? `${Math.round((chuvaPrev / np.chuva) * 100)}%` : "Sem dado"}</dd>
              <span>{np?.chuva ? `normal para estes dias: ${n0(np.chuva)} mm` : "sem histórico"}</span></div>
            <div><dt>Menor mínima</dt><dd>{n1(minPrev)} °C</dd><span>{np?.tmin != null ? `normal nestes dias: ${n1(np.tmin)} °C` : ""}</span></div>
            <div><dt>Modelos discordam</dt><dd>{totais.length ? `${n0(Math.min(...totais))} a ${n0(Math.max(...totais))} mm` : "Sem dado"}</dd><span>chuva total de cada modelo</span></div>
          </dl>
          <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
            <ChuvaPrevista dias={dias} />
            <TemperaturaPrevista dias={dias} />
          </Suspense>

          <h2 className="secao">Alertas para as culturas</h2>
          <div className="pacote-chips" role="group" aria-label="Culturas dos alertas">
            {culturas.map((p) => <span key={p} className="chip estatico">{base!.limites[p].nome}</span>)}
            <select className="chip chip-select" aria-label="Acrescentar cultura" value=""
              onChange={(e) => e.target.value && setExtras([...extras, e.target.value])}>
              <option value="">Acrescentar…</option>
              {Object.entries(base!.limites).filter(([p]) => !culturas.includes(p)).sort((a, b) => a[1].nome.localeCompare(b[1].nome))
                .map(([p, l]) => <option key={p} value={p}>{l.nome}</option>)}
            </select>
          </div>
          {!lista.length ? <p className="alerta-nenhum">Nenhum alerta nos próximos 16 dias para estas culturas, em nenhum dos 3 modelos.</p> : (<>
            <p className="grafico-nota">{fortes.length} alertas em que pelo menos 2 dos 3 modelos concordam; {lista.length - fortes.length} em que só 1 modelo prevê (menos provável).</p>
            <ol className="alertas">
              {lista.map((a, i) => (
                <li key={i} className={`alerta k${a.k}`}>
                  <span className="alerta-topo"><span className="alerta-dia">{diaTxt(a.data)}</span><span className="alerta-forca">{a.k} de 3 modelos</span></span>
                  <span className="alerta-o-que"><b>{TIPOS[a.tipo]}</b> para {a.nome}</span>
                  <span className="alerta-detalhe">Previsto: {a.min === a.max ? n0(a.min) : `${n0(a.min)} a ${n0(a.max)}`} {a.tipo === "geada" || a.tipo === "calor" ? "°C" : "mm"} (limite: {a.regra}).
                    {a.freq != null && <> {a.freq < 0.1 ? "Raro nesta época" : "Comum nesta época"}: acontece em {pct(a.freq)} dos dias.</>}</span>
                </li>
              ))}
            </ol>
          </>)}
          <p className="grafico-nota">Geada: mínima a 2 m de até 3 °C costuma dar cerca de −1 °C na folha. Baixadas e fundos de vale ficam alguns graus mais frios. Limites de calor e chuva são estimativa inicial.</p>
        </>)}

        {normal && <>
          <h2 className="secao">O clima normal da região</h2>
          <p className="grafico-nota">Médias de {normal.anos} anos ({normal.de} a {normal.ate}), reanálise histórica do clima.</p>
          <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><NormalMensal meses={normal.meses} hoje={new Date().getMonth()} /></Suspense>
        </>}

        {P && <Relevo polo={P.polo} />}

        {P && P.noticias.length > 0 && <>
          <h2 className="secao">Notícias de previsão do tempo</h2>
          <ul className="noticias">
            {P.noticias.map((n) => (
              <li key={n.url}>
                <a href={n.url} target="_blank" rel="noopener">{n.titulo}</a>
                <span>{n.data.split("-").reverse().join("/")}, {n.fonte}{n.geral ? ", notícia geral do país" : ""}{n.conferida ? "" : ", não conferida"}</span>
              </li>
            ))}
          </ul>
          <p className="grafico-nota">Encontradas automaticamente todo dia (só título e link). Confira sempre na notícia.</p>
        </>}

        {base && <Panorama polos={base.polos} limites={base.limites} />}
      </section>
    </main>
    <Rodape />
  </>);
}

// ---- Relief and microclimate (dados/clima/relevo.json, exportar_relevo; numbers from coleta/relevo.py)
type Escala = { lado_km: number; alt_min: number; alt_p10: number; alt_p90: number; alt_max: number; decl_media: number; dif_temp_p10_p90: number; grade: [number, number, number][] };
let cacheRelevo: Promise<Record<string, Record<string, Escala>>> | null = null;
function Relevo({ polo }: { polo: string }) {
  const [rel, setRel] = useState<Record<string, Record<string, Escala>> | null>(null);
  const [escala, setEscala] = useState<"regional" | "local">("regional");
  useEffect(() => { (cacheRelevo ??= fetch(`${import.meta.env.BASE_URL}dados/clima/relevo.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })).then(setRel).catch(() => setRel({})); }, []);
  const rr = rel?.[polo];
  if (!rr?.regional && !rr?.local) return null;
  const e = rr[escala] ? escala : rr.regional ? "regional" : "local", r = rr[e];
  const outros = Object.values(rel!).flatMap((x) => (x[e] ? [x[e].decl_media] : []));
  const posicao = outros.filter((d) => d > r.decl_media).length + 1; // 1st = most rugged
  return (<>
    <h2 className="secao">Relevo e microclima</h2>
    <div className="pacote-chips" role="group" aria-label="Área do relevo">
      {(["regional", "local"] as const).filter((k) => rr[k]).map((k) => (
        <button key={k} type="button" className="chip" aria-pressed={e === k} onClick={() => setEscala(k)}>
          {k === "regional" ? `Região (cerca de ${n0(rr[k].lado_km)} km de lado)` : `Perto do ponto (cerca de ${n1(rr[k].lado_km)} km de lado)`}</button>))}
    </div>
    <dl className="numeros">
      <div><dt>Altitude</dt><dd>{n0(r.alt_p10)} a {n0(r.alt_p90)} m</dd><span>80% da área nesta faixa; mínima {n0(r.alt_min)}, máxima {n0(r.alt_max)} m</span></div>
      <div><dt>Diferença de temperatura</dt><dd>cerca de {n1(r.dif_temp_p10_p90)} °C</dd><span>entre as partes baixas e altas (0,65 °C a cada 100 m)</span></div>
      <div><dt>Relevo comparado às outras regiões</dt><dd>{posicao}º mais acidentado</dd><span>de {outros.length} regiões (1º = mais acidentado)</span></div>
      <div><dt>Declividade aproximada</dt><dd>{n1(r.decl_media)}%</dd><span>média; serve para comparar regiões, o declive real do talhão é maior</span></div>
    </dl>
    {r.grade.length > 0 && <figure className="grafico"><figcaption><h3 className="grafico-titulo">Mapa de altitude</h3>
      <p className="grafico-nota">Em volta do ponto de referência (círculo no centro). Claro = alto, escuro = baixo. Norte para cima.</p></figcaption>
      <Suspense fallback={<div className="precos-espera" aria-busy="true" />}><MapaRelevo grade={r.grade} /></Suspense></figure>}
    <p className="grafico-nota"><b>No campo:</b> numa mesma região, a parte {n0(r.alt_p90 - r.alt_p10)} m mais alta fica em média cerca de {n1(r.dif_temp_p10_p90)} °C mais fria, o que alonga o ciclo e muda a época. Mas em noites frias e sem vento o ar frio escorre e se junta nas baixadas: é ali que a geada pega primeiro, mesmo sendo mais baixo. O mapa usa pontos de 90 m tomados a cada {e === "regional" ? "2,2 km" : "560 m"}, o que suaviza os declives. Use a declividade para comparar regiões, nunca para decidir o talhão.</p>
  </>);
}

// ---- Overview: every region over the next 16 days (opt-in, like the old page: it loads each region's history and forecast)
type LinhaPanorama = { nome: string; chuva: number | null; pctNormal: number | null; min: number | null; max: number | null; fortes: number; raros: number; origem: string };
function Panorama({ polos, limites }: { polos: Polo[]; limites: Record<string, Limite> }) {
  const [linhas, setLinhas] = useState<LinhaPanorama[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  async function montar() {
    setCarregando(true);
    const out = await Promise.all(polos.map(async (p): Promise<LinhaPanorama | null> => {
      const hist = await carregarClima(arquivo(p.polo)).catch(() => null);
      let prev: Previsao | null = null, origem = "ao vivo";
      try { prev = await previsaoAoVivo(p); } catch { prev = hist?.previsao.modelos ?? null; origem = "guardada"; }
      if (!prev || !Object.keys(prev).length) return null;
      const h = hist ? prepararHist(hist) : null, dias = porDia(prev);
      const chuva = dias.length ? dias.reduce((a, d) => a + (d.chuva ?? 0), 0) : null;
      const np = h ? normalDoPeriodo(h, dias.map((d) => d.data)) : null;
      const todos = Object.values(prev), tmins = todos.flatMap((m) => m.tmin).filter((v): v is number => v != null), tmaxs = todos.flatMap((m) => m.tmax).filter((v): v is number => v != null);
      const fortes = alertas(prev, p.culturas.map((c) => c.produto).filter((x) => limites[x]), limites, h).filter((a) => a.k >= 2);
      return { nome: `${p.nome}, ${p.uf}`, chuva, pctNormal: np?.chuva && chuva != null ? chuva / np.chuva : null, origem,
        min: tmins.length ? Math.min(...tmins) : null, max: tmaxs.length ? Math.max(...tmaxs) : null, fortes: fortes.length, raros: fortes.filter((a) => a.freq != null && a.freq < 0.1).length };
    }));
    setLinhas(out.filter((x): x is LinhaPanorama => x != null)); setCarregando(false);
  }
  return (<>
    <h2 className="secao">Todas as regiões nos próximos 16 dias</h2>
    {!linhas ? (<>
      <p className="grafico-nota">Busca a previsão e o histórico de cada uma das {polos.length} regiões (cerca de 2 MB). Bom para fazer no wi-fi.</p>
      <button type="button" className="chip" onClick={montar} disabled={carregando} aria-busy={carregando}>{carregando ? "Buscando as regiões…" : "Mostrar todas as regiões"}</button>
    </>) : (<>
      <div className="tabela-rolavel"><table className="panorama">
        <thead><tr><th scope="col">Região</th><th scope="col">Chuva prevista</th><th scope="col">Do normal</th><th scope="col">Menor mínima</th><th scope="col">Maior máxima</th><th scope="col">Alertas (2 ou 3 modelos)</th><th scope="col">Alertas raros para a época</th></tr></thead>
        <tbody>{linhas.map((l) => (<tr key={l.nome}><th scope="row">{l.nome}{l.origem !== "ao vivo" && <small>previsão guardada</small>}</th>
          <td>{n0(l.chuva)} mm</td><td>{l.pctNormal == null ? "Sem dado" : pct(l.pctNormal)}</td><td>{n1(l.min)} °C</td><td>{n1(l.max)} °C</td><td>{l.fortes}</td><td>{l.raros}</td></tr>))}</tbody>
      </table></div>
      <p className="grafico-nota">Chuva muito acima do normal nas regiões costuma atrasar a colheita e reduzir a oferta (preço sobe); clima bom em todas ao mesmo tempo costuma aumentar a oferta (preço cai). A página Notícias e preços mostra exemplos medidos.</p>
    </>)}
  </>);
}
