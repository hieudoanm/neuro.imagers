# 12 — Operations

See [`04-architecture.md`](04-architecture.md) for the crate map.

- **Offline invariant:** no network egress — keep it that way; uploads
  are local chunked filesystem operations, not network.
- **Provenance:** artifacts must stay linked to runs/inputs/chain
  versions — don't bypass `neuro-store`.
- **Cancellation:** long analyses run in background — preserve
  progress-reporting and cancellation paths.
- **Reproducibility:** JSON pipeline chains are the contract — version
  them when step semantics change.
- **Rollback:** release artifacts immutable; store migrations must be
  backwards-compatible.

---

## Build & test

```bash
cargo build --workspace   # crates/
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all -- --check
pnpm install && pnpm -r build   # packages/
cd packages/desktop && pnpm tauri:dev    # desktop dev
cd packages/desktop && pnpm tauri:build  # production bundles
```

## CLI

`neuro inspect|validate|convert|export <input>` — see `neuro --help`.

## Releases & deploys

CI builds Tauri bundles + CLI binaries → GitHub Releases; landing →
GitHub Pages. All user data stays local.

## Debugging

- Processing issues: isolate in the modality crate (`neuro-eeg`/`meg`/
  `mri`) with a minimal fixture file.
- Store issues: inspect `neuro-store` versioning/provenance records.
- UI issues: Tauri devtools; commands are typed so mismatches surface at
  compile time.
