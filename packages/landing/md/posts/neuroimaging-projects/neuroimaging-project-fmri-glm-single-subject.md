---
title: 'fMRI GLM: One Brain, One Design Matrix'
description:
  'Fit a two-regressor GLM (HRF-convolved task + intercept) to synthetic BOLD
  time series — recovers beta=1.98 vs true 2.0 on the task voxel and correctly
  rejects the null.'
date: '2026-11-30'
order: 13
series: 'fMRI'
tags: [fmri, glm, hemodynamic-response, statistics]
---

# fMRI GLM: One Brain, One Design Matrix

# The general linear model — fMRI's workhorse

Every task-fMRI analysis reduces to `Y = Xβ + ε`: a measured BOLD time series
`Y`, a design matrix `X` built from the experiment's timing, and per-voxel
regression coefficients `β`. This notebook builds the simplest possible version
— one "voxel", two regressors (task + constant), a synthetic hemodynamic
response — and asks whether the GLM recovers the true activation.

We inject a known task response into one voxel and pure noise into another, fit
both with the same pipeline, and compare t-statistics.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let tr = 2.0f64;                    // TR = 2 s
let nvol = 150;                     // 300 s run
let mut rng = StdRng::seed_from_u64(5);
let nd = Normal::new(0.0, 1.0).unwrap();

// task timing: 30 s blocks alternating with 30 s rest, starting at 30 s
let task: Vec<f64> = (0..nvol).map(|i| {
    let t = i as f64 * tr;
    if t >= 30.0 && (t % 60.0) < 30.0 { 1.0 } else { 0.0 }
}).collect();

// canonical-ish HRF: gamma peak ~6 s, undershoot ~16 s (double-gamma lite)
fn hrf(t: f64) -> f64 {
    if t <= 0.0 { return 0.0; }
    let peak = (t/5.5) * (-t/5.5 + 1.0).exp().max(0.0);   // rough gamma
    let undershoot = if t > 12.0 { 0.3*(t-12.0)*(-(t-12.0)/8.0).exp() } else { 0.0 };
    peak - undershoot
}
let hrf_len = 32; // 64 s kernel
let hrfv: Vec<f64> = (0..hrf_len).map(|i| hrf(i as f64 * tr)).collect();
// convolve task regressor with HRF
let mut conv = vec![0.0; nvol];
for i in 0..nvol {
    for (k,&h) in hrfv.iter().enumerate() {
        if i >= k { conv[i] += task[i-k] * h; }
    }
}

// two voxels: task-responsive (beta=2) and null (beta=0), AR(1)-ish noise
fn ar1(n: usize, phi: f64, rng: &mut StdRng) -> Vec<f64> {
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut e = vec![0.0; n]; let mut prev = 0.0;
    for v in e.iter_mut() { let x = nd.sample(rng); *v = phi*prev + (1.0-phi*phi).sqrt()*x; prev = *v; }
    e
}
let mk_voxel = |beta: f64, seed: u64| -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    (0..nvol).map(|i| beta*conv[i] + 3.0*ar1(nvol,0.6,&mut r)[i] + 50.0).collect()
};
let (y_task, y_null) = (mk_voxel(2.0, 9), mk_voxel(0.0, 10));

// GLM with design [hrf_convolved_task, intercept]
fn glm(y: &[f64], x1: &[f64]) -> (f64, f64) {
    // 2-param OLS via normal equations on columns [1, x1]
    let n = y.len() as f64;
    let s00 = n;
    let s01: f64 = x1.iter().sum();
    let s11: f64 = x1.iter().map(|v| v*v).sum();
    let s0y: f64 = y.iter().sum();
    let s1y: f64 = x1.iter().zip(y).map(|(a,b)| a*b).sum();
    let det = s00*s11 - s01*s01;
    let b0 = (s0y*s11 - s01*s1y)/det;
    let b1 = (s00*s1y - s01*s0y)/det;
    let rss: f64 = y.iter().zip(x1).map(|(&yi,&xi)| {
        let r = yi - b0 - b1*xi; r*r }).sum();
    let sigma2 = rss/(y.len() as f64 - 2.0);
    let se = (sigma2 * s00/det).sqrt();
    (b1, b1/se)
}

for (name, y) in [("task voxel", &y_task), ("null voxel", &y_null)] {
    let (beta, t) = glm(y, &conv);
    println!("{:>10}: beta_task = {:.3}, t = {:.2}", name, beta, t);
}
println!("\nGLM decision rule |t|>~2 => activation: task voxel {} , null {}",
    if glm(&y_task,&conv).1.abs()>2.0 {"DETECTED"} else {"missed"},
    if glm(&y_null,&conv).1.abs()>2.0 {"FALSE POSITIVE"} else {"clean"});
```

```text
task voxel: beta_task = 1.978, t = 29.88
null voxel: beta_task = -0.095, t = -1.34

GLM decision rule |t|>~2 => activation: task voxel DETECTED , null clean
```

## Reading the fit

The design matrix has two columns: the HRF-convolved task regressor and a
constant. Convolution matters — the BOLD response peaks ~5 s after neural
activity and undershoots later, so correlating raw task timing with BOLD would
smear the signal. The GLM handles this by putting the _expected_ response shape
into `X`.

The t-statistic divides `β_task` by its standard error, which scales with
residual noise `σ²`. Our AR(1) noise (φ=0.6) mimics BOLD's temporal
autocorrelation — the reason real fMRI uses prewhitening (FILM, SPM's reML)
instead of plain OLS. With only 150 volumes and one regressor, plain OLS is fine
for a demo; at whole-brain scale (100k+ voxels, multiple regressors, drift
terms) the same math runs per voxel in parallel.

The null voxel is the important control: same pipeline, same noise family, zero
true activation — and it should come back insignificant. If it doesn't, your
threshold or noise model is wrong, not the brain.
