import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl, mesCurto } from "../dados";
import { base, rotuloFinal, token, useLargura, useMargem } from "./grafico/base";
import "./grafico.css";

type P = { x: Date; mes: string; preco: number };
const dt = (m: string) => new Date(`${m}-15T00:00:00Z`);

/** Monthly price 12 months around an event (orange), farmgate estimate (green), the event month marked. */
export function GraficoEvento({ meses, precos, mesEvento, nome }: { meses: string[]; precos: (number | null)[]; mesEvento: string; nome: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  const pts: P[] = meses.flatMap((m, i) => (precos[i] == null ? [] : [{ x: dt(m), mes: m, preco: precos[i]! }]));
  useEffect(() => {
    if (!caixa.current || !largura || pts.length < 2) return;
    const c1 = token("--serie-1"), c3 = token("--serie-3"), fator = 1 - margem / 100;
    const prod = pts.map((p) => ({ ...p, preco: p.preco * fator }));
    const g = Plot.plot({
      ...base(largura), height: 200,
      x: { type: "utc", label: null, ticks: largura < 480 ? 4 : 6, tickFormat: (d: Date) => mesCurto(d.toISOString().slice(0, 7)) },
      marks: [
        Plot.ruleX([dt(mesEvento)], { stroke: token("--tinta"), strokeDasharray: "4,3" }),
        Plot.text([dt(mesEvento)], { x: (d) => d, frameAnchor: "top", text: () => "evento", dy: -14, fill: token("--tinta"), fontWeight: 700 }),
        Plot.line(pts, { x: "x", y: "preco", stroke: c1, strokeWidth: 2.5 }),
        Plot.line(prod, { x: "x", y: "preco", stroke: c3, strokeWidth: 2.5 }),
        ...rotuloFinal(prod.at(-1)!, "x", "preco", c3, true),
        ...rotuloFinal(pts.at(-1)!, "x", "preco", c1),
        Plot.tip(pts, Plot.pointerX({ x: "x", y: "preco", title: (d: P) => `${mesCurto(d.mes)}: ${brl(d.preco)}` })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, meses, precos, margem]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pts.length < 2) return <p className="grafico-vazio">Poucos meses com preço perto deste evento.</p>;
  return <div ref={caixa} className="grafico-area curto" role="img" aria-label={`Preço de ${nome} mês a mês, 12 meses antes e depois do evento`} />;
}
