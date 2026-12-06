// Shared rules for every price chart: same R$ axis, size, fonts, colours and end labels.
import * as Plot from "@observablehq/plot";
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { brl } from "../../dados";

export const ALTURA = 230;
export const token = (nome: string) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

/** Y axis in R$ for every chart: "R$ 2" or "R$ 2,50", 4 ticks, never forced to zero (prices never reach it). */
export const eixoY = () => ({
  grid: true, label: null, nice: true, zero: false, ticks: 4,
  tickFormat: (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }),
});

export const base = (largura: number) => ({
  width: largura, height: ALTURA, marginLeft: 58, marginRight: 14, marginTop: 26, marginBottom: 30,
  style: { fontFamily: token("--f-texto"), fontSize: "14px", color: token("--tinta-2"), background: "transparent" },
  y: eixoY(),
});

/** Dot plus price label at the end of a line; the paper outline keeps it readable over other lines. */
export function rotuloFinal<T>(ponto: T, x: string, y: string, cor: string, abaixo = false) {
  return [
    Plot.dot([ponto], { x, y, r: 5, fill: cor, stroke: token("--papel"), strokeWidth: 2 }),
    Plot.text([ponto], { x, y, text: (d: T) => brl((d as Record<string, number>)[y]), dy: abaixo ? 16 : -14, textAnchor: "end",
      fill: token("--tinta"), fontWeight: 700, stroke: token("--papel"), strokeWidth: 4 }),
  ];
}

export function useLargura(ref: RefObject<HTMLElement | null>) {
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, [ref]);
  return largura;
}

// Middleman share (5-30%), one value for every chart on every page, remembered on this device.
const lido = Number((() => { try { return localStorage.getItem("ps.margem"); } catch { return null; } })());
let margem = lido >= 5 && lido <= 30 ? lido : 15;
const ouvintes = new Set<() => void>();
export function useMargem(): [number, (n: number) => void] {
  const valor = useSyncExternalStore((cb) => { ouvintes.add(cb); return () => { ouvintes.delete(cb); }; }, () => margem);
  return [valor, (n) => {
    margem = n;
    try { localStorage.setItem("ps.margem", String(n)); } catch { /* private mode: keep it for this visit only */ }
    ouvintes.forEach((f) => f());
  }];
}

/** Same frame as the price charts for other measures (mm, °C): plain numbers with the unit on the axis ticks. */
export const baseMedida = (largura: number, unidade: string, zero = false) => ({
  ...base(largura),
  y: { grid: true, label: null, nice: true, zero, ticks: 4, tickFormat: (v: number) => `${v.toLocaleString("pt-BR")} ${unidade}` },
});
