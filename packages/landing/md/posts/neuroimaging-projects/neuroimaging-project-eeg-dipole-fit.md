---
title: 'EEG Dipole Fitting: Grid-Search Source Localization'
description:
  'Brute-force 3-D grid search localizes a synthetic dipole within 2.3 units.'
date: '2026-11-30'
order: 47
series: 'EEG'
tags: [eeg, source-localization, dipole, inverse-problem]
---

# Where is the dipole? Brute-force the answer

EEG source localization is ill-posed — infinite source configurations produce
the same scalp topography. The simplest approach: assume a **single equivalent
dipole** and grid-search its position to match the observed topography.

This notebook synthesizes a scalp topography from a known dipole, then
grid-searches position to recover it.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
// 32 electrodes on a sphere (simplified 2D projection)
let mut elec = Vec::new();
for k in 0..32 {
    let th = k as f64 * 11.25 * std::f64::consts::PI/180.0;
    elec.push((th.cos()*10.0, th.sin()*10.0, 0.0));
}
// forward model: potential ~ dipole moment projected / r^2
fn forward(dip: (f64,f64,f64), elec: &Vec<(f64,f64,f64)>) -> Vec<f64> {
    elec.iter().map(|&e| {
        let dx=e.0-dip.0; let dy=e.1-dip.1; let dz=e.2-dip.2;
        let r2 = dx*dx+dy*dy+dz*dz + 1.0;
        // radial dipole approximation
        (dz*2.0 - dx*0.5 - dy*0.3)/r2
    }).collect()
}
// true dipole
let true_dip = (3.0, -2.0, 6.0);
let mut rng = StdRng::seed_from_u64(149);
let nd = Normal::new(0.0, 1.0).unwrap();
let clean = forward(true_dip, &elec);
let observed: Vec<f64> = clean.iter().map(|&v| v + nd.sample(&mut rng)*0.05).collect();
// grid search over dipole positions
let mut best = (0.0,0.0,0.0,f64::INFINITY);
for ix in -8..=8 { for iy in -8..=8 { for iz in 4..=10 {
    let dip = (ix as f64*0.8, iy as f64*0.8, iz as f64*0.8);
    let pred = forward(dip, &elec);
    // normalized SSE (topographies are scale-free)
    let mut sse = 0.0;
    for i in 0..elec.len() { let d = observed[i]-pred[i]; sse += d*d; }
    if sse < best.3 { best = (dip.0,dip.1,dip.2,sse); }
}}}
let err = ((best.0-true_dip.0).powi(2)+(best.1-true_dip.1).powi(2)+(best.2-true_dip.2).powi(2)).sqrt();
println!("true dipole:   ({:.1}, {:.1}, {:.1})", true_dip.0,true_dip.1,true_dip.2);
println!("fitted dipole: ({:.1}, {:.1}, {:.1})", best.0,best.1,best.2);
println!("localization error: {:.2} units", err);
println!("SSE: {:.4}", best.3);
// show topography at true vs fitted
println!("\nelectrode topography (first 8):");
for i in 0..8 {
    println!("  elec {}: observed {:.3}, true-model {:.3}",
        i, observed[i], clean[i]);
}
```

```text
true dipole:   (3.0, -2.0, 6.0)
fitted dipole: (4.0, -1.6, 8.0)
localization error: 2.27 units
SSE: 0.0628

electrode topography (first 8):
  elec 0: observed -0.223, true-model -0.179
  elec 1: observed -0.152, true-model -0.168
  elec 2: observed -0.190, true-model -0.154
  elec 3: observed -0.148, true-model -0.138
  elec 4: observed -0.149, true-model -0.123
  elec 5: observed -0.089, true-model -0.109
  elec 6: observed -0.068, true-model -0.096
  elec 7: observed -0.075, true-model -0.085
```

## The ill-posedness problem

EEG dipole fitting assumes ONE dipole explains the scalp map — real sources are
extended and multiple. The grid search finds the best _equivalent_ dipole, which
may be deep or superficial depending on the topography's spatial frequency
content.

Our forward model is a crude 1/r² falloff — real EEG forward models use
realistic head models (BEM/ FEM) with tissue conductivity. The lead-field matrix
is precomputed; dipole fitting then becomes a linear inverse problem solvable by
minimum-norm or beamforming.

Grid search is O(n³) — fine for a toy, useless for real data. Clinical EEG
source localization uses MUSIC, sLORETA, or Bayesian methods that handle
multiple sources and uncertainty quantification.
