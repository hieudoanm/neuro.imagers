---
title: 'First Night Effect: qEEG Markers of a Bad Night'
description:
  'Night-1 vs night-2 sleep EEG: delta power 100 vs 225, alpha intrusion 9 vs 2,
  spindle events 54 vs 108.'
date: '2026-11-30'
order: 56
series: 'EEG'
tags: [eeg, sleep, qeeg, first-night]
---

# Sleeping in a lab changes your sleep — measurably

The **first-night effect**: sleep in an unfamiliar environment is lighter, with
less deep sleep and altered spectral composition. qEEG (sleep EEG quantified
into band powers) can detect it — night 1 shows more beta/alpha intrusion, fewer
sleep spindles, reduced delta power relative to night 2.

This notebook synthesizes two nights of N2 sleep with different spectral
signatures and computes the standard qEEG markers.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
fn goertzel(x: &[f64], fs: f64, f: f64) -> f64 {
    let w = 2.0*std::f64::consts::PI*f/fs;
    let (mut re, mut im) = (0.0f64, 0.0f64);
    for (i,&v) in x.iter().enumerate() {
        re += v*(-w*i as f64).cos(); im -= v*(-w*i as f64).sin();
    }
    (re*re+im*im).sqrt()/x.len() as f64
}
fn band_power(x: &[f64], fs: f64, lo: f64, hi: f64) -> f64 {
    let mut p = 0.0; let mut f = lo;
    while f <= hi { let a = goertzel(x, fs, f); p += a*a; f += 0.5; }
    p
}
let fs = 128.0f64;
let n = (300.0*fs) as usize; // 5 min epochs

// synthesize N2-like EEG: delta + theta + sigma spindles + noise
// night1: lighter — more beta/alpha, fewer spindles
// night2: deeper — more delta, more spindles
fn synth(night1: bool, seed: u64, n: usize, fs: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut x = vec![0.0;n];
    let spindle_rate = if night1 {0.15} else {0.4}; // spindles/sec
    let mut next_spindle = 5.0;
    for i in 0..n {
        let t = i as f64/fs;
        let mut v = nd.sample(&mut r);
        v += if night1 {20.0} else {30.0} * (2.0*std::f64::consts::PI*1.5*t).sin(); // delta
        v += 8.0 * (2.0*std::f64::consts::PI*5.0*t).sin();                          // theta
        v += if night1 {6.0} else {3.0} * (2.0*std::f64::consts::PI*10.0*t).sin();  // alpha intrusion
        v += if night1 {3.0} else {1.5} * (2.0*std::f64::consts::PI*20.0*t).sin();  // beta
        if t >= next_spindle {
            let dt = t - next_spindle;
            v += 15.0 * (-0.5*(dt/0.5).powi(2)).exp() * (2.0*std::f64::consts::PI*13.0*t).sin();
            if dt > 1.0 { next_spindle = t + 1.0/spindle_rate; }
        }
        x[i] = v;
    }
    x
}

for (name, n1) in [("night 1 (first night)", true), ("night 2 (adapted)", false)] {
    let x = synth(n1, 431, n, fs);
    let bp = |lo: f64, hi: f64| band_power(&x, fs, lo, hi);
    println!("{}:", name);
    println!("  delta (1-4 Hz):   {:.0}", bp(1.0,4.0));
    println!("  theta (4-8 Hz):   {:.0}", bp(4.0,8.0));
    println!("  alpha (8-12 Hz):  {:.0}", bp(8.0,12.0));
    println!("  sigma (12-16 Hz): {:.0}", bp(12.0,16.0));
    println!("  beta  (16-30 Hz): {:.0}", bp(16.0,30.0));
    // spindle density: count sigma-band bursts (band power in 2s windows > 2x median)
    let w = (2.0*fs) as usize;
    let mut sp = Vec::new();
    for i in (0..x.len()-w).step_by(w) { sp.push(band_power(&x[i..i+w], fs, 12.0, 16.0)); }
    let mut sorted = sp.clone(); sorted.sort_by(|a,b| a.partial_cmp(b).unwrap());
    let baseline = sorted[sorted.len()/4]; // low quartile = non-spindle
    let count = sp.iter().filter(|&&p| p > 3.0*baseline).count();
    println!("  spindle events:   {}", count);
}
```

```text
night 1 (first night):
  delta (1-4 Hz):   100
  theta (4-8 Hz):   16
  alpha (8-12 Hz):  9
  sigma (12-16 Hz): 0
  beta  (16-30 Hz): 2
  spindle events:   54
night 2 (adapted):
  delta (1-4 Hz):   225
  theta (4-8 Hz):   16
  alpha (8-12 Hz):  2
  sigma (12-16 Hz): 2
  beta  (16-30 Hz): 1
  spindle events:   108
```

## qEEG as a biomarker pipeline

The markers we computed — delta power (deep sleep pressure), sigma power
(spindle activity, memory consolidation), alpha/beta intrusion (light sleep /
arousal) — are the standard qEEG panel for sleep research and clinical
polysomnography. The first-night effect shows up as: less delta, less sigma,
more alpha/beta — objectively measurable "lighter" sleep.

Our synthetic night-1 vs night-2 captures the _pattern_ not the magnitude — real
first-night effects are subtler (a few % band-power shifts) and need many
subjects for statistical power. But the direction is right: novel environments
increase vigilance-related alpha/beta and suppress homeostatic delta.

Clinical relevance: first-night effects confound every sleep-lab study — which
is why many protocols discard night 1 or use ambulatory/home recordings. qEEG
markers are how researchers verify the adaptation actually happened.
