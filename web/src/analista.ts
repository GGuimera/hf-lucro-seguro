// Shared by the Analista pages: one statistical test row and its number formats.
export type Teste = { n: number; rho: number; p: number; q: number | null; ext: number | null; ext_n: number | null; resto: number | null; ini: string; fim: string; k: number };
export const pct = (v: number | null, c = 0) => { if (v == null) return "Sem dado"; const a = Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: c }); return `${/^[0,]+$/.test(a) ? "" : v > 0 ? "+" : "−"}${a}%`; };
export const n2 = (v: number, c = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
export const acaso = (v: number | null) => (v == null ? "Sem dado" : `${Math.round(v * 100)}%`);
