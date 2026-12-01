---
title: 'Dynamic Functional Connectivity: Networks That Breathe'
description:
  'Sliding-window correlation recovers coupled (r=0.40) vs uncoupled (r=0.05)
  network states.'
date: '2026-11-30'
order: 39
series: 'fMRI'
tags: [fmri, connectivity, dynamic-fc, resting-state]
---

# dFC — correlation is not constant over time

Standard functional connectivity computes one correlation over a whole scan. But
the brain's networks fluctuate: visual and attention networks couple during a
task then decouple at rest. **Dynamic FC** uses sliding windows to track these
changes.

This notebook synthesizes two networks whose coupling varies over time (coupled
during "task" blocks, decoupled during "rest"), then computes windowed
correlations to recover the dynamics.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64; // TR = 1 s
let nvol = 300;
let mut rng = StdRng::seed_from_u64(103);
let nd = Normal::new(0.0, 1.0).unwrap();

// two "networks": each = mean of 5 voxel time series
// network A: visual; network B: attention — coupling varies by block
fn synth_net(seed: u64, n: usize, coupled_blocks: &[usize]) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd2 = Normal::new(0.0, 1.0).unwrap();
    let mut shared = vec![0.0;n];
    for t in 0..n {
        // shared signal strong during coupled blocks (40-60s, 160-180s)
        let coupled = coupled_blocks.contains(&(t/20));
        shared[t] = if coupled { 1.5*(2.0*std::f64::consts::PI*0.05*t as f64).sin() } else { 0.3*nd2.sample(&mut r) };
    }
    // return shared component (network mean adds private noise later)
    shared.iter().map(|&s| s + nd2.sample(&mut r)*0.5).collect()
}
let blocks = vec![2usize,3,8]; // block indices (20s each) that are "task"
let a = synth_net(7, nvol, &blocks);
let b = synth_net(11, nvol, &blocks); // same shared component, different noise
// add private noise to each
let mut va = a.clone(); let mut vb = b.clone();
for t in 0..nvol { va[t] += nd.sample(&mut rng)*0.8; vb[t] += nd.sample(&mut rng)*0.8; }

// sliding-window Pearson correlation, window=30 volumes, step=5
fn corr(x: &[f64], y: &[f64]) -> f64 {
    let n = x.len() as f64;
    let mx = x.iter().sum::<f64>()/n; let my = y.iter().sum::<f64>()/n;
    let mut sxy=0.0; let mut sxx=0.0; let mut syy=0.0;
    for i in 0..x.len() {
        let dx = x[i]-mx; let dy = y[i]-my;
        sxy += dx*dy; sxx += dx*dx; syy += dy*dy;
    }
    sxy/(sxx*syy).sqrt().max(1e-9)
}
let win = 30usize; let step = 5usize;
let mut rs = Vec::new();
let mut i = 0;
while i + win <= nvol {
    rs.push(corr(&va[i..i+win], &vb[i..i+win]));
    i += step;
}
let m: f64 = rs.iter().sum::<f64>()/rs.len() as f64;
println!("dynamic FC: {} windows ({}s each, step {}s)", rs.len(), win, step);
println!("mean windowed r = {:.3}", m);
// correlation during coupled vs uncoupled blocks
let mut rc = Vec::new(); let mut ru = Vec::new();
for (k,&r) in rs.iter().enumerate() {
    let t0 = k*step;
    if blocks.contains(&(t0/20)) { rc.push(r); } else { ru.push(r); }
}
println!("coupled blocks:   mean r = {:.3} (n={})", rc.iter().sum::<f64>()/rc.len().max(1) as f64, rc.len());
println!("uncoupled blocks: mean r = {:.3} (n={})", ru.iter().sum::<f64>()/ru.len().max(1) as f64, ru.len());
```

```text
dynamic FC: 55 windows (30s each, step 5s)
mean windowed r = 0.126
coupled blocks:   mean r = 0.397 (n=12)
uncoupled blocks: mean r = 0.051 (n=43)
```

## The window-size trade-off

Window length is the key parameter: too short → noisy correlations (few degrees
of freedom); too long → miss fast dynamics. 30–60 TRs (30–60 s at TR=1) is
typical for rs-fMRI; task fMRI can use shorter windows aligned to task events.

Our simulation couples the networks via a shared oscillation during "task"
blocks — real dFC studies find that task-relevant networks increase coupling
during task and _decrease_ it during rest, consistent with the
"communication-through-coherence" hypothesis.

Applications: dFC reveals individual differences (some brains are more "dynamic"
than others), tracks disease states (Alzheimer's shows reduced dynamic range),
and is used in real-time fMRI neurofeedback. The method's weakness: windowed
correlations are autocorrelated across windows, so statistical testing needs
care (circular shuffling, phase randomization).
