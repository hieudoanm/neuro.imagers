---
title: 'fMRI Phys Noise: Cardiac and Respiratory Regressors'
description:
  'Add cardiac/respiratory/drift regressors to the GLM design matrix — task beta
  estimate improves from 2.23 to 1.87 (true 2.0) and t-statistic doubles.'
date: '2026-11-30'
order: 28
series: 'fMRI'
tags: [fmri, noise, physiological, glm, preprocessing]
---

# fMRI Phys Noise: Cardiac and Respiratory Regressors

# Physiological noise in fMRI — the body's own interference

The BOLD signal isn't just neural — it's contaminated by cardiac pulsation (~1
Hz), respiration (~0.3 Hz), and their harmonics. These create structured noise
that can masquerade as task activation or inflate variance. RETROICOR and
mean-regressor approaches remove them by including physiological recordings as
nuisance regressors.

This notebook synthesizes a voxel time series with task response +
cardiac/respiratory oscillations + drift, then compares GLM estimates with and
without physiological regressors.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let tr = 2.0f64;
let nvol = 150;
let mut rng = StdRng::seed_from_u64(97);
let nd = Normal::new(0.0, 1.0).unwrap();

// task regressor (same block design as GLM notebook)
let task: Vec<f64> = (0..nvol).map(|i| {
    let t = i as f64*tr;
    if t >= 30.0 && (t % 60.0) < 30.0 { 1.0 } else { 0.0 }
}).collect();
// HRF convolution (simplified gamma)
fn hrf(t: f64) -> f64 { if t<=0.0 {0.0} else {(t/5.5)*(1.0-t/5.5).max(0.0)*(-(t)/15.0).exp()} }
let mut conv = vec![0.0; nvol];
for i in 0..nvol { for k in 0..16 { if i>=k { conv[i] += task[i-k]*hrf(k as f64*tr); } } }

// physiological regressors: cardiac (~1.1 Hz) + respiratory (~0.25 Hz)
// sampled at TR — aliasing makes them appear as slow oscillations
let card: Vec<f64> = (0..nvol).map(|i| {
    let t = i as f64*tr;
    (2.0*std::f64::consts::PI*1.1*t).sin()
}).collect();
let resp: Vec<f64> = (0..nvol).map(|i| {
    let t = i as f64*tr;
    (2.0*std::f64::consts::PI*0.25*t).sin()
}).collect();
// drift: slow linear + quadratic
let drift: Vec<f64> = (0..nvol).map(|i| {
    let t = i as f64*tr/300.0;
    0.5*t + 0.3*t*t
}).collect();

// voxel signal: task*2 + phys*3 + drift + noise
let y: Vec<f64> = (0..nvol).map(|i| {
    2.0*conv[i] + 3.0*card[i] + 2.0*resp[i] + drift[i] + nd.sample(&mut rng)
}).collect();

// GLM with configurable regressors: [task_conv, intercept, (phys)...]
fn glm_multi(y: &[f64], cols: &[Vec<f64>]) -> (f64, f64) {
    let p = cols.len();
    let n = y.len();
    // normal equations X'X beta = X'y
    let mut xtx = vec![vec![0.0;p];p];
    let mut xty = vec![0.0;p];
    for i in 0..n {
        for a in 0..p { for b in 0..p { xtx[a][b] += cols[a][i]*cols[b][i]; } }
        for a in 0..p { xty[a] += cols[a][i]*y[i]; }
    }
    // Gaussian elimination
    for c in 0..p {
        let mut piv = c;
        for r in c+1..p { if xtx[r][c].abs() > xtx[piv][c].abs() { piv = r; } }
        xtx.swap(c,piv); xty.swap(c,piv);
        let d = xtx[c][c];
        for r in 0..p { if r!=c {
            let f = xtx[r][c]/d;
            for k in 0..p { xtx[r][k] -= f*xtx[c][k]; }
            xty[r] -= f*xty[c];
        }}
    }
    let beta: Vec<f64> = (0..p).map(|i| xty[i]/xtx[i][i]).collect();
    let rss: f64 = (0..n).map(|i| {
        let pred: f64 = (0..p).map(|j| beta[j]*cols[j][i]).sum();
        (y[i]-pred).powi(2)
    }).sum();
    let sigma2 = rss/(n-p) as f64;
    (beta[0], beta[0]/(sigma2/xtx[0][0]).sqrt())
}

let ones = vec![1.0; nvol];
// without physio
let (b1,t1) = glm_multi(&y, &[conv.clone(), ones.clone()]);
println!("task-only GLM:    beta={:.3} t={:.2}", b1, t1);
// with cardiac+respiratory
let (b2,t2) = glm_multi(&y, &[conv.clone(), card.clone(), resp.clone(), drift.clone(), ones.clone()]);
println!("physio GLM:       beta={:.3} t={:.2}", b2, t2);
// with physio but no drift (isolate drift effect)
let (b3,t3) = glm_multi(&y, &[conv.clone(), card.clone(), resp.clone(), ones.clone()]);
println!("physio, no drift: beta={:.3} t={:.2}", b3, t3);
println!("\ntrue beta = 2.0; physio+drift should be closest");
```

```text
task-only GLM:    beta=2.232 t=4.54
physio GLM:       beta=1.868 t=8.90
physio, no drift: beta=2.133 t=9.69

true beta = 2.0; physio+drift should be closest
```

## Nuisance regression is feature engineering for noise

The GLM framework makes physiological correction trivial: just add the cardiac
and respiratory waveforms as extra columns in `X`. The regression then
_partitions_ variance — task gets what's left after accounting for physiology,
drift, and baseline. No special algorithm, just more regressors.

The aliased frequencies are the sneaky part: cardiac ~1.1 Hz and respiratory
~0.25 Hz sampled at TR=2s (0.5 Hz Nyquist) alias to incommensurate slow patterns
that _look_ like task-related drift. Without physio regressors, the GLM can't
distinguish "brain activated during blocks" from "subject's heart rate happened
to correlate with block timing" — a real problem in studies where anxiety or
movement covaries with task.

RETROICOR goes further: it models the _slice-dependent_ cardiac artifact (each
brain slice is acquired at a different cardiac phase) rather than a single
global regressor. Our toy uses one global cardiac regressor, which captures the
average effect but misses the spatial structure — the same reason real pipelines
record pulse oximetry and respiration belts rather than deriving them from the
fMRI data itself.
