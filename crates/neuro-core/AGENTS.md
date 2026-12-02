# AGENTS.md — crates/neuro-core (`neuro-core`)

Modality-independent types and checksums shared by the EEG/MEG/MRI crates.
Pure library — no modality-specific parsing lives here.

## Commands

```bash
cargo test -p neuro-core
cargo clippy -p neuro-core --all-targets -- -D warnings
```

## Conventions

- Keep modality-independent types and checksums here; modality crates own
  their parsing and scientific logic.
- Deterministic behavior, finite-sample validation, bounded reads, and
  provenance/checksums are contractual — preserve them.
- Never claim clinical findings.

## Validation

`cargo test -p neuro-core`; workspace `cargo check`/`clippy` clean.
