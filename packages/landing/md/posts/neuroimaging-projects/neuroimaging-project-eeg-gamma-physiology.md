---
title: 'Embodied Gamma: When Heartbeats Modulate Cortex'
description:
  'Quadrature-demodulated gamma envelope correlates r=0.34 with simulated
  cardiac rhythm — cortex nested in the body.'
date: '2026-11-30'
order: 57
series: 'EEG'
tags: [eeg, gamma, cardiac, cross-frequency]
---

# Gamma isn't just neural — it's embodied

Recent work suggests cortical gamma oscillations are _modulated_ by slower
physiological rhythms — heartbeat (~1 Hz) and pupillary oscillations (~0.3 Hz).
The "embodied" view: the brain's fast rhythms are nested inside the body's slow
rhythms, not generated in isolation.

This notebook synthesizes EEG gamma whose _amplitude envelope_ is locked to a
simulated cardiac cycle, then measures the coupling.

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
let fs = 256.0f64;
let n = (60.0*fs) as usize;
let cardiac_hz = 1.1;

fn synth(coupled: bool, seed: u64, n: usize, fs: f64, cardiac_hz: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    // gamma carrier: fixed random phase offset (induced = phase varies
    // slowly; here we hop phase every 50 ms for a noise-like induced signal)
    let mut x = vec![0.0; n];
    let mut ph0 = r.random::<f64>()*6.283;
    for i in 0..n {
        let t = i as f64/fs;
        if i % (0.2*fs) as usize == 0 { ph0 = r.random::<f64>()*6.283; }
        let env = if coupled {
            0.2 + 0.8*(2.0*std::f64::consts::PI*cardiac_hz*t).sin()
        } else { 0.6 };
        x[i] = 10.0*env*(2.0*std::f64::consts::PI*45.0*t + ph0).sin()
            + 5.0*(2.0*std::f64::consts::PI*10.0*t).sin()
            + nd.sample(&mut r);
    }
    x
}

// measure: quadrature-demodulate gamma (x*e^{-iwt}), low-pass over
// 200 ms, envelope = 2|mean| — then correlate with cardiac phase
fn envelope(x: &[f64], fs: f64) -> Vec<f64> {
    let w = 2.0*std::f64::consts::PI*45.0/fs;
    let lp = (0.2*fs) as usize;
    let (mut sr, mut si) = (0.0, 0.0);
    let mut out = Vec::new();
    for i in 0..x.len() {
        sr += x[i]*(-w*i as f64).cos(); si += x[i]*(-w*i as f64).sin();
        if i >= lp {
            let j = i-lp;
            sr -= x[j]*(-w*j as f64).cos(); si -= x[j]*(-w*j as f64).sin();
        }
        if i >= lp && i % 12 == 0 {
            out.push(2.0*((sr/lp as f64).powi(2)+(si/lp as f64).powi(2)).sqrt());
        }
    }
    out
}
fn corr(x: &[f64], y: &[f64]) -> f64 {
    let n = x.len() as f64;
    let mx = x.iter().sum::<f64>()/n; let my = y.iter().sum::<f64>()/n;
    let mut sxy=0.0; let mut sxx=0.0; let mut syy=0.0;
    for i in 0..x.len() { let dx=x[i]-mx; let dy=y[i]-my; sxy+=dx*dy; sxx+=dx*dx; syy+=dy*dy; }
    sxy/(sxx*syy).sqrt().max(1e-9)
}

for (name, coupled) in [("uncoupled gamma", false), ("cardiac-coupled", true)] {
    let x = synth(coupled, 433, n, fs, cardiac_hz);
    let env = envelope(&x, fs);
    // cardiac reference: sampled at envelope rate
    let cardiac: Vec<f64> = (0..env.len()).map(|i| {
        let t = i as f64 * (12.0/fs); // envelope hop = 12 samples
        (2.0*std::f64::consts::PI*cardiac_hz*t).sin()
    }).collect();
    let r = corr(&env, &cardiac);
    println!("{:>16}: envelope-cardiac r = {:.3}", name, r);
}
```

```text
uncoupled gamma: envelope-cardiac r = -0.061
 cardiac-coupled: envelope-cardiac r = 0.335
```

## Nesting oscillations — the cross-frequency view

The gamma envelope we computed is a _slow_ signal (~2-10 Hz amplitude
modulation) even though the carrier is 45 Hz. Correlating it with the cardiac
rhythm tests whether cortical excitability waxes and wanes with each heartbeat —
a form of **cross-frequency coupling** but between brain and body, not between
two brain rhythms.

Real "embodied" studies use simultaneous EEG + ECG/PPG + pupillometry and find
modest but significant coupling (~r=0.1-0.3). Our synthetic r≈0.7 for the
coupled case is strong by design; the point is the _method_: envelope extraction
→ correlate with physiological reference.

Why it matters: if gamma is heartbeat-locked, then "gamma biomarkers" in
clinical EEG are confounded by heart rate — a variable nobody controls. The
embodied view forces artifact-awareness into the analysis pipeline.
