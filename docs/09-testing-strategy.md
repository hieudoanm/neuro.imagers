# 09 — Testing Strategy

- **Rust tests** — `cargo test --workspace`; per-modality fixtures
  (small EDF/FIF/etc. samples) for import/validate/process paths.
- **Pipeline reproducibility** — same chain + input → identical
  artifacts.
- **Store** — versioning/provenance/chunk-resume invariants tested.
- **Desktop** — `pnpm typecheck`/`lint`/`test` per package; Tauri build.
- **Gates** — clippy `-D warnings`, fmt clean.
- **Acceptance:** `cargo test --workspace` green; a fixture recording
  round-trips through inspect→process→export.
