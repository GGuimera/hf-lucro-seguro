// Weather rules of painel/clima.py, in the browser: forecast summary, crop alerts and the region's normal.
import type { HistoricoClima, Limite, Polo, Previsao } from "./dados";

export const MODELOS: Record<string, string> = { ecmwf_ifs025: "Europeu", gfs_seamless: "Americano", icon_seamless: "Alemão" };
export type Dia = { data: string; tmax: number | null; tmin: number | null; chuva: number | null;
  faixa: { tmax: [number, number]; tmin: [number, number]; chuva: [number, number] } | null };

/** Live 16-day forecast of the 3 models (Open-Meteo, free, no key). Only the region's public coordinates leave the phone. */
export async function previsaoAoVivo(p: Polo): Promise<Previsao> {
  const q = new URLSearchParams({ latitude: String(p.lat), longitude: String(p.lon), daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    models: Object.keys(MODELOS).join(","), forecast_days: "16", timezone: "America/Sao_Paulo" });
  // weak rural signal: give up after 8 s and show the forecast saved by the daily routine
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = (await r.json()).daily;
  return Object.fromEntries(Object.keys(MODELOS).map((m) => [m, { datas: d.time, tmax: d[`temperature_2m_max_${m}`],
    tmin: d[`temperature_2m_min_${m}`], chuva: d[`precipitation_sum_${m}`] }]));
}

const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const validos = (v: (number | null | undefined)[]) => v.filter((x): x is number => x != null && !Number.isNaN(x));

/** One row per day: median of the models and the min-max between them. */
export function porDia(prev: Previsao): Dia[] {
  const ms = Object.values(prev);
  if (!ms.length) return [];
  return ms[0].datas.map((data, i) => {
    const col = (k: "tmax" | "tmin" | "chuva") => validos(ms.map((m) => m[k][i]));
    const [a, b, c] = [col("tmax"), col("tmin"), col("chuva")];
    const f = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)];
    return { data, tmax: a.length ? mediana(a) : null, tmin: b.length ? mediana(b) : null, chuva: c.length ? mediana(c) : null,
      faixa: a.length && b.length && c.length ? { tmax: f(a), tmin: f(b), chuva: f(c) } : null };
  });
}

// ---- history helpers: day-of-year windows of ±7 days, like janela_dias() in clima.py
const DIA = 864e5;
const doy = (t: number) => { const d = new Date(t); return Math.floor((t - Date.UTC(d.getUTCFullYear(), 0, 1)) / DIA) + 1; };
export type Hist = { t: number[]; doy: number[]; tmax: (number | null)[]; tmin: (number | null)[]; chuva: (number | null)[]; chuva3: (number | null)[] };
export function prepararHist(h: HistoricoClima): Hist | null {
  if (!h.inicio) return null;
  const ini = Date.parse(`${h.inicio}T00:00:00Z`);
  const t = h.chuva.map((_, i) => ini + i * DIA);
  const chuva3 = h.chuva.map((_, i) => i < 2 || [0, 1, 2].some((k) => h.chuva[i - k] == null) ? null : h.chuva[i]! + h.chuva[i - 1]! + h.chuva[i - 2]!);
  return { t, doy: t.map(doy), tmax: h.tmax, tmin: h.tmin, chuva: h.chuva, chuva3 };
}
const janela = (datas: string[]) => {
  const alvo = new Set<number>();
  for (const d of datas) { const x = doy(Date.parse(`${d}T00:00:00Z`)); for (let k = -7; k <= 7; k++) alvo.add(((x - 1 + k + 366) % 366) + 1); }
  return alvo;
};

/** Normal rain for the forecast days (mean per day x days) and normal minimum, 2000 onwards. */
export function normalDoPeriodo(h: Hist, datas: string[]) {
  const alvo = janela(datas);
  const ch = validos(h.chuva.filter((_, i) => alvo.has(h.doy[i]))), tm = validos(h.tmin.filter((_, i) => alvo.has(h.doy[i])));
  return { chuva: ch.length ? (ch.reduce((a, b) => a + b, 0) / ch.length) * datas.length : null,
    tmin: tm.length ? tm.reduce((a, b) => a + b, 0) / tm.length : null };
}

export type Alerta = { data: string; produto: string; nome: string; tipo: "geada" | "calor" | "chuva" | "chuva3";
  k: number; regra: string; min: number; max: number; freq: number | null };
export const TIPOS = { geada: "Geada", calor: "Calor forte", chuva: "Chuva forte", chuva3: "Chuva acumulada em 3 dias" };

/** Per crop and day: how many of the 3 models cross the crop's limit, and how often that happened here in the same season. */
export function alertas(prev: Previsao, produtos: string[], lim: Record<string, Limite>, h: Hist | null): Alerta[] {
  const ms = Object.values(prev);
  const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  // 3-day rain per model, only when the 3 days exist
  const c3 = ms.map((m) => m.chuva.map((_, i) => i < 2 || [0, 1, 2].some((k) => m.chuva[i - k] == null) ? null : m.chuva[i]! + m.chuva[i - 1]! + m.chuva[i - 2]!));
  const cache = new Map<string, number | null>();
  const freq = (col: keyof Omit<Hist, "t" | "doy">, abaixo: boolean, limite: number, data: string) => {
    if (!h) return null;
    const chave = `${col}${abaixo}${limite}${data.slice(5)}`;
    if (!cache.has(chave)) {
      const alvo = janela([data]);
      const s = validos(h[col].filter((_, i) => alvo.has(h.doy[i])));
      cache.set(chave, s.length ? s.filter((v) => (abaixo ? v <= limite : v >= limite)).length / s.length : null);
    }
    return cache.get(chave)!;
  };
  const out: Alerta[] = [];
  for (const prod of produtos) {
    const L = lim[prod];
    if (!L) continue;
    const testes = [
      ["geada", "tmin", true, L.geada, `mínima até ${n(L.geada)} °C`],
      ["calor", "tmax", false, L.calor, `máxima de ${n(L.calor)} °C ou mais`],
      ["chuva", "chuva", false, L.chuva, `${n(L.chuva)} mm ou mais no dia`],
      ["chuva3", "chuva3", false, L.chuva3, `${n(L.chuva3)} mm ou mais em 3 dias`],
    ] as const;
    for (const [tipo, col, abaixo, limite, regra] of testes) {
      ms[0]?.datas.forEach((data, i) => {
        const vals = validos(ms.map((m, j) => (col === "chuva3" ? c3[j][i] : m[col][i])));
        const bate = vals.filter((v) => (abaixo ? v <= limite : v >= limite));
        if (bate.length) out.push({ data, produto: prod, nome: L.nome, tipo, k: bate.length, regra, min: Math.min(...bate), max: Math.max(...bate),
          freq: freq(col, abaixo, limite, data) });
      });
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || b.k - a.k);
}

/** Month-by-month normal of the region: years with 360+ days only, like clima.py. */
export function normalMensal(h: Hist) {
  const anos = new Map<number, number>();
  h.t.forEach((t, i) => h.chuva[i] != null && anos.set(new Date(t).getUTCFullYear(), (anos.get(new Date(t).getUTCFullYear()) ?? 0) + 1));
  const ok = new Set([...anos].filter(([, n]) => n >= 360).map(([a]) => a));
  const acc = new Map<string, { chuva: number; tmin: number[]; tmax: number[]; geada: number }>();
  h.t.forEach((t, i) => {
    const d = new Date(t), a = d.getUTCFullYear();
    if (!ok.has(a)) return;
    const k = `${a}-${d.getUTCMonth()}`;
    const r = acc.get(k) ?? { chuva: 0, tmin: [], tmax: [], geada: 0 };
    r.chuva += h.chuva[i] ?? 0;
    if (h.tmin[i] != null) { r.tmin.push(h.tmin[i]!); if (h.tmin[i]! <= 3) r.geada++; }
    if (h.tmax[i] != null) r.tmax.push(h.tmax[i]!);
    acc.set(k, r);
  });
  const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const meses = Array.from({ length: 12 }, (_, m) => {
    const rs = [...acc].filter(([k]) => k.endsWith(`-${m}`)).map(([, r]) => r);
    return { mes: m, chuva: media(rs.map((r) => r.chuva)), tmin: media(rs.map((r) => media(r.tmin))), tmax: media(rs.map((r) => media(r.tmax))),
      geada: media(rs.map((r) => r.geada)) };
  });
  const lista = [...ok].sort();
  return { meses, anos: lista.length, de: lista[0], ate: lista.at(-1) };
}
