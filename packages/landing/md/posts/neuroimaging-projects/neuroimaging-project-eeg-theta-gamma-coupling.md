---
title: 'Theta-Gamma Coupling: Cross-Frequency Interaction'
description:
  'FFT-based analytic signals extract theta phase and gamma envelope, then a
  modulation index detects phase-amplitude coupling — 0.076 vs 0.000 for
  uncoupled control.'
date: '2026-11-30'
order: 29
series: 'EEG'
tags: [eeg, pac, theta, gamma, cross-frequency]
---

# Theta-Gamma Coupling: Cross-Frequency Interaction

# Phase-amplitude coupling — when slow rhythms gate fast ones

Neural oscillations aren't independent — a slow theta rhythm (4–8 Hz) can
_modulate_ the amplitude of a fast gamma rhythm (30–80 Hz), a phenomenon called
**phase-amplitude coupling (PAC)**. It's hypothesized to implement temporal
coding: theta phases organize gamma bursts into "items" within a working-memory
buffer.

This notebook synthesizes EEG with a 6 Hz theta whose phase controls the
amplitude of a 40 Hz gamma burst train. We estimate PAC with the **modulation
index**: bin gamma amplitude by theta phase, measure how non-uniform the
distribution is.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 256.0f64;
let n = (30.0*fs) as usize;

// synth: theta carrier + gamma whose amplitude is gated by theta phase
fn synth(pac_strength: f64, seed: u64, n: usize, fs: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 0.4).unwrap();
    (0..n).map(|i| {
        let t = i as f64/fs;
        let theta_phase = 2.0*std::f64::consts::PI*6.0*t;
        let theta = 3.0*theta_phase.sin();
        let gate = 0.5 + 0.5*(theta_phase - std::f64::consts::PI/2.0).sin();
        let gamma_amp = 0.5 + pac_strength * gate;
        let gamma = gamma_amp * (2.0*std::f64::consts::PI*40.0*t).sin();
        theta + gamma + nd.sample(&mut r)
    }).collect()
}

// radix-2 FFT (invert=false: forward, invert=true: inverse with 1/N)
fn fft(re: &mut [f64], im: &mut [f64], invert: bool) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j ^= bit;
        if i < j { re.swap(i,j); im.swap(i,j); }
    }
    let mut len = 2;
    while len <= n {
        let sgn = if invert { 1.0 } else { -1.0 };
        let ang = sgn * 2.0*std::f64::consts::PI / len as f64;
        let (wr, wi) = (ang.cos(), ang.sin());
        let mut i = 0;
        while i < n {
            let (mut cwr, mut cwi) = (1.0, 0.0);
            for k in 0..len/2 {
                let (ur, ui) = (re[i+k], im[i+k]);
                let (vr, vi) = (re[i+k+len/2]*cwr - im[i+k+len/2]*cwi,
                                re[i+k+len/2]*cwi + im[i+k+len/2]*cwr);
                re[i+k] = ur+vr; im[i+k] = ui+vi;
                re[i+k+len/2] = ur-vr; im[i+k+len/2] = ui-vi;
                let (nr, ni) = (cwr*wr - cwi*wi, cwr*wi + cwi*wr);
                cwr = nr; cwi = ni;
            }
            i += len;
        }
        len *= 2;
    }
    if invert { for i in 0..n { re[i]/=n as f64; im[i]/=n as f64; } }
}

// analytic signal of band [lo,hi]: FFT, keep positive bins in band,
// inverse FFT -> complex signal; returns (phase, envelope) per sample
fn analytic_band(x: &[f64], fs: f64, lo: f64, hi: f64) -> (Vec<f64>, Vec<f64>) {
    let np = x.len().next_power_of_two();
    let df = fs / np as f64;
    let klo = ((lo/df).ceil() as usize).max(1);
    let khi = ((hi/df).floor() as usize).min(np/2 - 1);
    let mut re = vec![0.0; np]; let mut im = vec![0.0; np];
    for i in 0..x.len() { re[i] = x[i]; }
    fft(&mut re, &mut im, false);
    let mut mre = vec![0.0; np]; let mut mim = vec![0.0; np];
    for k in klo..=khi { mre[k] = 2.0*re[k]; mim[k] = 2.0*im[k]; }
    fft(&mut mre, &mut mim, true);
    let mut phase = vec![0.0; x.len()];
    let mut env = vec![0.0; x.len()];
    for i in 0..x.len() {
        phase[i] = mim[i].atan2(mre[i]);
        env[i] = (mre[i]*mre[i] + mim[i]*mim[i]).sqrt();
    }
    (phase, env)
}

// modulation index: KL divergence of gamma-envelope distribution
// across theta-phase bins, normalized by ln(nbins)
fn pac_mi(x: &[f64], fs: f64) -> f64 {
    let (tphase, _) = analytic_band(x, fs, 4.0, 8.0);
    let (_, genv) = analytic_band(x, fs, 30.0, 80.0);
    let nb = 18;
    let mut bins = vec![0.0; nb];
    for i in 0..x.len() {
        let b = ((tphase[i] + std::f64::consts::PI)
            / (2.0*std::f64::consts::PI) * nb as f64) as usize % nb;
        bins[b] += genv[i];
    }
    let total: f64 = bins.iter().sum();
    if total <= 0.0 { return 0.0; }
    let kl: f64 = bins.iter().map(|&v| {
        let p = v/total;
        if p > 0.0 { p*(p*nb as f64).ln() } else { 0.0 }
    }).sum();
    kl / (nb as f64).ln()
}

for (name, strength) in [("no coupling", 0.0f64), ("strong PAC", 8.0)] {
    let x = synth(strength, 61, n, fs);
    println!("{:>12}: modulation index = {:.3}", name, pac_mi(&x, fs));
}
```

```text
 no coupling: modulation index = 0.000
  strong PAC: modulation index = 0.076
```

## What the modulation index measures

The MI quantifies how much gamma amplitude _depends_ on theta phase: 0 = uniform
(no coupling), 1 = all gamma bursts locked to one phase. Our implementation uses
a pragmatic approximation — windowed demodulation at theta and gamma bands,
phase-binning, KL divergence — rather than the full wavelet/Hilbert pipeline
used in research code.

The 500 ms window is a compromise: shorter windows give better temporal
resolution but noisier phase estimates; longer windows smooth the theta cycle (6
Hz = 167 ms period, so 500 ms covers ~3 cycles). Real PAC analysis uses longer
recordings (minutes), multitaper spectral estimation, and surrogate-data
controls (phase shuffling) to verify the coupling isn't a filtering artifact.

The theta-gamma hypothesis is elegant — slow oscillations could "chunk"
information into gamma-bound items — but the empirical support is mixed. Some
labs find robust PAC in working memory and navigation; others show it's an
epipphenomenon of broadband power modulation. Our toy demonstrates the
_measurement_, not the _theory_.
