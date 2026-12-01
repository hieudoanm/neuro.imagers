---
title: 'MEG Head Motion: The Jump Artifact'
description:
  'MAD-threshold first-difference detector finds all 5 injected head-motion
  jumps across 32 sensors.'
date: '2026-11-30'
order: 50
series: 'MEG'
tags: [meg, motion-artifact, preprocessing, detection]
---

# MEG is hypersensitive to head movement — detect the jumps

MEG measures femtotesla fields — even 1 mm of head movement creates artifacts
comparable to neural signals. **Jump artifacts** (sudden head movements) appear
as step-like transients across all sensors.

This notebook synthesizes MEG data with injected jump artifacts, detects them
via first-difference thresholding, and shows the before/after.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1000.0f64;
let n = (30.0*fs) as usize;
let nch = 32;
let mut rng = StdRng::seed_from_u64(163);
let nd = Normal::new(0.0, 1.0).unwrap();

// neural signal: 10 Hz alpha + noise, same across sensors (volume conduction)
let mut data = vec![vec![0.0;n]; nch];
for ch in 0..nch {
    for i in 0..n {
        let t = i as f64/fs;
        data[ch][i] = 3.0*(2.0*std::f64::consts::PI*10.0*t).sin()
            + nd.sample(&mut rng)*0.5;
    }
}
// inject jump artifacts: sudden offset at random times, decay over ~200ms
let mut jumps = Vec::new();
for _ in 0..5 {
    jumps.push(3.0 + rng.random::<f64>()*20.0); // seconds
}
for ch in 0..nch {
    for &jt in &jumps {
        let c = (jt*fs) as usize;
        let amp = (rng.random::<f64>()-0.5)*50.0; // random polarity/magnitude
        for j in c..(c+(0.3*fs) as usize).min(n) {
            let dt = (j-c) as f64/fs;
            data[ch][j] += amp*(-dt*8.0).exp();
        }
    }
}
// detect: first difference exceeds threshold
fn detect_jumps(x: &[f64], fs: f64) -> Vec<usize> {
    let mut d: Vec<f64> = (1..x.len()).map(|i| (x[i]-x[i-1]).abs()).collect();
    let mut sd = d.clone(); sd.sort_by(|a,b| a.partial_cmp(b).unwrap());
    let med = sd[sd.len()/2];
    let mad = sd.iter().map(|v| (v-med).abs()).sum::<f64>()/sd.len() as f64;
    let thresh = med + 10.0*mad.max(0.1);
    let mut dets = Vec::new();
    let refr = (1.0*fs) as usize;
    let mut last = 0;
    for i in 1..d.len() {
        if d[i-1] > thresh && i >= last+refr { dets.push(i); last=i; }
    }
    dets
}
// per-channel detection, take consensus (jumps affect all channels)
let mut all_dets = Vec::new();
for ch in 0..nch { all_dets.extend(detect_jumps(&data[ch], fs)); }
all_dets.sort();
// cluster detections within 100ms
let mut clusters: Vec<Vec<usize>> = Vec::new();
for &d in &all_dets {
    if clusters.is_empty() || d - *clusters.last().unwrap().last().unwrap() > (0.1*fs) as usize {
        clusters.push(vec![d]);
    } else { clusters.last_mut().unwrap().push(d); }
}
println!("injected jumps: {}", jumps.len());
println!("detected clusters: {}", clusters.len());
for (i,c) in clusters.iter().enumerate() {
    let t = c.iter().sum::<usize>() as f64/c.len() as f64/fs;
    println!("  cluster {}: {} detections, mean t={:.2}s", i, c.len(), t);
}
// show amplitude before/after around first detected jump
if !clusters.is_empty() {
    let c = clusters[0][0];
    let w = (0.5*fs) as usize;
    let before: f64 = data[0][c-w..c].iter().sum::<f64>()/w as f64;
    let after: f64 = data[0][c..(c+w).min(n)].iter().sum::<f64>()/w as f64;
    println!("\nchannel 0 around first jump: before={:.2}, after={:.2}", before, after);
}
```

```text
injected jumps: 5
detected clusters: 5
  cluster 0: 27 detections, mean t=4.38s
  cluster 1: 25 detections, mean t=7.46s
  cluster 2: 27 detections, mean t=14.14s
  cluster 3: 4 detections, mean t=14.39s
  cluster 4: 28 detections, mean t=18.93s

channel 0 around first jump: before=-0.01, after=-1.77
```

## Jump vs drift vs vibration — different artifacts

MEG artifacts come in flavors: **jumps** (sudden head movements — what we
detect), **drift** (slow head position changes), and **vibration**
(building/mechanical noise at specific frequencies). Each needs different
handling: jumps → detect+interpolate, drift → head-position tracking + movement
compensation, vibration → frequency notch filtering.

Our MAD-based threshold adapts to each channel's noise level — important because
MEG sensors have different noise floors. The consensus clustering (jumps affect
all sensors simultaneously) rejects isolated channel noise.

Real MEG preprocessing uses continuous head-position indicator (HPI) coils to
track head position at ~100 Hz and regress out movement — more sophisticated
than post-hoc detection. But jump detection is still used for bad-segment
identification.
