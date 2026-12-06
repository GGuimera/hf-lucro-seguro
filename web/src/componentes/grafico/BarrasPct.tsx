import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { base, token, useLargura } from "./base";
import "../grafico.css";

const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`;

/** Bars in % around a zero line: blue above, orange below. Value labels only where there is room for them. */
/** fmt replaces the % format (e.g. "% of years" or R$ thousands); marginLeft widens the axis for long labels. */
export function BarrasPct({ pontos, rotulo, dica, fmt = pct, margem }: { pontos: { x: string; v: number }[]; rotulo: string; dica: (x: string, v: number) => string;
  fmt?: (v: number) => string; margem?: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const vs = pontos.map((p) => p.v), cabe = largura / pontos.length > 40;
    const texto = (sinal: boolean, dy: number) => Plot.text(pontos.filter((d) => d.v >= 0 === sinal), { x: "x", y: "v", text: (d) => fmt(d.v), dy, fill: token("--tinta"), fontWeight: 700 });
    const g = Plot.plot({
      ...base(largura), height: 220, ...(margem ? { marginLeft: margem } : {}),
      x: { type: "band", label: null, padding: 0.3, domain: pontos.map((p) => p.x) },
      y: { grid: true, label: null, nice: true, ticks: 4, tickFormat: fmt, domain: [Math.min(0, ...vs), Math.max(0, ...vs)] },
      marks: [
        Plot.barY(pontos, { x: "x", y: "v", fill: (d) => token(d.v >= 0 ? "--serie-2" : "--serie-1"), rx: 4 }),
        Plot.ruleY([0], { stroke: token("--tinta") }),
        ...(cabe ? [texto(true, -10), texto(false, 10)] : []),
        Plot.tip(pontos, Plot.pointerX({ x: "x", y: "v", title: (d) => dica(d.x, d.v) })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, pontos, fmt]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={caixa} className="grafico-area" role="img" aria-label={rotulo} />;
}
