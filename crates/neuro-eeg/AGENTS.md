# AGENTS.md — crates/neuro-eeg (`neuro-eeg`)

EEG parsing (EDF, BrainVision) and the EEG processing pipeline.

## Commands

```bash
cargo test -p neuro-eeg
cargo clippy -p neuro-eeg --all-targets -- -D warnings
```

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Pipeline stages must stay deterministic for identical input.
- Never claim clinical findings.

## Validation

`cargo test -p neuro-eeg` + workspace `cargo check` clean.
