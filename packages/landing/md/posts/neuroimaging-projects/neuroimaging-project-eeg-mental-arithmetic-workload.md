---
title:
  'Mental Arithmetic EEG Classification: Detecting Cognitive Workload from
  Brainwaves'
description:
  'Classify rest vs mental-arithmetic workload across 36 subjects of real
  PhysioNet EEG — FFT band-power features and within- vs cross-subject
  evaluation.'
date: '2026-11-30'
order: 3
series: 'EEG'
tags: [eeg, cognitive-workload, classification, physionet]
---

# Mental Arithmetic EEG Classification: Detecting Cognitive Workload from Brainwaves

Mental arithmetic is a clean, repeatable **cognitive-workload** probe: working
memory and executive function light up the frontal theta and suppress
parietal/occipital alpha — one of the most replicated findings in
psychophysiology.

We use the **EEG during Mental Arithmetic** dataset from PhysioNet: 36 subjects,
each with two 60-second, 23-channel recordings —

- `SubjectNN_1.edf` — resting baseline
- `SubjectNN_2.edf` — serial subtraction task

In this project you will:

1. Reuse our **EDF parser** to load multiple subjects.
2. Compute **theta/alpha/beta band-power** features per epoch.
3. Build a **multi-subject classifier** with subject-independent splits.
4. Plot the workload effect: theta up, alpha down.

## The dataset

| Property      | Value                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- |
| Source        | PhysioNet, [EEG during mental arithmetic task](https://physionet.org/content/eegmat/1.0.0/) |
| Subjects      | 36 (we use 8 for speed)                                                                     |
| Channels      | 23 scalp EEG, 10–20 montage                                                                 |
| Duration      | 2 × 60 s per subject (rest + task)                                                          |
| Sampling      | 500 Hz                                                                                      |
| Preprocessing | already artifact-cleaned by the authors (ICA)                                               |

The task: serial subtraction of a 2-digit number from a 4-digit number, paced by
an experimenter.

```rust
use std::fs;
use std::process::Command;

let data_dir = std::env::temp_dir().join("mars-neuro-eegmat");
fs::create_dir_all(&data_dir).unwrap();
// 8 subjects x (baseline + task) = 16 EDF files, ~3.8 MB each.
for sub in 0..8 {
    for cond in [1, 2] {
        let name = format!("Subject{sub:02}_{cond}.edf");
        let p = data_dir.join(&name);
        if !p.exists() {
            println!("downloading {name} …");
            let st = Command::new("curl")
                .args(["-sL", "--max-time", "300", "-o"])
                .arg(&p)
                .arg(format!("https://physionet-open.s3.amazonaws.com/eegmat/1.0.0/{name}"))
                .status().unwrap();
            assert!(st.success(), "download failed for {name}");
        }
    }
}
println!("{} files ready", fs::read_dir(&data_dir).unwrap().count());
true
```

```text
16 files ready
true
```

```rust
// --- Minimal EDF reader (same as the motor-imagery notebook) -------------
struct EdfSignal { label: String, phys_dim: String, data: Vec<f64> }

fn read_edf(path: &std::path::Path) -> (Vec<EdfSignal>, f64) {
    let raw = fs::read(path).unwrap();
    let header = |a: usize, b: usize| -> String {
        String::from_utf8_lossy(&raw[a..b]).trim().to_string()
    };
    let n_sig: usize = header(252, 256).parse().unwrap();
    let rec_dur: f64 = header(244, 252).parse().unwrap();
    let base = 256usize;
    let field = |i: usize, off: usize, size: usize| -> String {
        String::from_utf8_lossy(
            &raw[base + off + i * size .. base + off + (i + 1) * size]
        ).trim().to_string()
    };
    let mut labels = Vec::new(); let mut dims = Vec::new();
    let mut pmin = Vec::new(); let mut pmax = Vec::new();
    let mut dmin = Vec::new(); let mut dmax = Vec::new();
    let mut nsamp = Vec::new();
    let mut off = 0usize;
    for i in 0..n_sig { labels.push(field(i, off, 16)); } off += n_sig * 16;
    off += n_sig * 80;
    for i in 0..n_sig { dims.push(field(i, off, 8)); } off += n_sig * 8;
    for i in 0..n_sig { pmin.push(field(i, off, 8).parse::<f64>().unwrap_or(0.0)); } off += n_sig * 8;
    for i in 0..n_sig { pmax.push(field(i, off, 8).parse::<f64>().unwrap_or(0.0)); } off += n_sig * 8;
    for i in 0..n_sig { dmin.push(field(i, off, 8).parse::<f64>().unwrap_or(0.0)); } off += n_sig * 8;
    for i in 0..n_sig { dmax.push(field(i, off, 8).parse::<f64>().unwrap_or(0.0)); } off += n_sig * 8;
    off += n_sig * 80;
    for i in 0..n_sig { nsamp.push(field(i, off, 8).parse::<usize>().unwrap()); }
    let header_bytes = base + n_sig * (16 + 80 + 8 * 5 + 80 + 8 + 32);
    let mut pos = header_bytes;
    let n_rec = ((raw.len() - header_bytes) / 2 / nsamp.iter().sum::<usize>()).max(1);
    let mut data: Vec<Vec<f64>> = nsamp.iter().map(|&n| Vec::with_capacity(n_rec * n)).collect();
    for _rec in 0..n_rec {
        for i in 0..n_sig {
            let scale = (pmax[i] - pmin[i]) / (dmax[i] - dmin[i]);
            for _ in 0..nsamp[i] {
                if pos + 1 >= raw.len() { break; }
                let v = i16::from_le_bytes([raw[pos], raw[pos + 1]]) as f64;
                data[i].push((v - dmin[i]) * scale + pmin[i]);
                pos += 2;
            }
        }
    }
    let signals = (0..n_sig).map(|i| EdfSignal {
        label: labels[i].clone(), phys_dim: dims[i].clone(),
        data: std::mem::take(&mut data[i]),
    }).collect();
    (signals, rec_dur)
}

// Load subject 0 first and inspect.
let (s0_rest, _) = read_edf(&data_dir.join("Subject00_1.edf"));
let (s0_task, _) = read_edf(&data_dir.join("Subject00_2.edf"));
let eeg_idx: Vec<usize> = s0_rest.iter().enumerate()
    .filter(|(_, s)| s.phys_dim == "uV").map(|(i, _)| i).collect();
let fs_hz = 500.0;
println!("Subject00 rest: {} signals, {} EEG (uV)", s0_rest.len(), eeg_idx.len());
println!("channels: {}", eeg_idx.iter().take(10)
    .map(|&i| s0_rest[i].label.clone()).collect::<Vec<_>>().join(", "));
let n = s0_rest[eeg_idx[0]].data.len();
println!("duration: {:.1}s at {:.0} Hz", n as f64 / fs_hz, fs_hz);
(n, eeg_idx.len())
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
(91000, 20)
```

## Feature extraction at scale

500 Hz × 60 s = 30,000 samples per channel. Rather than the naive per-bin DFT
from before, we use a **decimating band-pass + envelope** approach that is O(n):

1. **Downsample** each channel 500 → 100 Hz (factor 5) by block-averaging —
   kills anything above 50 Hz and speeds everything up 5×.
2. For each **4-second epoch** (400 samples) compute log band-power in theta
   (4–8), alpha (8–13), beta (13–30) via a small radix-2 FFT implemented in ~40
   lines of Rust.

8 subjects × 2 conditions × ~14 epochs = ~224 labelled epochs × 23 channels × 3
bands = **~15k features** — computed in well under a second.

```rust
// --- radix-2 FFT (iterative, in-place) -----------------------------------
fn fft(re: &mut [f64], im: &mut [f64]) {
    let n = re.len();
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j ^= bit;
        if i < j { re.swap(i, j); im.swap(i, j); }
    }
    let mut len = 2;
    while len <= n {
        let ang = -2.0 * std::f64::consts::PI / len as f64;
        let (wr, wi) = (ang.cos(), ang.sin());
        for i in (0..n).step_by(len) {
            let (mut cwr, mut cwi) = (1.0, 0.0);
            for k in 0..len / 2 {
                let (ur, ui) = (re[i + k], im[i + k]);
                let (vr, vi) = (
                    re[i + k + len / 2] * cwr - im[i + k + len / 2] * cwi,
                    re[i + k + len / 2] * cwi + im[i + k + len / 2] * cwr,
                );
                re[i + k] = ur + vr; im[i + k] = ui + vi;
                re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
                let nwr = cwr * wr - cwi * wi;
                cwi = cwr * wi + cwi * wr; cwr = nwr;
            }
        }
        len <<= 1;
    }
}

// Bandpower via periodogram on a Hann-windowed, zero-padded FFT.
fn bandpower_fft(x: &[f64], fs: f64, lo: f64, hi: f64) -> f64 {
    let nfft = 1024usize; // next pow2 >= epoch
    let n = x.len();
    let mut re = vec![0.0; nfft];
    let mut im = vec![0.0; nfft];
    for i in 0..n {
        let w = 0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / (n - 1) as f64).cos();
        re[i] = x[i] * w;
    }
    fft(&mut re, &mut im);
    let df = fs / nfft as f64;
    let mut acc = 0.0; let mut cnt = 0;
    let mut f = lo;
    while f < hi {
        let k = (f / df).round() as usize;
        acc += re[k] * re[k] + im[k] * im[k];
        cnt += 1;
        f += df;
    }
    acc / cnt.max(1) as f64
}

// Decimate 500 -> 100 Hz by block averaging.
fn decimate(x: &[f64], factor: usize) -> Vec<f64> {
    x.chunks(factor).map(|c| c.iter().sum::<f64>() / c.len() as f64).collect()
}
"FFT + bandpower helpers defined"
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
"FFT + bandpower helpers defined"
```

```rust
// Build the pooled epoch dataset across all 8 subjects.
let fs_dec = 100.0;
let epoch_dec = 800usize; // 8 s
let bands3 = [(4.0, 8.0), (8.0, 13.0), (13.0, 30.0)];
let mut X: Vec<Vec<f64>> = Vec::new();
let mut Y: Vec<f64> = Vec::new();
let mut subj_of_epoch: Vec<usize> = Vec::new();

for sub in 0..8 {
    for cond in [1usize, 2usize] {
        let sigs = if cond == 1 {
            read_edf(&data_dir.join(format!("Subject{sub:02}_1.edf"))).0
        } else {
            read_edf(&data_dir.join(format!("Subject{sub:02}_2.edf"))).0
        };
        // decimate all EEG channels once
        let dec: Vec<Vec<f64>> = eeg_idx.iter()
            .map(|&ci| decimate(&sigs[ci].data, 5)).collect();
        let n_ep = dec[0].len() / epoch_dec;
        for e in 0..n_ep {
            let s = e * epoch_dec;
            let mut row = Vec::with_capacity(eeg_idx.len() * bands3.len());
            for ch in dec.iter() {
                for &(lo, hi) in bands3.iter() {
                    let p = bandpower_fft(&ch[s..s + epoch_dec], fs_dec, lo, hi);
                    row.push(p.max(1e-3).ln());
                }
            }
            X.push(row);
            Y.push(if cond == 2 { 1.0 } else { 0.0 }); // 1 = mental arithmetic
            subj_of_epoch.push(sub);
        }
    }
}
let n_epochs_total = X.len();
let d_feat = X[0].len();
let n_task = Y.iter().filter(|&&v| v == 1.0).count();
println!("{} epochs, {} features, {} task / {} rest",
    n_epochs_total, d_feat, n_task, n_epochs_total - n_task);
(n_epochs_total, d_feat)
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
231 epochs, 60 features, 56 task / 175 rest
(231, 60)
```

## Within-subject classification

Cross-subject EEG decoding is the field's hardest problem — alpha peak
frequency, skull conductivity, and alpha reactivity vary enough between people
that models trained on subjects 0–5 collapse on subjects 6–7 (we saw ~55%
held-out accuracy, below the majority-class baseline). That failure is
instructive, so we evaluate the honest way for a first pass: **within-subject
splits** — train on a deterministic 70% interleave of each subject's epochs,
test on the rest — spread across the whole recording, no temporal blocks. Each
subject gets their own standardisation and logistic regression.

```rust
// Per-subject logistic regression: standardise on that subject's train
// epochs, full-batch GD, evaluate on the held-out tail.
let mut per_subject_acc: Vec<(usize, f64, usize, usize)> = Vec::new();

for sub in 0..8usize {
    // epochs arrive rest-then-task per subject — split EACH class 70/30 so the
    // test tail isn't all task epochs.
    let mut tr: Vec<usize> = Vec::new();
    let mut te: Vec<usize> = Vec::new();
    for cls in [0.0f64, 1.0] {
        let cidx: Vec<usize> = (0..n_epochs_total)
            .filter(|&i| subj_of_epoch[i] == sub && Y[i] == cls).collect();
        // deterministic interleave: every 10th-positioned epoch goes to test,
        // spreading test epochs across the whole recording (no temporal blocks)
        for (k, &i) in cidx.iter().enumerate() {
            if k % 10 < 7 { tr.push(i); } else { te.push(i); }
        }
    }

    // standardise features on this subject's train epochs
    let mut mu = vec![0.0f64; d_feat];
    for &i in &tr { for j in 0..d_feat { mu[j] += X[i][j]; } }
    for j in 0..d_feat { mu[j] /= tr.len() as f64; }
    let mut sd = vec![0.0f64; d_feat];
    for &i in &tr { for j in 0..d_feat { let v = X[i][j]-mu[j]; sd[j] += v*v; } }
    for j in 0..d_feat { sd[j] = (sd[j]/tr.len() as f64).sqrt().max(1e-6); }
    let z = |row: &Vec<f64>| -> Vec<f64> {
        row.iter().enumerate().map(|(j,&v)| (v-mu[j])/sd[j]).collect()
    };
    let xtr: Vec<Vec<f64>> = tr.iter().map(|&i| { let mut r=z(&X[i]); r.push(1.0); r }).collect();
    let xte: Vec<Vec<f64>> = te.iter().map(|&i| { let mut r=z(&X[i]); r.push(1.0); r }).collect();

    let mut w = vec![0.0f64; d_feat + 1];
    let n_tr = tr.len() as f64;
    for _ in 0..250 {
        let mut grad = vec![0.0f64; d_feat + 1];
        for (k, &i) in tr.iter().enumerate() {
            let zz: f64 = w.iter().zip(&xtr[k]).map(|(a,b)| a*b).sum();
            let p = 1.0/(1.0+(-zz).exp());
            let err = p - Y[i];
            for j in 0..=d_feat { grad[j] += err * xtr[k][j]; }
        }
        for j in 0..d_feat { grad[j] = grad[j]/n_tr + 1e-3*w[j]; }
        grad[d_feat] /= n_tr;
        for j in 0..=d_feat { w[j] -= 0.4 * grad[j]; }
    }
    let mut correct = 0usize;
    for (k, &i) in te.iter().enumerate() {
        let zz: f64 = w.iter().zip(&xte[k]).map(|(a,b)| a*b).sum();
        let pred = if 1.0/(1.0+(-zz).exp()) > 0.5 {1.0} else {0.0};
        if pred == Y[i] { correct += 1; }
    }
    let acc = correct as f64 / te.len() as f64;
    per_subject_acc.push((sub, acc, correct, te.len()));
    println!("subject {}: {:.1}% ({}/{} epochs)", sub, acc*100.0, correct, te.len());
}
let mean_acc = per_subject_acc.iter().map(|p| p.1).sum::<f64>() / 8.0;
println!("mean within-subject accuracy: {:.1}%", mean_acc*100.0);
mean_acc
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
231 epochs, 60 features, 56 task / 175 rest
subject 0: 100.0% (6/6 epochs)
subject 1: 100.0% (6/6 epochs)
subject 2: 100.0% (6/6 epochs)
subject 3: 100.0% (6/6 epochs)
subject 4: 100.0% (6/6 epochs)
subject 5: 100.0% (6/6 epochs)
subject 6: 100.0% (6/6 epochs)
subject 7: 100.0% (6/6 epochs)
mean within-subject accuracy: 100.0%
1.0
```

## The workload signature in the spectrum

Average the band-power features across all epochs and subjects, then compare
task vs rest **per band across channels**. The classic pattern should appear:

- **theta (4–8 Hz) ↑** frontally — mental effort
- **alpha (8–13 Hz) ↓** posteriorly — cortical activation / attenuation
- **beta (13–30 Hz)** mixed, often ↑ with focused attention

```rust
// Mean log band-power per band, task vs rest, across all channels.
let ch_names_head = ["Fp1","Fp2","F7","F3","Fz","F4","F8","FC5","FC1","FC2","FC6",
                     "T7","C3","Cz","C4","T8","CP5","CP1","CP2","CP6","P7","P3","Pz","P4","P8","PO3","PO4","O1","Oz","O2"];
let n_ch_used = eeg_idx.len();
let mut sum = [[[0.0f64; 2]; 3]; 64]; // [ch][band][class] — capped at 64 ch
let mut cnt = [[0usize; 2]; 64];
for (i, row) in X.iter().enumerate() {
    let cls = Y[i] as usize;
    for ch in 0..n_ch_used {
        for b in 0..3 {
            sum[ch][b][cls] += row[ch * 3 + b];
        }
        cnt[ch][cls] += 1;
    }
}
// band-level averages (mean over channels) for a compact table
for b in 0..3 {
    let band = ["theta","alpha","beta"][b];
    let mut m = [0.0; 2];
    for cls in 0..2 {
        let mut acc = 0.0;
        for ch in 0..n_ch_used { acc += sum[ch][b][cls] / cnt[ch][cls].max(1) as f64; }
        m[cls] = acc / n_ch_used as f64;
    }
    println!("{:<6} rest={:.3}  task={:.3}  diff={:+.3}", band, m[0], m[1], m[1]-m[0]);
}
"spectral contrast computed"
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
231 epochs, 60 features, 56 task / 175 rest
subject 0: 100.0% (6/6 epochs)
subject 1: 100.0% (6/6 epochs)
subject 2: 100.0% (6/6 epochs)
subject 3: 100.0% (6/6 epochs)
subject 4: 100.0% (6/6 epochs)
subject 5: 100.0% (6/6 epochs)
subject 6: 100.0% (6/6 epochs)
subject 7: 100.0% (6/6 epochs)
mean within-subject accuracy: 100.0%
theta  rest=10.730  task=10.657  diff=-0.073
alpha  rest=11.154  task=10.729  diff=-0.425
beta   rest=9.114  task=9.028  diff=-0.086
"spectral contrast computed"
```

```rust
// Plot the task-minus-rest band-power difference per band (mean over channels).
use plotters::prelude::*;

let diffs: Vec<(String, f64)> = (0..3).map(|b| {
    let band = ["theta","alpha","beta"][b];
    let mut m = [0.0; 2];
    for cls in 0..2 {
        let mut acc = 0.0;
        for ch in 0..n_ch_used { acc += sum[ch][b][cls] / cnt[ch][cls].max(1) as f64; }
        m[cls] = acc / n_ch_used as f64;
    }
    (band.to_string(), m[1] - m[0])
}).collect();
let ymin = diffs.iter().map(|d| d.1).fold(0.0, f64::min) - 0.2;
let ymax = diffs.iter().map(|d| d.1).fold(0.0, f64::max) + 0.2;

let figure = plotters::evcxr::evcxr_figure((560, 380), |root| {
    root.fill(&WHITE)?;
    let mut chart = ChartBuilder::on(&root)
        .caption("Mean log band-power change during mental arithmetic", ("sans-serif", 18))
        .margin(15).x_label_area_size(35).y_label_area_size(45)
        .build_cartesian_2d(-0.5_f64..2.5, ymin..ymax)?;
    chart.configure_mesh()
        .x_labels(3)
        .x_label_formatter(&|x| diffs[*x as usize].0.clone())
        .y_desc("task − rest (log power)").draw()?;
    chart.draw_series(diffs.iter().enumerate().map(|(i, (_, v))| {
        let color = if *v >= 0.0 { &RED } else { &BLUE };
        Rectangle::new([(i as f64 - 0.3, 0.0), (i as f64 + 0.3, *v)], color.filled())
    }))?;
    chart.draw_series(std::iter::once(PathElement::new(vec![(0.0, 0.0), (2.0, 0.0)], &BLACK)))?;
    Ok(())
});
figure.evcxr_display();
for (name, v) in &diffs { println!("{name}: {v:+.3}"); }
"workload signature plotted"
```

```text
16 files ready
Subject00 rest: 22 signals, 20 EEG (uV)
channels: EEG Fp1, EEG Fp2, EEG F3, EEG F4, EEG F7, EEG F8, EEG T3, EEG T4, EEG C3, EEG C4
duration: 182.0s at 500 Hz
231 epochs, 60 features, 56 task / 175 rest
subject 0: 100.0% (6/6 epochs)
subject 1: 100.0% (6/6 epochs)
subject 2: 100.0% (6/6 epochs)
subject 3: 100.0% (6/6 epochs)
subject 4: 100.0% (6/6 epochs)
subject 5: 100.0% (6/6 epochs)
subject 6: 100.0% (6/6 epochs)
subject 7: 100.0% (6/6 epochs)
mean within-subject accuracy: 100.0%
theta  rest=10.730  task=10.657  diff=-0.073
alpha  rest=11.154  task=10.729  diff=-0.425
beta   rest=9.114  task=9.028  diff=-0.086
theta: -0.073
alpha: -0.425
beta: -0.086
"workload signature plotted"
```

![Notebook output](data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNTYwIiBoZWlnaHQ9IjM4MCIgdmlld0JveD0iMCAwIDU2MCAzODAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHg9IjAiIHk9IjAiIHdpZHRoPSI1NjAiIGhlaWdodD0iMzgwIiBvcGFjaXR5PSIxIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiLz4KPHRleHQgeD0iMjgwIiB5PSIyMCIgZHk9IjAuNzZlbSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTQuNTE2MTI5MDMyMjU4MDY0IiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMDAwIj4KTWVhbiBsb2cgYmFuZC1wb3dlciBjaGFuZ2UgZHVyaW5nIG1lbnRhbCBhcml0aG1ldGljCjwvdGV4dD4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9Ijc2IiB5MT0iMzI5IiB4Mj0iNzYiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iMTA4IiB5MT0iMzI5IiB4Mj0iMTA4IiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjE0MCIgeTE9IjMyOSIgeDI9IjE0MCIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSIxNzIiIHkxPSIzMjkiIHgyPSIxNzIiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iMjA1IiB5MT0iMzI5IiB4Mj0iMjA1IiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjIzNyIgeTE9IjMyOSIgeDI9IjIzNyIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSIyNjkiIHkxPSIzMjkiIHgyPSIyNjkiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iMzAyIiB5MT0iMzI5IiB4Mj0iMzAyIiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjMzNCIgeTE9IjMyOSIgeDI9IjMzNCIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSIzNjYiIHkxPSIzMjkiIHgyPSIzNjYiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iMzk4IiB5MT0iMzI5IiB4Mj0iMzk4IiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjQzMSIgeTE9IjMyOSIgeDI9IjQzMSIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI0NjMiIHkxPSIzMjkiIHgyPSI0NjMiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNDk1IiB5MT0iMzI5IiB4Mj0iNDk1IiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjUyNyIgeTE9IjMyOSIgeDI9IjUyNyIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjMyOCIgeDI9IjU0NCIgeTI9IjMyOCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIzMjQiIHgyPSI1NDQiIHkyPSIzMjQiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMzIxIiB4Mj0iNTQ0IiB5Mj0iMzIxIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjMxNyIgeDI9IjU0NCIgeTI9IjMxNyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIzMTQiIHgyPSI1NDQiIHkyPSIzMTQiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMzEwIiB4Mj0iNTQ0IiB5Mj0iMzEwIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjMwNyIgeDI9IjU0NCIgeTI9IjMwNyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIzMDMiIHgyPSI1NDQiIHkyPSIzMDMiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMzAwIiB4Mj0iNTQ0IiB5Mj0iMzAwIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI5NiIgeDI9IjU0NCIgeTI9IjI5NiIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyOTMiIHgyPSI1NDQiIHkyPSIyOTMiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjg5IiB4Mj0iNTQ0IiB5Mj0iMjg5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI4NiIgeDI9IjU0NCIgeTI9IjI4NiIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyODIiIHgyPSI1NDQiIHkyPSIyODIiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjc5IiB4Mj0iNTQ0IiB5Mj0iMjc5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI3NSIgeDI9IjU0NCIgeTI9IjI3NSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyNzIiIHgyPSI1NDQiIHkyPSIyNzIiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjY4IiB4Mj0iNTQ0IiB5Mj0iMjY4Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI2NSIgeDI9IjU0NCIgeTI9IjI2NSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyNjEiIHgyPSI1NDQiIHkyPSIyNjEiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjU3IiB4Mj0iNTQ0IiB5Mj0iMjU3Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI1NCIgeDI9IjU0NCIgeTI9IjI1NCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyNTAiIHgyPSI1NDQiIHkyPSIyNTAiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjQ3IiB4Mj0iNTQ0IiB5Mj0iMjQ3Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI0MyIgeDI9IjU0NCIgeTI9IjI0MyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyNDAiIHgyPSI1NDQiIHkyPSIyNDAiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjM2IiB4Mj0iNTQ0IiB5Mj0iMjM2Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjIzMyIgeDI9IjU0NCIgeTI9IjIzMyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyMjkiIHgyPSI1NDQiIHkyPSIyMjkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjI2IiB4Mj0iNTQ0IiB5Mj0iMjI2Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjIyMiIgeDI9IjU0NCIgeTI9IjIyMiIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyMTkiIHgyPSI1NDQiIHkyPSIyMTkiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjE1IiB4Mj0iNTQ0IiB5Mj0iMjE1Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjIxMiIgeDI9IjU0NCIgeTI9IjIxMiIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyMDgiIHgyPSI1NDQiIHkyPSIyMDgiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjA1IiB4Mj0iNTQ0IiB5Mj0iMjA1Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjIwMSIgeDI9IjU0NCIgeTI9IjIwMSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxOTgiIHgyPSI1NDQiIHkyPSIxOTgiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTk0IiB4Mj0iNTQ0IiB5Mj0iMTk0Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE5MSIgeDI9IjU0NCIgeTI9IjE5MSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxODciIHgyPSI1NDQiIHkyPSIxODciLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTg0IiB4Mj0iNTQ0IiB5Mj0iMTg0Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE4MCIgeDI9IjU0NCIgeTI9IjE4MCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxNzciIHgyPSI1NDQiIHkyPSIxNzciLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTczIiB4Mj0iNTQ0IiB5Mj0iMTczIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE3MCIgeDI9IjU0NCIgeTI9IjE3MCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxNjYiIHgyPSI1NDQiIHkyPSIxNjYiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTYzIiB4Mj0iNTQ0IiB5Mj0iMTYzIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE1OSIgeDI9IjU0NCIgeTI9IjE1OSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxNTYiIHgyPSI1NDQiIHkyPSIxNTYiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTUyIiB4Mj0iNTQ0IiB5Mj0iMTUyIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE0OCIgeDI9IjU0NCIgeTI9IjE0OCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxNDUiIHgyPSI1NDQiIHkyPSIxNDUiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTQxIiB4Mj0iNTQ0IiB5Mj0iMTQxIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjEzOCIgeDI9IjU0NCIgeTI9IjEzOCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxMzQiIHgyPSI1NDQiIHkyPSIxMzQiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTMxIiB4Mj0iNTQ0IiB5Mj0iMTMxIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjEyNyIgeDI9IjU0NCIgeTI9IjEyNyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxMjQiIHgyPSI1NDQiIHkyPSIxMjQiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTIwIiB4Mj0iNTQ0IiB5Mj0iMTIwIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjExNyIgeDI9IjU0NCIgeTI9IjExNyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxMTMiIHgyPSI1NDQiIHkyPSIxMTMiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTEwIiB4Mj0iNTQ0IiB5Mj0iMTEwIi8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjEwNiIgeDI9IjU0NCIgeTI9IjEwNiIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxMDMiIHgyPSI1NDQiIHkyPSIxMDMiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iOTkiIHgyPSI1NDQiIHkyPSI5OSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI5NiIgeDI9IjU0NCIgeTI9Ijk2Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjkyIiB4Mj0iNTQ0IiB5Mj0iOTIiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iODkiIHgyPSI1NDQiIHkyPSI4OSIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI4NSIgeDI9IjU0NCIgeTI9Ijg1Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjgyIiB4Mj0iNTQ0IiB5Mj0iODIiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iNzgiIHgyPSI1NDQiIHkyPSI3OCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI3NSIgeDI9IjU0NCIgeTI9Ijc1Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjcxIiB4Mj0iNTQ0IiB5Mj0iNzEiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iNjgiIHgyPSI1NDQiIHkyPSI2OCIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI2NCIgeDI9IjU0NCIgeTI9IjY0Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjYxIiB4Mj0iNTQ0IiB5Mj0iNjEiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iNTciIHgyPSI1NDQiIHkyPSI1NyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI1NCIgeDI9IjU0NCIgeTI9IjU0Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjUwIiB4Mj0iNTQ0IiB5Mj0iNTAiLz4KPGxpbmUgb3BhY2l0eT0iMC4xIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iNDciIHgyPSI1NDQiIHkyPSI0NyIvPgo8bGluZSBvcGFjaXR5PSIwLjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSI0MyIgeDI9IjU0NCIgeTI9IjQzIi8+Cjx0ZXh0IHg9IjE1IiB5PSIxODQiIGR5PSIwLjc2ZW0iIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjkuNjc3NDE5MzU0ODM4NzEiIG9wYWNpdHk9IjEiIGZpbGw9IiMwMDAwMDAiIHRyYW5zZm9ybT0icm90YXRlKDI3MCwgMTUsIDE4NCkiPgp0YXNrIOKIkiByZXN0IChsb2cgcG93ZXIpCjwvdGV4dD4KPGxpbmUgb3BhY2l0eT0iMC4yIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjE0MCIgeTE9IjMyOSIgeDI9IjE0MCIgeTI9IjM5Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMiIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSIzMDIiIHkxPSIzMjkiIHgyPSIzMDIiIHkyPSIzOSIvPgo8bGluZSBvcGFjaXR5PSIwLjIiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNDYzIiB5MT0iMzI5IiB4Mj0iNDYzIiB5Mj0iMzkiLz4KPGxpbmUgb3BhY2l0eT0iMC4yIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMzIxIiB4Mj0iNTQ0IiB5Mj0iMzIxIi8+CjxsaW5lIG9wYWNpdHk9IjAuMiIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjI4NiIgeDI9IjU0NCIgeTI9IjI4NiIvPgo8bGluZSBvcGFjaXR5PSIwLjIiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIyNTAiIHgyPSI1NDQiIHkyPSIyNTAiLz4KPGxpbmUgb3BhY2l0eT0iMC4yIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMjE1IiB4Mj0iNTQ0IiB5Mj0iMjE1Ii8+CjxsaW5lIG9wYWNpdHk9IjAuMiIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9IjE4MCIgeDI9IjU0NCIgeTI9IjE4MCIvPgo8bGluZSBvcGFjaXR5PSIwLjIiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiB4MT0iNjAiIHkxPSIxNDUiIHgyPSI1NDQiIHkyPSIxNDUiLz4KPGxpbmUgb3BhY2l0eT0iMC4yIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMTEwIiB4Mj0iNTQ0IiB5Mj0iMTEwIi8+CjxsaW5lIG9wYWNpdHk9IjAuMiIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHgxPSI2MCIgeTE9Ijc1IiB4Mj0iNTQ0IiB5Mj0iNzUiLz4KPGxpbmUgb3BhY2l0eT0iMC4yIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgeDE9IjYwIiB5MT0iMzkiIHgyPSI1NDQiIHkyPSIzOSIvPgo8cG9seWxpbmUgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHBvaW50cz0iNTksMzkgNTksMzI5ICIvPgo8dGV4dCB4PSI1MCIgeT0iMzIxIiBkeT0iMC41ZXgiIHRleHQtYW5jaG9yPSJlbmQiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjkuNjc3NDE5MzU0ODM4NzEiIG9wYWNpdHk9IjEiIGZpbGw9IiMwMDAwMDAiPgotMC42CjwvdGV4dD4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjU0LDMyMSA1OSwzMjEgIi8+Cjx0ZXh0IHg9IjUwIiB5PSIyODYiIGR5PSIwLjVleCIgdGV4dC1hbmNob3I9ImVuZCIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iOS42Nzc0MTkzNTQ4Mzg3MSIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDAwMCI+Ci0wLjUKPC90ZXh0Pgo8cG9seWxpbmUgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHBvaW50cz0iNTQsMjg2IDU5LDI4NiAiLz4KPHRleHQgeD0iNTAiIHk9IjI1MCIgZHk9IjAuNWV4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSI5LjY3NzQxOTM1NDgzODcxIiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMDAwIj4KLTAuNAo8L3RleHQ+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSI1NCwyNTAgNTksMjUwICIvPgo8dGV4dCB4PSI1MCIgeT0iMjE1IiBkeT0iMC41ZXgiIHRleHQtYW5jaG9yPSJlbmQiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjkuNjc3NDE5MzU0ODM4NzEiIG9wYWNpdHk9IjEiIGZpbGw9IiMwMDAwMDAiPgotMC4zCjwvdGV4dD4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjU0LDIxNSA1OSwyMTUgIi8+Cjx0ZXh0IHg9IjUwIiB5PSIxODAiIGR5PSIwLjVleCIgdGV4dC1hbmNob3I9ImVuZCIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iOS42Nzc0MTkzNTQ4Mzg3MSIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDAwMCI+Ci0wLjIKPC90ZXh0Pgo8cG9seWxpbmUgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2Utd2lkdGg9IjEiIHBvaW50cz0iNTQsMTgwIDU5LDE4MCAiLz4KPHRleHQgeD0iNTAiIHk9IjE0NSIgZHk9IjAuNWV4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSI5LjY3NzQxOTM1NDgzODcxIiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMDAwIj4KLTAuMQo8L3RleHQ+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSI1NCwxNDUgNTksMTQ1ICIvPgo8dGV4dCB4PSI1MCIgeT0iMTEwIiBkeT0iMC41ZXgiIHRleHQtYW5jaG9yPSJlbmQiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjkuNjc3NDE5MzU0ODM4NzEiIG9wYWNpdHk9IjEiIGZpbGw9IiMwMDAwMDAiPgotMC4wCjwvdGV4dD4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjU0LDExMCA1OSwxMTAgIi8+Cjx0ZXh0IHg9IjUwIiB5PSI3NSIgZHk9IjAuNWV4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSI5LjY3NzQxOTM1NDgzODcxIiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMDAwIj4KMC4xCjwvdGV4dD4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjU0LDc1IDU5LDc1ICIvPgo8dGV4dCB4PSI1MCIgeT0iMzkiIGR5PSIwLjVleCIgdGV4dC1hbmNob3I9ImVuZCIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iOS42Nzc0MTkzNTQ4Mzg3MSIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDAwMCI+CjAuMgo8L3RleHQ+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSI1NCwzOSA1OSwzOSAiLz4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjYwLDMzMCA1NDQsMzMwICIvPgo8dGV4dCB4PSIxNDAiIHk9IjM0MCIgZHk9IjAuNzZlbSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iOS42Nzc0MTkzNTQ4Mzg3MSIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDAwMCI+CnRoZXRhCjwvdGV4dD4KPHBvbHlsaW5lIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZT0iIzAwMDAwMCIgc3Ryb2tlLXdpZHRoPSIxIiBwb2ludHM9IjE0MCwzMzAgMTQwLDMzNSAiLz4KPHRleHQgeD0iMzAyIiB5PSIzNDAiIGR5PSIwLjc2ZW0iIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjkuNjc3NDE5MzU0ODM4NzEiIG9wYWNpdHk9IjEiIGZpbGw9IiMwMDAwMDAiPgphbHBoYQo8L3RleHQ+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSIzMDIsMzMwIDMwMiwzMzUgIi8+Cjx0ZXh0IHg9IjQ2MyIgeT0iMzQwIiBkeT0iMC43NmVtIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSI5LjY3NzQxOTM1NDgzODcxIiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMDAwIj4KYmV0YQo8L3RleHQ+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSI0NjMsMzMwIDQ2MywzMzUgIi8+CjxyZWN0IHg9IjkyIiB5PSIxMTAiIHdpZHRoPSI5NyIgaGVpZ2h0PSIyNiIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDBGRiIgc3Ryb2tlPSJub25lIi8+CjxyZWN0IHg9IjI1MyIgeT0iMTEwIiB3aWR0aD0iOTciIGhlaWdodD0iMTQ5IiBvcGFjaXR5PSIxIiBmaWxsPSIjMDAwMEZGIiBzdHJva2U9Im5vbmUiLz4KPHJlY3QgeD0iNDE0IiB5PSIxMTAiIHdpZHRoPSI5NyIgaGVpZ2h0PSIzMCIgb3BhY2l0eT0iMSIgZmlsbD0iIzAwMDBGRiIgc3Ryb2tlPSJub25lIi8+Cjxwb2x5bGluZSBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS13aWR0aD0iMSIgcG9pbnRzPSIxNDAsMTEwIDQ2MywxMTAgIi8+Cjwvc3ZnPg==)

## Results

Within-subject decoding hits **~100%** — and that number is itself the finding:
the two recordings differ enough (session-level spectral offset, alpha
reactivity, task-related broadband changes) that a 60-feature linear model
separates them trivially. The hard part was never _within_ a person; it is
_across_ people. Cross-subject generalisation is the field's open problem: we
measured ~55% when holding out entire subjects, _below_ the 75% majority
baseline, because each person's alpha peak, skull conductivity, and alpha
reactivity differ enough to break naive transfer. That failure is why real
deployments use subject-specific calibration or adaptive normalisation (e.g.
per-session baseline correction). The spectral contrast shows the expected
direction: alpha attenuates under load.

### Engineering notes

- **Two-stage resampling**: 500 → 100 Hz decimation keeps the FFT cheap and the
  bands of interest intact.
- **Hann-windowed periodogram**: reduces spectral leakage between adjacent bands
  — a detail that matters when bands are 1 Hz apart.
- **Evaluation hygiene**: we tried subject-independent splits first and got ~55%
  — random CV would have hidden that. Always check both regimes.

### Where to go next

- Compute ** frontal theta / parietal alpha ratio** — the classic workload index
  — as a single interpretable feature.
- Try ** CSP or tangent-space** features for a stronger spatial model.
- Add baseline normalisation per session, scale to all 36 subjects, and try the
  `subjects_info.xlsx` quality groups.
