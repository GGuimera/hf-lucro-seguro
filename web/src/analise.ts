// Port of the user-input part of painel/analise.py and painel/modelo.py (preco_normal, esperado, lucro_ha, resumo_teste).
// Everything that does not depend on the user's numbers comes precomputed in analista/analise/<slug>.json.
import { precoEmpate } from "./analises";
export { precoEmpate };

type Metodo = { v: number; ref: string };
export type Normal = { un: string; m0: Metodo & { de: string; ate: string }; m1?: Metodo & { cres: number; ini: number }; m2?: Metodo & { ano: number } };
export type MesPlantio = { mes: number; plantio: string; colheita: string; ciclo: number; janela: number; meio: string; venda: number[]; R: Record<string, number>; epoca: number };
export type Cultura = {
  produto: string; nome: string; ciclo_txt: string; hoje: string; calendarios: Record<string, string>; ceasa_regiao: Record<string, string>;
  custo_ha: number; prod_t_ha: number; perda_tip: number; perda_ruim: number; meses: MesPlantio[]; normal: Record<string, Normal>;
  modelo: { fonte: string; anos: number[]; anos_completos: number; estabilidade: number | null; confiabilidade: number | null; confianca: string; indice: number[]; perfil: Record<string, (number | null)[]> };
};

const mesesEntre = (de: string, ate: string) => (Number(ate.slice(0, 4)) - Number(de.slice(0, 4))) * 12 + Number(ate.slice(5, 7)) - Number(de.slice(5, 7));
const mmaaaa = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
export const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** M.preco_normal: value at the sale month, its explanation, and every available method's value (to show the spread). */
export function precoNormal(n: Normal | undefined, metodo: number, meio: string, inflacao: number, nomes: string[]) {
  if (!n) return { v: NaN, txt: "sem dados nesta Ceasa", faixa: {} as Record<string, number> };
  const res: Record<number, [number, string]> = {};
  res[0] = [n.m0.v * (1 + inflacao) ** (mesesEntre(n.m0.ref, meio) / 12),
    `média sem época de ${mmaaaa(n.m0.de)} a ${mmaaaa(n.m0.ate)}, corrigida por ${n1(inflacao * 100)}% ao ano até ${mmaaaa(meio)}`];
  if (n.m2) res[2] = [n.m2.v * (1 + inflacao) ** (mesesEntre(n.m2.ref, meio) / 12), `média de ${n.m2.ano}, corrigida pela inflação até ${mmaaaa(meio)}`];
  if (n.m1) res[1] = [n.m1.v * n.m1.cres ** (mesesEntre(n.m1.ref, meio) / 12),
    `tendência de ${n.m1.ini}–${n.m1.ref.slice(0, 4)} (${(n.m1.cres - 1) * 100 > 0 ? "+" : ""}${n1((n.m1.cres - 1) * 100)}% ao ano), no nível desta Ceasa`];
  const faixa = Object.fromEntries(Object.entries(res).map(([k, [v]]) => [nomes[Number(k)], v]));
  if (res[metodo]) return { v: res[metodo][0], txt: res[metodo][1], faixa };
  const motivo = metodo === 1 ? "precisa de pelo menos 6 anos de série" : "precisa de um ano com pelo menos 10 meses de preço nesta Ceasa";
  return { v: res[0][0], txt: `${res[0][1]} (o método escolhido ${motivo}; usei o recomendado)`, faixa };
}

/** Trimmed mean: drops the best and worst year when there are 5 or more. */
export function esperado(R: number[]) {
  let v = [...R].sort((a, b) => a - b);
  if (v.length >= 5) v = v.slice(1, -1);
  return v.length ? media(v) : NaN;
}
export const lucroHa = (preco: number, desconto: number, prodT: number, perda: number, custo: number) => preco * (1 - desconto) * prodT * 1000 * (1 - perda) - custo;

/** Sign test: chance of winning k or more of n years by pure luck. */
export function chanceAcaso(k: number, n: number) {
  if (!n) return NaN;
  let s = 0, c = 1; // c = comb(n, i)
  for (let i = 0; i <= n; i++) { if (i >= k) s += c; c = (c * (n - i)) / (i + 1); }
  return s / 2 ** n;
}
export function quantil(v: number[], q: number) {
  const s = [...v].sort((a, b) => a - b), h = (s.length - 1) * q, i = Math.floor(h);
  return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i];
}
/** 90% bootstrap interval of the mean. Seeded, so it is stable, but its draws differ from numpy's (small differences). */
function intervalo(x: number[], vezes = 2000) {
  if (x.length < 3) return [NaN, NaN];
  let a = 42;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const medias = Array.from({ length: vezes }, () => { let s = 0; for (let i = 0; i < x.length; i++) s += x[Math.floor(rnd() * x.length)]; return s / x.length; });
  return [quantil(medias, 0.05), quantil(medias, 0.95)];
}
/** M.resumo_teste: verdict of the fair test from the year-by-year difference (positive = B better). */
export function resumoTeste(dif: Map<number, number>) {
  const anos = [...dif.keys()], v = [...dif.values()], n = v.length, k = v.filter((x) => x > 0).length;
  const [lo, hi] = intervalo(v);
  const p = n ? Math.min(1, 2 * chanceAcaso(Math.max(k, n - k), n)) : NaN;
  const veredito = n < 5 ? "Inconclusivo: poucos anos de histórico" : lo > 0 ? "B é melhor — diferença consistente" : hi < 0 ? "A é melhor — diferença consistente" : "Sem diferença clara entre A e B";
  let iExt = 0;
  v.forEach((x, i) => { if (Math.abs(x) > Math.abs(v[iExt])) iExt = i; });
  return { n, k, lo, hi, p, veredito, anoExt: anos[iExt], semExt: n > 2 ? media(v.filter((_, i) => i !== iExt)) : NaN };
}

/** Section 7: A = every planting month, B = the n best months chosen without the tested year (fair test). V[mes] = year → value. */
export function estrategias(V: Map<number, Map<number, number>>, boa: (m: number) => boolean, nMeses: number) {
  const cols = [...V.keys()], anos = [...new Set(cols.flatMap((m) => [...V.get(m)!.keys()]))].sort((a, b) => a - b);
  let cand = cols.filter(boa);
  if (cand.length < nMeses) cand = cols;
  const mediaLinha = (ano: number, ms: number[]) => { const x = ms.map((m) => V.get(m)!.get(ano)).filter((y): y is number => y != null); return x.length ? media(x) : NaN; };
  const melhores = (fora?: number) => cand.map((m) => { const x = [...V.get(m)!].filter(([a]) => a !== fora).map(([, y]) => y); return [m, x.length ? media(x) : -Infinity] as const; })
    .sort((a, b) => b[1] - a[1]).slice(0, nMeses).map(([m]) => m);
  const escolhidos = melhores(), contagem = new Map<number, number>();
  const A = new Map<number, number>(), B = new Map<number, number>(), vista = new Map<number, number>();
  for (const ano of anos) {
    const esc = melhores(ano);
    esc.forEach((m) => contagem.set(m, (contagem.get(m) ?? 0) + 1));
    const b = mediaLinha(ano, esc);
    if (Number.isNaN(b)) continue;
    B.set(ano, b); A.set(ano, mediaLinha(ano, cols)); vista.set(ano, mediaLinha(ano, escolhidos));
  }
  return { A, B, vista, escolhidos, contagem, dif: new Map([...B].map(([a, b]) => [a, b - A.get(a)!])) };
}
export function resumoSerie(m: Map<number, number>) {
  const v = [...m.values()], s = [...v].sort((a, b) => a - b), mu = media(v), h = s.length / 2;
  return { media: mu, mediana: s.length % 2 ? s[Math.floor(h)] : (s[h - 1] + s[h]) / 2, min: s[0], max: s[s.length - 1],
    positivos: v.filter((x) => x > 0).length, n: v.length, dp: Math.sqrt(v.reduce((a, x) => a + (x - mu) ** 2, 0) / (v.length - 1)) };
}
