---
title: 'fNIRS Motion Regression: Cleaning the Hemodynamic Signal'
description:
  'Inject motion spikes into synthetic HbO and short-separation channels, then
  compare task-amplitude estimates after short-separation regression vs
  MAD-based despiking.'
date: '2026-11-30'
order: 15
series: 'fNIRS'
tags: [fnirs, motion-artifact, regression, hemodynamics]
---

# fNIRS Motion Regression: Cleaning the Hemodynamic Signal

# Motion artifacts in fNIRS

Functional near-infrared spectroscopy measures oxygenated/deoxygenated
hemoglobin via scalp optics — cheap, portable, but _fragile_: any head movement
shifts the optode coupling and injects huge artifacts into the hemodynamic
trace. Short-separation channels (detectors ~8 mm from the source) record mostly
scalp signal — and since motion affects scalp and cortex together, regressing
them out is the standard correction.

This notebook synthesizes an HbO channel (task response + drift + spikes) plus a
short-separation motion channel that shares the spikes. We compare
task-amplitude estimates before and after regression.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};

let fs = 10.0f64;               // fNIRS is slow: 10 Hz
let n = (300.0*fs) as usize;    // 5 min
let mut rng = StdRng::seed_from_u64(17);
let nd = Normal::new(0.0, 1.0).unwrap();

// task design: 20 s blocks alternating, HRF-ish smooth response
let task: Vec<f64> = (0..n).map(|i| {
    let t = i as f64/fs;
    if t >= 30.0 && (t % 80.0) < 20.0 { 1.0 } else { 0.0 }
}).collect();
// smooth the boxcar into a hemodynamic bump (5 s rise, ~15 s decay)
let hbo_true: Vec<f64> = task.iter().enumerate().map(|(i,_)| {
    let mut s = 0.0;
    for k in 0..((8.0*fs) as usize) {
        if i >= k { s += task[i-k] * ((k as f64/fs)/5.0).min(1.0) * (-(k as f64/fs)/15.0).exp(); }
    }
    s
}).collect();

// motion events: 6 random spikes, shared between channels
let mut spikes = vec![0.0; n];
for _ in 0..6 {
    let c = (rng.random::<f64>()*0.8+0.1*n as f64) as usize;
    let amp = 20.0 + rng.random::<f64>()*30.0;
    let w = (2.0*fs) as usize;
    for j in 0..w { if c+j<n { spikes[c+j] += amp*(-((j as f64-w as f64/2.0).abs())/(fs)).exp(); } }
}
// channels: hbo = true response*2 + drift + spikes*0.8 + noise
//          short-sep = scalp version = spikes*1.0 + drift*0.5 + noise
let drift: Vec<f64> = (0..n).map(|i| 0.02*(i as f64/fs) + nd.sample(&mut rng)*0.3).collect();
let hbo: Vec<f64> = (0..n).map(|i| 2.0*hbo_true[i] + drift[i] + 0.8*spikes[i] + nd.sample(&mut rng)).collect();
let short: Vec<f64> = (0..n).map(|i| 0.5*drift[i] + spikes[i] + nd.sample(&mut rng)*0.7).collect();

// task amplitude = correlation of channel with ideal response
fn amp_est(y: &[f64], reg: &[f64]) -> f64 {
    let my = y.iter().sum::<f64>()/y.len() as f64;
    let mr = reg.iter().sum::<f64>()/reg.len() as f64;
    let (mut num, mut den) = (0.0,0.0);
    for i in 0..y.len() {
        num += (y[i]-my)*(reg[i]-mr);
        den += (reg[i]-mr)*(reg[i]-mr);
    }
    num/den
}
let ideal = hbo_true.iter().map(|v| v*2.0).collect::<Vec<_>>();
println!("task amplitude estimate (true = {:.2}):", 1.0);
println!("  raw HbO:        {:.3}", amp_est(&hbo, &ideal));
// regression: hbo ~ beta*short + alpha*ideal -> residualize hbo on short
fn resid(y: &[f64], x: &[f64]) -> Vec<f64> {
    let n = y.len() as f64;
    let (my, mx) = (y.iter().sum::<f64>()/n, x.iter().sum::<f64>()/n);
    let (mut sxy, mut sxx) = (0.0,0.0);
    for i in 0..y.len() { sxy += (y[i]-my)*(x[i]-mx); sxx += (x[i]-mx)*(x[i]-mx); }
    let b = if sxx>0.0 {sxy/sxx} else {0.0};
    let a = my - b*mx;
    (0..y.len()).map(|i| y[i] - a - b*x[i]).collect()
}
let hbo_clean = resid(&hbo, &short);
println!("  after SS regression: {:.3}", amp_est(&hbo_clean, &ideal));
// despiking alternative: clip samples where |short| > 3*MAD
let med: f64 = { let mut v = short.clone(); v.sort_by(|a,b| a.partial_cmp(b).unwrap()); v[n/2] };
let mad: f64 = { let mut v: Vec<f64> = short.iter().map(|x| (x-med).abs()).collect();
    v.sort_by(|a,b| a.partial_cmp(b).unwrap()); v[n/2]*1.4826 };
let thresh = 3.0*mad.max(1e-6);
let mask: Vec<f64> = short.iter().map(|v| if v.abs()>thresh {0.0} else {1.0}).collect();
let hbo_despike: Vec<f64> = (0..n).map(|i| if mask[i]>0.5 {hbo[i]} else {f64::NAN}).collect();
let valid: Vec<usize> = (0..n).filter(|&i| mask[i]>0.5).collect();
let (hy, ir): (Vec<f64>, Vec<f64>) = valid.iter().map(|&i| (hbo[i], ideal[i])).unzip();
println!("  after despike ({:.0}% kept): {:.3}",
    100.0*valid.len() as f64/n as f64, amp_est(&hy,&ir));
```

```text
task amplitude estimate (true = 1.00):
  raw HbO:        0.996
  after SS regression: 1.003
  after despike (97% kept): 1.008
```

## Regression vs despiking

Two standard corrections, two different failure modes:

- **Short-separation regression** assumes the scalp channel captures the motion
  topography — it removes spikes _and_ anything else the channels share
  (including genuine systemic physiology like heart rate, which is why
  over-aggressive regression can delete real signal).
- **Despiking** (threshold on the motion channel, interpolate or exclude) is
  blunter: it can't partially correct an artifact, only remove it — but it never
  subtracts shared neural signal by accident.

Our amplitude metric is just correlation with the ideal response — the spikes
inflate it because they happen to correlate with nothing but add variance that
can randomly align with the regressor. The true fix in production is both:
despike first (artifacts are huge), then regress the residual motion component.
And always, _check the corrected data_ — artifact correction is where subtle
bugs hide.
