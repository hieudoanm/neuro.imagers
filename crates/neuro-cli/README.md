# neuro-cli

The `neuro` binary: inspection/processing commands plus `mcp` and
`mcp_http` transports exposing neuroimaging operations as tools. Thin clap
layer over the modality crates.

## Purpose

Command-line interface for neuro.imagers — EEG, MEG, and MRI inspection
and processing, with MCP server support for AI assistant integration.

## Conventions

- CLI owns argument parsing and I/O; modality logic stays in the
  `neuro-{eeg,meg,mri}` crates.
- Diagnostics go to stderr; stdout carries machine-readable output.

## Commands

```bash
cargo run -p neuro-cli -- --help
cargo test -p neuro-cli
cargo clippy -p neuro-cli --all-targets -- -D warnings
cargo fmt -p neuro-cli -- --check
```

## Validation

`cargo test -p neuro-cli`; `cargo check --workspace` clean.

See [`AGENTS.md`](AGENTS.md) for the full implementation contract.
