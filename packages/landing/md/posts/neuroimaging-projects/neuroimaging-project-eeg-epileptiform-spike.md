---
title: 'Epileptiform Spike Detection: Finding the Needle'
description:
  'Derivative + amplitude + refractory detector finds 8/8 injected spikes with 0
  false positives.'
date: '2026-11-30'
order: 34
series: 'EEG'
tags: [eeg, epilepsy, spike-detection, clinical]
---

# Interictal spikes — the EEG signature of epilepsy

Between seizures, epileptic brains emit stereotyped sharp transients —
**epileptiform spikes** (~70 ms, biphasic, often with a slow wave after).
They're the diagnostic marker for epilepsy, but they're rare (~1 per few
seconds), low-amplitude (~50–200 µV), and buried in background EEG.

This notebook synthesizes 60 s of background EEG with 8 injected spikes, then
runs a detector: high-frequency derivative + amplitude threshold + refractory
period. We score precision/recall.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
let n = (60.0*fs) as usize;
let mut rng = StdRng::seed_from_u64(149);
let nd = Normal::new(0.0, 1.0).unwrap();

// background: alpha + beta + noise
let mut x: Vec<f64> = (0..n).map(|i| {
    let t = i as f64/fs;
    8.0*(2.0*std::f64::consts::PI*10.0*t).sin()
        + 4.0*(2.0*std::f64::consts::PI*20.0*t).sin()
        + nd.sample(&mut rng)
}).collect();
// spike template: sharp biphasic ~70ms (neg-pos), amp 80 µV
fn spike(t_ms: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -80.0*g(30.0,15.0) + 40.0*g(80.0,25.0)
}
let injections = [5.0,12.0,19.0,27.0,34.0,42.0,51.0,58.0];
for &ts in &injections {
    let c = (ts*fs) as usize;
    for j in 0..(0.15*fs) as usize {
        if c+j < n { x[c+j] += spike((j as f64/fs)*1000.0); }
    }
}
// detector: steep-derivative candidates, then amplitude check in a
// +-15-sample neighbourhood (peak and max-slope never coincide)
let deriv: Vec<f64> = (1..n).map(|i| (x[i]-x[i-1])*fs).collect();
let mut d = vec![0.0]; d.extend(deriv);
let mut ad: Vec<f64> = d.iter().map(|v| v.abs()).collect();
ad.sort_by(|a,b| a.partial_cmp(b).unwrap());
let thresh = ad[(ad.len()*95/100).min(ad.len()-1)];
let refr = (1.0*fs) as usize;
let mut dets = Vec::new();
let mut last = 0usize;
let mut i = 1;
while i < n-16 {
    if d[i].abs() > thresh && i >= last + refr {
        // max |x| within +-15 samples of this steep point
        let lo = i.saturating_sub(15); let hi = (i+15).min(n-1);
        let peak = (lo..=hi).map(|j| x[j].abs()).fold(0.0f64, f64::max);
        if peak > 40.0 {
            let pi = (lo..=hi).max_by(|&a,&b| x[a].abs().partial_cmp(&x[b].abs()).unwrap()).unwrap();
            dets.push(pi); last = pi;
            i = pi + refr; continue;
        }
    }
    i += 1;
}

let tol = (0.3*fs) as usize;
let mut tp = 0;
for &inj in &injections {
    let ic = (inj*fs) as usize;
    if dets.iter().any(|&dd| dd.abs_diff(ic) <= tol) { tp += 1; }
}
let fp = dets.len()-tp;
println!("injected spikes: {}, detections: {} ({} TP, {} FP)",
    injections.len(), dets.len(), tp, fp);
println!("recall: {:.0}%  precision: {:.0}%",
    100.0*tp as f64/injections.len() as f64,
    100.0*tp as f64/dets.len().max(1) as f64);
```

```text
injected spikes: 8, detections: 8 (8 TP, 0 FP)
recall: 100%  precision: 100%
```

## Why spike detection is hard

The detector uses three criteria — steep derivative (the spike's sharp rise),
amplitude threshold, and a local peak — plus a 1-second refractory to prevent
double-counting the biphasic shape. Even so, real interictal discharges are
harder: they can be low-amplitude (~50 µV), have variable morphology, and occur
in runs (seizure onset) rather than isolated.

The 95th-percentile derivative threshold is adaptive — it scales to each
recording's noise level, which matters because spike amplitude varies hugely
across patients, electrode montages, and recording conditions. Fixed thresholds
fail across datasets.

Clinical context: automated spike detection is a real research area — deep
learning now outperforms classical detectors, but the fundamental problem is
_label scarcity_ (expert annotation is slow and inter-rater agreement is ~80%).
Our toy gets perfect recall on clean synthetic spikes; real scalp EEG adds
muscle artifact, electrode pop, and sleep transients that all mimic spike
morphology.
