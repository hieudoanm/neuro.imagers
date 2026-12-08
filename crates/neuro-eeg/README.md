# neuro-eeg

EEG parsing (EDF, BrainVision) and the EEG processing pipeline.

## Purpose

EEG modality crate for neuro.imagers — parses EDF and BrainVision formats
and provides EEG-specific processing operations.

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Pipeline stages must stay deterministic for identical input.
- Never claim clinical findings.

## Commands

```bash
cargo test -p neuro-eeg
cargo clippy -p neuro-eeg --all-targets -- -D warnings
cargo fmt -p neuro-eeg -- --check
```

## Validation

`cargo test -p neuro-eeg` + workspace `cargo check` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
