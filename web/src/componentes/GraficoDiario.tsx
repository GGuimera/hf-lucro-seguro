import * as Plot from "@observablehq/plot";
import { useEffect, useRef, useState } from "react";
import { brl, MESES, type Mercado } from "../dados";
import { base, rotuloFinal, token, useLargura, useMargem } from "./grafico/base";
import "./grafico.css";
import "./pacote.css"; // .chip

type Ponto = { data: Date; preco: number };
const DIA = 864e5;
const dataCurta = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" });

/** Daily prices: one dot per day (blue), 4-week average (orange), farmgate estimate on the average (green). */
export function GraficoDiario({ mercado, unidade }: { mercado: Mercado; unidade: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  const [tudo, setTudo] = useState(false);
  const fator = 1 - margem / 100;

  const inicio = Date.parse(`${mercado.diario.inicio}T00:00:00Z`);
  const dias: Ponto[] = mercado.diario.dias.flatMap((d, i) => {
    const p = mercado.diario.precos[i];
    return p == null ? [] : [{ data: new Date(inicio + d * DIA), preco: p }];
  });
  // 28-day trailing mean, recomputed only where at least 5 days had a price
  const media: Ponto[] = dias.flatMap((p, i) => {
    const janela = [];
    for (let j = i; j >= 0 && p.data.getTime() - dias[j].data.getTime() < 28 * DIA; j--) janela.push(dias[j].preco);
    return janela.length >= 5 ? [{ data: p.data, preco: janela.reduce((a, b) => a + b, 0) / janela.length }] : [];
  });
  const fim = dias.at(-1)?.data.getTime() ?? 0;
  const corte = tudo ? 0 : fim - 365 * DIA;
  const vDias = dias.filter((p) => p.data.getTime() >= corte);
  const vMedia = media.filter((p) => p.data.getTime() >= corte);
  const vProd = vMedia.map((p) => ({ data: p.data, preco: p.preco * fator }));

  useEffect(() => {
    const el = caixa.current;
    if (!el || !largura || vMedia.length < 2) return;
    const c1 = token("--serie-1"), c2 = token("--serie-2"), c3 = token("--serie-3");
    const grafico = Plot.plot({
      ...base(largura),
      x: { type: "utc", label: null, ticks: largura < 480 ? 4 : 8,
        // pt-BR months, year only on January or the first tick: "jan/25", "fev", "mar"
        tickFormat: (d: Date, i: number) => `${MESES[d.getUTCMonth()]}${d.getUTCMonth() === 0 || i === 0 ? `/${String(d.getUTCFullYear()).slice(2)}` : ""}` },
      marks: [
        Plot.dot(vDias, { x: "data", y: "preco", r: 2, fill: c2, fillOpacity: 0.45 }),
        Plot.line(vMedia, { x: "data", y: "preco", stroke: c1, strokeWidth: 2.5 }),
        Plot.line(vProd, { x: "data", y: "preco", stroke: c3, strokeWidth: 2.5 }),
        ...rotuloFinal(vProd.at(-1)!, "data", "preco", c3, true),
        ...rotuloFinal(vMedia.at(-1)!, "data", "preco", c1),
        Plot.tip(vDias, Plot.pointerX({ x: "data", y: "preco", title: (d: Ponto) => `${dataCurta(d.data)}: ${brl(d.preco)}/${unidade}` })),
      ],
    });
    el.replaceChildren(grafico);
    return () => grafico.remove();
  }, [largura, mercado, margem, tudo]); // eslint-disable-line react-hooks/exhaustive-deps

  const ultimo = dias.at(-1);
  return (
    <figure className="grafico" aria-label={`Preço dia a dia: ${mercado.nome}`}>
      <figcaption>
        <h2 className="grafico-titulo">Dia a dia: {mercado.nome}</h2>
        <ul className="grafico-legenda">
          <li><i className="ponto" />Preço de cada dia</li>
          <li><i className="traco traco-1" />Média de 4 semanas</li>
          <li><i className="traco traco-3" />Você recebe (estimativa, menos {margem}%)</li>
        </ul>
      </figcaption>
      <div className="alternar" role="group" aria-label="Período do gráfico">
        <button type="button" className="chip" aria-pressed={!tudo} onClick={() => setTudo(false)}>12 meses</button>
        <button type="button" className="chip" aria-pressed={tudo} onClick={() => setTudo(true)}>Tudo</button>
      </div>
      {vMedia.length < 2 && <p className="grafico-vazio">Poucos dias com preço neste mercado no período.</p>}
      <div ref={caixa} className="grafico-area" hidden={vMedia.length < 2} role="img" aria-label={`Preço em R$ por ${unidade}, dia a dia`} />
      {ultimo && <p className="grafico-nota">Último dia com preço: {dataCurta(ultimo.data)}. {vDias.length} dias no período.</p>}
    </figure>
  );
}
