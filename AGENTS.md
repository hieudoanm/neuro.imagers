# AGENTS.md — neuro.imagers

Neuro Imagers — local-only neuroimaging tool (EEG, MEG, MRI) in Rust +
Tauri + React/TypeScript.

## Structure

- `crates/neuro-core` — modality-independent types and checksums
- `crates/` — per-modality crates for EEG, MEG, and MRI parsing/science
- `packages/desktop` — Tauri 2 app: `src/` strict TypeScript frontend,
  `src-tauri/` narrow serializable commands
- `packages/landing` — Next.js static-export site → GitHub Pages
  (`basePath: "/neuro.imagers"`)

## Commands

```bash
cargo fmt --all -- --check && cargo test --workspace && cargo check --workspace
cd packages/desktop && pnpm typecheck && pnpm build && pnpm tauri:build
```

## Conventions

- **Product boundary:** local-only — no API server, PostgreSQL, Redis,
  Celery, cloud storage, auth service, or remote telemetry. Frontend talks
  to Rust through Tauri commands only. Never claim clinical findings.
- Keep modality-independent types/checksums in `neuro-core`; modality logic
  in its own crate; narrow serializable ops from `src-tauri`.
- Deterministic behavior, finite-sample validation, bounded reads,
  provenance, checksums.
- Frontend: strict TypeScript; every async operation exposes loading and
  error states; follow `hieudoanm/notes/ai-unslop-design.md`.

## Validation

`cargo fmt`/`test`/`check` workspace-wide; `pnpm typecheck` + `pnpm build`
(+ `pnpm tauri:build` when deps available).
