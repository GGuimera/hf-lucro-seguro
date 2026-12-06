import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import type { Dia } from "../clima";
import { MESES } from "../dados";
import { baseMedida, token, useLargura } from "./grafico/base";
import "./grafico.css";

const dt = (s: string) => new Date(`${s}T12:00:00Z`);
const diaCurto = (d: Date) => `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
const um = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function useGrafico(desenhar: (largura: number) => (SVGSVGElement | HTMLElement) | null, deps: unknown[]) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const g = desenhar(largura);
    if (!g) return;
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return caixa;
}

/** Rain per day: median of the 3 models as a bar, a thin line from the lowest to the highest model. */
export function ChuvaPrevista({ dias }: { dias: Dia[] }) {
  const ds = dias.filter((d) => d.chuva != null && d.faixa).map((d) => ({ ...d, x: dt(d.data) }));
  const caixa = useGrafico((w) => Plot.plot({
    ...baseMedida(w, "mm", true),
    x: { type: "band", label: null, tickFormat: (d: Date, i: number) => (w < 480 && i % 3 ? "" : diaCurto(d)) },
    marks: [
      Plot.barY(ds, { x: "x", y: "chuva", fill: token("--serie-2"), rx: 2, inset: 2 }),
      Plot.ruleX(ds, { x: "x", y1: (d) => d.faixa!.chuva[0], y2: (d) => d.faixa!.chuva[1], stroke: token("--tinta"), strokeWidth: 1.5 }),
      Plot.ruleY([0], { stroke: token("--linha") }),
      Plot.tip(ds, Plot.pointerX({ x: "x", y: "chuva", title: (d) => `${diaCurto(d.x)}: ${um(d.chuva!)} mm (modelos: ${um(d.faixa!.chuva[0])} a ${um(d.faixa!.chuva[1])})` })),
    ],
  }), [dias]);
  return (
    <figure className="grafico" aria-label="Chuva prevista por dia">
      <figcaption>
        <h2 className="grafico-titulo">Chuva por dia</h2>
        <ul className="grafico-legenda">
          <li><i className="caixa-cor serie-2" />Valor do meio dos 3 modelos</li>
          <li><i className="traco traco-tinta" />Do menor ao maior modelo</li>
        </ul>
      </figcaption>
      <div ref={caixa} className="grafico-area" role="img" aria-label="Chuva prevista em milímetros, dia a dia" />
    </figure>
  );
}

/** Max (orange) and min (dashed blue) temperature: median line, light band where the models disagree, frost line at 3 °C. */
export function TemperaturaPrevista({ dias }: { dias: Dia[] }) {
  const ds = dias.filter((d) => d.tmax != null && d.tmin != null && d.faixa).map((d) => ({ ...d, x: dt(d.data) }));
  const caixa = useGrafico((w) => {
    const c1 = token("--serie-1"), c2 = token("--serie-2");
    return Plot.plot({
      ...baseMedida(w, "°C"),
      x: { type: "utc", label: null, ticks: w < 480 ? 5 : 8, tickFormat: diaCurto },
      marks: [
        Plot.areaY(ds, { x: "x", y1: (d) => d.faixa!.tmax[0], y2: (d) => d.faixa!.tmax[1], fill: c1, fillOpacity: 0.15 }),
        Plot.areaY(ds, { x: "x", y1: (d) => d.faixa!.tmin[0], y2: (d) => d.faixa!.tmin[1], fill: c2, fillOpacity: 0.15 }),
        Plot.ruleY([3], { stroke: token("--vermelho"), strokeDasharray: "2,3" }),
        Plot.text([3], { x: ds[0]?.x, y: (v) => v, text: () => "3 °C: risco de geada", textAnchor: "start", dy: -8, fill: token("--vermelho"),
          stroke: token("--papel"), strokeWidth: 4 }),
        Plot.line(ds, { x: "x", y: "tmax", stroke: c1, strokeWidth: 2.5 }),
        Plot.line(ds, { x: "x", y: "tmin", stroke: c2, strokeWidth: 2.5, strokeDasharray: "5,4" }),
        Plot.tip(ds, Plot.pointerX({ x: "x", y: "tmax", title: (d) => `${diaCurto(d.x)}: máxima ${um(d.tmax!)} °C, mínima ${um(d.tmin!)} °C` })),
      ],
    });
  }, [dias]);
  return (
    <figure className="grafico" aria-label="Temperatura prevista">
      <figcaption>
        <h2 className="grafico-titulo">Temperatura</h2>
        <ul className="grafico-legenda">
          <li><i className="traco traco-1" />Máxima</li>
          <li><i className="traco traco-2" />Mínima</li>
          <li><i className="caixa-cor faixa" />Onde os modelos discordam</li>
        </ul>
      </figcaption>
      <div ref={caixa} className="grafico-area" role="img" aria-label="Temperatura máxima e mínima prevista, dia a dia" />
    </figure>
  );
}

type Mes = { mes: number; chuva: number; tmin: number; tmax: number; geada: number };
/** The region's normal month by month: rain bars, then max/min temperature lines, on two charts (one unit each). */
export function NormalMensal({ meses, hoje }: { meses: Mes[]; hoje: number }) {
  const chuva = useGrafico((w) => Plot.plot({
    ...baseMedida(w, "mm", true), height: 190,
    x: { type: "band", label: null, domain: MESES, tickFormat: (m: string, i: number) => (w < 480 && i % 2 ? "" : m) },
    marks: [
      Plot.barY(meses, { x: (d) => MESES[d.mes], y: "chuva", fill: (d) => (d.mes === hoje ? token("--serie-1") : token("--serie-2")), rx: 2, inset: 2 }),
      Plot.ruleY([0], { stroke: token("--linha") }),
      Plot.tip(meses, Plot.pointerX({ x: (d) => MESES[d.mes], y: "chuva", title: (d) => `${MESES[d.mes]}: ${um(d.chuva)} mm no mês` })),
    ],
  }), [meses]);
  const temp = useGrafico((w) => Plot.plot({
    ...baseMedida(w, "°C"), height: 190,
    x: { type: "point", label: null, domain: MESES, tickFormat: (m: string, i: number) => (w < 480 && i % 2 ? "" : m) },
    marks: [
      Plot.line(meses, { x: (d) => MESES[d.mes], y: "tmax", stroke: token("--serie-1"), strokeWidth: 2.5 }),
      Plot.line(meses, { x: (d) => MESES[d.mes], y: "tmin", stroke: token("--serie-2"), strokeWidth: 2.5, strokeDasharray: "5,4" }),
      Plot.tip(meses, Plot.pointerX({ x: (d) => MESES[d.mes], y: "tmax", title: (d) => `${MESES[d.mes]}: máxima ${um(d.tmax)} °C, mínima ${um(d.tmin)} °C` })),
    ],
  }), [meses]);
  return (<>
    <figure className="grafico" aria-label="Chuva normal de cada mês">
      <figcaption><h2 className="grafico-titulo">Chuva normal de cada mês</h2>
        <ul className="grafico-legenda"><li><i className="caixa-cor serie-1" />Mês atual</li><li><i className="caixa-cor serie-2" />Outros meses</li></ul>
      </figcaption>
      <div ref={chuva} className="grafico-area curto" role="img" aria-label="Chuva normal em milímetros por mês" />
    </figure>
    <figure className="grafico" aria-label="Temperatura normal de cada mês">
      <figcaption><h2 className="grafico-titulo">Temperatura normal de cada mês</h2>
        <ul className="grafico-legenda"><li><i className="traco traco-1" />Máxima média</li><li><i className="traco traco-2" />Mínima média</li></ul>
      </figcaption>
      <div ref={temp} className="grafico-area curto" role="img" aria-label="Temperatura máxima e mínima média por mês" />
    </figure>
  </>);
}

/** Altitude map around the region's reference point (centre): light = high, dark = low. North up, east right. */
export function MapaRelevo({ grade }: { grade: [number, number, number][] }) {
  const caixa = useGrafico((w) => {
    const lons = [...new Set(grade.map((p) => p[1]))].sort((a, b) => a - b), lats = [...new Set(grade.map((p) => p[0]))].sort((a, b) => b - a);
    const lado = Math.min(w, 460);
    return Plot.plot({ width: lado, height: lado, margin: 4, marginBottom: 46,
      style: { fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--f-texto"), fontSize: "14px", background: "transparent" },
      x: { type: "band", domain: lons, axis: null, padding: 0 }, y: { type: "band", domain: lats, axis: null, padding: 0 },
      color: { type: "linear", range: [token("--campo-escuro"), token("--verde-claro")], legend: true, label: "Altitude", tickFormat: (v: number) => `${v} m`, width: Math.min(lado, 320) },
      marks: [Plot.cell(grade, { x: (p) => p[1], y: (p) => p[0], fill: (p) => p[2], inset: 0 }),
        Plot.dot([0], { x: () => lons[lons.length >> 1], y: () => lats[lats.length >> 1], r: 6, stroke: token("--laranja"), strokeWidth: 3 }),
        Plot.tip(grade, Plot.pointer({ x: (p) => p[1], y: (p) => p[0], title: (p) => `${p[2].toLocaleString("pt-BR")} m` }))] });
  }, [grade]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Mapa de altitude em volta do ponto de referência da região: claro é alto, escuro é baixo" />;
}
