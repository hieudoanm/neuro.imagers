# 05 — Data Model

- **Project / Experiment / Dataset** — workspace hierarchy in
  `neuro-store`.
- **Artifact** — versioned outputs of analysis runs; immutable once
  stored.
- **Provenance** — records linking artifacts → runs → inputs →
  pipeline-chain version.
- **Pipeline chain** — reproducible JSON description of processing
  steps (filters, rejection, epoching, …).
- **Analysis run** — background job with progress + cancellation state.
- **Upload chunk** — resumable chunked-upload state for large files.
- **Modalities** — EEG (NPY/EDF/BrainVision, EDF+ annotations, .vmrk),
  MEG (FIF/CTF/KIT/BIDS/OPM), MRI formats per `neuro-mri`.
