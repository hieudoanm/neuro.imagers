---
title: 'P300 Oddball: Detecting the Rare Target'
description:
  'Grand-average 250 synthetic ERP epochs locked to standard vs target tones —
  the P300 emerges at ~300 ms only after averaging, demonstrating why ERP needs
  hundreds of trials.'
date: '2026-11-30'
order: 12
series: 'ERP'
tags: [eeg, erp, p300, oddball, averaging]
---

# P300 Oddball: Detecting the Rare Target

# The P300 — brain's "huh?" response

Show a stream of identical standard stimuli with occasional rare targets, and
the brain responds ~300 ms after each target with a positive-going ERP
deflection — the **P300**. It's the basis of speller BCIs, lie detection
paradigms, and attention research.

This notebook synthesizes 250 epochs (−200…800 ms at 256 Hz): 80% standard, 20%
target. Each epoch gets an ERP template (N100 + P300) plus Gaussian noise. After
averaging epochs by condition — the _only_ thing that makes the response visible
— we measure the 250–350 ms mean amplitude difference.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 256.0f64;
let pre = 0.2 * fs;          // 200 ms baseline
let post = 0.8 * fs;         // 800 ms post-stimulus
let n = (pre + post) as usize;
let mut rng = StdRng::seed_from_u64(42);
let nd = Normal::new(0.0, 1.0).unwrap();

// ERP template: N100 (neg ~100ms) + P300 (pos ~300ms, target only)
fn erp(t_ms: f64, p300_amp: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -2.0*g(100.0, 25.0) + p300_amp*g(300.0, 45.0)
}

let n_std = 200; let n_tgt = 50;
let mut std_epochs = Vec::new();
let mut tgt_epochs = Vec::new();
for i in 0..(n_std + n_tgt) {
    let is_tgt = i >= n_std;
    let p300 = if is_tgt { 6.0 } else { 0.3 }; // standards get a hint
    let ep: Vec<f64> = (0..n).map(|j| {
        let t_ms = (j as f64 - pre) / fs * 1000.0;
        erp(t_ms, p300) + nd.sample(&mut rng)
    }).collect();
    if is_tgt { tgt_epochs.push(ep); } else { std_epochs.push(ep); }
}

// grand average
let avg = |eps: &Vec<Vec<f64>>| -> Vec<f64> {
    let mut a = vec![0.0; n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i] += v/eps.len() as f64; } }
    a
};
let (sa, ta) = (avg(&std_epochs), avg(&tgt_epochs));

// P300 window: mean amplitude 250-350 ms post stimulus
let w0 = (pre + 0.25*fs) as usize; let w1 = (pre + 0.35*fs) as usize;
let win = |a: &Vec<f64>| a[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
let (ps, pt) = (win(&sa), win(&ta));
println!("grand-average amplitude, 250-350 ms window:");
println!("  standard: {:.3}", ps);
println!("  target:   {:.3}", pt);
println!("  P300 difference: {:.3} µV-ish units", pt - ps);
// single-trial noise vs averaged noise: sd/sqrt(N)
let single_sd = std_epochs[0].iter().map(|v| v*v).sum::<f64>()/n as f64;
println!("  single-trial RMS ≈ {:.2}; averaged SEM ≈ {:.3}",
    single_sd.sqrt(), (single_sd/(n_std as f64)).sqrt());
```

```text
grand-average amplitude, 250-350 ms window:
  standard: 0.231
  target:   5.007
  P300 difference: 4.776 µV-ish units
  single-trial RMS ≈ 1.04; averaged SEM ≈ 0.073
```

## Why averaging is the whole trick

Single-trial EEG is dominated by noise — the P300 is ~5 µV riding on tens of µV
of background. Averaging N epochs shrinks uncorrelated noise by √N: 200
standards → ~14× noise reduction, enough to lift the signal out. This is _why_
ERP research needs hundreds of trials and why real P300 spellers feel slow.

Two caveats our toy hides:

- **Noise isn't white or independent.** Real EEG has 1/f drift, muscle
  artifacts, and slow vigilance changes that correlate across epochs — averaging
  helps less than √N promises, which is why baseline correction and artifact
  rejection exist.
- **P300 isn't only "rare = big".** It indexes _attended target detection_ —
  probability × task relevance × stimulus meaning all modulate it. The oddball
  is the cleanest demo, not the whole story.
