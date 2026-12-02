# neuro.imagers — Product Specification

Product strategy · Functional requirements · Architecture · Data model ·
Delivery roadmap

> This document is the product-strategy source. The normative implementation set
> is [`00`–`12`](#normative-documents). Where this document and the numbered
> documents disagree on implementation detail, the numbered documents govern.

## Normative documents

| #   | Document                                                 | Governs                                               |
| --- | -------------------------------------------------------- | ----------------------------------------------------- |
| 00  | [`00-overview.md`](00-overview.md)                       | Product vision and scope                              |
| 01  | [`01-requirements.md`](01-requirements.md)               | Functional/non-functional requirements                |
| 02  | [`02-features.md`](02-features.md)                       | User-visible behaviour                                |
| 03  | [`03-user-stories.md`](03-user-stories.md)               | User goals and acceptance scenarios                   |
| 04  | [`04-architecture.md`](04-architecture.md)               | Crate/app boundaries, Tauri commands, pipeline chains |
| 05  | [`05-data-model.md`](05-data-model.md)                   | Datasets, artifacts, provenance, pipeline chains      |
| 06  | [`06-api-specification.md`](06-api-specification.md)     | `neuro` CLI, Tauri commands, site routes              |
| 07  | [`07-ui-ux-design.md`](07-ui-ux-design.md)               | Desktop workspace UX, landing site                    |
| 08  | [`08-tech-stack.md`](08-tech-stack.md)                   | Allowed technologies and dependency policy            |
| 09  | [`09-testing-strategy.md`](09-testing-strategy.md)       | Test layers, fixtures, acceptance criteria            |
| 10  | [`10-implementation-plan.md`](10-implementation-plan.md) | Phased delivery plan                                  |
| 11  | [`11-deployment.md`](11-deployment.md)                   | CI, releases, GitHub Pages                            |
| 12  | [`12-operations.md`](12-operations.md)                   | Operations: monitoring, security, rollback            |

---

## 1. Product vision

A local-first desktop workspace for EEG, MEG, and MRI research data —
no server, no cloud: the React interface runs inside Tauri and calls
typed Rust commands directly; all computation and persistence stay on
the local filesystem.

## 2. Target users

| Persona                 | Primary need                        | Desired outcome                 |
| ----------------------- | ----------------------------------- | ------------------------------- |
| Neuroscience researcher | Inspect/process EEG/MEG/MRI locally | Desktop workspace + `neuro` CLI |
| Data manager            | Versioned datasets + provenance     | Store + artifacts + runs        |

## 3. Scope and priorities

- **P0** — Local workspace (projects/experiments/datasets/artifacts),
  EEG/MEG/MRI processing pipelines, `neuro` CLI, Tauri desktop app.
- **P1** — Additional modalities, richer provenance, more formats.

## 4. Functional requirements

See [`01-requirements.md`](01-requirements.md).

## 5. User journeys

### Journey A — Process a recording

1. Import EEG/MEG/MRI data → inspect/validate → build a JSON pipeline
   chain → run analysis → versioned artifacts with provenance.

### Journey B — Script from the shell

1. `neuro inspect|validate|convert|export <file>` for automation.

## 6. Application surface

| Surface            | Purpose                         |
| ------------------ | ------------------------------- |
| `crates/neuro-*`   | core, eeg, meg, mri, store, cli |
| `packages/desktop` | Tauri + React workspace app     |
| `packages/landing` | Next.js site → GitHub Pages     |
| `scripts/`         | Installers/dev helpers          |

## 7. Technical architecture

See [`04-architecture.md`](04-architecture.md) and [`architecture.md`](architecture.md).

## 8. Current implementation status

Crates + Tauri desktop + landing implemented; EEG/MEG/MRI pipelines,
JSON pipeline chains, versioned store, background runs with
progress/cancellation, `neuro` CLI, landing site.

## 9. Non-functional requirements

See [`01-requirements.md`](01-requirements.md).

## 10. Design and UX

See [`07-ui-ux-design.md`](07-ui-ux-design.md).

## 11. Testing strategy

See [`09-testing-strategy.md`](09-testing-strategy.md).

## 12. Deployment

See [`11-deployment.md`](11-deployment.md) and [`12-operations.md`](12-operations.md).

## 13. Contributing

See [`CONTRIBUTING.md`](../CONTRIBUTING.md) and [`AGENTS.md`](../AGENTS.md).

## 14. License

See [LICENSE](../LICENSE) (MIT).
