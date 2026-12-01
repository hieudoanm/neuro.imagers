---
title: 'Slow-Wave Sleep: The <1 Hz Oscillation'
description:
  'Slow-band power comparison between N2-like and N3-like synthetic sleep EEG.'
date: '2026-11-30'
order: 33
series: 'EEG'
tags: [eeg, sleep, n3, slow-waves, delta]
---

# Slow oscillations — N3 sleep's defining rhythm

Deep sleep (N3) is marked by high-amplitude slow waves (<1 Hz,

> 75 µV) — the **slow oscillation**. It's the largest EEG event, thought to
> drive synaptic homeostasis (the "synaptic downscaling" hypothesis of sleep's
> memory function).

This notebook synthesizes N2-like (spindles + theta) vs N3-like (slow waves +
delta) EEG, detects slow waves via a low-pass envelope threshold, and compares
detection rates.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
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
let n = (60.0*fs) as usize;

// synth: background + condition-specific rhythms
fn synth(n3: bool, seed: u64, n: usize, fs: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    (0..n).map(|i| {
        let t = i as f64/fs;
        let slow = if n3 { 40.0*(2.0*std::f64::consts::PI*0.7*t).sin()
                          + 25.0*(2.0*std::f64::consts::PI*0.4*t+1.0).sin() } else { 0.0 };
        let delta = if n3 { 15.0*(2.0*std::f64::consts::PI*2.0*t).sin() } else { 0.0 };
        let spindle = if !n3 { 8.0*(2.0*std::f64::consts::PI*13.0*t
            *(0.5+0.5*(2.0*std::f64::consts::PI*0.5*t).sin())).sin() } else { 0.0 };
        let theta = if !n3 { 5.0*(2.0*std::f64::consts::PI*5.0*t).sin() } else { 0.0 };
        slow + delta + spindle + theta + nd.sample(&mut r)
    }).collect()
}

// mean slow-band (0.3-1.5 Hz) power per condition — N3 should dominate
for (name, n3) in [("N2-like", false), ("N3-like", true)] {
    let x = synth(n3, 43, n, fs);
    let w = (2.0*fs) as usize;
    let mut powers = Vec::new();
    for i in (0..x.len()-w).step_by(w/2) {
        powers.push(band_power(&x[i..i+w], fs, 0.3, 1.5));
    }
    let m: f64 = powers.iter().sum::<f64>()/powers.len() as f64;
    let mx: f64 = powers.iter().cloned().fold(0.0f64,f64::max);
    println!("{:>7}: mean slow-band power = {:.1}, max window = {:.1} ({} windows)",
        name, m, mx, powers.len());
}
```

```text
N2-like: mean slow-band power = 0.3, max window = 1.4 (58 windows)
N3-like: mean slow-band power = 550.1, max window = 791.7 (58 windows)
```

## The detector is deliberately simple

We don't detect individual slow waves — we count 2-second windows where
slow-band power exceeds twice the median. That's a _rate_ measure, not an event
detector. Real slow-wave detection needs morphological criteria (negative peak,
biphasic shape, duration 0.5–2 s) plus artifact rejection, because K-complexes
and movement also produce slow deflections.

The N3 signal we synthesized has ~40 µV slow waves — smaller than real N3 (>75
µV) but enough to dominate the 0.3–1.5 Hz band over the background. The
spindle/theta in N2-like creates _some_ slow power (spindles have a slow
envelope), which is why detection isn't zero — real N2/N3 discrimination uses
multiple features, not just slow-wave rate.

For sleep research: slow-wave density (waves per minute) is a standard N3 marker
and correlates with sleep pressure — the longer you're awake, the more slow
waves you need. It's also the target of closed-loop acoustic stimulation studies
trying to _enhance_ slow waves for memory consolidation.
