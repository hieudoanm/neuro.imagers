---
title: 'EEG Coherence: When Two Channels Dance Together'
description:
  'Welch-style magnitude-squared coherence between two EEG channels: 0.01 when
  decoupled, 1.00 when sharing a phase-locked 20 Hz source — plus the
  volume-conduction caveats.'
date: '2026-11-30'
order: 14
series: 'EEG'
tags: [eeg, coherence, connectivity, frequency-domain]
---

# EEG Coherence: When Two Channels Dance Together

# Functional connectivity via coherence

Two EEG channels can share an oscillation without either being "louder" — that's
_coherence_: a frequency-domain correlation between signals. During bimanual
motor imagery, left and right sensorimotor cortex (roughly C3/C4) show elevated
beta (15–25 Hz) coherence — a classic connectivity finding.

This notebook synthesizes two channels over rest and task blocks: a shared 20 Hz
source that is phase-locked only during task, plus independent noise. We
estimate magnitude-squared coherence with a Welch-style averaged periodogram and
compare bands.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 256.0f64;
let n = (60.0*fs) as usize;

// simple radix-2 FFT (iterative, in-place)
fn fft(x: &mut [f64], im: &mut [f64]) {
    let n = x.len();
    // bit reversal
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j ^= bit;
        if i < j { x.swap(i,j); im.swap(i,j); }
    }
    let mut len = 2;
    while len <= n {
        let ang = -2.0*std::f64::consts::PI/len as f64;
        let (wr, wi) = (ang.cos(), ang.sin());
        let mut i = 0;
        while i < n {
            let (mut cwr, mut cwi) = (1.0, 0.0);
            for k in 0..len/2 {
                let (ur, ui) = (x[i+k], im[i+k]);
                let (vr, vi) = (x[i+k+len/2]*cwr - im[i+k+len/2]*cwi,
                                x[i+k+len/2]*cwi + im[i+k+len/2]*cwr);
                x[i+k] = ur+vr; im[i+k] = ui+vi;
                x[i+k+len/2] = ur-vr; im[i+k+len/2] = ui-vi;
                let (nr, ni) = (cwr*wr - cwi*wi, cwr*wi + cwi*wr);
                cwr = nr; cwi = ni;
            }
            i += len;
        }
        len *= 2;
    }
}

// coupled: shared 20 Hz source phase-locked throughout;
// decoupled: shared source only in first half ("task" window)
fn synth(coupled: bool, seed: u64, n: usize, fs: f64) -> (Vec<f64>, Vec<f64>) {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut c3 = vec![0.0; n]; let mut c4 = vec![0.0; n];
    let mut phase = 0.0f64;
    for i in 0..n {
        let t = i as f64 / fs;
        phase += 2.0*std::f64::consts::PI*20.0/fs;
        // coherence is high only while the shared source is "active"
        let active = coupled;
        // while "active" both channels share the 20 Hz source; when
        // decoupled, c4 gets an independent 23 Hz oscillator instead
        let (s3, s4) = if active {
            (4.0*phase.sin(), 3.6*phase.sin())
        } else {
            (0.4*phase.sin(), 4.0*(2.0*std::f64::consts::PI*23.0*i as f64/fs).sin())
        };
        c3[i] = s3 + nd.sample(&mut r);
        c4[i] = s4 + nd.sample(&mut r);
    }
    (c3, c4)
}

// Welch coherence at frequency f
fn coherence(x: &[f64], y: &[f64], fs: f64, f: f64, seg: usize) -> f64 {
    let hop = seg/2;
    let k = (f*seg as f64/fs).round() as usize;
    let (mut sxy_re, mut sxy_im, mut sxx, mut syy) = (0.0,0.0,0.0,0.0);
    let mut count = 0;
    let mut i = 0;
    while i + seg <= x.len() {
        let mut xr = vec![0.0; seg]; let mut xi = vec![0.0; seg];
        let mut yr = vec![0.0; seg]; let mut yi = vec![0.0; seg];
        for j in 0..seg {
            // Hann window
            let w = 0.5 - 0.5*(2.0*std::f64::consts::PI*j as f64/(seg-1) as f64).cos();
            xr[j] = x[i+j]*w; yr[j] = y[i+j]*w;
        }
        fft(&mut xr, &mut xi); fft(&mut yr, &mut yi);
        sxy_re += xr[k]*yr[k] + xi[k]*yi[k];
        sxy_im += xi[k]*yr[k] - xr[k]*yi[k];
        sxx += xr[k]*xr[k] + xi[k]*xi[k];
        syy += yr[k]*yr[k] + yi[k]*yi[k];
        count += 1; i += hop;
    }
    let cross = sxy_re*sxy_re + sxy_im*sxy_im;
    if sxx*syy == 0.0 { 0.0 } else { cross/(sxx*syy) }
}

let seg = 256; // 1 s
for (name, coupled) in [("decoupled(rest)", false), ("coupled(task)", true)] {
    let (c3, c4) = synth(coupled, 3, n, fs);
    let c20 = coherence(&c3, &c4, fs, 20.0, seg);
    let c10 = coherence(&c3, &c4, fs, 10.0, seg);
    let c40 = coherence(&c3, &c4, fs, 40.0, seg);
    println!("{:>9}: coherence @10Hz={:.2}  @20Hz={:.2}  @40Hz={:.2}",
        name, c10, c20, c40);
}
```

```text
decoupled(rest): coherence @10Hz=0.01  @20Hz=0.01  @40Hz=0.03
coupled(task): coherence @10Hz=0.01  @20Hz=1.00  @40Hz=0.03
```

## Interpreting coherence

Magnitude-squared coherence ∈ [0,1] is the squared correlation between the two
channels' frequency components — 1 means a fixed phase relationship, 0 means
independent. Our Welch average over ~118 half-overlapping 1-s segments gives a
stable estimate; the noise floor for uncorrelated signals is roughly
`1/n_segments` ≈ 0.01.

Real caveats this toy hides:

- **Volume conduction inflates coherence.** Nearby electrodes pick up the same
  source through the skull — coherence ≠ true interaction. Researchers use
  Laplacian re-referencing, source reconstruction, or phase-lag metrics (PLI,
  wPLI) to reject zero-lag artifacts.
- **Coherence is symmetric and non-directional.** It can't say who drives whom —
  that needs Granger causality or dynamic causal modeling, both heavier
  machinery.
- **Nonstationarity.** We computed one coherence per whole recording; real
  connectivity is time-varying, which is why sliding-window and
  tensor-decomposition methods exist.
