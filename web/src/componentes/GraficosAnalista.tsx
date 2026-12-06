import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { mesCurto } from "../dados";
import { baseMedida, token, useLargura } from "./grafico/base";
import "./grafico.css";

export type Ponto = { mes: string; v: number };
const dt = (m: string) => new Date(`${m}-15T00:00:00Z`);
const eixoX = (largura: number) => ({ type: "utc" as const, label: null, ticks: largura < 480 ? 4 : 7, tickFormat: (d: Date) => mesCurto(d.toISOString().slice(0, 7)) });
const fmt = (v: number, c = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: c });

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

/** Month-by-month bars around zero: blue above, orange below. */
export function BarrasTempo({ pts, unidade, rotulo }: { pts: Ponto[]; unidade: string; rotulo: string }) {
  const caixa = usePlot((largura) => {
    const d = pts.map((p) => ({ ...p, x: dt(p.mes) }));
    return Plot.plot({ ...baseMedida(largura, unidade, true), height: 200, x: eixoX(largura),
      marks: [Plot.rectY(d, { x: "x", y: "v", interval: "month", fill: (p) => token(p.v >= 0 ? "--serie-2" : "--serie-1"), inset: 0.5 }),
        Plot.ruleY([0], { stroke: token("--tinta") }),
        Plot.tip(d, Plot.pointerX({ x: "x", y: "v", title: (p) => `${mesCurto(p.mes)}: ${p.v > 0 ? "+" : ""}${fmt(p.v)} ${unidade}` }))] });
  }, [pts, unidade]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label={rotulo} />;
}

/** One dot per month (weather × price) with a dashed straight-line trend. */
export function Dispersao({ pts, rotuloX, unidadeX }: { pts: { mes: string; x: number; y: number }[]; rotuloX: string; unidadeX: string }) {
  const caixa = usePlot((largura) => {
    const n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
    const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0), a = sxx ? pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx : 0;
    const xs = pts.map((p) => p.x), lin = [Math.min(...xs), Math.max(...xs)].map((x) => ({ x, y: my + a * (x - mx) }));
    return Plot.plot({ ...baseMedida(largura, "%"), height: 280, marginBottom: 44,
      x: { label: `${rotuloX} (${unidadeX})`, labelAnchor: "center", labelArrow: "none", nice: true, ticks: 5 },
      marks: [Plot.ruleY([0], { stroke: token("--tinta-2") }), Plot.ruleX([0], { stroke: token("--tinta-2") }),
        ...(n >= 3 ? [Plot.line(lin, { x: "x", y: "y", stroke: token("--tinta-2"), strokeWidth: 2, strokeDasharray: "5,4" })] : []),
        Plot.dot(pts, { x: "x", y: "y", r: 5, fill: token("--serie-2"), stroke: token("--papel"), strokeWidth: 2 }),
        Plot.tip(pts, Plot.pointer({ x: "x", y: "y", title: (p) => `${mesCurto(p.mes)}: clima ${p.x > 0 ? "+" : ""}${fmt(p.x)}, preço ${p.y > 0 ? "+" : ""}${fmt(p.y, 0)}%` }))] });
  }, [pts]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Cada ponto é um mês: clima contra preço" />;
}

/** Any monthly series as one line (units differ per series, so the axis shows plain numbers). */
export function LinhaSerie({ pts, rotulo }: { pts: { mes: string; v: number | null }[]; rotulo: string }) {
  const caixa = usePlot((largura) => {
    const d = pts.map((p) => ({ ...p, x: dt(p.mes) })), c = token("--serie-1");
    return Plot.plot({ ...baseMedida(largura, ""), x: eixoX(largura),
      marks: [Plot.line(d, { x: "x", y: "v", stroke: c, strokeWidth: 2 }),
        Plot.tip(d.filter((p) => p.v != null), Plot.pointerX({ x: "x", y: "v", title: (p) => `${mesCurto(p.mes)}: ${fmt(p.v!, 2)}` }))] });
  }, [pts]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label={rotulo} />;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const brlEixo = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });

/** Month × year cells: deviation from that month's average. Orange below, blue above, paper at zero. */
export function MapaCalor({ celulas }: { celulas: { ano: number; mes: number; v: number }[] }) {
  const caixa = usePlot((largura) => {
    const lim = Math.max(1, ...celulas.map((c) => Math.abs(c.v))), anos = [...new Set(celulas.map((c) => c.ano))].sort();
    return Plot.plot({ ...baseMedida(largura, ""), height: 40 + anos.length * 30, marginLeft: 48,
      x: { type: "band", domain: MESES, label: null, padding: 0.06 }, y: { type: "band", domain: anos.map(String), label: null, padding: 0.06 },
      color: { type: "linear", domain: [-lim, 0, lim], range: [token("--serie-1"), token("--papel-2"), token("--serie-2")], clamp: true },
      marks: [Plot.cell(celulas, { x: (c) => MESES[c.mes - 1], y: (c) => String(c.ano), fill: "v", rx: 3 }),
        ...(largura / 12 > 38 ? [Plot.text(celulas, { x: (c) => MESES[c.mes - 1], y: (c) => String(c.ano), text: (c) => `${c.v > 0 ? "+" : ""}${Math.round(c.v)}`,
          fill: (c) => (Math.abs(c.v) > lim * 0.55 ? token("--papel") : token("--tinta")), fontSize: 12 })] : []),
        Plot.tip(celulas, Plot.pointer({ x: (c) => MESES[c.mes - 1], y: (c) => String(c.ano), title: (c) => `${MESES[c.mes - 1]}/${c.ano}: ${c.v > 0 ? "+" : ""}${Math.round(c.v)}% da média do mês` }))] });
  }, [celulas]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Mapa de calor: preço de cada mês de cada ano contra a média daquele mês" />;
}

/** One box per month: middle half, median line, whiskers to min and max. */
export function Caixas({ pts }: { pts: { mes: number; preco: number }[] }) {
  const caixa = usePlot((largura) => {
    const d = pts.map((p) => ({ x: MESES[p.mes - 1], y: p.preco }));
    return Plot.plot({ ...baseMedida(largura, ""), y: { grid: true, label: null, nice: true, zero: false, ticks: 4, tickFormat: brlEixo },
      x: { type: "band", domain: MESES, label: null, padding: 0.3 }, height: 260,
      marks: [Plot.boxY(d, { x: "x", y: "y", fill: token("--serie-2"), fillOpacity: 0.25, stroke: token("--serie-2"), r: 3 })] });
  }, [pts]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Faixa de preço de cada mês em todos os anos" />;
}

export type Linha = { nome: string; cor: string; v: (number | null)[]; grossa?: boolean };
/** Several monthly lines on one axis (R$ or index points), optional shaded band. Gaps (null) stay gaps. */
export function Linhas({ meses, linhas, faixa, reais = true, rotulo }:
  { meses: string[]; linhas: Linha[]; faixa?: { baixo: (number | null)[]; alto: (number | null)[] }; reais?: boolean; rotulo: string }) {
  const caixa = usePlot((largura) => {
    const x = meses.map(dt), fy = (v: number) => (reais ? brlEixo(v) : fmt(v, 0));
    const marks: Plot.Markish[] = [];
    if (faixa) marks.push(Plot.areaY(x.map((d, i) => ({ d, a: faixa.baixo[i], b: faixa.alto[i] })), { x: "d", y1: "a", y2: "b", fill: token("--serie-2"), fillOpacity: 0.18 }));
    for (const l of linhas) {
      const d = x.map((xx, i) => ({ x: xx, v: l.v[i], mes: meses[i] }));
      marks.push(Plot.line(d, { x: "x", y: "v", stroke: token(l.cor), strokeWidth: l.grossa ? 2.5 : 1.5 }));
    }
    const prim = x.map((xx, i) => ({ x: xx, mes: meses[i], vs: linhas.map((l) => l.v[i]) }));
    marks.push(Plot.tip(prim, Plot.pointerX({ x: "x", y: (p) => p.vs.find((v: number | null) => v != null) ?? 0,
      title: (p) => [mesCurto(p.mes), ...linhas.map((l, k) => (p.vs[k] == null ? null : `${l.nome}: ${fy(p.vs[k]!)}`)).filter(Boolean)].join("\n") })));
    return Plot.plot({ ...baseMedida(largura, ""), height: 260, x: eixoX(largura),
      y: { grid: true, label: null, nice: true, zero: false, ticks: 4, tickFormat: fy }, marks });
  }, [meses, linhas, faixa, reais]);
  return (<>
    <ul className="grafico-legenda">
      {faixa && <li><i className="traco" style={{ borderTop: "10px solid var(--serie-2)", opacity: 0.3 }} />Faixa 10% a 90%</li>}
      {linhas.map((l) => <li key={l.nome}><i className="traco" style={{ borderTopColor: `var(${l.cor})` }} />{l.nome}</li>)}
    </ul>
    <div ref={caixa} className="grafico-area" role="img" aria-label={rotulo} />
  </>);
}

const ponto = (largura: number) => ({ type: "point" as const, domain: MESES, label: null, padding: largura < 480 ? 0.3 : 0.5 });

/** Planting months: one bar per month (blue = good season in the region, grey = off season), a thin line from the bad year
 * to the best year, a star on the 3 best. fmt formats R$ or %. */
export function BarrasPlantio({ pts, fmt, margem = 58 }: { pts: { mes: number; v: number; ruim: number; bom: number; boa: boolean; top: boolean }[]; fmt: (v: number) => string; margem?: number }) {
  const caixa = usePlot((largura) => {
    const d = pts.map((p) => ({ ...p, x: MESES[p.mes - 1] }));
    return Plot.plot({ ...baseMedida(largura, ""), height: 280, marginLeft: margem,
      x: { type: "band", domain: MESES, label: null, padding: 0.25 }, y: { grid: true, label: null, nice: true, ticks: 5, tickFormat: fmt },
      marks: [Plot.barY(d, { x: "x", y: "v", fill: (p) => token(p.boa ? "--serie-2" : "--linha"), rx: 3 }),
        Plot.ruleX(d, { x: "x", y1: "ruim", y2: "bom", stroke: token("--tinta-2"), strokeWidth: 1.5 }),
        Plot.ruleY([0], { stroke: token("--tinta") }),
        Plot.text(d.filter((p) => p.top), { x: "x", y: "bom", text: () => "★", dy: -10, fill: token("--tinta"), fontSize: 16 }),
        Plot.tip(d, Plot.pointerX({ x: "x", y: "v", title: (p) => `Plantio em ${p.x}: ${fmt(p.v)}\nAno ruim ${fmt(p.ruim)}, melhor ano ${fmt(p.bom)}\n${p.boa ? "Boa época na região" : "Fora da época"}` }))] });
  }, [pts, fmt, margem]);
  return (<>
    <ul className="grafico-legenda"><li><i className="traco" style={{ borderTop: "10px solid var(--serie-2)" }} />Boa época na sua região</li>
      <li><i className="traco" style={{ borderTop: "10px solid var(--linha)" }} />Fora da época</li><li>★ 3 melhores meses</li></ul>
    <div ref={caixa} className="grafico-area" role="img" aria-label="Resultado de cada mês de plantio, do ano ruim ao melhor ano" />
  </>);
}

/** Season line (median) with the band from the worst to the best year, in % around normal. */
export function EpocaFaixa({ indice, baixo, alto }: { indice: number[]; baixo: number[]; alto: number[] }) {
  const caixa = usePlot((largura) => {
    const d = MESES.map((m, i) => ({ m, v: indice[i], a: baixo[i], b: alto[i] }));
    const f = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`;
    return Plot.plot({ ...baseMedida(largura, ""), height: 260, x: ponto(largura), y: { grid: true, label: null, nice: true, ticks: 5, tickFormat: f },
      marks: [Plot.areaY(d, { x: "m", y1: "a", y2: "b", fill: token("--serie-2"), fillOpacity: 0.18 }),
        Plot.ruleY([0], { stroke: token("--tinta-2"), strokeDasharray: "3,3" }),
        Plot.line(d, { x: "m", y: "v", stroke: token("--serie-2"), strokeWidth: 2.5 }),
        Plot.dot(d, { x: "m", y: "v", r: 4.5, fill: token("--serie-2"), stroke: token("--papel"), strokeWidth: 2 }),
        Plot.tip(d, Plot.pointerX({ x: "m", y: "v", title: (p) => `${p.m}: época ${f(p.v)}\nPior ano ${f(p.a)}, melhor ano ${f(p.b)}` }))] });
  }, [indice, baixo, alto]);
  return (<>
    <ul className="grafico-legenda"><li><i className="traco" style={{ borderTopColor: "var(--serie-2)" }} />Época (mediana)</li>
      <li><i className="traco" style={{ borderTop: "10px solid var(--serie-2)", opacity: 0.3 }} />Do pior ao melhor ano</li></ul>
    <div ref={caixa} className="grafico-area" role="img" aria-label="Quanto cada mês fica acima ou abaixo do normal, do pior ao melhor ano" />
  </>);
}

/** Two strategies side by side, year by year (A orange, B blue). */
export function BarrasAB({ anos, a, b, fmt, nomes, margem = 58 }: { anos: number[]; a: number[]; b: number[]; fmt: (v: number) => string; nomes: [string, string]; margem?: number }) {
  const caixa = usePlot((largura) => {
    const d = anos.flatMap((ano, i) => [{ ano: String(ano), s: nomes[0], v: a[i] }, { ano: String(ano), s: nomes[1], v: b[i] }]);
    return Plot.plot({ ...baseMedida(largura, ""), height: 300, marginLeft: margem, marginBottom: 30,
      fx: { label: null, padding: 0.15 }, x: { axis: null, domain: nomes, padding: 0.1 }, y: { grid: true, label: null, nice: true, ticks: 5, tickFormat: fmt },
      marks: [Plot.barY(d, { fx: "ano", x: "s", y: "v", fill: (p) => token(p.s === nomes[0] ? "--serie-1" : "--serie-2"), rx: 2 }),
        Plot.ruleY([0], { stroke: token("--tinta") }),
        Plot.tip(d, Plot.pointer({ fx: "ano", x: "s", y: "v", title: (p) => `${p.ano}, ${p.s}: ${fmt(p.v)}` }))] });
  }, [anos, a, b, fmt, nomes, margem]);
  return (<>
    <ul className="grafico-legenda"><li><i className="traco" style={{ borderTop: "10px solid var(--serie-1)" }} />{nomes[0]}</li>
      <li><i className="traco" style={{ borderTop: "10px solid var(--serie-2)" }} />{nomes[1]}</li></ul>
    <div ref={caixa} className="grafico-area" role="img" aria-label={`${nomes[0]} contra ${nomes[1]}, ano a ano`} />
  </>);
}
