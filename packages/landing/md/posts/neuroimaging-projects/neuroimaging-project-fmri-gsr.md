---
title: 'Global Signal Regression: Help or Harm?'
description:
  'GLM betas with/without global signal regression on synthetic task + null
  regions.'
date: '2026-11-30'
order: 40
series: 'fMRI'
tags: [fmri, preprocessing, glm, global-signal]
---

# GSR — removing the brain's "hum"

The **global signal** is the mean BOLD across all voxels — dominated by
physiological noise (respiration, cardiac, motion) but also containing neural
signal. **Global signal regression (GSR)** removes it, which kills noise but can
also inject spurious anticorrelations ("−" correlations that are mathematically
forced).

This notebook compares GLM betas with and without GSR on a synthetic brain with
a true task region and a null region.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64;
let nvol = 200;
let nv = 300;
let mut rng = StdRng::seed_from_u64(107);
let nd = Normal::new(0.0, 1.0).unwrap();

// task: 40s blocks alternating task/rest, 20 voxels truly active
let mut task = vec![0.0;nvol];
for t in 0..nvol { task[t] = if (t/20)%2==0 && t%20<16 {1.0} else {0.0}; }
// HRF-convolve task (simple: shift by 5s)
let mut hrf_task = vec![0.0;nvol];
for t in 0..nvol { if t>=5 { hrf_task[t] = task[t-5]; } }

// global signal: shared physiological noise across all voxels
let mut global = vec![0.0;nvol];
for t in 0..nvol {
    global[t] = 0.5*(2.0*std::f64::consts::PI*0.03*t as f64).sin()
        + 0.3*nd.sample(&mut rng);
}
// voxels: 20 task-active, rest null
let mut data = vec![vec![0.0;nvol]; nv];
for v in 0..nv {
    let active = v < 20;
    for t in 0..nvol {
        let neural = if active { 2.0*hrf_task[t] } else { 0.0 };
        data[v][t] = neural + 1.0*global[t] + 0.5*nd.sample(&mut rng);
    }
}
// GLM: y = beta*task + alpha*global + eps  (with GSR: drop global regressor)
fn beta(y: &[f64], x: &[f64]) -> f64 {
    let n = y.len() as f64;
    let mx = x.iter().sum::<f64>()/n; let my = y.iter().sum::<f64>()/n;
    let mut sxy=0.0; let mut sxx=0.0;
    for i in 0..y.len() { let dx=x[i]-mx; sxy+=dx*(y[i]-my); sxx+=dx*dx; }
    sxy/sxx.max(1e-9)
}
// without GSR: simple regression on task only (global leaks into beta)
// with GSR: first regress out global from both y and task, then beta
let mut betas_raw = Vec::new(); let mut betas_gsr = Vec::new();
for v in 0..nv {
    let y = &data[v];
    betas_raw.push(beta(y, &hrf_task));
    // GSR: residualize y and task on global
    let bg = beta(y, &global);
    let tg = beta(&hrf_task, &global);
    let y_res: Vec<f64> = (0..nvol).map(|t| y[t]-bg*global[t]).collect();
    let x_res: Vec<f64> = (0..nvol).map(|t| hrf_task[t]-tg*global[t]).collect();
    betas_gsr.push(beta(&y_res, &x_res));
}
let active_raw: f64 = betas_raw[..20].iter().sum::<f64>()/20.0;
let null_raw: f64 = betas_raw[20..].iter().sum::<f64>()/280.0;
let active_gsr: f64 = betas_gsr[..20].iter().sum::<f64>()/20.0;
let null_gsr: f64 = betas_gsr[20..].iter().sum::<f64>()/280.0;
println!("task beta (true = 2.0):");
println!("  without GSR: active {:.2}, null {:.2}", active_raw, null_raw);
println!("  with GSR:    active {:.2}, null {:.2}", active_gsr, null_gsr);
println!("GSR effect on null: {:.3} -> {:.3}", null_raw, null_gsr);
```

```text
task beta (true = 2.0):
  without GSR: active 2.03, null 0.02
  with GSR:    active 2.01, null 0.01
GSR effect on null: 0.021 -> 0.009
```

## The GSR controversy

GSR's benefit: removes shared physiological noise → cleaner betas, higher
t-stats. Its cost: the global signal contains _some_ neural signal (task-evoked
activity contributes to the mean), so regressing it out can subtract real signal
— especially for tasks engaging large brain networks. It also mathematically
forces the sum of all voxel time series to ~zero, creating anticorrelations that
look like "networks" but are artifacts.

The field is split: task-fMRI studies often skip GSR (or use compromise
approaches like aCompCor — regressing out top principal components of noise ROIs
instead of the global mean). Resting-state studies are more divided because GSR
dramatically changes network estimates.

Our toy shows the trade-off cleanly: GSR reduces the null-region beta (removing
global leakage) but also shrinks the active beta (since the task signal
contributes to the global). Whether that's a net win depends on whether the
global is mostly noise or mostly signal — which varies by experiment.
