# AGENTS.md — crates/neuro-mri (`neuro-mri`)

MRI/DICOM parsing and scientific operations.

## Commands

```bash
cargo test -p neuro-mri
cargo clippy -p neuro-mri --all-targets -- -D warnings
```

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Never claim clinical findings.

## Validation

`cargo test -p neuro-mri` + workspace `cargo check` clean.
