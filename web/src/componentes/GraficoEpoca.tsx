import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { MESES } from "../dados";
import { base, token, useLargura } from "./grafico/base";
import "./grafico.css";

const CORES = ["--serie-1", "--serie-2", "--serie-3"]; // fixed order, validated together (dataviz)
const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`;

/** Seasonal shape of up to 3 crops (0% = normal price); big dots on the months each one would be sold. */
export function GraficoEpoca({ culturas }: { culturas: { nome: string; indice: (number | null)[]; venda: number[] }[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const pts = culturas.flatMap((c, k) => c.indice.flatMap((v, m) => (v == null ? [] : [{ k, nome: c.nome, mes: MESES[m], v: (v - 1) * 100, vende: c.venda.includes(m + 1) }])));
  useEffect(() => {
    if (!caixa.current || !largura || !pts.length) return;
    const cor = (d: { k: number }) => token(CORES[d.k]);
    const g = Plot.plot({
      ...base(largura), height: 240,
      x: { type: "point", domain: MESES, label: null, tickFormat: (m: string, i: number) => (largura < 480 && i % 2 ? "" : m) },
      y: { grid: true, label: null, nice: true, ticks: 4, tickFormat: pct },
      marks: [
        Plot.ruleY([0], { stroke: token("--tinta-2"), strokeDasharray: "2,3" }),
        ...culturas.map((_, k) => Plot.line(pts.filter((p) => p.k === k), { x: "mes", y: "v", stroke: token(CORES[k]), strokeWidth: 2.5, strokeDasharray: k === 1 ? "5,4" : undefined })), // dashed like its legend swatch
        Plot.dot(pts, { x: "mes", y: "v", r: (d) => (d.vende ? 7 : 3), fill: cor, stroke: token("--papel"), strokeWidth: 2 }),
        Plot.tip(pts, Plot.pointer({ x: "mes", y: "v", title: (d) => `${d.nome}, ${d.mes}: ${pct(d.v)} do normal${d.vende ? " (mês de venda)" : ""}` })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, culturas]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure className="grafico" aria-label="Época de preço das culturas escolhidas">
      <figcaption>
        <h2 className="grafico-titulo">A época de cada uma</h2>
        <ul className="grafico-legenda">
          {culturas.map((c, k) => <li key={c.nome}><i className={`traco traco-${k + 1}`} />{c.nome}</li>)}
        </ul>
        <p className="grafico-nota">0% = preço normal. Os pontos grandes são os meses em que você estaria vendendo.</p>
      </figcaption>
      <div ref={caixa} className="grafico-area" role="img" aria-label="Quanto o preço de cada mês fica acima ou abaixo do normal" />
    </figure>
  );
}
