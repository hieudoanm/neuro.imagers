# neuro-store

Local-only storage layer for imported neuroimaging data and session state.

## Purpose

Provides persistent, checksummed storage for imported neuroimaging data
and session state within the neuro.imagers ecosystem.

## Conventions

- Local-only product boundary — no remote telemetry or cloud storage.
- Keep stored artifacts checksummed for provenance.

## Commands

```bash
cargo test -p neuro-store
cargo clippy -p neuro-store --all-targets -- -D warnings
cargo fmt -p neuro-store -- --check
```

## Validation

`cargo test -p neuro-store` + workspace `cargo check` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
