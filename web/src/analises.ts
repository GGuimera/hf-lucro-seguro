// Port of the maths in painel/analises.py and agro_calc.indices. Series are row-based like pandas (gaps are not filled),
// except the season index, which first puts the series on a full monthly calendar (pandas asfreq).
export type Serie = { meses: string[]; precos: number[] };

const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** Linear-interpolation quantile (numpy/pandas default). */
export function quantil(v: number[], q: number) {
  const s = [...v].sort((a, b) => a - b), h = (s.length - 1) * q, i = Math.floor(h);
  return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i];
}
/** pandas rolling(n) over rows [i-antes, i+depois], NaN-aware, with min_periods. */
function janela(v: (number | null)[], antes: number, depois: number, minimo: number, f: (w: number[]) => number) {
  return v.map((_, i) => {
    const w = v.slice(Math.max(0, i - antes), i + depois + 1).filter((x): x is number => x != null);
    return w.length >= minimo ? f(w) : null; // windows cut at the edges just hold fewer values, as in pandas
  });
}
const somaMes = (m: string, k: number) => { const [a, b] = m.split("-").map(Number), t = a * 12 + b - 1 + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

/** Trailing 12-month mean and 10%/90% band (needs 12 full rows, like s.rolling(12)). */
export const faixa12 = (s: Serie) => ({
  m12: janela(s.precos, 11, 0, 12, media),
  p10: janela(s.precos, 11, 0, 12, (w) => quantil(w, 0.1)),
  p90: janela(s.precos, 11, 0, 12, (w) => quantil(w, 0.9)),
});
/** Centred trend: rolling(12, center=True, min_periods=6) covers rows [i-6, i+5]. */
export const tendencia = (s: Serie) => janela(s.precos, 6, 5, 6, media);

/** Season index per month 1..12 (agro_calc.indices): mean of price / centred 2×12 moving average, normalised to 1. */
export function indiceEpoca(s: Serie) {
  const cal: string[] = [], v: (number | null)[] = [], pos = new Map(s.meses.map((m, i) => [m, i]));
  for (let m = s.meses[0]; m <= s.meses[s.meses.length - 1]; m = somaMes(m, 1)) { cal.push(m); v.push(pos.has(m) ? s.precos[pos.get(m)!] : null); }
  const mm1 = janela(v, 6, 5, 10, media);
  const mm = mm1.map((x, i) => { const w = [mm1[i - 1], x].filter((y): y is number => y != null); return w.length ? media(w) : null; });
  const porMes: number[][] = Array.from({ length: 12 }, () => []);
  cal.forEach((m, i) => { if (v[i] != null && mm[i] != null) porMes[Number(m.slice(5)) - 1].push(v[i]! / mm[i]!); });
  const medias = porMes.map((r) => (r.length ? media(r) : null)), validas = medias.filter((x): x is number => x != null), geral = media(validas);
  return medias.map((x) => (x == null ? null : x / geral));
}

export function risco(s: Serie, limite: number) {
  const p = s.precos, lr = p.slice(1).map((x, i) => Math.log(x / p[i])), ml = media(lr);
  const vol = Math.sqrt(lr.reduce((a, x) => a + (x - ml) ** 2, 0) / (lr.length - 1)) * Math.sqrt(12);
  let pico = -Infinity, pior = 0;
  for (const x of p) { pico = Math.max(pico, x); pior = Math.min(pior, x / pico - 1); }
  return { vol, pior: pior * 100, chance: (p.filter((x) => x < limite).length / p.length) * 100 };
}

/** M.preco_empate: Ceasa price that only covers the cost. */
export const precoEmpate = (desconto: number, prodT: number, perda: number, custoHa: number) => {
  const vendavel = prodT * 1000 * (1 - perda) * (1 - desconto);
  return vendavel > 0 ? custoHa / vendavel : NaN;
};
