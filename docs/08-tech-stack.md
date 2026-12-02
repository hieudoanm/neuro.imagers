# 08 — Tech Stack

| Layer      | Technology                                    |
| ---------- | --------------------------------------------- |
| Domain     | Rust (Cargo workspace `crates/neuro-*`)       |
| Modalities | `neuro-eeg`, `neuro-meg`, `neuro-mri`         |
| Store      | `neuro-store` — local filesystem persistence  |
| CLI        | `neuro-cli` — clap                            |
| Desktop    | Tauri 2 + React + TypeScript                  |
| Landing    | Next.js static export → GitHub Pages          |
| Monorepo   | pnpm + Turborepo + Cargo                      |
| CI         | GitHub Actions: cargo + pnpm checks, releases |
