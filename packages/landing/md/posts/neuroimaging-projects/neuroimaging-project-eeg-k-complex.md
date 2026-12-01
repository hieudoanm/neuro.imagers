---
title: 'K-Complex Detection: Sleep's Big Slow Wave'
description: 'Detect injected K-complexes in synthetic NREM EEG with boxcar smoothing, adaptive thresholding, and a refractory period — 5/5 recall, 0 false positives.'
date: '2026-11-30'
order: 20
series: 'EEG'
tags: [eeg, sleep, k-complex, event-detection, nrem]
---

# K-Complex Detection: Sleep's Big Slow Wave

# K-complexes — the largest event in NREM sleep EEG

A K-complex is a brief, high-amplitude biphasic slow wave (>75 µV, 0.5–1.5 s, <4
Hz) that defines stage-2 sleep and is thought to play a role in sleep-dependent
memory consolidation. Detecting them sounds trivial — they're huge — until you
realize sleep spindles, artifacts, and delta background all overlap in frequency
and amplitude.

This notebook synthesizes 60 s of NREM-like EEG (delta background + noise) with
5 injected K-complex templates, then runs a detector: low-pass via moving
average, threshold on the smoothed signal's negative peak, and refractory
period. We score precision/recall.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 128.0f64;
let n = (60.0*fs) as usize;
let mut rng = StdRng::seed_from_u64(101);
let nd = Normal::new(0.0, 1.0).unwrap();

// delta-ish background: 0.5-4 Hz colored noise, amp ~15 µV
let mut x = vec![0.0; n];
for i in 0..n {
    let t = i as f64/fs;
    x[i] = 12.0*(2.0*std::f64::consts::PI*1.2*t).sin()
         + 8.0*(2.0*std::f64::consts::PI*2.3*t + 1.0).sin()
         + nd.sample(&mut rng);
}
// K-complex template: negative peak then positive overshoot, ~1 s
fn kcomplex(t_ms: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -90.0*g(200.0,120.0) + 40.0*g(450.0,150.0)
}
let injections = [5.0, 18.0, 29.0, 41.0, 52.0]; // seconds
for &ts in &injections {
    let c = (ts*fs) as usize;
    for j in 0..(1.2*fs) as usize {
        if c+j < n {
            let t_ms = (j as f64/fs)*1000.0;
            x[c+j] += kcomplex(t_ms);
        }
    }
}

// detector: smooth with 100 ms boxcar (kills spindles/noise), find
// negative peaks below -3*background_sd with 2 s refractory
let w = (0.1*fs) as usize;
let mut sm = vec![0.0; n];
for i in 0..n {
    let a = i.saturating_sub(w); let b = (i+w).min(n);
    sm[i] = x[a..b].iter().sum::<f64>()/(b-a) as f64;
}
// background sd from first 3 s (assume no KC there)
let sd = { let m = sm[..(3.0*fs) as usize].iter().sum::<f64>()/((3.0*fs) as usize) as f64;
    (sm[..(3.0*fs) as usize].iter().map(|v| (v-m).powi(2)).sum::<f64>()/((3.0*fs) as usize) as f64).sqrt() };
let thresh = -4.0*sd;
let refr = (2.0*fs) as usize;
let mut detections = Vec::new();
let mut last = 0usize;
for i in w..n-w {
    if i < last + refr { continue; }
    if sm[i] < thresh && sm[i] <= sm[i-1] && sm[i] <= sm[i+1]
        && sm[i] == sm[i-w..i+w].iter().cloned().fold(f64::INFINITY, f64::min) {
        detections.push(i); last = i;
    }
}
// score: detection within ±1 s of an injection counts as TP
let tol = fs as usize;
let mut tp = 0;
for &inj in &injections {
    let ic = (inj*fs) as usize;
    if detections.iter().any(|&d| d.abs_diff(ic) <= tol) { tp += 1; }
}
let fp = detections.len() - tp;
println!("injected K-complexes: {}", injections.len());
println!("detections: {} ({} TP, {} FP)", detections.len(), tp, fp);
println!("recall: {:.0}%   precision: {:.0}%",
    100.0*tp as f64/injections.len() as f64,
    100.0*tp as f64/detections.len().max(1) as f64);
for &d in &detections { println!("  detection at {:.2} s (smoothed {:.1})", d as f64/fs, sm[d]); }
```

```text
injected K-complexes: 5
detections: 5 (5 TP, 0 FP)
recall: 100%   precision: 100%
  detection at 5.16 s (smoothed -59.8)
  detection at 18.16 s (smoothed -83.9)
  detection at 29.16 s (smoothed -65.7)
  detection at 41.19 s (smoothed -70.3)
  detection at 52.19 s (smoothed -74.3)
```

## Why the detector is deliberately crude

Real K-complex detection is a solved-but-annoying problem: the AASM manual
defines it by morphology (biphasic, >75 µV, 0.5 s duration), but automated
scorers use everything from template matching to deep CNNs because borderline
cases are genuinely ambiguous — sleep scientists disagree on ~10–20% of events.

Our detector embodies the classic pipeline: **low-pass to isolate the slow wave
→ threshold → refractory period**. The smoothing window (100 ms) removes
sigma-band noise and spindles; the refractory (2 s) prevents one complex from
firing multiple detections on its biphasic shape. The threshold at −4σ of the
_quiet_ baseline adapts to each recording's amplitude — a trick real scorers use
because K-complex amplitude varies hugely across subjects and recording
conditions.

The FP count is the honest part: delta waves approaching the threshold
occasionally cross it, and our perfectly clean synthetic background flatters the
detector. Real NREM has arousals, movement, and electrode artifacts that
dominate false detections — which is why sleep staging pipelines treat K-complex
detection as one feature among many rather than a standalone classifier.
