# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React + TypeScript in `web/`, static site on GitHub Pages. Accounts and paid data in Supabase (auth, `perfis` table, private Storage). No live Python server: the PC computes results daily (`coleta/exportar_web.py`) and publishes JSON. The old Streamlit app (`painel/`) stays online until the new site covers every page.

## Users

- **Primary: Produtor** (vegetable farmer: alho, cenoura, cebola, tomate, batata and others). Uses a phone, often outdoors with weak signal, to decide when to plant and when/where to sell. Free plan.
- **Agrônomo** (R$100/month): advises producers; needs decision tools (what to plant, reliability proofs, forage, commodities, articles). Mostly desktop.
- **Analista** (R$250/month): all current and future tools (prediction model, advanced analyses, market factors, climate vs. price). Mostly desktop.

## Product Purpose

Turn real wholesale prices (Ceasas, Conab) and weather into a plain answer a farmer can act on: is now a good time to plant, to sell, and where. Success: a producer opens the site, understands the situation of their crop and region in seconds, and trusts it.

## Positioning

Real data collected daily from public sources, turned into a plain-words verdict, always showing which numbers are estimates and how reliable past forecasts were (the "Dá para confiar?" proofs).

## Operating Context

- Data updates once a day (collection on the PC, then publish). Some series have gaps; a series with no data stays empty and fills in automatically when data arrives. Estimated values are always marked (e.g. dotted line + caption).
- Sign-up: name, e-mail, role (produtor/agrônomo/analista), consent. Paid plans are paid manually by Pix; the admin activates them. Until then the account works as Produtor.

## Capabilities and Constraints

- Plans: Produtor (free) → Resumo, Preços, Clima/alertas, Notícias. Agrônomo → + O que plantar, Dá para confiar?, Forragem, Commodities, Artigos. Analista → + Análise por cultura, Análises avançadas, Fatores de mercado, Clima × preço, and any future page.
- Units: prices in R$/kg (some sources per box, converted). Months, regions (polos) and Ceasa markets are core vocabulary.
- All UI copy in Brazilian Portuguese; code and docs in English.
- Undecided: automatic billing (Mercado Pago) later; custom domain.

## Brand Commitments

- Name: **Preço Seguro** (binding). Logo and visual identity may be redesigned.

## Evidence on Hand

- Real price history and model results in `dados/precos.db` (Conab, CeasaMinas, IPH, Ceagesp, Ceasa-RJ, commodities, weather, articles).
- No testimonials, customers, press or usage numbers exist. Never fabricate them.

## Product Principles

1. The farmer's question first: every screen answers one practical question in plain words before showing detail.
2. Honest numbers: real vs. estimated is always visible; empty beats invented.
3. Works on a cheap phone outdoors: readable in sunlight, light on data, large touch targets.
4. Depth on demand: summaries for Produtor, full tools for Agrônomo and Analista, same data underneath.

## Accessibility & Inclusion

High legibility for outdoor phone use (strong contrast, large type), plain language for users with little technical vocabulary, WCAG AA as the minimum.
