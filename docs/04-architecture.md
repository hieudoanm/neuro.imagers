# 04 — Architecture

See [`architecture.md`](architecture.md) for details.

- **`crates/neuro-core`** — shared domain: pipeline chains, types.
- **`crates/neuro-eeg` / `neuro-meg` / `neuro-mri`** — modality
  processors (import → validate → process → export).
- **`crates/neuro-store`** — local persistence: projects, experiments,
  datasets, versioned artifacts, provenance, resumable chunked uploads.
- **`crates/neuro-cli`** — `neuro` binary over the same crates.
- **`packages/desktop`** — Tauri shell + React UI; typed commands call
  Rust directly (no server).
- **`packages/landing`** — Next.js static site → GitHub Pages.

## Data flow

```
recording file ──► modality crate (import/validate)
                        │ JSON pipeline chain (reproducible)
                        ▼
              background analysis run ──► neuro-store
                        │                    │ versioned artifacts
                        ▼                    ▼ provenance
              desktop UI / neuro CLI   local filesystem only
```
