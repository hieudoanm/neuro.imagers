# neuro-mri

MRI/DICOM parsing and scientific operations.

## Purpose

MRI modality crate for neuro.imagers — parses DICOM files and provides
MRI-specific scientific operations.

## Conventions

- Bounded reads and provenance/checksums per the repo-level contract.
- Never claim clinical findings.

## Commands

```bash
cargo test -p neuro-mri
cargo clippy -p neuro-mri --all-targets -- -D warnings
cargo fmt -p neuro-mri -- --check
```

## Validation

`cargo test -p neuro-mri` + workspace `cargo check` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
