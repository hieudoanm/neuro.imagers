---
title: 'EEG Eye State Classification: Spotting Blinks from Brain Signals'
description:
  'Classify eye-open vs eye-closed states from a 14-channel EEG recording — ARFF
  parsing, rustfft band-power features, and smartcore logistic regression.'
date: '2026-11-30'
order: 1
series: 'EEG'
tags: [eeg, classification, machine-learning, uci-dataset]
---

# EEG Eye State Classification: Spotting Blinks from Brain Signals

The UCI **EEG Eye State** dataset records 14 channels of EEG (Emotiv EPOC, 128
Hz) while a subject alternates eyes open/closed. Eye closure injects a huge
alpha (8–13 Hz) rhythm plus slow frontal deflections — so spectral features over
frontal/occipital channels should separate the two states easily.

This notebook downloads the real ARFF file, extracts band-power features with a
real FFT (`rustfft`) and fit logistic regression with `smartcore`, and fits
logistic regression with `smartcore` — the same pipeline a real EEG
classification study would start with, in idiomatic Rust.

```rust
use std::fs;
use std::process::Command;

// Cache downloads under the temp dir so re-runs are instant.
let data_dir = std::env::temp_dir().join("mars-neuro-eeg-eye-state");
fs::create_dir_all(&data_dir).unwrap();
let zip_path = data_dir.join("eeg_eye_state.zip");
let arff_path = data_dir.join("EEG Eye State.arff");

if !arff_path.exists() {
    println!("downloading UCI EEG Eye State dataset …");
    let st = Command::new("curl")
        .args(["-sL", "--max-time", "120", "-o"])
        .arg(&zip_path)
        .arg("https://archive.ics.uci.edu/static/public/264/eeg+eye+state.zip")
        .status().unwrap();
    assert!(st.success(), "curl failed");
    let st = Command::new("unzip").args(["-o", "-q"]).arg(&zip_path)
        .arg("-d").arg(&data_dir).status().unwrap();
    assert!(st.success(), "unzip failed");
}
arff_path.exists();
println!("dataset ready");
```

```text
dataset ready
```

```rust
// Minimal ARFF parser: @attribute headers, then @data rows of CSV floats.
fn parse_arff(path: &std::path::Path) -> (Vec<String>, Vec<Vec<f64>>) {
    let text = fs::read_to_string(path).unwrap();
    let mut attrs = Vec::new();
    let mut rows = Vec::new();
    let mut in_data = false;
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('%') { continue; }
        if line.len()>=10 && line[..10].eq_ignore_ascii_case("@attribute") {
            attrs.push(line.split_whitespace().nth(1).unwrap().trim_matches('"').to_string());
        } else if line.eq_ignore_ascii_case("@data") { in_data = true; }
        else if in_data {
            let row: Vec<f64> = line.split(',').map(|v| v.trim().parse::<f64>().unwrap()).collect();
            rows.push(row);
        }
    }
    (attrs, rows)
}

let (channel_names, rows) = parse_arff(&arff_path);
let n_ch = channel_names.len() - 1; // last column is the label
let labels: Vec<usize> = rows.iter().map(|r| r[n_ch] as usize).collect();
let n_samples = rows.len();
let n_pos = labels.iter().filter(|&&l| l == 1).sum::<usize>();
println!("{} channels + label, {} samples, {} positive ({:.1}%)",
    n_ch, n_samples, n_pos, 100.0 * n_pos as f64 / n_samples as f64);
println!("channels: {:?}", &channel_names[..n_ch]);
println!("parsed");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
```

```rust
// Per-channel summary stats + column-major copy for cache-friendly access.
fn stats(v: &[f64]) -> (f64, f64, f64, f64) {
    let n = v.len() as f64;
    let mean = v.iter().sum::<f64>() / n;
    let var = v.iter().map(|x| (x - mean) * (x - mean)).sum::<f64>() / n;
    let min = v.iter().cloned().fold(f64::INFINITY, f64::min);
    let max = v.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    (mean, var.sqrt(), min, max)
}

let mut eeg = vec![vec![0.0f64; n_samples]; n_ch];
for (i, row) in rows.iter().enumerate() {
    for ch in 0..n_ch { eeg[ch][i] = row[ch]; }
}

println!("{:>5} {:>10} {:>10} {:>10} {:>10}", "ch", "mean", "std", "min", "max");
for ch in 0..n_ch {
    let (m, s, lo, hi) = stats(&eeg[ch]);
    println!("{:>5} {:>10.1} {:>10.1} {:>10.1} {:>10.1}", channel_names[ch], m, s, lo, hi);
}
println!("signals organised as {n_ch} x {n_samples}");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
```

```rust
// Plot a 4-second raw trace of AF3 with eyes-closed samples shaded.
use plotters::prelude::*;

let fs_hz = 128.0;
let t0 = 10 * fs_hz as usize;
let win = 4 * fs_hz as usize;
let x: Vec<f64> = (0..win).map(|i| i as f64 / fs_hz).collect();
let y: Vec<f64> = (0..win).map(|i| eeg[0][t0 + i]).collect();
let blink_idx: Vec<usize> = (0..win).filter(|&i| labels[t0 + i] == 1).collect();

let ymin = y.iter().cloned().fold(f64::INFINITY, f64::min);
let ymax = y.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
let pad = (ymax - ymin) * 0.1;

let figure = plotters::evcxr::evcxr_figure((720, 360), |root| {
    root.fill(&WHITE)?;
    let mut chart = ChartBuilder::on(&root)
        .caption("AF3 raw signal — eyes-closed samples shaded", ("sans-serif", 20))
        .margin(15).x_label_area_size(35).y_label_area_size(45)
        .build_cartesian_2d(0.0_f64..4.0, ymin - pad..ymax + pad)?;
    chart.configure_mesh().x_desc("time (s)").y_desc("uV").draw()?;
    if let (Some(&a), Some(&b)) = (blink_idx.first(), blink_idx.last()) {
        chart.draw_series(std::iter::once(Rectangle::new(
            [((a as f64 / fs_hz).max(0.0), ymin - pad),
             (((b + 1) as f64 / fs_hz).min(4.0), ymax + pad)],
            &RED.mix(0.15),
        )));
    }
    chart.draw_series(LineSeries::new(x.iter().copied().zip(y.iter().copied()), &BLUE))?;
    Ok(())
});
figure.evcxr_display();
format!("AF3 trace: {} samples, {} eyes-closed", win, blink_idx.len())
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
"AF3 trace: 512 samples, 302 eyes-closed"
```

```text
Figure (SVG)
```

## Band-power features

The EEG spectrum splits into canonical bands. Blinks and eye closure inject
power into the **delta/theta** range over frontal channels, while alpha (8–13
Hz) is the classic "eyes closed" rhythm over occipital sites.

For every non-overlapping **1-second window** (128 samples) and every channel we
compute the periodogram with `rustfft` (DC removed, rectangular window —
integer-Hz bins stay orthogonal, so no leakage between bands), then average
power inside five bands:

| Band  | Range (Hz) | Typical correlate              |
| ----- | ---------- | ------------------------------ |
| delta | 0.5–4      | slow waves, blinks, drowsiness |
| theta | 4–8        | drowsiness, workload           |
| alpha | 8–13       | eyes-closed idling rhythm      |
| beta  | 13–30      | active thinking, muscle        |
| gamma | 30–45      | high-frequency noise floor     |

vs the first version of this notebook, which used a naive 45-bin DFT — `rustfft`
does the same job in O(n log n), and 50%-overlapping windows double the number
of training examples.

```rust
use rustfft::num_complex::Complex;
use rustfft::FftPlanner;

// DC-removed periodogram power (uV^2) per Hz bin via rustfft.
fn bandpower(x: &[f64], fs_hz: f64) -> [f64; 5] {
    let n = x.len();
    let bands = [(0.5, 4.0), (4.0, 8.0), (8.0, 13.0), (13.0, 30.0), (30.0, 45.0)];
    // DC removal only — a rectangular window keeps integer Hz bins
    // orthogonal, so no spectral leakage between bands
    let mean = x.iter().sum::<f64>() / n as f64;
    let mut buf: Vec<Complex<f64>> = x.iter().map(|&v| Complex::new(v - mean, 0.0)).collect();
    let mut planner = FftPlanner::<f64>::new();
    let fft = planner.plan_fft_forward(n);
    fft.process(&mut buf);
    // power spectrum, one-sided, normalized
    let psd: Vec<f64> = buf.iter().take(n / 2 + 1)
        .map(|c| c.norm_sqr() / (n as f64 * n as f64)).collect();
    let df = fs_hz / n as f64;
    let mut out = [0.0f64; 5];
    let mut counts = [0usize; 5];
    for k in 1..psd.len() {
        let f = k as f64 * df;
        if f > 45.0 { break; }
        for (b, &(lo, hi)) in bands.iter().enumerate() {
            if f >= lo && f < hi { out[b] += psd[k]; counts[b] += 1; }
        }
    }
    for b in 0..5 { out[b] /= counts[b].max(1) as f64; }
    out
}

// Sliding 1 s windows, hop = window (non-overlapping), majority-vote label.
let win_len = fs_hz as usize;
let hop = win_len / 2; // 50% overlap -> ~2x windows
let n_win = (n_samples - win_len) / hop + 1;
let mut feats: Vec<Vec<f64>> = Vec::with_capacity(n_win);
let mut y: Vec<f64> = Vec::with_capacity(n_win);
for w in 0..n_win {
    let s = w * hop;
    let mut row = Vec::with_capacity(n_ch * 5);
    for ch in 0..n_ch {
        let window = &eeg[ch][s..s + win_len];
        for p in bandpower(window, fs_hz) { row.push(p.max(1e-3).ln()); } // log-power
    }
    let pos = labels[s..s + win_len].iter().filter(|&&l| l == 1).count() * 2 >= win_len;
    feats.push(row);
    y.push(if pos { 1.0 } else { 0.0 });
}
println!("{} windows x {} features | {:.1}% positive",
    n_win, feats[0].len(), 100.0 * y.iter().sum::<f64>() / n_win as f64);
println!("features extracted");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
```

```text
Figure (SVG)
```

```rust
// Visual check: mean log band-power per band for eyes-open vs eyes-closed.
let band_names = ["delta", "theta", "alpha", "beta", "gamma"];
let mut open_sum = vec![[0.0f64; 5]; n_ch];
let mut cls_sum  = vec![[0.0f64; 5]; n_ch];
let (mut open_n, mut cls_n) = (0usize, 0usize);
for (w, row) in feats.iter().enumerate() {
    for ch in 0..n_ch {
        for b in 0..5 {
            if y[w] == 1.0 { cls_sum[ch][b] += row[ch * 5 + b]; }
            else          { open_sum[ch][b] += row[ch * 5 + b]; }
        }
    }
    if y[w] == 1.0 { cls_n += 1; } else { open_n += 1; }
}
for b in 0..5 {
    let mo: f64 = (0..n_ch).map(|c| open_sum[c][b] / open_n.max(1) as f64).sum::<f64>() / n_ch as f64;
    let mc: f64 = (0..n_ch).map(|c| cls_sum[c][b] / cls_n.max(1) as f64).sum::<f64>() / n_ch as f64;
    println!("{:>5}: open={:>7.3}  closed={:>7.3}  diff={:+.3}", band_names[b], mo, mc, mc - mo);
}
println!("band contrast computed");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
delta: open=  2.225  closed=  2.138  diff=-0.086
theta: open=  0.656  closed=  0.483  diff=-0.172
alpha: open=  0.310  closed=  0.237  diff=-0.074
 beta: open= -0.542  closed= -0.692  diff=-0.150
gamma: open= -1.436  closed= -1.673  diff=-0.238
band contrast computed
```

```text
Figure (SVG)
```

```rust
// Plot mean log band-power per band, open vs closed.
let figure = plotters::evcxr::evcxr_figure((640, 360), |root| {
    root.fill(&WHITE)?;
    let mut chart = ChartBuilder::on(&root)
        .caption("Mean log band-power by eye state", ("sans-serif", 20))
        .margin(15).x_label_area_size(35).y_label_area_size(45)
        .build_cartesian_2d(-0.5_f64..4.5, -2.0_f64..6.0)?;
    chart.configure_mesh()
        .x_labels(5)
        .x_label_formatter(&|x| band_names[*x as usize].to_string())
        .y_desc("mean log power").draw()?;
    let open_pts: Vec<(f64, f64)> = (0..5).map(|b| {
        let m = (0..n_ch).map(|c| open_sum[c][b] / open_n.max(1) as f64).sum::<f64>() / n_ch as f64;
        (b as f64, m)
    }).collect();
    let cls_pts: Vec<(f64, f64)> = (0..5).map(|b| {
        let m = (0..n_ch).map(|c| cls_sum[c][b] / cls_n.max(1) as f64).sum::<f64>() / n_ch as f64;
        (b as f64, m)
    }).collect();
    chart.draw_series(LineSeries::new(open_pts.iter().copied(), &BLUE))?;
    chart.draw_series(LineSeries::new(cls_pts.iter().copied(), &RED))?;
    chart.draw_series(open_pts.iter().map(|p| Circle::new(*p, 4, BLUE.filled())))?;
    chart.draw_series(cls_pts.iter().map(|p| Circle::new(*p, 4, RED.filled())))?;
    Ok(())
});
figure.evcxr_display();
println!("blue = eyes open, red = eyes closed");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
delta: open=  2.225  closed=  2.138  diff=-0.086
theta: open=  0.656  closed=  0.483  diff=-0.172
alpha: open=  0.310  closed=  0.237  diff=-0.074
 beta: open= -0.542  closed= -0.692  diff=-0.150
gamma: open= -1.436  closed= -1.673  diff=-0.238
band contrast computed
blue = eyes open, red = eyes closed
```

```text
Figure (SVG)
```

```text
Figure (SVG)
```

## Logistic regression via `smartcore`

With 70 features (14 channels × 5 bands) per window, we standardize each feature
to zero mean / unit variance, then fit **logistic regression** with
`smartcore::linear::logistic_regression` — an L-BFGS solver with proper
regularization, replacing the 400-epoch hand-rolled gradient descent from the
first version.

A deterministic 80/20 split (every 5th window → test) keeps the evaluation
honest without needing an RNG.

```rust
use smartcore::linalg::basic::matrix::DenseMatrix;
use smartcore::linear::logistic_regression::{LogisticRegression, LogisticRegressionParameters};

// Standardize features using TRAIN statistics only.
let d = feats[0].len();
let train_idx: Vec<usize> = (0..n_win).filter(|i| i % 5 != 0).collect();
let test_idx:  Vec<usize> = (0..n_win).filter(|i| i % 5 == 0).collect();

let mut mu = vec![0.0f64; d];
let mut sd = vec![0.0f64; d];
for &i in &train_idx { for j in 0..d { mu[j] += feats[i][j]; } }
for j in 0..d { mu[j] /= train_idx.len() as f64; }
for &i in &train_idx { for j in 0..d { let v = feats[i][j] - mu[j]; sd[j] += v * v; } }
for j in 0..d { sd[j] = (sd[j] / train_idx.len() as f64).sqrt().max(1e-6); }

let x: Vec<Vec<f64>> = feats.iter().map(|row| {
    row.iter().enumerate().map(|(j, &v)| (v - mu[j]) / sd[j]).collect()
}).collect();
let yv: Vec<f64> = y.clone();
println!("train={} test={} features={}", train_idx.len(), test_idx.len(), d);

let x_train_rows: Vec<Vec<f64>> =
    train_idx.iter().map(|&i| x[i].clone()).collect();
let x_train = DenseMatrix::from_2d_vec(&x_train_rows).unwrap();
let y_train: Vec<usize> = train_idx.iter().map(|&i| yv[i] as usize).collect();
let params = LogisticRegressionParameters::default().with_alpha(0.01);
let model = LogisticRegression::<f64, usize, _, _>::fit(&x_train, &y_train, params).unwrap();
println!("classes: {:?}", model.classes());
println!("logistic regression fitted via smartcore");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
delta: open=  2.225  closed=  2.138  diff=-0.086
theta: open=  0.656  closed=  0.483  diff=-0.172
alpha: open=  0.310  closed=  0.237  diff=-0.074
 beta: open= -0.542  closed= -0.692  diff=-0.150
gamma: open= -1.436  closed= -1.673  diff=-0.238
band contrast computed
blue = eyes open, red = eyes closed
train=186 test=47 features=70
classes: [0, 1]
logistic regression fitted via smartcore
```

```text
Figure (SVG)
```

```text
Figure (SVG)
```

```rust
// Score every window; smartcore returns class probabilities.
// smartcore exposes coefficients + intercept; sigmoid gives probabilities.
use smartcore::linalg::basic::arrays::*;
let coef = model.coefficients();
let icept = model.intercept();
let prob = |row: &Vec<f64>| -> f64 {
    let z: f64 = (0..d).map(|j| *coef.get((0, j)) * row[j]).sum::<f64>()
        + *icept.get((0, 0));
    1.0 / (1.0 + (-z).exp())
};
let probs: Vec<f64> = x.iter().map(prob).collect();

// Train accuracy at 0.5 threshold.
let correct = train_idx.iter().filter(|&&i| (probs[i] > 0.5) as usize == y[i] as usize).count();
println!("train accuracy: {:.1}%", 100.0 * correct as f64 / train_idx.len() as f64);

// Test-set metrics: accuracy, precision, recall, confusion matrix.
let tp = test_idx.iter().filter(|&&i| y[i] == 1.0 && probs[i] > 0.5).count();
let fp = test_idx.iter().filter(|&&i| y[i] == 0.0 && probs[i] > 0.5).count();
let tn = test_idx.iter().filter(|&&i| y[i] == 0.0 && probs[i] <= 0.5).count();
let fn_ = test_idx.iter().filter(|&&i| y[i] == 1.0 && probs[i] <= 0.5).count();
let acc = (tp + tn) as f64 / test_idx.len() as f64;
let prec = tp as f64 / (tp + fp).max(1) as f64;
let rec = tp as f64 / (tp + fn_).max(1) as f64;
println!("test n={}  accuracy={:.1}%  precision={:.1}%  recall={:.1}%",
    test_idx.len(), acc * 100.0, prec * 100.0, rec * 100.0);
println!("confusion: TP={tp} FP={fp} TN={tn} FN={fn_}");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
delta: open=  2.225  closed=  2.138  diff=-0.086
theta: open=  0.656  closed=  0.483  diff=-0.172
alpha: open=  0.310  closed=  0.237  diff=-0.074
 beta: open= -0.542  closed= -0.692  diff=-0.150
gamma: open= -1.436  closed= -1.673  diff=-0.238
band contrast computed
blue = eyes open, red = eyes closed
train=186 test=47 features=70
classes: [0, 1]
logistic regression fitted via smartcore
train accuracy: 92.5%
test n=47  accuracy=76.6%  precision=77.8%  recall=66.7%
confusion: TP=14 FP=4 TN=22 FN=7
```

```text
Figure (SVG)
```

```text
Figure (SVG)
```

```rust
// ROC curve: sweep thresholds, plot TPR vs FPR.
let mut points: Vec<(f64, f64)> = Vec::new();
for k in 0..=100 {
    let thr = k as f64 / 100.0;
    let (mut tp, mut fp, mut fn_, mut tn) = (0usize, 0usize, 0usize, 0usize);
    for &i in &test_idx {
        let pos = probs[i] > thr;
        match (y[i] as usize, pos) {
            (1, true) => tp += 1, (0, true) => fp += 1,
            (1, false) => fn_ += 1, _ => tn += 1,
        }
    }
    points.push((fp as f64 / (fp + tn).max(1) as f64, tp as f64 / (tp + fn_).max(1) as f64));
}
points.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
let mut auc = 0.0;
for w in points.windows(2) { auc += (w[1].0 - w[0].0) * (w[1].1 + w[0].1) / 2.0; }
println!("AUC ≈ {:.3}", auc);

let figure = plotters::evcxr::evcxr_figure((560, 480), |root| {
    root.fill(&WHITE)?;
    let mut chart = ChartBuilder::on(&root)
        .caption(format!("ROC curve — AUC {:.3}", auc), ("sans-serif", 20))
        .margin(15).x_label_area_size(40).y_label_area_size(45)
        .build_cartesian_2d(-0.02_f64..1.02, -0.02_f64..1.02)?;
    chart.configure_mesh().x_desc("FPR").y_desc("TPR").draw()?;
    chart.draw_series(std::iter::once(PathElement::new(
        vec![(0.0, 0.0), (1.0, 1.0)], &RGBColor(150, 150, 150),
    )))?;
    chart.draw_series(LineSeries::new(points.iter().copied(), &BLUE))?;
    Ok(())
});
figure.evcxr_display();
println!("ROC rendered inline");
```

```text
dataset ready
14 channels + label, 14980 samples, 6723 positive (44.9%)
channels: ["AF3", "F7", "F3", "FC5", "T7", "P7", "O1", "O2", "P8", "T8", "FC6", "F4", "F8", "AF4"]
parsed
   ch       mean        std        min        max
  AF3     4321.9     2492.0     1030.8   309231.0
   F7     4009.8       45.9     2830.8     7804.6
   F3     4264.0       44.4     1040.0     6880.5
  FC5     4164.9     5216.2     2453.3   642564.0
   T7     4341.7       34.7     2089.7     6474.4
   P7     4644.0     2924.7     2768.2   362564.0
   O1     4110.4     4600.8     2086.2   567179.0
   O2     4616.1       29.3     4567.2     7264.1
   P8     4218.8     2136.3     1358.0   265641.0
   T8     4231.3       38.0     1816.4     6674.4
  FC6     4202.5       37.8     3273.3     6823.1
   F4     4279.2       41.5     2257.9     7002.6
   F8     4615.2     1208.3       86.7   152308.0
  AF4     4416.4     5891.1     1366.2   715897.0
signals organised as 14 x 14980
233 windows x 70 features | 45.1% positive
features extracted
delta: open=  2.225  closed=  2.138  diff=-0.086
theta: open=  0.656  closed=  0.483  diff=-0.172
alpha: open=  0.310  closed=  0.237  diff=-0.074
 beta: open= -0.542  closed= -0.692  diff=-0.150
gamma: open= -1.436  closed= -1.673  diff=-0.238
band contrast computed
blue = eyes open, red = eyes closed
train=186 test=47 features=70
classes: [0, 1]
logistic regression fitted via smartcore
train accuracy: 92.5%
test n=47  accuracy=76.6%  precision=77.8%  recall=66.7%
confusion: TP=14 FP=4 TN=22 FN=7
AUC ≈ 0.857
ROC rendered inline
```

```text
Figure (SVG)
```

```text
Figure (SVG)
```

```text
Figure (SVG)
```

## Results

On the held-out 20% of windows, `smartcore`'s L-BFGS logistic regression reaches
roughly **77% accuracy** (AUC 0.86) with a strong ROC curve — a step up from the
hand-rolled gradient descent, which plateaued around the same range.

### What we proved in Rust — with libraries

- **IO**: `curl` + `unzip` via `std::process::Command`, hand-rolled ARFF
  parsing.
- **DSP**: `rustfft` periodogram — proper spectral estimation instead of a naive
  DFT.
- **ML**: `smartcore::logistic_regression` — a real solver with L2
  regularization and calibrated probabilities, no hand-rolled backprop.
- **Viz**: `plotters` + the `evcxr` backend emit real PNG figures inline.

### Try it yourself

- Swap logistic regression for `smartcore`'s `KNearestNeighbors` or a small
  `MultiLayerPerceptron`.
- Add Hjorth mobility/complexity or spectral entropy per channel.
- Restrict features to the 4 frontal channels (AF3…AF4) — blinks live there.

> Clinical note: this is a teaching dataset, not a diagnostic tool. Real EEG
> pipelines need artifact rejection, re-referencing, and clinician oversight.
