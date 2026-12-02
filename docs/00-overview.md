# 00 — Overview

Product vision and scope for `neuro.imagers`.

- **What it is:** a local-first desktop workspace for EEG, MEG, and MRI
  research data — Tauri desktop app (React UI + Rust commands), typed
  domain crates, and a `neuro` CLI; no server, data never leaves the
  machine.
- **Why it exists:** neuroimaging research tools are fragmented and
  cloud-dependent; this is a reproducible, offline, versioned workspace.
- **Surfaces:** `crates/neuro-{core,eeg,meg,mri,store,cli}`,
  `packages/desktop` (Tauri+React), `packages/landing`, `scripts/`.
- **Scope boundary:** all compute/persistence local; resumable chunked
  uploads are filesystem-local, not network uploads.
