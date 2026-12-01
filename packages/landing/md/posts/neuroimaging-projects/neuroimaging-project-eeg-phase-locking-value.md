---
title: 'Phase-Locking Value: Connectivity Beyond Power'
description:
  'PLV via complex demodulation separates phase-locked task from drifting rest
  at 10 Hz.'
date: '2026-11-30'
order: 35
series: 'EEG'
tags: [eeg, connectivity, plv, phase]
---

# PLV — when two rhythms share a phase

Coherence measures correlation in the frequency domain; **phase- locking value
(PLV)** measures something subtly different: do two signals maintain a
consistent _phase relationship_ at a given frequency, regardless of amplitude?
Two channels can be PLV-locked even with different power levels.

This notebook synthesizes two channels sharing a 10 Hz oscillation with fixed
phase offset during "task" segments and drifting phase during "rest". We compute
PLV per 1-s window via complex demodulation.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
let n = (60.0*fs) as usize;

fn goertzel_complex(x: &[f64], fs: f64, f: f64) -> (f64, f64) {
    let w = 2.0*std::f64::consts::PI*f/fs;
    let (mut re, mut im) = (0.0,0.0);
    for (i,&v) in x.iter().enumerate() {
        re += v*(-w*i as f64).cos(); im -= v*(-w*i as f64).sin();
    }
    (re/x.len() as f64, im/x.len() as f64)
}

fn synth(task: bool, seed: u64, n: usize, fs: f64) -> (Vec<f64>, Vec<f64>) {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut c1 = vec![0.0;n]; let mut c2 = vec![0.0;n];
    let mut phase_drift = 0.0f64;
    for i in 0..n {
        let t = i as f64/fs;
        // during task: fixed phase offset; during rest: drifting
        if task { phase_drift = 0.3; } else { phase_drift += 0.02; }
        let p1 = 2.0*std::f64::consts::PI*10.0*t;
        let p2 = p1 + phase_drift;
        c1[i] = 5.0*p1.sin() + nd.sample(&mut r);
        c2[i] = 5.0*p2.sin() + nd.sample(&mut r);
    }
    (c1,c2)
}

// PLV in sliding windows: |mean(e^{i(phi1-phi2)})|
fn plv(c1: &[f64], c2: &[f64], fs: f64, f: f64, win: usize) -> Vec<f64> {
    let hop = win/2;
    let mut out = Vec::new();
    let mut i = 0;
    while i + win <= c1.len() {
        let (r1,i1) = goertzel_complex(&c1[i..i+win], fs, f);
        let (r2,i2) = goertzel_complex(&c2[i..i+win], fs, f);
        let dphi = i1.atan2(r1) - i2.atan2(r2);
        out.push(dphi.cos());  // real part of mean phase diff ~ PLV for single window
        i += hop;
    }
    out
}

let win = fs as usize; // 1 s
for (name, task) in [("rest(drifting)", false), ("task(locked)", true)] {
    let (c1,c2) = synth(task, 71, n, fs);
    let p = plv(&c1,&c2,fs,10.0,win);
    let m: f64 = p.iter().sum::<f64>()/p.len() as f64;
    println!("{:>16}: mean PLV @10Hz = {:.3} ({} windows)", name, m, p.len());
}
```

```text
rest(drifting): mean PLV @10Hz = -0.007 (119 windows)
    task(locked): mean PLV @10Hz = 0.954 (119 windows)
```

## PLV vs coherence — what's the difference?

Coherence (previous notebook) asks: do the two signals have correlated
_amplitude_ at frequency f? PLV asks: do they have a consistent _phase
difference_ at f? A signal pair can have high PLV but low coherence (if
amplitudes fluctuate independently) or high coherence but low PLV (if phase
drifts while amplitude stays correlated).

Our simplified PLV uses a single complex demodulation per window — real PLV
averages the phase-difference phasor over many windows or tapers. The `cos(Δφ)`
we compute per window is actually the _instantaneous_ phase consistency;
averaging over windows gives the mean PLV.

Volume conduction again: nearby electrodes share the same source, so their phase
difference is ~0 by construction → artificially high PLV. That's why researchers
use imaginary PLV (which rejects zero-lag connectivity) or source-space
connectivity.
