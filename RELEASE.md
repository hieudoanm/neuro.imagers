## Neuro Imagers — latest build

A local-only desktop app for neuroimaging and neurophysiology work:
EEG, MEG, and MRI inspection/validation, synthetic EEG/MEG generation,
DICOM conversion, and dataset checksums — all on-device via a Rust
core and Tauri frontend.

### Download

Desktop bundles for macOS (`.dmg`/`.app.zip`), Linux (`.AppImage`/`.deb`/`.rpm`)
and Windows (`.msi`/`.exe`) are in the assets below, named
`desktop-neuro-<target-triple>.<ext>` per platform/arch.

CLI binaries (`neuro` — `inspect`, `validate`, `generate_eeg`, `mcp`):

| Platform            | Asset                                   |
| ------------------- | --------------------------------------- |
| Linux x86_64        | `cli-neuro-x86_64-unknown-linux-gnu`    |
| Linux ARM64         | `cli-neuro-aarch64-unknown-linux-gnu`   |
| macOS Apple Silicon | `cli-neuro-aarch64-apple-darwin`        |
| macOS Intel         | `cli-neuro-x86_64-apple-darwin`         |
| Windows x86_64      | `cli-neuro-x86_64-pc-windows-msvc.exe`  |
| Windows ARM64       | `cli-neuro-aarch64-pc-windows-msvc.exe` |

### Quick start

```sh
neuro inspect recording.eeg
neuro validate recording.me
neuro generate_eeg --samples 1000 -o synthetic.npy
neuro mcp
```

### Documentation

- [README](https://github.com/hieudoanm/neuro.imagers#readme)
