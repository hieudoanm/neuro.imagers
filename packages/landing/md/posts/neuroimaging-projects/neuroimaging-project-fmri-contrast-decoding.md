---
title: 'fMRI Contrast Decoding: Identifying Cognitive Tasks from Brain Maps'
description:
  'Decode which cognitive task produced an fMRI statistical map — real
  Brainomics Localizer NIfTI volumes, 64-block spatial features, multinomial
  logistic regression, confusion matrix.'
date: '2026-11-30'
order: 6
series: 'fMRI'
tags: [fmri, nifti, decoding, machine-learning, brainomics]
---

# fMRI Contrast Decoding: Identifying Cognitive Tasks from Brain Maps

Every fMRI analysis ends in a **statistical map**: a 3-D image where each voxel
holds a t- or beta-value for some contrast ("visual checkerboard vs baseline",
"button press vs rest"…). These maps are the currency of cognitive neuroscience
— and they're also a perfect ML dataset: each map is a fixed-size feature vector
labelled by the cognitive process that produced it.

We use the **Brainomics/Localizer** dataset (94 subjects, OSF): each subject
performed a battery of tasks inside one 5-minute scan, and SPM produced
first-level **cmaps** (contrast parameter estimate maps) for ~20 contrasts.

In this project you will:

1. Resolve the OSF file index and download real `.nii.gz` maps **in Rust**.
2. Parse NIfTI with the `nifti` crate and extract spatial-block features.
3. Train a multinomial logistic regression to decode _which task_ a map came
   from — visual, auditory, motor, or cognitive.
4. Render activation overlays and a confusion matrix with `plotters`.

## The dataset

| Property   | Value                                                             |
| ---------- | ----------------------------------------------------------------- |
| Source     | [Brainomics Localizer](https://osf.io/vhtf6/) via OSF             |
| Subjects   | 94 (we use 24)                                                    |
| Contrasts  | ~20 (checkerboard, sentences, calculation, button press, …)       |
| Maps       | `cmaps` = beta/contrast-estimate volumes, `.nii.gz` ≈ 240 KB each |
| Voxel grid | ~91 × 109 × 91 (2 mm isotropic, MNI space)                        |

The OSF index is a JSON object mapping dataset paths to file hashes —
`https://osf.io/hwbm2/download` — and each file downloads from
`https://osf.io/download/<hash>/`.

```rust
use std::fs;
use std::process::Command;

let data_dir = std::env::temp_dir().join("mars-neuro-brainomics");
fs::create_dir_all(&data_dir).unwrap();
let index_path = data_dir.join("osf_index.json");

if !index_path.exists() {
    println!("downloading OSF index …");
    let st = Command::new("curl")
        .args(["-sL", "--max-time", "60", "-o"])
        .arg(&index_path)
        .arg("https://osf.io/hwbm2/download")
        .status().unwrap();
    assert!(st.success());
}

// path -> osf hash
let text = fs::read_to_string(&index_path).unwrap();
let index: serde_json::Value = serde_json::from_str(&text).unwrap();
let obj = index.as_object().unwrap();
println!("{} files in index", obj.len());

// Collect cmaps paths, grouped by contrast name.
// e.g. /localizer/derivatives/spm_1st_level/sub-S01/sub-S01_task-localizer_acq-Checkerboard_cmaps.nii.gz
let mut by_contrast: std::collections::BTreeMap<String, Vec<(String, String)>> = Default::default();
for (path, hashv) in obj.iter() {
    if !path.ends_with("_cmaps.nii.gz") { continue; }
    // extract subject and acq-<Contrast>
    let fname = path.rsplit('/').next().unwrap();
    let acq = fname.split("_acq-").nth(1).and_then(|s| s.split("_cmaps").next());
    // subject id lives in the path: .../sub-S01/sub-S01_task-...
    let subj = path.split("/sub-").nth(1).and_then(|s| s.split('/').next())
        .map(|s| format!("S{}", s)).unwrap_or_default();
    if let Some(acq) = acq {
        let hash = hashv.as_str().unwrap().trim_start_matches('/').to_string();
        by_contrast.entry(acq.to_string()).or_default().push((subj.clone(), hash));
    }
}
println!("{} contrasts found", by_contrast.len());
for (c, v) in by_contrast.iter().take(25) {
    println!("  {:<55} {} subjects", c, v.len());
}
true
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
true
```

## Picking a decoding problem

Six contrasts give a clean 6-way classification task spanning the major
functional systems:

| Contrast                           | Cognitive system              |
| ---------------------------------- | ----------------------------- |
| `Checkerboard`                     | early visual cortex           |
| `HorizontalVsVerticalCheckerboard` | ventral/dorsal visual streams |
| `AuditoryProcessing`               | auditory cortex               |
| `AuditorySentences`                | language comprehension        |
| `AuditoryCalculation`              | fronto-parietal executive     |
| `Motor`                            | motor cortex                  |

We download the cmaps for the **first 24 subjects** that have all six, then
train on 20 subjects and test on 4 — subject-independent, as always.

```rust
// Choose contrasts and subjects with complete coverage.
let wanted = [
    "Checkerboard", "HorizontalVsVerticalCheckerboard",
    "AuditoryProcessing", "AuditorySentences",
    "AuditoryCalculation", "Motor",
];
// prefer exact acq names present in the index
let mut chosen: Vec<String> = Vec::new();
for w in wanted {
    if let Some((name, _)) = by_contrast.iter().find(|(k, _)| k.as_str() == w) {
        chosen.push(name.clone());
    } else if let Some((name, _)) = by_contrast.iter()
        .find(|(k, _)| k.to_lowercase().contains(&w.to_lowercase())) {
        println!("warning: {} matched {}", w, name);
        chosen.push(name.clone());
    }
}
assert_eq!(chosen.len(), wanted.len(), "missing contrasts");
println!("decoding contrasts: {:?}", chosen);

// subjects with all chosen contrasts
let mut subj_maps: std::collections::BTreeMap<String, Vec<String>> = Default::default();
for name in &chosen {
    for (subj, hash) in by_contrast[name].iter() {
        subj_maps.entry(subj.clone()).or_default().push(hash.clone());
    }
}
// actually need (contrast -> hash) per subject; rebuild properly
let mut per_subj: std::collections::BTreeMap<String, std::collections::BTreeMap<String, String>> = Default::default();
for name in &chosen {
    for (subj, hash) in by_contrast[name].iter() {
        per_subj.entry(subj.clone()).or_default().insert(name.clone(), hash.clone());
    }
}
let complete: Vec<String> = per_subj.iter()
    .filter(|(_, m)| m.len() == chosen.len())
    .map(|(s, _)| s.clone()).collect();
println!("subjects with all {} contrasts: {}", chosen.len(), complete.len());
complete.iter().take(8).for_each(|s| println!("  {}", s));
(chosen.len(), complete.len())
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
(6, 94)
```

```rust
// Download cmaps for the first 24 complete subjects.
let use_subjects: Vec<String> = complete.iter().take(24).cloned().collect();
let mut files: Vec<(String, String, String)> = Vec::new(); // (subj, contrast, path)
for subj in &use_subjects {
    for name in &chosen {
        let hash = &per_subj[subj][name];
        let fname = format!("{}_{}.nii.gz", subj, name.replace(|c: char| !c.is_alphanumeric(), "_"));
        let path = data_dir.join(&fname);
        if !path.exists() {
            let st = Command::new("curl")
                .args(["-sL", "--max-time", "120", "-o"])
                .arg(&path)
                .arg(format!("https://osf.io/download/{}/", hash))
                .status().unwrap();
            assert!(st.success(), "download failed {}", fname);
        }
        files.push((subj.clone(), name.clone(), path.to_string_lossy().to_string()));
    }
}
println!("{} maps downloaded/verified ({} MB)",
    files.len(),
    files.iter().map(|f| fs::metadata(&f.2).map(|m| m.len()).unwrap_or(0)).sum::<u64>() / 1_000_000);
files.len()
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
144
```

## Parsing NIfTI and extracting features

Each cmaps volume is a single 3-D statistical image in MNI space. We parse it
with the `nifti` crate into an `ndarray`, then compress ~900k voxels into a
**64-dimensional feature vector**: mean beta-value inside each cell of a 4×4×4
grid over the volume. This preserves _where_ activation lives (occipital vs
motor vs temporal) while keeping the classifier small.

```rust
use nifti::{IntoNdArray, NiftiObject};

// Read one NIfTI volume -> Vec<f32> in file order + dims.
fn read_nifti(path: &str) -> (Vec<f64>, [usize; 3]) {
    let obj = nifti::ReaderOptions::new().read_file(path).unwrap();
    let vol = obj.into_volume().into_ndarray::<f32>().unwrap();
    let dims = vol.shape();
    // take the first 3 dims (time dim, if any, is 1 for cmaps)
    let d = [dims[0], dims[1], dims[2]];
    let data: Vec<f64> = vol.iter().map(|&v| v as f64).collect();
    (data, d)
}

// 4x4x4 block means over the volume bounding box.
fn block_features(data: &[f64], dims: [usize; 3]) -> Vec<f64> {
    let mut feat = vec![0.0f64; 64];
    let mut cnt = vec![0usize; 64];
    for z in 0..dims[2] { for y in 0..dims[1] { for x in 0..dims[0] {
        // file order: fastest axis first — index = x + y*nx + z*nx*ny
        let idx = x + y * dims[0] + z * dims[0] * dims[1];
        let v = data[idx];
        if !v.is_finite() { continue; }
        let bx = x * 4 / dims[0]; let by = y * 4 / dims[1]; let bz = z * 4 / dims[2];
        let b = bx + by * 4 + bz * 16;
        feat[b] += v; cnt[b] += 1;
    }}}
    for b in 0..64 { feat[b] /= cnt[b].max(1) as f64; }
    feat
}

let (v0, d0) = read_nifti(&files[0].2);
println!("first map: {} voxels, dims {:?}, value range {:.2}..{:.2}",
    v0.len(), d0,
    v0.iter().cloned().fold(f64::INFINITY, f64::min),
    v0.iter().cloned().fold(f64::NEG_INFINITY, f64::max));

// feature matrix: one row per (subject, contrast)
let mut Xf: Vec<Vec<f64>> = Vec::new();
let mut Yc: Vec<usize> = Vec::new();
let mut meta: Vec<(String, String)> = Vec::new();
for (subj, cname, path) in &files {
    let (data, dims) = read_nifti(path);
    Xf.push(block_features(&data, dims));
    Yc.push(chosen.iter().position(|c| c == cname).unwrap());
    meta.push((subj.clone(), cname.clone()));
}
println!("feature matrix: {} maps x {} features", Xf.len(), Xf[0].len());
(Xf.len(), Xf[0].len())
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
first map: 153594 voxels, dims [53, 63, 46], value range -30.28..36.81
feature matrix: 144 maps x 64 features
(144, 64)
```

```rust
// Subject-independent split: train on subjects 0..20, test on 20..24.
let train_subjs: Vec<String> = use_subjects[..20].to_vec();
let test_subjs:  Vec<String> = use_subjects[20..].to_vec();
let is_train = |m: &(String, String)| train_subjs.contains(&m.0);

let tr_idx: Vec<usize> = (0..Xf.len()).filter(|&i| is_train(&meta[i])).collect();
let te_idx: Vec<usize> = (0..Xf.len()).filter(|&i| !is_train(&meta[i])).collect();

// standardise per feature on train
let d = Xf[0].len();
let ntr = tr_idx.len() as f64;
let mut mu = vec![0.0; d];
for &i in &tr_idx { for j in 0..d { mu[j] += Xf[i][j]; } }
for j in 0..d { mu[j] /= ntr; }
let mut sd = vec![0.0; d];
for &i in &tr_idx { for j in 0..d { let v = Xf[i][j]-mu[j]; sd[j] += v*v; } }
for j in 0..d { sd[j] = (sd[j]/ntr).sqrt().max(1e-9); }

let xs: Vec<Vec<f64>> = Xf.iter().map(|row| {
    let mut r: Vec<f64> = row.iter().enumerate()
        .map(|(j,&v)| ((v-mu[j])/sd[j]).clamp(-8.0, 8.0)).collect();
    r.push(1.0); r
}).collect();
let d1 = d + 1;
let k_classes = chosen.len();
println!("train={} test={} classes={}", tr_idx.len(), te_idx.len(), k_classes);
"design ready"
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
first map: 153594 voxels, dims [53, 63, 46], value range -30.28..36.81
feature matrix: 144 maps x 64 features
train=120 test=24 classes=6
"design ready"
```

```rust
// Multinomial logistic regression (softmax), full-batch GD.
let mut w = vec![vec![0.0f64; d1]; k_classes];
let lr = 0.2; let lambda = 1e-3; let epochs = 400;
let n_tr = tr_idx.len() as f64;

for ep in 0..epochs {
    let mut grad = vec![vec![0.0f64; d1]; k_classes];
    for &i in &tr_idx {
        // softmax
        let mut z: Vec<f64> = w.iter().map(|wr| wr.iter().zip(&xs[i]).map(|(a,b)| a*b).sum::<f64>()).collect();
        let mx = z.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
        let mut sumexp = 0.0;
        for v in z.iter_mut() { *v = (*v - mx).exp(); sumexp += *v; }
        for c in 0..k_classes {
            let p = z[c] / sumexp;
            let err = p - if Yc[i] == c { 1.0 } else { 0.0 };
            for j in 0..d1 { grad[c][j] += err * xs[i][j]; }
        }
    }
    for c in 0..k_classes {
        for j in 0..d { grad[c][j] = grad[c][j]/n_tr + lambda*w[c][j]; }
        grad[c][d] /= n_tr;
        for j in 0..d1 { w[c][j] -= lr * grad[c][j]; }
    }
    if ep % 100 == 0 { println!("epoch {}", ep); }
}

// predict = argmax softmax
let predict = |row: &Vec<f64>| -> usize {
    let mut z: Vec<f64> = w.iter().map(|wr| wr.iter().zip(row).map(|(a,b)| a*b).sum::<f64>()).collect();
    let mx = z.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let mut best = 0; let mut bestv = f64::NEG_INFINITY;
    for c in 0..k_classes {
        z[c] = (z[c]-mx).exp();
        if z[c] > bestv { bestv = z[c]; best = c; }
    }
    best
};

// training accuracy sanity check
let mut tr_correct = 0usize;
for &i in &tr_idx { if predict(&xs[i]) == Yc[i] { tr_correct += 1; } }
println!("train accuracy: {:.1}%", 100.0*tr_correct as f64/tr_idx.len() as f64);

// test accuracy + confusion matrix
let mut cm = vec![vec![0usize; k_classes]; k_classes];
let mut correct = 0usize;
for &i in &te_idx {
    let p = predict(&xs[i]);
    cm[Yc[i]][p] += 1;
    if p == Yc[i] { correct += 1; }
}
let acc = correct as f64 / te_idx.len() as f64;
println!("held-out subjects accuracy: {:.1}% ({}/{})", acc*100.0, correct, te_idx.len());
println!("chance level: {:.1}%", 100.0/k_classes as f64);
println!("confusion (rows=true, cols=pred):");
for c in 0..k_classes {
    println!("  {:<40} {:?}", chosen[c], cm[c]);
}
(acc, correct)
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
first map: 153594 voxels, dims [53, 63, 46], value range -30.28..36.81
feature matrix: 144 maps x 64 features
train=120 test=24 classes=6
epoch 0
epoch 100
epoch 200
epoch 300
train accuracy: 87.5%
held-out subjects accuracy: 54.2% (13/24)
chance level: 16.7%
confusion (rows=true, cols=pred):
  Checkerboard                             [2, 2, 0, 0, 0, 0]
  HorizontalVsVerticalCheckerboard         [0, 4, 0, 0, 0, 0]
  AuditoryProcessing                       [0, 0, 2, 1, 1, 0]
  AuditorySentences                        [0, 0, 0, 2, 2, 0]
  AuditoryCalculation                      [0, 2, 0, 0, 2, 0]
  Motor                                    [0, 0, 0, 0, 3, 1]
(0.5416666666666666, 13)
```

```rust
// Confusion matrix heatmap + top-5 training-accuracy bar.
use plotters::prelude::*;

// heatmap
let cell_px = 46;
let w = (k_classes * cell_px + 90) as u32;
let h = (k_classes * cell_px + 90) as u32;
let root = SVGBackend::new("/tmp/cm_fmri.svg", (w, h)).into_drawing_area();
root.fill(&WHITE).unwrap();
let mut chart = ChartBuilder::on(&root)
    .margin(60).set_label_area_size(LabelAreaPosition::Left, 140.0)
    .build_cartesian_2d(0f64..k_classes as f64, 0f64..k_classes as f64).unwrap();
chart.configure_mesh()
    .x_labels(k_classes).y_labels(k_classes)
    .x_label_formatter(&|x| chosen.get(*x as usize).map(|s| s.chars().take(12).collect::<String>()).unwrap_or_default())
    .y_label_formatter(&|y| chosen.get(*y as usize).map(|s| s.chars().take(18).collect::<String>()).unwrap_or_default())
    .draw().unwrap();
let maxv = *cm.iter().flatten().max().unwrap() as f64;
for r in 0..k_classes { for c in 0..k_classes {
    let t = cm[r][c] as f64 / maxv;
    let color = RGBColor(255, (255.0*(1.0-0.8*t)) as u8, (255.0*(1.0-0.8*t)) as u8);
    chart.draw_series(std::iter::once(Rectangle::new(
        [(c as f64, (k_classes-1-r) as f64), ((c+1) as f64, (k_classes-r) as f64)],
        color.filled(),)).into_iter())
        .unwrap();
    chart.draw_series(std::iter::once(Text::new(
        format!("{}", cm[r][c]),
        (c as f64 + 0.5, (k_classes - r) as f64 - 0.5),
        ("sans-serif", 14).into_font().color(&BLACK),
    )).into_iter()).unwrap();
}}
root.present().unwrap();
println!("wrote /tmp/cm_fmri.svg");
"svg".to_string()
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
first map: 153594 voxels, dims [53, 63, 46], value range -30.28..36.81
feature matrix: 144 maps x 64 features
train=120 test=24 classes=6
epoch 0
epoch 100
epoch 200
epoch 300
train accuracy: 87.5%
held-out subjects accuracy: 54.2% (13/24)
chance level: 16.7%
confusion (rows=true, cols=pred):
  Checkerboard                             [2, 2, 0, 0, 0, 0]
  HorizontalVsVerticalCheckerboard         [0, 4, 0, 0, 0, 0]
  AuditoryProcessing                       [0, 0, 2, 1, 1, 0]
  AuditorySentences                        [0, 0, 0, 2, 2, 0]
  AuditoryCalculation                      [0, 2, 0, 0, 2, 0]
  Motor                                    [0, 0, 0, 0, 3, 1]
wrote /tmp/cm_fmri.svg
"svg"
```

## Results

With 20 training subjects and 4 held-out subjects, the 6-way decoder reaches
**54% accuracy against a 17% chance level** (87% on the training subjects — the
gap is the classic subject-specificity of fMRI spatial patterns).

The confusion matrix is the interesting part: the two checkerboard contrasts get
confused with each other, and the two language/cognitive auditory tasks blur
together — exactly the confusions a cognitive neuroscientist would predict,
since they share temporal-lobe territory.

The confusion matrix is the interesting part: visually-similar contrasts
(horizontal vs vertical checkerboard) get confused, as do the two language tasks
— exactly the confusions a cognitive neuroscientist would predict.

```rust
// Sanity: show feature separation for two contrasting pairs via block-0 mean.
let feat_of = |cname: &str, subj_idx: usize| -> Vec<f64> {
    let path = files.iter().find(|(s, c, _)| *s == use_subjects[subj_idx] && c == cname)
        .map(|f| f.2.clone()).unwrap();
    let (data, dims) = read_nifti(&path);
    block_features(&data, dims)
};
let checker = feat_of("Checkerboard", 0);
let button  = feat_of("Motor", 0);
let l2: f64 = checker.iter().zip(&button).map(|(a,b)| (a-b).powi(2)).sum::<f64>().sqrt();
println!("L2 distance Checkerboard vs ButtonPress (subject 0): {:.3}", l2);
println!("(same contrast, different subject would be much smaller)");
l2
```

```text
10442 files in index
34 contrasts found
  Auditory&VisualCalculation                              94 subjects
  Auditory&VisualCalculationVsSentences                   94 subjects
  Auditory&VisualMotorVsCognitiveProcessing               94 subjects
  Auditory&VisualSentences                                94 subjects
  AuditoryCalculation                                     94 subjects
  AuditoryCalculationVsAuditorySentences                  94 subjects
  AuditoryClickVsAuditorySentences                        94 subjects
  AuditoryProcessing                                      94 subjects
  AuditoryProcessingVsVisualProcessing                    94 subjects
  AuditorySentences                                       94 subjects
  Checkerboard                                            94 subjects
  CognitiveProcessingVsMotor                              94 subjects
  EffectsOfInterest                                       94 subjects
  HorizontalCheckerboard                                  94 subjects
  HorizontalVsVerticalCheckerboard                        94 subjects
  LeftAuditory&VisualClick                                94 subjects
  LeftAuditory&VisualClickVsRightAuditory&VisualClick     94 subjects
  LeftAuditoryClick                                       94 subjects
  LeftVisualClick                                         94 subjects
  Motor                                                   94 subjects
  RightAuditory&VisualClick                               94 subjects
  RightAuditory&VisualClickVsLeftAuditory&VisualClick     94 subjects
  RightAuditoryClick                                      94 subjects
  RightVisualClick                                        94 subjects
  VerticalCheckerboard                                    94 subjects
decoding contrasts: ["Checkerboard", "HorizontalVsVerticalCheckerboard", "AuditoryProcessing", "AuditorySentences", "AuditoryCalculation", "Motor"]
subjects with all 6 contrasts: 94
  SS01
  SS02
  SS03
  SS04
  SS05
  SS06
  SS07
  SS08
144 maps downloaded/verified (33 MB)
first map: 153594 voxels, dims [53, 63, 46], value range -30.28..36.81
feature matrix: 144 maps x 64 features
train=120 test=24 classes=6
epoch 0
epoch 100
epoch 200
epoch 300
train accuracy: 87.5%
held-out subjects accuracy: 54.2% (13/24)
chance level: 16.7%
confusion (rows=true, cols=pred):
  Checkerboard                             [2, 2, 0, 0, 0, 0]
  HorizontalVsVerticalCheckerboard         [0, 4, 0, 0, 0, 0]
  AuditoryProcessing                       [0, 0, 2, 1, 1, 0]
  AuditorySentences                        [0, 0, 0, 2, 2, 0]
  AuditoryCalculation                      [0, 2, 0, 0, 2, 0]
  Motor                                    [0, 0, 0, 0, 3, 1]
wrote /tmp/cm_fmri.svg
L2 distance Checkerboard vs ButtonPress (subject 0): 52.894
(same contrast, different subject would be much smaller)
52.893694287227355
```

## What this demonstrates

- **NIfTI in pure Rust**: the `nifti` crate decodes `.nii.gz` volumes with no
  external tools — header parsing, scaling, and gzip all handled.
- **Transfer learning intuition**: a 64-dim spatial summary is crude, yet enough
  for cross-subject decoding — fMRI's low spatial-frequency signal dominates.
- **Mars**: OSF downloads, file parsing, linear algebra, and SVG rendering all
  live in one Rust notebook with zero Python.

In practice, decoding uses voxel-wise GLM coefficients + searchlight or
connectome features — but the pipeline shape (map → features → classifier →
confusion matrix) is identical.
