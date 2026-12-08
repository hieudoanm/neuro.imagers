# neuro-meg

MEG parsing (CTF, FIF, KIT, BIDS) plus SSS, spectral analysis, sample
handling, and export.

## Purpose

MEG modality crate for neuro.imagers — parses CTF, FIF, KIT, and BIDS
formats, with source-space separation (SSS), spectral analysis, and export.

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Format modules (`ctf`, `fif`, `kit`, `bids`) stay independent — shared
  types live in `neuro-core`.
- Never claim clinical findings.

## Commands

```bash
cargo test -p neuro-meg
cargo clippy -p neuro-meg --all-targets -- -D warnings
cargo fmt -p neuro-meg -- --check
```

## Validation

`cargo test -p neuro-meg` + workspace `cargo check` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
