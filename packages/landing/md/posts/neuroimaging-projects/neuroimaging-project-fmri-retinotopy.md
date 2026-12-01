---
title: 'Retinotopy: Mapping the Visual Cortex'
description:
  'Wedge-sequence BOLD responses → vector-sum preferred polar angle; median 21°
  error over 400 voxels.'
date: '2026-11-30'
order: 38
series: 'fMRI'
tags: [fmri, retinotopy, vision, mapping]
---

# Polar-angle mapping — where each voxel "sees"

The visual cortex is organized **retinotopically**: neighboring cortical voxels
prefer neighboring visual-field locations. The classic experiment: flicker a
rotating wedge; each voxel's BOLD response peaks when the wedge crosses its
preferred polar angle. Fit a sinusoid at the wedge's rotation frequency →
recover the map.

This notebook synthesizes 8 wedge positions, measures each voxel's response per
wedge, and computes preferred angle via vector sum.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64; // TR = 1 s
let nvol = 200;
let nv = 400; // voxels on a cortical sheet
let mut rng = StdRng::seed_from_u64(101);
let nd = Normal::new(0.0, 1.0).unwrap();

// each voxel has a true preferred polar angle (deg) + receptive-field size
let mut pref = Vec::new(); let mut rf = Vec::new();
for _ in 0..nv {
    pref.push(rng.random::<f64>()*360.0);
    rf.push(25.0 + rng.random::<f64>()*20.0); // degrees width
}
// 8 wedges at 45-deg steps, 20 volumes each = 160 s task + rest
let n_wedges = 8;
let vols_per = 20;
// voxel response to wedge w: gaussian of angular distance
fn resp(pref_ang: f64, wedge: f64, width: f64) -> f64 {
    let mut d = (pref_ang - wedge).abs();
    if d > 180.0 { d = 360.0 - d; }
    (-0.5*(d/width).powi(2)).exp()
}
// simulate BOLD time series per voxel (canonical HRF-ish: delayed bump)
let mut data = vec![vec![0.0f64;nvol]; nv];
for v in 0..nv {
    for t in 0..nvol {
        let phase = t % (n_wedges*vols_per);
        let wedge = (phase/vols_per) as f64 * 45.0;
        let on = phase % vols_per < vols_per-4; // 16s on, 4s off per wedge
        let r = if on { resp(pref[v], wedge, rf[v]) } else { 0.0 };
        // HRF: response peaks ~5s after wedge onset — approximate with lag
        let lagged = if t >= 5 { let pt = t-5; resp(pref[v], ((pt % (n_wedges*vols_per)) as f64/vols_per as f64)*45.0, rf[v]) * if pt % vols_per < vols_per-4 {1.0} else {0.0} } else {0.0 };
        data[v][t] = 0.8*lagged + 0.05*r + nd.sample(&mut rng);
    }
}
// for each voxel: correlate response timecourse with each wedge's boxcar → beta per wedge
// simpler: mean response during each wedge's "on" period
let mut est_pref = vec![0.0;nv];
for v in 0..nv {
    let mut sx = 0.0; let mut sy = 0.0; let mut sw = 0.0;
    for w in 0..n_wedges {
        // average signal during wedge w on-periods
        let mut s = 0.0; let mut cnt = 0;
        for rep in 0..(nvol/(n_wedges*vols_per)) {
            let start = rep*n_wedges*vols_per + w*vols_per;
            for t in start..(start+vols_per-4).min(nvol) {
                s += data[v][t]; cnt += 1;
            }
        }
        let b = s/cnt.max(1) as f64;
        let ang = w as f64 * 45.0 * std::f64::consts::PI/180.0;
        sx += b*ang.cos(); sy += b*ang.sin(); sw += b;
    }
    let mut a = sy.atan2(sx)*180.0/std::f64::consts::PI;
    if a < 0.0 { a += 360.0; }
    est_pref[v] = a;
}
// circular error
let mut errs = Vec::new();
for v in 0..nv {
    let mut e = (est_pref[v]-pref[v]).abs();
    if e > 180.0 { e = 360.0-e; }
    errs.push(e);
}
errs.sort_by(|a,b| a.partial_cmp(b).unwrap());
println!("retinotopic map: {} voxels", nv);
println!("angular error: median {:.0} deg, mean {:.0} deg, p90 {:.0} deg",
    errs[nv/2], errs.iter().sum::<f64>()/nv as f64, errs[nv*9/10]);
println!("voxels within 30 deg: {:.0}%", 100.0*errs.iter().filter(|&&e| e<30.0).count() as f64/nv as f64);
```

```text
retinotopic map: 400 voxels
angular error: median 21 deg, mean 26 deg, p90 53 deg
voxels within 30 deg: 67%
```

## From timecourses to a map

The trick is that each voxel's response _timecourse_ is a shifted version of the
wedge sequence — its peak aligns with its preferred angle. Correlating against
each wedge's boxcar gives 8 betas; the vector sum (Σβ·e^{iθ}) points at the
preferred angle. Voxels with weak or flat betas get noisy estimates — real
retinotopy uses GLM with sin/cos regressors at the wedge frequency instead of
boxcars.

Our synthetic HRF is crude (5-s lag, boxcar-ish) but sufficient to demonstrate
the principle. The median ~20–30° error reflects RF width (voxels respond to a
range of angles, so the "preferred" angle is fuzzy) plus noise.

Applications: retinotopy validates fMRI preprocessing (distortion correction in
occipital cortex is notoriously hard due to the sinus/air-tissue boundary), maps
V1/V2/V3 boundaries, and is a standard QA check for any visual fMRI study.
