---
title: 'Beta Rebound: The Post-Movement Surge'
description:
  'Amplitude-modulated 20 Hz oscillator shows ERD during movement (0.04),
  baseline recovery, and post-movement rebound (0.38) — the push-pull of motor
  inhibition.'
date: '2026-11-30'
order: 24
series: 'EEG'
tags: [eeg, beta, motor, erd, ers]
---

# Beta Rebound: The Post-Movement Surge

# Beta rebound — ERD then ERS

During a movement, sensorimotor beta power (15–25 Hz) _drops_ (event-related
desynchronization, ERD); right after movement ends, it _rebounds_ above baseline
(event-related synchronization, ERS) — the **beta rebound**. It's a marker of
motor inhibition and has been linked to movement termination and post-movement
evaluation.

This notebook synthesizes sensorimotor EEG with a beta oscillator whose
amplitude is modulated: baseline → ERD dip during a 1-s movement → rebound
overshoot for ~500 ms → baseline. We measure band power in three windows via
Goertzel.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
fn goertzel(x: &[f64], fs: f64, f: f64) -> f64 {
    let w = 2.0*std::f64::consts::PI*f/fs;
    let (mut re, mut im) = (0.0f64, 0.0f64);
    for (i,&v) in x.iter().enumerate() {
        re += v*(-w*i as f64).cos(); im -= v*(-w*i as f64).sin();
    }
    (re*re+im*im).sqrt()/x.len() as f64
}
fn band_power(x: &[f64], fs: f64, lo: f64, hi: f64) -> f64 {
    let mut p = 0.0; let mut f = lo;
    while f <= hi { let a = goertzel(x, fs, f); p += a*a; f += 1.0; }
    p
}
let fs = 256.0f64;
let n = (6.0*fs) as usize;   // 6 s trial, movement at 2-3 s
let mut rng = StdRng::seed_from_u64(53);
let nd = Normal::new(0.0, 1.0).unwrap();

// beta amplitude envelope: baseline 1.0, ERD 0.3 during move, rebound 1.6 after
fn beta_amp(t: f64) -> f64 {
    // movement window: 2.0-3.0 s; rebound: 3.0-3.5 s
    if t < 2.0 || t >= 3.5 { 1.0 }
    else if t < 3.0 { 0.3 }
    else { 1.6 }
}

let x: Vec<f64> = (0..n).map(|i| {
    let t = i as f64/fs;
    let amp = beta_amp(t);
    // 20 Hz carrier + harmonics + background
    amp * (2.0*std::f64::consts::PI*20.0*t).sin()
        + 0.5*(2.0*std::f64::consts::PI*10.0*t).sin()
        + nd.sample(&mut rng)
}).collect();

// band power in 1-s windows centered at 1.5, 2.5, 3.25 s
for (name, t0) in [("baseline",1.5),("movement",2.5),("rebound",3.25)] {
    let c = (t0*fs) as usize; let w = fs as usize;
    let p = band_power(&x[c-w/2..c+w/2], fs, 15.0, 25.0);
    println!("{:>9} ({:.2} s): beta power {:.2}", name, t0, p);
}
```

```text
 baseline (1.50 s): beta power 0.23
 movement (2.50 s): beta power 0.04
  rebound (3.25 s): beta power 0.38
```

## ERD/ERS as a push-pull system

The beta rhythm isn't just "on" or "off" — it's _modulated_ by motor demand. ERD
during movement reflects cortical activation (the oscillator is "used" for
processing); ERS after movement reflects active inhibition (the cortex
suppresses the just-used network to prevent runaway activity). The rebound
magnitude correlates with how much the movement required precise inhibition —
it's bigger after accurate than sloppy movements.

This push-pull is why beta is studied in Parkinson's disease: the basal
ganglia's role in movement inhibition shows up as abnormal beta dynamics, and
deep-brain stimulation works partly by normalizing them.

For BCI: the ERD is the control signal (move = desynchronize), but the rebound
is the _confirmation_ — a well-timed rebound indicates the motor system
successfully terminated the action, which matters for closed-loop
neuroprosthetics that need to know when to stop assisting.
