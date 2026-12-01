---
title: 'MEG Somatosensory Evoked Field: The 20 ms Response'
description:
  'Focal dipole forward model recovers the ~20 ms SEF peak used in clinical
  cortex mapping.'
date: '2026-11-30'
order: 37
series: 'MEG'
tags: [meg, sef, somatosensory, evoked]
---

# SEF — median-nerve stimulation evokes a field by ~20 ms

Stroking the median nerve at the wrist evokes a stereotyped MEG response over
contralateral somatosensory cortex: the **somatosensory evoked field (SEF)**,
peaking ~20–25 ms. It's the fastest reliable MEG response — used clinically to
map the sensorimotor cortex before surgery (e.g., tumor resection near the hand
area).

Unlike the auditory N100m (~100 ms), the SEF is generated in area 3b with a
different spatial pattern — more focal, more anterior. This notebook synthesizes
median-nerve SEFs with a focal dipole and recovers the peak latency.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1000.0f64;
let pre = 0.1*fs; let post = 0.2*fs;
let n = (pre+post) as usize;
let nch = 64;
let mut rng = StdRng::seed_from_u64(97);
let nd = Normal::new(0.0, 1.0).unwrap();

// sensors over left parietal region; SEF dipole more focal/anterior
let mut pos = Vec::new();
for k in 0..nch {
    pos.push((-6.0 + (k%8) as f64*1.4, -6.0 + (k/8) as f64*1.8, 9.0));
}
fn field(dip: (f64,f64,f64), s: (f64,f64,f64)) -> f64 {
    let (dx,dy,dz) = (s.0-dip.0, s.1-dip.1, s.2-dip.2);
    let r2 = dx*dx+dy*dy+dz*dz + 1.0;   // tighter falloff = more focal
    (dz*1.2 - dy*0.4) / r2.powf(1.5)
}
let dip = (-4.0,-4.0,8.0);
let gains: Vec<f64> = pos.iter().map(|&p| field(dip,p)).collect();

// SEF template: sharp negativity ~20ms, small positivity ~35ms
fn sef(t_ms: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -6.0*g(20.0,8.0) + 2.0*g(35.0,12.0)
}
let n_stim = 300;
let mut avg = vec![vec![0.0;n]; nch];
for _ in 0..n_stim {
    for ch in 0..nch {
        for j in 0..n {
            let t_ms = (j as f64 - pre)/fs*1000.0;
            let sig = gains[ch]*sef(t_ms);
            avg[ch][j] += (sig + nd.sample(&mut rng))/n_stim as f64;
        }
    }
}
let ch_max = gains.iter().enumerate()
    .max_by(|a,b| a.1.abs().partial_cmp(&b.1.abs()).unwrap()).unwrap().0;
let a = &avg[ch_max];
let mut pk_j = 0; let mut pk_v = f64::INFINITY;
for j in (pre as usize)..((pre+0.08*fs) as usize) {
    if a[j] < pk_v { pk_v = a[j]; pk_j = j; }
}
println!("SEF peak: {:.1} ms (channel {}, gain {:.3})",
    (pk_j as f64-pre)/fs*1000.0, ch_max, gains[ch_max]);
println!("peak amplitude: {:.2}", pk_v);
// spatial focality: how concentrated is the topography?
let mut gs = gains.clone(); gs.sort_by(|a,b| b.abs().partial_cmp(&a.abs()).unwrap());
println!("top-5 |gains|: {:.3} {:.3} {:.3} {:.3} {:.3}",
    gs[0],gs[1],gs[2],gs[3],gs[4]);
println!("focality (top5 share): {:.0}%", 100.0*gs[..5].iter().sum::<f64>()/gs.iter().sum::<f64>());
```

```text
SEF peak: 18.0 ms (channel 9, gain 0.344)
peak amplitude: -1.77
top-5 |gains|: 0.344 0.292 0.125 0.117 0.086
focality (top5 share): 75%
```

## Why the SEF matters clinically

The SEF's ~20 ms latency reflects a _short_ thalamocortical→cortical path — the
earliest cortical response to peripheral stimulation. During awake craniotomy
for tumor or epilepsy surgery, neurosurgeons stimulate the median nerve and
watch for the SEF to appear/disappear, confirming they've localized the hand
area of somatosensory cortex. Preserving it means preserving hand function.

The focal topography we synthesized mimics area 3b's compact representation —
the hand has an outsized cortical footprint (the "somatosensory homunculus"
distortion). Auditory N100m, by contrast, activates broader temporal cortex.

For MEG forward modeling: the SEF is a benchmark for validating
source-localization pipelines because its latency and location are
well-established. If your inverse solution puts the SEF source in the wrong
gyrus, the pipeline is broken.
