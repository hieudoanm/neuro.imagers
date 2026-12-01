---
title: 'Seed-Based Connectivity: The Visual Network'
description:
  'Seed voxel correlation map: visual r=0.60 vs motor r=-0.06, 10x specificity.'
date: '2026-11-30'
order: 48
series: 'fMRI'
tags: [fmri, connectivity, seed-based, resting-state]
---

# Pick a seed voxel, correlate everything else to it

**Seed-based connectivity** is the simplest resting-state fMRI analysis: pick a
voxel in a known region (e.g., primary visual cortex), compute its correlation
with every other voxel, and see which regions co-activate. It maps functional
networks without assuming their spatial extent.

This notebook synthesizes a "visual network" (V1 + V2 + V3 voxels correlated)
embedded in noise, then computes the seed correlation map.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64;
let nvol = 200;
let nv = 500;
let mut rng = StdRng::seed_from_u64(151);
let nd = Normal::new(0.0, 1.0).unwrap();

// network structure: visual network = voxels 0-49 (V1-V3),
// motor network = voxels 50-99, rest = noise
// shared signals: visual_shared, motor_shared, global noise
let mut vs = Vec::with_capacity(nvol); let mut ms = Vec::with_capacity(nvol);
let mut gs = Vec::with_capacity(nvol);
for t in 0..nvol {
    let tt = t as f64;
    // low-frequency fluctuations ~0.01-0.1 Hz
    vs.push((2.0*std::f64::consts::PI*0.02*tt).sin() + 0.5*(2.0*std::f64::consts::PI*0.05*tt+1.0).sin());
    ms.push((2.0*std::f64::consts::PI*0.03*tt+2.0).sin() + 0.5*(2.0*std::f64::consts::PI*0.07*tt).sin());
    gs.push(0.3*nd.sample(&mut rng));
}
// voxel time series
let mut data = vec![vec![0.0;nvol]; nv];
for v in 0..nv {
    for t in 0..nvol {
        let net = if v < 50 {&vs} else if v < 100 {&ms} else {&gs};
        let w = if v < 100 {0.8} else {0.1};  // network voxels load strongly
        data[v][t] = w*net[t] + 0.5*nd.sample(&mut rng);
    }
}
// seed = voxel 0 (V1); correlate with all voxels
fn corr(x: &[f64], y: &[f64]) -> f64 {
    let n = x.len() as f64;
    let mx = x.iter().sum::<f64>()/n; let my = y.iter().sum::<f64>()/n;
    let mut sxy=0.0;let mut sxx=0.0;let mut syy=0.0;
    for i in 0..x.len() {let dx=x[i]-mx;let dy=y[i]-my;sxy+=dx*dy;sxx+=dx*dx;syy+=dy*dy;}
    sxy/(sxx*syy).sqrt().max(1e-9)
}
let seed = &data[0];
let mut rmap = vec![0.0;nv];
for v in 0..nv { rmap[v] = corr(seed, &data[v]); }
// stats: within-network vs between-network
let visual_r: Vec<f64> = (1..50).map(|v| rmap[v]).collect();
let motor_r: Vec<f64> = (50..100).map(|v| rmap[v]).collect();
let noise_r: Vec<f64> = (100..nv).map(|v| rmap[v]).collect();
let m=|v:&Vec<f64>| v.iter().sum::<f64>()/v.len() as f64;
println!("seed-based connectivity (seed = V1 voxel):");
println!("  visual network (V2/V3): mean r = {:.3}", m(&visual_r));
println!("  motor network:          mean r = {:.3}", m(&motor_r));
println!("  noise voxels:           mean r = {:.3}", m(&noise_r));
println!("  visual specificity: {:.2}x", m(&visual_r)/m(&motor_r).abs().max(0.01));
```

```text
seed-based connectivity (seed = V1 voxel):
  visual network (V2/V3): mean r = 0.597
  motor network:          mean r = -0.059
  noise voxels:           mean r = 0.001
  visual specificity: 10.04x
```

## What seed connectivity reveals

The correlation map shows which voxels fluctuate in sync with the seed — in real
data, this recovers canonical networks (default mode, frontoparietal, visual,
motor) without any task. It's the basis of most resting-state fMRI papers.

Our synthetic networks are cleanly separated, so visual voxels show r~0.7 while
motor shows r~0.1 — real data is messier (networks partially overlap, global
signal dominates). That's why preprocessing (global signal regression, motion
scrubbing) matters so much.

Limitations: seed selection is arbitrary (results depend on which voxel you
pick), correlation ≠ effective connectivity (can't tell direction), and the
method assumes stationary connectivity over the scan — dynamic FC (previous
notebook) relaxes that.
