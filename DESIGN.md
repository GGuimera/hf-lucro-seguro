---
name: Preço Seguro
description: When to plant and when to sell, with real Ceasa prices. Seed-packet world.
colors:
  papel: "#fcfdfb"
  papel-2: "#eef4ef"
  tinta: "#13201a"
  tinta-forte: "#07110b"
  tinta-2: "#3b4a42"
  linha: "#c5d2c9"
  campo: "#17663a"
  campo-escuro: "#0f4a29"
  verde: "#1e7a3c"
  verde-claro: "#cfe9d6"
  laranja: "#f28c28"
  laranja-meio: "#f8bd84"
  laranja-claro: "#fde6cf"
  vermelho: "#c62e25"
  azul: "#2b6fb0"
  agora: "#ffd23f"
  serie-1: "#d0650f"
  serie-2: "#2b6fb0"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(3.25rem, 14vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  heading:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 0.95
  body:
    fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
rounded:
  sm: "4px"
  md: "6px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "72px"
components:
  button-primary:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
    rounded: "{rounded.md}"
    height: "56px"
    padding: "0 24px"
  button-primary-hover:
    backgroundColor: "{colors.tinta-forte}"
  button-claro:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.md}"
    height: "56px"
  chip:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.pill}"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
  input:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.md}"
    height: "52px"
---

# Design System: Preço Seguro

## Overview

Every crop is a seed packet. The page ground is field green; content sits on white packet paper with a serrated cut top edge. A packet front carries the crop name in heavy condensed print, a flat ink-outlined drawing, a plain-words verdict box, a "Ficha" spec table with hairline rules, and the 12-month calendar band. The back of the packet (a quieter pale-green sheet) carries how-to and plans. Built for a farmer on a cheap phone outdoors: light paper for sunlight, large type, 44px+ touch targets, real data with its month and source always printed.

## Colors

### Primary
- **Tinta** (`#13201a`): print ink. All text on paper, borders, primary buttons.
- **Campo** (`#17663a`): the page ground. White text on it (5.6:1+).

### Secondary
- **Laranja** (`#f28c28`) and tints: price level (alto = full, normal = claro, baixo = paper). Means "price", never decoration.
- **Verde** (`#1e7a3c`): planting season (calendar stripe), prices in plan rows.

### Neutral
- **Papel** (`#fcfdfb`) packet paper; **Papel-2** (`#eef4ef`) back of packet and quiet fields; **Tinta-2** (`#3b4a42`) secondary text; **Linha** (`#c5d2c9`) hairlines.

### Named Rules
- **The Now Rule:** `agora` yellow marks the current month (calendar ring + "Hoje" tag) and the footer's update line. Nothing else is yellow.
- **The Alert Rule:** `vermelho` only for errors and stale data ("Sem dado recente").
- **Chart pair:** `serie-1` orange (current 12 months, solid) and `serie-2` blue (previous 12, dashed); validated together for color-vision deficiency. Text in charts uses ink tokens, never the series colors.

## Typography

Barlow Condensed 800 for crop names, headings, prices and buttons (printed-packet lettering). Atkinson Hyperlegible for all reading text, chosen for legibility. Both self-hosted in `web/public/fonts`. Tabular numerals everywhere.

### Hierarchy
- Display: crop name, uppercase, clamp(3.25rem, 14vw, 6rem).
- Heading: sheet titles, uppercase, ~1.6–2.25rem.
- Price: display face 2.25rem with the unit at 1.1rem.
- Body 1.125rem; notes and legends 0.95–1rem.

### Named Rules
- Labels, month names, tags and table heads stay in sentence case (no tracked capitals).

## Layout

Mobile-first single column (packet, action, back of packet). From 1000px: packet left (7fr), action + back right (5fr); the primary action sits beside the packet top so it is visible at 1280×800. Container max 1240px. Spacing scale 4px steps (`--s1`..`--s8`).

## Elevation & Depth

One shadow, `--sombra` (offset soft blur), on paper sheets only. No glow, no glass.

## Shapes

6px radius on sheets, buttons, inputs; 4px on calendar cells; pills for crop chips. Serrated top edge on the packet (CSS mask).

## Components

### Buttons
Ink fill, paper text, display face uppercase, 56–64px tall. `claro` variant: paper fill, ink text (on green ground). Disabled at 55% opacity.

### Chips
Crop picker: pill, 2px ink border; selected = ink fill (`aria-pressed`). "Outras…" is a select styled as a chip.

### Inputs / Fields
52px, 2px ink border, label above in bold body face; invalid after interaction turns the border red.

### Calendar band (signature)
12 locked square cells (6×2 on phones, 12 across from 560px). Fill = price level; green bottom stripe = planting season; current month = yellow ring + "Hoje" tag. Missing data = hatched cell.

### Price chart
Observable Plot, loaded lazily. One axis, two 12-month windows, gaps for missing months, last value labelled directly, legend above, hover tip, "Ver números" table.

### Motion
Crop switch re-prints the packet: each part 260ms `cubic-bezier(0.16,1,0.3,1)` from opacity .2 / scale 1.015 / blur 2px, 40ms stagger, current month stamps last (scale 1.08→1). Everything off under `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- Print the month and market next to every price; mark stale and estimated values.
- Leave months without data empty (hatched or gaps); never interpolate.
- Keep one idea per sheet; plans as a spec table, not cards.

### Don't:
- Don't use yellow for anything but "now".
- Don't add eyebrows/kickers, middle-dot meta strings, decorative status dots or emoji icons.
- Don't put text over illustrations, or use stock field photos.
