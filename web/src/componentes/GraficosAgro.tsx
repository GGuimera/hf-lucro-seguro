import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl, mesCurto, mesesDe } from "../dados";
import { base, baseMedida, rotuloFinal, token, useLargura, useMargem } from "./grafico/base";
import "./grafico.css";

type P = { x: Date; mes: string; v: number };
const dt = (m: string) => new Date(`${m}-15T00:00:00Z`);
const eixoX = (largura: number) => ({ type: "utc" as const, label: null, ticks: largura < 480 ? 4 : 7, tickFormat: (d: Date) => mesCurto(d.toISOString().slice(0, 7)) });

/** Monthly commodity price (orange) and, for what a farmer sells, the farm-gate estimate after the slider cut (green). */
export function SerieMensal({ inicio, valores, nome, estimativa }: { inicio: string; valores: (number | null)[]; nome: string; estimativa: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const c1 = token("--serie-1"), c3 = token("--serie-3");
    const pts = mesesDe(inicio, valores).map((p) => ({ x: dt(p.mes), mes: p.mes, v: p.v as number }));
    const ok = pts.filter((p) => p.v != null), fim = ok.at(-1)!;
    const est = pts.map((p) => ({ ...p, v: p.v == null ? p.v : p.v * (1 - margem / 100) }));
    const g = Plot.plot({
      ...base(largura), x: eixoX(largura),
      marks: [
        Plot.line(pts, { x: "x", y: "v", stroke: c1, strokeWidth: 2 }),
        ...(estimativa ? [Plot.line(est, { x: "x", y: "v", stroke: c3, strokeWidth: 2 }), ...rotuloFinal({ ...fim, v: fim.v * (1 - margem / 100) }, "x", "v", c3, true)] : []),
        ...rotuloFinal(fim, "x", "v", c1),
        Plot.tip(ok, Plot.pointerX({ x: "x", y: "v", title: (d: P) => `${mesCurto(d.mes)}: ${brl(d.v)}${estimativa ? `\nNa fazenda (−${margem}%): ${brl(d.v * (1 - margem / 100))}` : ""}` })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, inicio, valores, margem, estimativa]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label={`Preço de ${nome} mês a mês`} />;
}

/** Sacks of grain that pay one tonne of fertilizer, with the 10-year average as a dashed line. Lower = better. */
export function Relacao({ inicio, valores, media, unidade }: { inicio: string; valores: (number | null)[]; media: number; unidade: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const c1 = token("--serie-1");
    const pts = mesesDe(inicio, valores).map((p) => ({ x: dt(p.mes), mes: p.mes, v: p.v as number }));
    const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    const g = Plot.plot({
      ...baseMedida(largura, ""), x: eixoX(largura),
      marks: [
        Plot.ruleY([media], { stroke: token("--tinta-2"), strokeDasharray: "4,4" }),
        Plot.text([media], { y: (d) => d, frameAnchor: "left", dx: 4, dy: -8, text: () => "média de 10 anos", fill: token("--tinta-2"), stroke: token("--papel"), strokeWidth: 4 }),
        Plot.line(pts, { x: "x", y: "v", stroke: c1, strokeWidth: 2 }),
        Plot.tip(pts.filter((p) => p.v != null), Plot.pointerX({ x: "x", y: "v", title: (d: P) => `${mesCurto(d.mes)}: ${fmt(d.v)} ${unidade}` })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, inicio, valores, media, unidade]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label={`Quantas ${unidade} pagam uma tonelada de adubo, mês a mês`} />;
}
