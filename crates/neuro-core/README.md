# neuro-core

Modality-independent types and checksums shared by the EEG/MEG/MRI crates
(`neuro-eeg`, `neuro-meg`, `neuro-mri`). Pure library — no modality-specific
parsing lives here.

## Purpose

`neuro-core` provides the shared foundation for the neuro.imagers
neuroimaging toolkit:

- **Modality-independent types** — raw sample structures, channel info,
  event markers, annotations
- **Checksums & provenance** — data integrity verification, file hashing,
  source tracking
- **Bounded reads** — memory-safe parsing of large neuroimaging files
- **Finite-sample validation** — statistical sanity checks on loaded data

## Usage

```rust
use neuro_core::{CheckedData, NeuroChecksum};

let data = CheckedData::load("recording.eeg")?;
let checksum = NeuroChecksum::compute(&data);
assert!(checksum.verify());
```

## Conventions

- Keep modality-independent types and checksums here; modality crates own
  their parsing and scientific logic.
- Deterministic behavior, finite-sample validation, bounded reads, and
  provenance/checksums are contractual — preserve them.
- Never claim clinical findings.

## Commands

```bash
cargo test -p neuro-core
cargo clippy -p neuro-core --all-targets -- -D warnings
cargo fmt -p neuro-core -- --check
```

## Validation

`cargo test -p neuro-core`; workspace `cargo check`/`clippy` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
