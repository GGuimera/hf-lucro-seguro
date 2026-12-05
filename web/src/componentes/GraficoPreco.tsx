import * as Plot from "@observablehq/plot";
import { useEffect, useRef, useState } from "react";
import { brl, MESES, type Serie } from "../dados";
import "./grafico.css";

const ATUAL = "atual";
const ANTES = "antes";
type Linha = { i: number; mes: string; serie: string; preco: number | null };

const anterior = (m: string, k: number) => {
  const [a, b] = m.split("-").map(Number);
  const t = a * 12 + (b - 1) - k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
const rotulo = (m: string) => { const [a, b] = m.split("-"); return `${MESES[Number(b) - 1]}/${a.slice(2)}`; };

/** Two 12-month windows on one calendar axis; a month with no price stays a gap (null), never joined. */
function montar(s: Serie): Linha[] {
  const valor = new Map(s.meses.map((m, i) => [m, s.precos[i]]));
  const fim = s.meses.at(-1)!;
  return Array.from({ length: 12 }, (_, i) => anterior(fim, 11 - i)).flatMap((m, i) => [
    { i, mes: m, serie: ATUAL, preco: valor.get(m) ?? null },
    { i, mes: anterior(m, 12), serie: ANTES, preco: valor.get(anterior(m, 12)) ?? null },
  ]);
}

const token = (nome: string) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

export function GraficoPreco({ serie, titulo }: { serie: Serie; titulo: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const linhas = montar(serie);
  const atuais = linhas.filter((l) => l.serie === ATUAL && l.preco != null);
  const eixo = linhas.filter((l) => l.serie === ATUAL).map((l) => rotulo(l.mes));
  const nomeAtual = `12 meses até ${eixo[11]}`, nomeAntes = "Os 12 meses anteriores";

  useEffect(() => {
    const el = caixa.current!;
    const ro = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = caixa.current;
    if (!el || !largura || atuais.length < 3) return;
    const c1 = token("--serie-1"), c2 = token("--serie-2"), texto = token("--tinta-2");
    const ultimo = atuais.at(-1)!;
    const grafico = Plot.plot({
      width: largura, height: 210, marginLeft: 46, marginRight: 12, marginTop: 24,
      style: { fontFamily: token("--f-texto"), fontSize: "14px", color: texto, background: "transparent" },
      x: { domain: [0, 11], ticks: largura < 480 ? [0, 3, 6, 9, 11] : Array.from({ length: 12 }, (_, i) => i),
        tickFormat: (i: number) => eixo[i]?.split("/")[0], label: null },
      y: { grid: true, label: null, nice: true, zero: false, tickFormat: (v: number) => v.toLocaleString("pt-BR"), ticks: 4 },
      marks: [
        Plot.line(linhas.filter((l) => l.serie === ANTES), { x: "i", y: "preco", stroke: c2, strokeWidth: 2, strokeDasharray: "5,4", curve: "linear" }),
        Plot.line(linhas.filter((l) => l.serie === ATUAL), { x: "i", y: "preco", stroke: c1, strokeWidth: 2.5, curve: "linear" }),
        Plot.dot([ultimo], { x: "i", y: "preco", r: 5, fill: c1, stroke: token("--papel"), strokeWidth: 2 }),
        Plot.text([ultimo], { x: "i", y: "preco", text: (d: Linha) => brl(d.preco!), dy: -14, textAnchor: "end", fill: token("--tinta"), fontWeight: 700 }),
        Plot.tip(linhas.filter((l) => l.preco != null), Plot.pointerX({ x: "i", y: "preco",
          title: (d: Linha) => `${d.serie === ATUAL ? "" : "Ano anterior, "}${rotulo(d.mes)}: ${brl(d.preco!)}/${serie.unidade}` })),
      ],
    });
    el.replaceChildren(grafico);
    return () => grafico.remove();
  }, [largura, serie]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <figure className="grafico" aria-label={titulo}>
      <figcaption>
        <h2 className="grafico-titulo">{titulo}</h2>
        <ul className="grafico-legenda">
          <li><i className="traco traco-1" />{nomeAtual}</li>
          <li><i className="traco traco-2" />{nomeAntes}</li>
        </ul>
      </figcaption>
      {atuais.length < 3 && <p className="grafico-vazio">Poucos meses com preço neste mercado no último ano.</p>}
      <div ref={caixa} className="grafico-area" hidden={atuais.length < 3} role="img" aria-label={`Preço em R$ por ${serie.unidade}, mês a mês`} />
      <details className="grafico-tabela">
        <summary>Ver números</summary>
        <table>
          <thead><tr><th scope="col">Mês</th><th scope="col">{nomeAtual}</th><th scope="col">Antes</th></tr></thead>
          <tbody>{Array.from({ length: 12 }, (_, i) => {
            const [a, b] = [linhas[i * 2], linhas[i * 2 + 1]];
            return <tr key={i}><th scope="row">{MESES[Number(a.mes.split("-")[1]) - 1]}</th>
              <td>{a.preco != null ? brl(a.preco) : "Sem dado"}</td><td>{b.preco != null ? brl(b.preco) : "Sem dado"}</td></tr>;
          })}</tbody>
        </table>
      </details>
    </figure>
  );
}
