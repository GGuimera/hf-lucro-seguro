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

// Per-product prices (dados/precos/<slug>.json): daily for MG/RJ/SP/Brasil plus the monthly series of each market.
export type Mercado = { id: string; nome: string; uf: string;
  diario: { inicio: string; dias: number[]; precos: (number | null)[] }; mensal: { meses: string[]; precos: (number | null)[] } };
export type PrecosProduto = { produto: string; nome: string; slug: string; unidade: string; mercados: Mercado[] };
export type ItemIndice = { slug: string; nome: string; unidade: string };

const cacheProd = new Map<string, Promise<PrecosProduto>>();
const json = <T,>(arq: string): Promise<T> => fetch(`${import.meta.env.BASE_URL}dados/${arq}`).then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});
let cacheIndice: Promise<ItemIndice[]> | null = null;
export const carregarIndice = () => (cacheIndice ??= json<ItemIndice[]>("precos/indice.json"));
export function carregarProduto(slug: string) {
  if (!cacheProd.has(slug)) cacheProd.set(slug, json<PrecosProduto>(`precos/${slug}.json`));
  return cacheProd.get(slug)!;
}

// Weather (dados/clima/): producing regions, crop alert limits and news; one history + saved forecast file per region.
export type Polo = { polo: string; nome: string; municipio: string; uf: string; lat: number; lon: number; altitude: number;
  culturas: { produto: string; nome: string; participacao: number | null }[];
  noticias: { data: string; titulo: string; fonte: string; url: string; tipo: string; geral: boolean; conferida: boolean }[] };
export type Limite = { nome: string; geada: number; calor: number; chuva: number; chuva3: number };
export type Previsao = Record<string, { datas: string[]; tmax: (number | null)[]; tmin: (number | null)[]; chuva: (number | null)[] }>;
export type HistoricoClima = { inicio: string | null; tmax: (number | null)[]; tmin: (number | null)[]; chuva: (number | null)[];
  previsao: { coletado_em: string | null; modelos: Previsao } };
let cachePolos: Promise<{ polos: Polo[]; limites: Record<string, Limite> }> | null = null;
export const carregarPolos = () => (cachePolos ??= json("clima/polos.json"));
const cacheClima = new Map<string, Promise<HistoricoClima>>();
export function carregarClima(arq: string) {
  if (!cacheClima.has(arq)) cacheClima.set(arq, json<HistoricoClima>(`clima/${arq}.json`));
  return cacheClima.get(arq)!;
}

// News events with the measured price change after each one (dados/noticias.json, built by exportar_web.py).
export type ProdutoEvento = { produto: string; nome: string; efeito: number | null; raridade?: number | null; onde?: string;
  meses?: string[]; precos?: (number | null)[] };
export type Evento = { id: string; mes: string; tipo: string; titulo: string; url: string; fonte: string; resumo: string | null;
  imagem: string | null; produtos: ProdutoEvento[] };
let cacheEventos: Promise<Evento[]> | null = null;
export const carregarEventos = () => (cacheEventos ??= json<Evento[]>("noticias.json"));

/** Consecutive months from inicio; null months stay gaps (never interpolated). */
export const mesesDe = (inicio: string, valores: (number | null)[]) => {
  const [a, m] = inicio.split("-").map(Number);
  return valores.map((v, i) => { const d = new Date(Date.UTC(a, m - 1 + i, 15)); return { mes: d.toISOString().slice(0, 7), v }; });
};
