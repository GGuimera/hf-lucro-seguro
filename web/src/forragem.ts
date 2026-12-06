// Hydroponic fodder viability: browser port of painel/forragem_calc.py (same constants and formulas).

export const TIERS: Record<number, string> = { 1: "Básico", 2: "Intermediário", 3: "Avançado" };
const TRAY_M2 = 0.375, TRAYS_PER_RACK = 10, RACK_FLOOR_M2 = 1.0;
const AC_M2 = 25, FAN_M2 = 100, SENSOR_M2 = 50;
const WATER_L_PER_KG = 1.5, SOAK_L_PER_KG_SEED = 2.0, LABOR_H_FIXED = 0.5, LABOR_H_PER_TRAY = 0.02;
const RISK_WEIGHTS = { price: 20, season: 10, news: 10, enso: 10, climate: 15, quality: 15, finance: 20 };
const EXISTING_CATEGORIES = ["sala", "agua", "molho"];

export type Grao = { grain: string; name: string; seed_kg_m2: number; fresh_kg_per_kg_seed: number; cycle_days: number; dm_pct: number;
  cp_pct: number; tdn_pct: number; ndf_pct: number; price_code: string | null; risk_proxy: string; benefits: string; cautions: string;
  preco_kg: number; fonte_preco: string; ref_preco: string };
export type Animal = { animal: string; name: string; weight_kg: number; dmi_pct_bw: number; max_fodder_pct_dm: number; cp_need_pct: number; benefits: string; cautions: string };
export type Alimento = { feed: string; name: string; dm_pct: number; cp_pct: number; price_kg: number; price_code: string | null };
export type Peca = { item: string; name: string; category: string; tier: number; exclusive: string; scale: string; price: number;
  kwh_day: number; life_years: number; source: string; price_date: string };
export type Tamanho = ReturnType<typeof tamanho>;

export function tabelaGraos(gs: Grao[]) {
  return gs.map((t) => {
    const dm = t.fresh_kg_per_kg_seed * t.dm_pct / 100;
    return { ...t, dm_kg: dm, dm_loss: (1 - dm / 0.88) * 100, fresco_m2_ano: t.seed_kg_m2 * t.fresh_kg_per_kg_seed * 365 / t.cycle_days, por_kg_ms: t.preco_kg / dm };
  });
}

export function tamanho(g: Grao, a: Animal, cabecas: number, dieta: number, sobra = 0, perda = 0) {
  const fed_dm = cabecas * a.weight_kg * a.dmi_pct_bw / 100 * dieta / 100;
  const fed_fresh = fed_dm / (g.dm_pct / 100);
  const produced = fed_fresh + sobra;
  const seed = produced / (g.fresh_kg_per_kg_seed * (1 - perda / 100));
  const trays_day = seed > 0 ? Math.ceil(seed / (g.seed_kg_m2 * TRAY_M2)) : 0;
  const trays = trays_day * g.cycle_days, racks = Math.ceil(trays / TRAYS_PER_RACK);
  return { fed_dm, fed_fresh, produced, seed, trays_day, trays, racks, area: racks * RACK_FLOOR_M2 };
}

/** Start-up calendar: day 1 soak, day 2 sow, first harvest cycle+2, then every day. */
export function calendario(ciclo: number, t: Tamanho) {
  return Array.from({ length: 2 * ciclo + 2 }, (_, i) => {
    const d = i + 1, colhe = d >= ciclo + 2;
    return { dia: d, molho: t.seed, planta: d >= 2 ? t.trays_day : 0, colhe_bandejas: colhe ? t.trays_day : 0, colhe_kg: colhe ? t.produced : 0 };
  });
}

/** Items of a tier: everything up to it; in exclusive categories only the most advanced option. */
export function preset(ps: Peca[], tier: number) {
  const p = ps.filter((x) => x.tier <= tier);
  const melhor: Record<string, Peca> = {};
  for (const x of p.filter((x) => x.exclusive === "yes")) if (!melhor[x.category] || x.tier > melhor[x.category].tier) melhor[x.category] = x;
  return p.filter((x) => x.exclusive !== "yes" || melhor[x.category] === x).map((x) => x.item);
}

/** Bill of materials scaled to the system; prices already in today's R$ (export applied IPCA). */
export function conta(ps: Peca[], escolhidas: string[], t: Tamanho, existente = 0) {
  const area = Math.ceil(t.area);
  const qtd: Record<string, number> = { tray: t.trays + t.trays_day, rack: t.racks, m2: area, unit: 1,
    ac: Math.ceil(area / AC_M2), fan: Math.ceil(area / FAN_M2), sensor: Math.ceil(area / SENSOR_M2) };
  return ps.filter((p) => escolhidas.includes(p.item)).map((p) => {
    const price = EXISTING_CATEGORIES.includes(p.category) ? p.price * (1 - existente / 100) : p.price, qty = qtd[p.scale] ?? 0;
    return { ...p, price, qty, total: price * qty, kwh_total: p.kwh_day * qty, depr_ano: (price * qty) / p.life_years };
  });
}

export const leiteMes = (vacas: number, ganho: number, preco: number) => 30 * vacas * ganho * preco;

/** Monthly cash from selling or renting out the system (each unit costs unitCost); rent starts the month after install. */
export function negocio(modelo: string, clientesAno: number, valor: number, custoUnidade: number, meses: number) {
  const novos = clientesAno / 12;
  if (modelo === "vender") return Array(meses).fill(novos * (valor - custoUnidade));
  if (modelo === "alugar") return Array.from({ length: meses }, (_, i) => i * novos * valor - novos * custoUnidade);
  return Array(meses).fill(0);
}

export function recursos(t: Tamanho, kwh: number) {
  return { agua: t.produced * WATER_L_PER_KG + t.seed * SOAK_L_PER_KG_SEED, kwh, trabalho: t.trays_day ? LABOR_H_FIXED + t.trays_day * LABOR_H_PER_TRAY : 0 };
}

export function custosMes(t: Tamanho, r: ReturnType<typeof recursos>, semente: number, tarifa: number, aguaM3: number, salario: number, nutrientes = 0) {
  return { seed: 30 * t.seed * semente, energy: 30 * r.kwh * tarifa, water: 30 * r.agua / 1000 * aguaM3, labor: 30 * r.trabalho * salario, nutrients: nutrientes };
}
export type Custos = ReturnType<typeof custosMes>;

export function comparacao(fs: Alimento[], nome: string, precoKg: number, dm: number, cp: number) {
  return [...fs.map((f) => ({ ...f, sua: false })), { feed: "FODDER", name: nome, dm_pct: dm, cp_pct: cp, price_kg: precoKg, price_code: null, sua: true }]
    .map((f) => ({ ...f, ms: f.price_kg / (f.dm_pct / 100), pb: f.price_kg / (f.dm_pct / 100) / (f.cp_pct / 100) }));
}

const taxaMes = (ano: number) => (1 + ano) ** (1 / 12) - 1;
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const vpl = (fl: number[], r: number) => soma(fl.map((f, i) => f / (1 + r) ** i));

/** Monthly cash flow, month 0 = investment; income/opex may vary per month. */
export function fluxo(capex: number, opex: number, economia: number, vendas: number[], meses = 36, taxaAno = 0.12, rampaDias = 0) {
  const renda = vendas.map((v) => economia + v);
  renda[0] *= 1 - Math.min(rampaDias, 30) / 30;
  const fl = [-capex, ...renda.map((r) => r - opex)];
  const acum: number[] = []; fl.reduce((s, f) => (acum.push(s + f), s + f), 0);
  const pay = acum.findIndex((c) => c >= 0);
  return { fl, acum, payback: pay < 0 ? null : pay, vpl: vpl(fl, taxaMes(taxaAno)), tir: tirAno(fl) };
}

function tirAno(fl: number[]) {
  const f = (r: number) => vpl(fl, r);
  let lo = -0.99, hi = 10, mid = 0;
  if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { mid = (lo + hi) / 2; if (f(lo) * f(mid) > 0) lo = mid; else hi = mid; }
  return (1 + mid) ** 12 - 1;
}

export function sementeEmpate(c: Custos, economia: number, vendas: number, sementeKg: number) {
  const outros = c.energy + c.water + c.labor + c.nutrients;
  return sementeKg ? (economia + vendas - outros) / (30 * sementeKg) : NaN;
}

/** Seeded random numbers, so a scenario run is the same every time it is opened. */
function rng(semente: number) {
  return () => { semente |= 0; semente = (semente + 0x6d2b79f5) | 0; let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pctil = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b), k = (s.length - 1) * p / 100, f = Math.floor(k);
  return f + 1 < s.length ? s[f] + (s[f + 1] - s[f]) * (k - f) : s[f]; };

/** Monte Carlo: seed cost follows resampled real monthly returns of the price series (last 10 years).
 *  shortcut: different random draws than numpy, so p10/p50/p90 differ a little from the Streamlit page. */
export function cenarios(serie: number[], c: Custos, economia: number, vendas: number[], capex: number, segue: boolean, meses = 36, taxaAno = 0.12, rampaDias = 0, n = 2000) {
  const lg = serie.filter((v) => v > 0).map(Math.log), ret = lg.slice(1).map((v, i) => v - lg[i]);
  const sorte = rng(42), r = taxaMes(taxaAno), outros = c.energy + c.water + c.labor + c.nutrients;
  const vpls: number[] = [], pays: number[] = [], leque: number[][] = Array.from({ length: meses }, () => []);
  for (let s = 0; s < n; s++) {
    let fator = 1, acum = -capex, v = -capex, pay = -1;
    for (let m = 0; m < meses; m++) {
      fator *= Math.exp(ret[Math.floor(sorte() * ret.length)]);
      let renda = (segue ? economia * fator : economia) + vendas[m];
      if (m === 0) renda *= 1 - Math.min(rampaDias, 30) / 30;
      const f = renda - (outros + c.seed * fator);
      acum += f; v += f / (1 + r) ** (m + 1);
      if (pay < 0 && acum >= 0) pay = m + 1;
      leque[m].push(c.seed * fator);
    }
    vpls.push(v); pays.push(pay);
  }
  return { vpl: { p10: pctil(vpls, 10), p50: pctil(vpls, 50), p90: pctil(vpls, 90) },
    nunca: pays.filter((p) => p < 0).length / n * 100, prejuizo: vpls.filter((v) => v < 0).length / n * 100,
    leque: leque.map((xs, i) => ({ mes: i + 1, p10: pctil(xs, 10), p50: pctil(xs, 50), p90: pctil(xs, 90) })) };
}

/** Hot/cold day shares left after the climate gear; yield loss % from those days. */
export function exposicao(quente: number, frio: number, escolhidas: string[]) {
  if (escolhidas.includes("AR_COND")) return { q: 0, f: 0, perda: 0 };
  const q = quente * (escolhidas.includes("EXAUSTOR") ? 0.5 : 1), f = frio * (escolhidas.includes("ISOLAMENTO") ? 0.5 : 1);
  return { q, f, perda: q * 30 + f * 20 };
}
export const perdaTotal = (qualidade: number, clima: number) => (1 - (1 - qualidade / 100) * (1 - clima / 100)) * 100;

const corta = (v: number | null) => (v == null || isNaN(v) ? 50 : Math.min(100, Math.max(0, v)));
/** 0-100 per factor (higher = riskier) and their weighted mean. */
export function risco(vol: number, epoca: number, nNoticias: number, oni: number | null, perdaClima: number, perdaQual: number, payback: number | null) {
  const partes = { price: corta((vol - 0.1) / 0.3 * 100), season: corta(epoca * 100), news: corta(nNoticias * 15),
    enso: corta(oni == null ? null : Math.abs(oni) * 100), climate: corta(perdaClima * 5), quality: corta(perdaQual * 2.5),
    finance: payback == null ? 100 : corta((payback - 6) / 30 * 100) };
  const total = soma(Object.entries(RISK_WEIGHTS).map(([k, w]) => partes[k as keyof typeof partes] * w)) / soma(Object.values(RISK_WEIGHTS));
  return { total, partes };
}
