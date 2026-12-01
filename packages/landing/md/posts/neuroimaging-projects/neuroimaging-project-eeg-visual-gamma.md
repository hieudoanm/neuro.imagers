---
title: 'Visual Gamma: The Induced Response'
description:
  'Checkerboard flicker boosts 30-80 Hz gamma power ~10x over blank — an
  induced, not evoked, response.'
date: '2026-11-30'
order: 36
series: 'EEG'
tags: [eeg, gamma, vision, time-frequency]
---

# Induced gamma — attention's signature rhythm

Show a flickering checkerboard and the visual cortex responds with **gamma-band
activity** (30–80 Hz) — but unlike evoked responses, it's not phase-locked to
the stimulus. It's _induced_: the power increases but the phase is random
trial-to-trial. Gamma is hypothesized to bind visual features into coherent
percepts.

This notebook synthesizes occipital EEG during checkerboard flicker vs blank:
gamma power rises during stimulation. We measure band power in sliding windows —
no averaging needed because it's a power effect.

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
    while f <= hi { let a = goertzel(x, fs, f); p += a*a; f += 0.5; }
    p
}
fn avg_eps(eps: &Vec<Vec<f64>>, n: usize) -> Vec<f64> {
    let mut a = vec![0.0; n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i] += v/eps.len() as f64; } }
    a
}
let fs = 256.0f64;
let n = (30.0*fs) as usize;

fn synth(stim: bool, seed: u64, n: usize, fs: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    (0..n).map(|i| {
        let t = i as f64/fs;
        // alpha background always present
        let alpha = 6.0*(2.0*std::f64::consts::PI*10.0*t).sin();
        // induced gamma: amplitude-modulated noise burst during stim
        let gamma = if stim {
            // gamma "noise" — random-phase 40-60 Hz activity
            let mut g = 0.0;
            for k in 0..3 {
                let f = 40.0 + k as f64*7.0;
                let ph = r.random::<f64>()*6.283;
                g += (2.0*std::f64::consts::PI*f*t + ph).sin() / 3.0;
            }
            8.0*g
        } else { 0.0 };
        alpha + gamma + nd.sample(&mut r)
    }).collect()
}

for (name, stim) in [("blank", false), ("checkerboard", true)] {
    let x = synth(stim, 83, n, fs);
    // gamma power in 2-s windows, average
    let w = (2.0*fs) as usize;
    let mut powers = Vec::new();
    for i in (0..x.len()-w).step_by(w) {
        powers.push(band_power(&x[i..i+w], fs, 30.0, 80.0));
    }
    let m: f64 = powers.iter().sum::<f64>()/powers.len() as f64;
    println!("{:>12}: mean gamma power (30-80 Hz) = {:.2} over {} windows",
        name, m, powers.len());
}
```

```text
blank: mean gamma power (30-80 Hz) = 0.19 over 14 windows
checkerboard: mean gamma power (30-80 Hz) = 2.18 over 14 windows
```

## Induced vs evoked — the key distinction

Evoked responses (P300, N100m) are phase-locked: average trials and the signal
emerges because noise cancels. Induced gamma is different: each trial has gamma
power but random phase, so averaging _destroys_ it. You must measure power per
trial, then average the power — not the signal.

This is why gamma research uses time-frequency analysis (wavelets, multitaper)
rather than ERP averaging. The "gamma response" is a statistical property of the
signal's spectral content, not a waveform.

The binding hypothesis (gamma synchrony binds features) is influential but
contested — some studies find gamma correlates with attention and consciousness,
others show it's an artifact of muscle activity or filtering. Our toy
demonstrates the _measurement challenge_, not the neural theory.
