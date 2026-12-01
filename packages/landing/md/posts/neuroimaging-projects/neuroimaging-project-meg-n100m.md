---
title: 'MEG N100m: Auditory Oddball in Sensor Space'
description:
  'Simulate 64 magnetometers over bilateral temporal cortex, inject an N100m
  template on target trials, and recover a 99 ms peak in the
  target-minus-standard difference wave.'
date: '2026-11-30'
order: 16
series: 'MEG'
tags: [meg, erp, n100m, auditory, sensor-space]
---

# MEG N100m: Auditory Oddball in Sensor Space

# The N100m — MEG's earliest robust evoked response

~100 ms after an auditory stimulus, auditory cortex generates a magnetic field
detectable by MEG — the **N100m**. It's polarity- and latency-sensitive to
stimulus features, making it a workhorse for studying auditory processing
without source reconstruction.

This notebook simulates 275 gradiometer-style channels arranged over left/right
temporal cortex. Each trial injects a dipole-like field pattern (opposite
polarity across the two hemispheres) time-locked to the stimulus, scaled by an
N100m template; standards get noise only, targets get the response. We
grand-average and hunt the peak.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 1000.0f64;             // MEG sampled ~1 kHz
let pre = 0.2*fs; let post = 0.6*fs;
let n = (pre+post) as usize;
let nch = 64;                   // sensors over two temporal regions
let mut rng = StdRng::seed_from_u64(31);
let nd = Normal::new(0.0, 1.0).unwrap();

// sensor positions: two clusters (left/right temporal), each with a
// dipole field pattern ~ cos(theta) falloff
let mut pos = Vec::new();
for side in 0..2 {
    for k in 0..(nch/2) {
        let x = if side==0 {-7.0} else {7.0};
        let y = -4.0 + (k%8) as f64*1.1;
        let z = 8.0 + (k/8) as f64*1.5;
        pos.push((x,y,z));
    }
}
// dipole at (~+-6, -2, 7) inside each temporal region; field ~ 1/r^3 * orientation
fn field(dip: (f64,f64,f64), s: (f64,f64,f64)) -> f64 {
    let (dx,dy,dz) = (s.0-dip.0, s.1-dip.1, s.2-dip.2);
    let r2 = dx*dx+dy*dy+dz*dz + 4.0;
    // axial gradiometer picks radial component of dipole field (simplified)
    (dz*1.5 - dx*0.3) / r2.powf(1.5)
}
let dipoles = [(-6.0,-2.0,7.0),(6.0,-2.0,7.0)];
let gains: Vec<f64> = pos.iter().enumerate().map(|(i,p)| {
    let side = if i < nch/2 {0} else {1};
    field(dipoles[side], *p)
}).collect();

// N100m template: biphasic-ish peak at ~100 ms (neg then pos)
fn n100m(t_ms: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -8.0*g(100.0,20.0) + 3.0*g(160.0,30.0)
}

let n_std = 200; let n_tgt = 75;
let mut std_avg = vec![vec![0.0;n]; nch];
let mut tgt_avg = vec![vec![0.0;n]; nch];
for trial in 0..(n_std+n_tgt) {
    let is_tgt = trial >= n_std;
    let amp = if is_tgt {1.0} else {0.15};
    let target = if is_tgt {&mut tgt_avg} else {&mut std_avg};
    for ch in 0..nch {
        for j in 0..n {
            let t_ms = (j as f64 - pre)/fs*1000.0;
            let sig = amp * gains[ch] * n100m(t_ms);
            target[ch][j] += (sig + nd.sample(&mut rng)) / (if is_tgt {n_tgt} else {n_std}) as f64;
        }
    }
}

// difference wave (target - standard) on the max-gain channel
let ch_max = gains.iter().enumerate().max_by(|a,b| a.1.abs().partial_cmp(&b.1.abs()).unwrap()).unwrap().0;
let diff: Vec<f64> = (0..n).map(|j| tgt_avg[ch_max][j]-std_avg[ch_max][j]).collect();
let mut peak_j = 0; let mut peak_v = f64::INFINITY;
for j in (pre as usize)..((pre+0.4*fs) as usize) {
    if diff[j] < peak_v { peak_v = diff[j]; peak_j = j; }
}
let peak_ms = (peak_j as f64 - pre)/fs*1000.0;
println!("channel {} (max |gain| = {:.3})", ch_max, gains[ch_max]);
println!("N100m peak: {:.1} ms, amplitude {:.2} (target-minus-standard)",
    peak_ms, peak_v);
// per-condition amplitude at the peak latency
let pj = peak_j;
let sa: f64 = std_avg[ch_max][pj-10..pj+10].iter().sum::<f64>()/20.0;
let ta: f64 = tgt_avg[ch_max][pj-10..pj+10].iter().sum::<f64>()/20.0;
println!("mean around peak: standard {:.2}, target {:.2}", sa, ta);
```

```text
channel 2 (max |gain| = 0.121)
N100m peak: 99.0 ms, amplitude -1.16 (target-minus-standard)
mean around peak: standard -0.13, target -0.84
```

## Sensor-space vs source-space

We never localized anything — we measured the field _pattern_ across sensors.
That's the point of sensor-space ERPs: no inverse problem, no head model, just
"does the evoked field show the expected latency and topography?" The N100m's
~100 ms latency and bilateral temporal distribution are the fingerprint;
amplitude asymmetries index hemisphere-specific processing.

What the toy omits: real MEG needs noise cancellation (signal-space separation),
head-position compensation, and careful baseline handling — the evoked response
is ~100 fT riding on ~1 pT of brain noise, a 10⁴ SNR problem solved by averaging
hundreds of trials. Our Gaussian noise is optimistic; real background is 1/f and
spatially correlated, which is why gradiometer design and synthetic third-order
gradiometers exist.
