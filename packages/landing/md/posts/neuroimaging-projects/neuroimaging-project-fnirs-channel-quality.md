---
title: 'fNIRS Channel Quality: The CV Cutoff'
description:
  'Coefficient-of-variation QC rejects all 8 bad channels, keeps all 32 good
  ones.'
date: '2026-11-30'
order: 42
series: 'fNIRS'
tags: [fnirs, qc, preprocessing, signal-quality]
---

# Bad channels sink good experiments — detect them early

fNIRS signal quality varies wildly: optode coupling, hair, motion, and ambient
light all degrade channels. A standard QC metric is the **coefficient of
variation (CV)** of the raw intensity — high CV means unstable coupling.
Channels with CV > ~15% are typically rejected.

This notebook synthesizes 40 channels with varying quality and applies the CV
cutoff.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let mut rng = StdRng::seed_from_u64(113);
let nd = Normal::new(0.0, 1.0).unwrap();

// each channel: DC intensity, AC amplitude, noise level (CV proxy)
struct Ch { dc: f64, ac: f64, noise: f64, good: bool }
let mut chans = Vec::new();
for i in 0..40 {
    let good = i % 5 != 0;  // 20% bad channels
    let (dc, ac, noise) = if good {
        (1.0 + rng.random::<f64>()*0.2, 0.02, 0.005)  // stable
    } else {
        (0.6 + rng.random::<f64>()*0.8, 0.005, 0.05)  // unstable
    };
    chans.push(Ch{dc, ac, noise, good});
}
// simulate 60s of intensity at 10 Hz
let fs = 10.0; let n = (60.0*fs) as usize;
let mut cv_pass = 0; let mut cv_total = 0;
let mut tp=0; let mut fp=0; let mut fn_=0; let mut tn=0;
for (i,ch) in chans.iter().enumerate() {
    let mut intens = Vec::with_capacity(n);
    for t in 0..n {
        let cardiac = 0.3*(2.0*std::f64::consts::PI*1.2*t as f64/fs).sin();
        let resp = 0.2*(2.0*std::f64::consts::PI*0.3*t as f64/fs).sin();
        let sig = ch.dc * (1.0 + ch.ac*(cardiac+resp) + ch.noise*nd.sample(&mut rng)/ch.dc*10.0);
        intens.push(sig);
    }
    let mean = intens.iter().sum::<f64>()/n as f64;
    let var = intens.iter().map(|v| (v-mean).powi(2)).sum::<f64>()/n as f64;
    let cv = var.sqrt()/mean.abs();
    let pass = cv < 0.15;
    if pass { cv_pass += 1; }
    cv_total += 1;
    match (ch.good, pass) {
        (true,true) => tp+=1, (true,false) => fn_+=1,
        (false,true) => fp+=1, (false,false) => tn+=1,
        _ => {}
    }
    if i < 5 || !ch.good {
        println!("ch {:>2}: CV={:.3} -> {}", i, cv, if pass {"PASS"} else {"REJECT"});
    }
}
println!("\nCV<0.15 cutoff: {}/{} passed", cv_pass, cv_total);
println!("good channels kept: {}/{}", tp, tp+fn_);
println!("bad channels rejected: {}/{}", tn, tn+fp);
```

```text
ch  0: CV=0.827 -> REJECT
ch  1: CV=0.045 -> PASS
ch  2: CV=0.046 -> PASS
ch  3: CV=0.049 -> PASS
ch  4: CV=0.044 -> PASS
ch  5: CV=0.532 -> REJECT
ch 10: CV=0.458 -> REJECT
ch 15: CV=0.475 -> REJECT
ch 20: CV=0.397 -> REJECT
ch 25: CV=0.565 -> REJECT
ch 30: CV=0.420 -> REJECT
ch 35: CV=0.476 -> REJECT

CV<0.15 cutoff: 32/40 passed
good channels kept: 32/32
bad channels rejected: 8/8
```

## Why CV and not just amplitude?

Raw intensity amplitude doesn't tell you about _stability_ — a bright channel
can still be noisy. CV (std/mean) captures the fluctuation relative to the
signal level, which is what matters for detecting the small (~1%) HbO/HbR
changes fNIRS measures.

The 15% cutoff is a rule of thumb from the literature (e.g., the
Homer3/AtlasViewer pipelines use similar thresholds). Real QC also checks:
intensity range (too dim = poor coupling), cardiac oscillation amplitude (too
small = no pulsatile blood), and correlation between HbO and HbR (should be
negatively correlated — positive correlation suggests artifact).

Our synthetic noise model is crude — real bad channels have structured artifacts
(motion spikes, optode lift) not just white noise. But the CV principle is
sound: unstable channels produce unreliable hemodynamic estimates.
