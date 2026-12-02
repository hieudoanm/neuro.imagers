# AGENTS.md — crates/neuro-meg (`neuro-meg`)

MEG parsing (CTF, FIF, KIT, BIDS) plus SSS, spectral analysis, sample
handling, and export.

## Commands

```bash
cargo test -p neuro-meg
cargo clippy -p neuro-meg --all-targets -- -D warnings
```

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Format modules (`ctf`, `fif`, `kit`, `bids`) stay independent — shared
  types live in `neuro-core`.
- Never claim clinical findings.

## Validation

`cargo test -p neuro-meg` + workspace `cargo check` clean.
