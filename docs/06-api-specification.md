# 06 — API Specification

## `neuro` CLI

`neuro inspect|validate|convert|export <input>` — scripting surface over
the same crates the desktop app uses.

## Tauri commands

Typed commands invoked by the React UI: workspace CRUD, dataset/artifact
operations, pipeline-chain execution, run progress/cancellation. Defined
in `packages/desktop` `src-tauri`; Rust side owns all state.

## Site routes

`packages/landing` static export → GitHub Pages (`/neuro.imagers` or
repo path per `basePath`).
