# 12 — Operations

See [`architecture.md`](architecture.md) for the crate map.

- **Offline invariant:** no network egress — keep it that way; uploads
  are local chunked filesystem operations, not network.
- **Provenance:** artifacts must stay linked to runs/inputs/chain
  versions — don't bypass `neuro-store`.
- **Cancellation:** long analyses run in background — preserve
  progress-reporting and cancellation paths.
- **Reproducibility:** JSON pipeline chains are the contract — version
  them when step semantics change.
- **Rollback:** release artifacts immutable; store migrations must be
  backwards-compatible.
