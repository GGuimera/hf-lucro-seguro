import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Rodape } from "../componentes/Rodape";
import { carregarEventos, mesCurto, type Evento } from "../dados";
import "./precos.css";
import "./noticias.css";
import "../componentes/pacote.css"; // .chip

const ControleMargem = lazy(() => import("../componentes/grafico/ControleMargem").then((m) => ({ default: m.ControleMargem })));
const GraficoEvento = lazy(() => import("../componentes/GraficoEvento").then((m) => ({ default: m.GraficoEvento })));

const TIPOS: Record<string, string> = { chuva: "Chuva", frio: "Frio e geada", calor: "Calor e seca", geopolitica: "Geopolítica",
  logistica: "Logística", mercado: "Mercado e oferta" };
const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
const efeitoTxt = (v: number | null) => (v == null ? "Sem dado" : v > 0 ? `Subiu ${pct(v)}` : v < 0 ? `Caiu ${pct(v)}` : "Igual");
const raridadeTxt = (r: number) => (r <= 0.1 ? "fora do comum" : r > 0.3 ? "comum, pode ser só o sobe-e-desce normal" : "pouco comum");
/** The biggest measured change of the event, the number shown on its card. */
const principal = (e: Evento) => e.produtos.filter((p) => p.efeito != null).sort((a, b) => Math.abs(b.efeito!) - Math.abs(a.efeito!))[0];

export default function Noticias() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [erro, setErro] = useState(false);
  const [tipos, setTipos] = useState<string[]>(Object.keys(TIPOS));
  const [cultura, setCultura] = useState("");
  const [ordem, setOrdem] = useState<"recentes" | "efeito">("recentes");
  const [aberto, setAberto] = useState<string | null>(null);
  const detalhe = useRef<HTMLElement>(null);

  useEffect(() => { carregarEventos().then(setEventos).catch(() => setErro(true)); }, []);
  useEffect(() => { if (aberto) detalhe.current?.scrollIntoView({ block: "start" }); }, [aberto]);

  const culturas = eventos ? [...new Map(eventos.flatMap((e) => e.produtos.map((p) => [p.produto, p.nome] as const))).entries()].sort((a, b) => a[1].localeCompare(b[1])) : [];
  const lista = (eventos ?? []).filter((e) => tipos.includes(e.tipo) && (!cultura || e.produtos.some((p) => p.produto === cultura)))
    .sort((a, b) => ordem === "recentes" ? b.mes.localeCompare(a.mes) : Math.abs(principal(b)?.efeito ?? -1) - Math.abs(principal(a)?.efeito ?? -1));
  const ev = eventos?.find((e) => e.id === aberto);

  return (<>
    <Barra />
    <main className="pagina precos noticias-pagina">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Notícias e preços</h1>
        <p className="precos-tese">O que aconteceu com o preço depois de cada evento, medido nos nossos dados e já sem o efeito normal da época. Toque num quadro para ver o gráfico.</p>
        {erro && <p className="erro" role="alert">Não foi possível carregar as notícias. Confira a internet e recarregue a página.</p>}

        {ev && (
          <article ref={detalhe} className="evento-detalhe" aria-labelledby="evento-titulo">
            <p className="evento-meta">{TIPOS[ev.tipo] ?? ev.tipo}, {mesCurto(ev.mes)}</p>
            <h2 id="evento-titulo">{ev.titulo}</h2>
            <p>{ev.resumo ?? "Abra a notícia para ler o texto completo."}</p>
            <p><a href={ev.url} target="_blank" rel="noopener noreferrer">Ler a notícia{ev.fonte ? ` em ${ev.fonte}` : ""}</a></p>
            <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
              <ControleMargem unidade="kg" />
              {ev.produtos.map((p) => (
                <figure key={p.produto} className="grafico">
                  <figcaption>
                    <h3 className="grafico-titulo">{p.nome}: {efeitoTxt(p.efeito)}</h3>
                    {p.efeito != null && p.raridade != null && <p className="grafico-nota">Nos 2 meses depois, contra os 3 meses antes. Variação {raridadeTxt(p.raridade)}: acontece em {pct(p.raridade)} dos meses. Medido em {p.onde}.</p>}
                    {p.efeito != null && <ul className="grafico-legenda"><li><i className="traco traco-1" />Preço da Ceasa</li><li><i className="traco traco-3" />Você recebe (estimativa)</li></ul>}
                  </figcaption>
                  {p.efeito == null || !p.meses ? <p className="grafico-vazio">Ainda sem preço desse período no sistema.</p>
                    : <GraficoEvento meses={p.meses} precos={p.precos!} mesEvento={ev.mes} nome={p.nome} />}
                </figure>
              ))}
            </Suspense>
            <button type="button" className="botao claro borda" onClick={() => setAberto(null)}>Voltar aos quadros</button>
          </article>
        )}

        <div className="pacote-chips" role="group" aria-label="Tipo de evento">
          {Object.entries(TIPOS).map(([t, nome]) => (
            <button key={t} type="button" className="chip" aria-pressed={tipos.includes(t)}
              onClick={() => setTipos((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))}>{nome}</button>
          ))}
        </div>
        <div className="precos-escolha">
          <label>Cultura
            <select value={cultura} onChange={(e) => setCultura(e.target.value)} disabled={!eventos}>
              <option value="">Todas as culturas</option>
              {culturas.map(([p, n]) => <option key={p} value={p}>{n}</option>)}
            </select>
          </label>
          <label>Ordenar
            <select value={ordem} onChange={(e) => setOrdem(e.target.value as "recentes" | "efeito")}>
              <option value="recentes">Mais recentes</option>
              <option value="efeito">Maior efeito no preço</option>
            </select>
          </label>
        </div>

        {!eventos ? <div className="precos-espera" aria-busy="true" aria-label="Carregando notícias" /> : (<>
          <p className="grafico-nota">{lista.length} eventos.</p>
          <ul className="quadros">
            {lista.map((e) => {
              const p = principal(e);
              return (
                <li key={e.id}>
                  <button type="button" className={`quadro${e.imagem ? " com-foto" : ""}`} aria-pressed={e.id === aberto} onClick={() => setAberto(e.id)}>
                    {e.imagem && <img className="quadro-foto" src={e.imagem} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                    <span className="quadro-topo"><span>{mesCurto(e.mes)}</span>
                      <span className={`quadro-efeito ${p ? (p.efeito! > 0 ? "sobe" : "desce") : ""}`}>{efeitoTxt(p?.efeito ?? null)}</span></span>
                    <span className="quadro-titulo">{e.titulo}</span>
                    <span className="quadro-sub">{p ? `${p.nome}, ` : ""}{TIPOS[e.tipo] ?? e.tipo}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>)}
        <p className="aviso-causa"><b>Correlação não é causa.</b> O número mostra o que aconteceu com o preço depois do evento; outros fatores podem ter agido ao mesmo tempo. Os resumos foram escritos a partir das notícias; abra a fonte para ler o original.</p>
      </section>
    </main>
    <Rodape />
  </>);
}
