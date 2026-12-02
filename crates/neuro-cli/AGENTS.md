# AGENTS.md — crates/neuro-cli (`neuro`)

The `neuro` binary: inspection/processing commands plus `mcp` and
`mcp_http` transports exposing neuroimaging operations as tools. Thin clap
layer over the modality crates.

## Commands

```bash
cargo run -p neuro-cli -- --help
cargo test -p neuro-cli
```

## Conventions

- CLI owns argument parsing and I/O; modality logic stays in the
  `neuro-{eeg,meg,mri}` crates.
- Diagnostics go to stderr; stdout carries machine-readable output.

## Validation

`cargo test -p neuro-cli`; `cargo check --workspace` clean.
