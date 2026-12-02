# AGENTS.md — crates/neuro-store (`neuro-store`)

Local-only storage layer for imported neuroimaging data and session state.

## Commands

```bash
cargo test -p neuro-store
cargo clippy -p neuro-store --all-targets -- -D warnings
```

## Conventions

- Local-only product boundary — no remote telemetry or cloud storage.
- Keep stored artifacts checksummed for provenance.

## Validation

`cargo test -p neuro-store` + workspace `cargo check` clean.
