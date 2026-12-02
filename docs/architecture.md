# Architecture — neuro.imagers

## Crates

| Crate         | Role                                                         |
| ------------- | ------------------------------------------------------------ |
| `neuro-core`  | Shared domain: pipeline chains, types                        |
| `neuro-eeg`   | EEG import/validate/process (NPY/EDF/BV, ICA, ERP…)          |
| `neuro-meg`   | MEG import/process (FIF/CTF/KIT/BIDS/OPM)                    |
| `neuro-mri`   | MRI support                                                  |
| `neuro-store` | Local persistence: workspace, artifacts, provenance, uploads |
| `neuro-cli`   | `neuro` binary                                               |

## Apps

- `packages/desktop` — Tauri 2 + React; typed commands → Rust directly.
- `packages/landing` — Next.js static site → GitHub Pages.

## Key decisions

- **No server:** the desktop app's React UI calls Rust commands
  directly; there is no backend to deploy or secure.
- **Local-first store:** everything persists on the filesystem via
  `neuro-store` with versioning + provenance.
- **Reproducible chains:** processing is described as JSON pipeline
  chains so runs are replayable.
- **Background runs:** long analyses report progress and support
  cancellation without blocking the UI.
