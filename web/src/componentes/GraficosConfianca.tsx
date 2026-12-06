import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl, mesCurto } from "../dados";
import { base, rotuloFinal, token, useLargura, useMargem } from "./grafico/base";
import "./grafico.css";

type P = { x: Date; mes: string; preco: number };
const dt = (m: string) => new Date(`${m}-15T00:00:00Z`);

/** Garlic in MG: Ceasa BH (orange), what the producer was really paid (blue, dashed), the slider estimate (green). */
export function ProdutorCeasa({ meses, ceasa, produtor }: { meses: string[]; ceasa: number[]; produtor: number[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  useEffect(() => {
    if (!caixa.current || !largura) return;
    const c1 = token("--serie-1"), c2 = token("--serie-2"), c3 = token("--serie-3");
    const pc: P[] = meses.map((m, i) => ({ x: dt(m), mes: m, preco: ceasa[i] }));
    const pr: P[] = meses.map((m, i) => ({ x: dt(m), mes: m, preco: produtor[i] }));
    const est: P[] = pc.map((p) => ({ ...p, preco: p.preco * (1 - margem / 100) }));
    const g = Plot.plot({
      ...base(largura),
      x: { type: "utc", label: null, ticks: largura < 480 ? 4 : 6, tickFormat: (d: Date) => mesCurto(d.toISOString().slice(0, 7)) },
      marks: [
        Plot.line(pc, { x: "x", y: "preco", stroke: c1, strokeWidth: 2.5 }),
        Plot.line(pr, { x: "x", y: "preco", stroke: c2, strokeWidth: 2.5, strokeDasharray: "5,4" }),
        Plot.line(est, { x: "x", y: "preco", stroke: c3, strokeWidth: 2.5 }),
        ...rotuloFinal(pc.at(-1)!, "x", "preco", c1),
        ...rotuloFinal(pr.at(-1)!, "x", "preco", c2, true),
        Plot.tip(pc, Plot.pointerX({ x: "x", y: "preco", title: (d: P) => {
          const i = meses.indexOf(d.mes);
          return `${mesCurto(d.mes)}\nCeasa: ${brl(ceasa[i])}\nProdutor recebeu: ${brl(produtor[i])}\nEstimativa (−${margem}%): ${brl(ceasa[i] * (1 - margem / 100))}`;
        } })),
      ],
    });
    caixa.current.replaceChildren(g);
    return () => g.remove();
  }, [largura, meses, ceasa, produtor, margem]);
  return <div ref={caixa} className="grafico-area" role="img" aria-label="Preço do alho em Minas: Ceasa BH, preço pago ao produtor e a estimativa" />;
}
