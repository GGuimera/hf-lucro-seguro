// Data published daily by coleta/exportar_web.py. Only real prices; missing months simply do not appear.
export type Serie = { unidade: string; meses: string[]; precos: (number | null)[] };
export type Cultura = {
  produto: string; nome: string; indice: (number | null)[]; confianca: "Alta" | "Média" | "Baixa";
  fonte: string; anos: number; calendarios: Record<string, string>;
  ciclo_dias: { verao: number; inverno: number }; precos: Record<string, Serie>;
};
export type Resumo = { atualizado_em: string; ultimo_mes: string; culturas: Cultura[] };

export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];
// Region (planting calendar) -> market whose price the producer usually follows.
export const REGIOES: Record<string, string> = {
  "Cerrado de altitude (MG)": "Ceasa BH", "Serra fria (MG/RJ)": "Ceasa BH", "Planalto (SP e geral)": "Ceagesp SP",
};

let cache: Promise<Resumo> | null = null;
export function carregarResumo(): Promise<Resumo> {
  cache ??= fetch(`${import.meta.env.BASE_URL}dados/resumo.json`).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  return cache;
}

export type Nivel = "alto" | "normal" | "baixo";
export const nivel = (i: number | null): Nivel | null => (i == null ? null : i >= 1.1 ? "alto" : i <= 0.9 ? "baixo" : "normal");

/** Month numbers (0-11) whose seasonal index is high, written as ranges: "fev a mai". */
export function mesesTexto(meses: number[]): string {
  if (!meses.length) return "";
  const grupos: number[][] = [];
  for (const m of [...meses].sort((a, b) => a - b)) {
    const g = grupos.at(-1);
    g && m === g.at(-1)! + 1 ? g.push(m) : grupos.push([m]);
  }
  // join december-january across the year end
  if (grupos.length > 1 && grupos[0][0] === 0 && grupos.at(-1)!.at(-1) === 11) grupos.unshift([...grupos.pop()!, ...grupos.shift()!]);
  const partes = grupos.map((g) => (g.length === 1 ? MESES[g[0]] : `${MESES[g[0]]} a ${MESES[g.at(-1)!]}`));
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0];
}

const ordem = (m: string) => { const [a, b] = m.split("-").map(Number); return a * 12 + b - 1; };
export const mesCurto = (m: string) => { const [a, b] = m.split("-"); return `${MESES[Number(b) - 1]}/${a}`; };

/** Last real price of a market, and whether it is too old (more than 2 months before the newest data). */
export function ultimoPreco(s: Serie | undefined, ultimoMes: string) {
  if (!s) return null;
  for (let i = s.precos.length - 1; i >= 0; i--) {
    const v = s.precos[i];
    if (v != null) return { valor: v, mes: s.meses[i], unidade: s.unidade, antigo: ordem(ultimoMes) - ordem(s.meses[i]) > 2 };
  }
  return null;
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
