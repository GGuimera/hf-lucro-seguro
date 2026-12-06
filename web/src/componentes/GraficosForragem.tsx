import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl, MESES, mesCurto, mesesDe } from "../dados";
import { base, baseMedida, rotuloFinal, token, useLargura } from "./grafico/base";

import "./grafico.css";

function usePlot(desenha: (largura: number) => SVGSVGElement | HTMLElement, deps: unknown[]) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const g = desenha(largura);
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return caixa;
}
const eixoMes = { type: "linear" as const, label: null, ticks: 6, tickFormat: (m: number) => `mês ${m}` };

/** Cumulative balance month by month (0 = investment); where it crosses zero the system has paid for itself. */
export function SaldoAcumulado({ acum }: { acum: number[] }) {
  const caixa = usePlot((largura) => {
    const pts = acum.map((v, m) => ({ m, v })), c = token("--serie-1");
    return Plot.plot({ ...base(largura), x: eixoMes, y: { ...base(largura).y, zero: true },
      marks: [Plot.ruleY([0], { stroke: token("--tinta") }), Plot.line(pts, { x: "m", y: "v", stroke: c, strokeWidth: 2.5 }),
        ...rotuloFinal(pts.at(-1)!, "m", "v", c),
        Plot.tip(pts, Plot.pointerX({ x: "m", y: "v", title: (d) => `Mês ${d.m}: ${brl(d.v)}` }))] });
  }, [acum]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Saldo acumulado do investimento mês a mês" />;
}

/** Seed spend per month in 2,000 price scenarios: band = 80% of them, line = the middle one. */
export function LequeSemente({ leque }: { leque: { mes: number; p10: number; p50: number; p90: number }[] }) {
  const caixa = usePlot((largura) => Plot.plot({ ...base(largura), x: eixoMes,
    marks: [Plot.areaY(leque, { x: "mes", y1: "p10", y2: "p90", fill: token("--serie-2"), fillOpacity: 0.25 }),
      Plot.line(leque, { x: "mes", y: "p50", stroke: token("--serie-2"), strokeWidth: 2.5 }),
      Plot.tip(leque, Plot.pointerX({ x: "mes", y: "p50", title: (d) => `Mês ${d.mes}: ${brl(d.p50)} (80% entre ${brl(d.p10)} e ${brl(d.p90)})` }))] }), [leque]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Gasto com semente por mês nos cenários de preço" />;
}

/** Share of hot days and cold nights per month in the region (last 5 years), side by side. */
export function ClimaMes({ hot, cold, quenteC, frioC }: { hot: number[]; cold: number[]; quenteC: number; frioC: number }) {
  const caixa = usePlot((largura) => {
    const pts = MESES.flatMap((m, i) => [{ m, t: "quente", v: hot[i] * 100 }, { m, t: "frio", v: cold[i] * 100 }]);
    const cor = (d: { t: string }) => token(d.t === "quente" ? "--serie-1" : "--serie-2");
    return Plot.plot({ ...baseMedida(largura, "%", true),
      fx: { domain: MESES, label: null, padding: 0.15, tickFormat: (m: string) => (largura < 480 && MESES.indexOf(m) % 2 ? "" : m) },
      x: { domain: ["quente", "frio"], axis: null, padding: 0.1 },
      marks: [Plot.barY(pts, { fx: "m", x: "t", y: "v", fill: cor, rx: 2 }), Plot.ruleY([0], { stroke: token("--tinta") }),
        Plot.tip(pts, Plot.pointer({ fx: "m", x: "t", y: "v", title: (d) => d.t === "quente"
          ? `${d.m}: ${Math.round(d.v)}% dos dias acima de ${quenteC} °C` : `${d.m}: ${Math.round(d.v)}% das noites abaixo de ${frioC} °C` }))] });
  }, [hot, cold]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Dias quentes e noites frias em cada mês na região" />;
}

/** Seed price in R$/kg (today's money), last 5 years. */
export function PrecoSemente({ inicio, valores, nome }: { inicio: string; valores: (number | null)[]; nome: string }) {
  const caixa = usePlot((largura) => {
    const pts = mesesDe(inicio, valores).slice(-60).map((p) => ({ x: new Date(`${p.mes}-15T00:00:00Z`), mes: p.mes, v: p.v as number }));
    const c = token("--serie-1"), fim = pts.filter((p) => p.v != null).at(-1)!;
    return Plot.plot({ ...base(largura), x: { type: "utc", label: null, ticks: largura < 480 ? 4 : 6, tickFormat: (d: Date) => mesCurto(d.toISOString().slice(0, 7)) },
      marks: [Plot.line(pts, { x: "x", y: "v", stroke: c, strokeWidth: 2.5 }), ...rotuloFinal(fim, "x", "v", c),
        Plot.tip(pts, Plot.pointerX({ x: "x", y: "v", title: (d) => `${mesCurto(d.mes)}: ${brl(d.v)}/kg` }))] });
  }, [inicio, valores]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label={`Preço de ${nome} por kg, últimos 5 anos`} />;
}
