import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { brl, MESES, type Serie } from "../dados";
import { base, rotuloFinal, token, useLargura, useMargem } from "./grafico/base";
import { ControleMargem } from "./grafico/ControleMargem";
import "./grafico.css";

const ATUAL = "atual";
const ANTES = "antes";
const PRODUTOR = "produtor"; // estimate, not a collected price
type Linha = { i: number; mes: string; serie: string; preco: number | null };

const anterior = (m: string, k: number) => {
  const [a, b] = m.split("-").map(Number);
  const t = a * 12 + (b - 1) - k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
export const rotulo = (m: string) => { const [a, b] = m.split("-"); return `${MESES[Number(b) - 1]}/${a.slice(2)}`; };

/** Two 12-month windows on one calendar axis; a month with no price stays a gap (null), never joined. */
function montar(s: Serie): Linha[] {
  const valor = new Map(s.meses.map((m, i) => [m, s.precos[i]]));
  const fim = s.meses.at(-1)!;
  return Array.from({ length: 12 }, (_, i) => anterior(fim, 11 - i)).flatMap((m, i) => [
    { i, mes: m, serie: ATUAL, preco: valor.get(m) ?? null },
    { i, mes: anterior(m, 12), serie: ANTES, preco: valor.get(anterior(m, 12)) ?? null },
  ]);
}

/** Monthly price: last 12 months (orange), the 12 before (dashed blue), farmgate estimate (green). */
export function GraficoPreco({ serie, titulo, controle = true }: { serie: Serie; titulo: string; controle?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [margem] = useMargem();
  const fator = 1 - margem / 100;
  const linhas = montar(serie);
  const atuais = linhas.filter((l) => l.serie === ATUAL && l.preco != null);
  const eixo = linhas.filter((l) => l.serie === ATUAL).map((l) => rotulo(l.mes));
  const nomeAtual = `12 meses até ${eixo[11]}`, nomeAntes = "Os 12 meses anteriores";
  const ultimoAtual = atuais.at(-1);

  useEffect(() => {
    const el = caixa.current;
    if (!el || !largura || atuais.length < 3) return;
    const c1 = token("--serie-1"), c2 = token("--serie-2"), c3 = token("--serie-3");
    const ultimo = atuais.at(-1)!;
    const produtor = linhas.filter((l) => l.serie === ATUAL).map((l) => ({ ...l, serie: PRODUTOR, preco: l.preco == null ? null : l.preco * fator }));
    const ultimoProd = { ...ultimo, serie: PRODUTOR, preco: ultimo.preco! * fator };
    const grafico = Plot.plot({
      ...base(largura),
      x: { domain: [0, 11], ticks: largura < 480 ? [0, 3, 6, 9, 11] : Array.from({ length: 12 }, (_, i) => i),
        tickFormat: (i: number) => eixo[i]?.split("/")[0], label: null },
      marks: [
        Plot.line(linhas.filter((l) => l.serie === ANTES), { x: "i", y: "preco", stroke: c2, strokeWidth: 2, strokeDasharray: "5,4", curve: "linear" }),
        Plot.line(linhas.filter((l) => l.serie === ATUAL), { x: "i", y: "preco", stroke: c1, strokeWidth: 2.5, curve: "linear" }),
        Plot.line(produtor, { x: "i", y: "preco", stroke: c3, strokeWidth: 2.5, curve: "linear" }),
        ...rotuloFinal(ultimoProd, "i", "preco", c3, true),
        ...rotuloFinal(ultimo, "i", "preco", c1),
        Plot.tip([...linhas, ...produtor].filter((l) => l.preco != null), Plot.pointerX({ x: "i", y: "preco",
          title: (d: Linha) => `${d.serie === ANTES ? "Ano anterior, " : d.serie === PRODUTOR ? "Você recebe (estimativa), " : "Ceasa, "}${rotulo(d.mes)}: ${brl(d.preco!)}/${serie.unidade}` })),
      ],
    });
    el.replaceChildren(grafico);
    return () => grafico.remove();
  }, [largura, serie, margem]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <figure className="grafico" aria-label={titulo}>
      <figcaption>
        <h2 className="grafico-titulo">{titulo}</h2>
        <ul className="grafico-legenda">
          <li><i className="traco traco-1" />{nomeAtual}</li>
          <li><i className="traco traco-2" />{nomeAntes}</li>
          <li><i className="traco traco-3" />Você recebe (estimativa, menos {margem}%)</li>
        </ul>
      </figcaption>
      {controle && <ControleMargem preco={ultimoAtual?.preco} quando={ultimoAtual && rotulo(ultimoAtual.mes)} unidade={serie.unidade} />}
      {atuais.length < 3 && <p className="grafico-vazio">Poucos meses com preço neste mercado no último ano.</p>}
      <div ref={caixa} className="grafico-area" hidden={atuais.length < 3} role="img" aria-label={`Preço em R$ por ${serie.unidade}, mês a mês`} />
      <details className="grafico-tabela">
        <summary>Ver números</summary>
        <table>
          <thead><tr><th scope="col">Mês</th><th scope="col">{nomeAtual}</th><th scope="col">Antes</th><th scope="col">Você recebe (est.)</th></tr></thead>
          <tbody>{Array.from({ length: 12 }, (_, i) => {
            const [a, b] = [linhas[i * 2], linhas[i * 2 + 1]];
            return <tr key={i}><th scope="row">{MESES[Number(a.mes.split("-")[1]) - 1]}</th>
              <td>{a.preco != null ? brl(a.preco) : "Sem dado"}</td><td>{b.preco != null ? brl(b.preco) : "Sem dado"}</td>
              <td>{a.preco != null ? brl(a.preco * fator) : "Sem dado"}</td></tr>;
          })}</tbody>
        </table>
      </details>
    </figure>
  );
}
