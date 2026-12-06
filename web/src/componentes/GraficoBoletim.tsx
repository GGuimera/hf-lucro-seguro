import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl } from "../dados";
import { base, token, useLargura, useMargem } from "./grafico/base";
import "./grafico.css";

export type Boletim = { produto: string; datas: string[]; classes: Record<string, { un: string; min: (number | null)[]; comum: (number | null)[]; max: (number | null)[] }> };
const dt = (s: string) => new Date(`${s}T12:00:00Z`);
const dataCurta = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" });

/** São Paulo bulletin of one grade: band from the lowest to the highest price of the day, line = most common price,
 * green = most common price minus the page's middleman share. Days without a bulletin stay gaps. */
export function GraficoBoletim({ b, classe, unidade }: { b: Boletim; classe: string; unidade: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  const c = b.classes[classe];
  useEffect(() => {
    if (!caixa.current || !largura || !c) return;
    const d = b.datas.map((s, i) => ({ x: dt(s), min: c.min[i], comum: c.comum[i], max: c.max[i], recebe: c.comum[i] == null ? null : c.comum[i]! * (1 - margem / 100) }))
      .filter((p) => p.comum != null || p.min != null);
    const g = Plot.plot({ ...base(largura), height: 260, x: { type: "utc", label: null, ticks: largura < 480 ? 4 : 7 },
      marks: [Plot.areaY(d, { x: "x", y1: "min", y2: "max", fill: token("--serie-2"), fillOpacity: 0.2, curve: "step" }),
        Plot.line(d, { x: "x", y: "comum", stroke: token("--serie-2"), strokeWidth: 2 }),
        Plot.line(d, { x: "x", y: "recebe", stroke: token("--serie-3"), strokeWidth: 2 }),
        Plot.tip(d, Plot.pointerX({ x: "x", y: "comum", title: (p) => `${dataCurta(p.x)}\nMais comum: ${p.comum == null ? "sem dado" : brl(p.comum)}\nMenor ${p.min == null ? "—" : brl(p.min)}, maior ${p.max == null ? "—" : brl(p.max)}\nVocê recebe cerca de ${p.recebe == null ? "—" : brl(p.recebe)}` }))] });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, b, classe, margem]); // eslint-disable-line react-hooks/exhaustive-deps
  return (<>
    <ul className="grafico-legenda">
      <li><i className="traco" style={{ borderTop: "10px solid var(--serie-2)", opacity: 0.3 }} />Menor a maior do dia</li>
      <li><i className="traco traco-2" style={{ borderTopStyle: "solid" }} />Mais comum</li>
      <li><i className="traco" style={{ borderTopColor: "var(--serie-3)" }} />Você recebe (estimativa)</li>
    </ul>
    <div ref={caixa} className="grafico-area" role="img" aria-label={`Boletim de São Paulo, ${b.produto} ${classe}: faixa de preço do dia e preço mais comum, em R$ por ${unidade}`} />
  </>);
}
