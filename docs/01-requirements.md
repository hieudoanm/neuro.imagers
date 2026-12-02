# 01 — Requirements

## Functional requirements

- **FR-1** Local workspace: projects, experiments, datasets, versioned
  artifacts, provenance records.
- **FR-2** Inspect, validate, and process EEG/MEG/MRI recordings.
- **FR-3** Reproducible JSON pipeline chains: filtering, artifact
  rejection, epoching, and more.
- **FR-4** EEG: NPY/EDF/BrainVision input; EDF+ annotations + `.vmrk`
  markers as events; filtering, PSD, bad-channel detection,
  re-referencing (average/CAR/mastoid/median/robust/Laplacian), baseline
  correction, event-locked epoching with ERP, artifact rejection,
  FastICA.
- **FR-5** MEG: FIF/CTF/KIT/BIDS/OPM input; CTF compensation grades,
  FIF …
- **FR-6** MRI support via `neuro-mri`.
- **FR-7** Background analysis runs with progress reporting +
  cancellation.
- **FR-8** `neuro` CLI: inspect, validate, convert, export from shell.
- **FR-9** Resumable chunked uploads (local filesystem).
- **FR-10** Landing site → GitHub Pages.

## Non-functional requirements

- **NFR-1** Fully offline — no server dependency, no network egress.
- **NFR-2** Tauri commands are typed; React calls Rust directly.
- **NFR-3** `cargo test --workspace` + clippy/fmt clean; pnpm checks per
  package.
- **NFR-4** Versioned datasets/artifacts/runs with provenance —
  reproducibility is a hard requirement.
- **NFR-5** Product boundary: local-only — no API server, cloud storage,
  auth service, or remote telemetry; never claim clinical findings.
