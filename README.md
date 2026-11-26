# Statistik Indonesia

An independent statistical portrait of Indonesia, with source-labelled figures, accessible SVG charts, and a searchable, sortable province table. Plain HTML, CSS and ES modules; no build step, dependencies, images or external requests.

## Run locally

With Node.js 22.18 or later, run `node serve.ts`, then open http://localhost:8080.

## Prepare the hand-in

Run `MAKEFUN_OUTPUT_DIR=out node main.ts`. The program copies the site and its four original screenshots into `out/` and writes the deterministic `out/dossier.json`. With no output override it writes inside `/output` without replacing that directory.

## Verify

With the local server running, `node scripts/browser-check.mjs` exercises every route and the interactive controls, and captures the screenshots listed in `shots.json`. `node scripts/verify-entry.mjs` checks the screenshot gates, data sources, network-free source, and dossier reproducibility. Neither command submits the entry.

All data comes from the supplied verified BPS and World Bank figures, primarily for 2024. Sources & methods explains units, reference periods, rounding, and computed population shares. This independent make.fun bounty entry is not affiliated with BPS.
