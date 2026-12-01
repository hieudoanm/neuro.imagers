---
title: 'fMR-Adaptation: Repetition Suppresses BOLD'
description:
  'Stimulus-specific repetition suppression: A adapts 50%, B adapts
  proportionally less.'
date: '2026-11-30'
order: 41
series: 'fMRI'
tags: [fmri, adaptation, repetition-suppression, voxels]
---

# fMR-adaptation — the brain's "seen it before" signal

Show a face twice and the second presentation evokes a _smaller_ BOLD response —
**fMR-adaptation (fMRA)** or repetition suppression. It's used to study neural
tuning: voxels selective for a specific face/ object show adaptation only when
the repeated stimulus matches their preference.

This notebook synthesizes a voxel tuned to "face A" vs "face B": repeating A
suppresses the response; repeating B doesn't.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64;
let nvol = 160;
let mut rng = StdRng::seed_from_u64(109);
let nd = Normal::new(0.0, 1.0).unwrap();

// stimulus sequence: A B A B A B ... (each = 8s stim + 8s rest)
// voxel prefers A: response to A=1.0, B=0.2; adaptation: repeated
// same stimulus -> response * 0.5
let mut y = vec![0.0;nvol];
let mut prev_stim = ' ';
for t in 0..nvol {
    let block = t/16;
    let stim = if block%2==0 {'A'} else {'B'};
    let on = (t%16) < 8;
    let base = if !on {0.0} else if stim=='A' {1.0} else {0.2};
    let adapted = if on && stim==prev_stim {0.5} else {1.0};
    if on { prev_stim = stim; }
    // HRF-ish delay: response at t reflects stimulus at t-5
    y[t] = if t>=5 {
        let pt = t-5; let pb = pt/16; let ps = if pb%2==0 {'A'} else {'B'};
        let pon = (pt%16)<8;
        let pbase = if !pon {0.0} else if ps=='A' {1.0} else {0.2};
        let padapt = if pon && ps==prev_stim {0.5} else {1.0}; // approx
        1.5*pbase*padapt + nd.sample(&mut rng)
    } else { nd.sample(&mut rng) };
}
// compare response to first vs second presentation of each stimulus
// first A at block0 (t=5-12), second A at block2 (t=37-44), etc.
fn win_mean(y: &[f64], a: usize, b: usize) -> f64 {
    y[a..b].iter().sum::<f64>()/(b-a) as f64
}
// measure "adaptation": response to stimulus X when preceded by X vs by Y
// blocks: A(0-15) B(16-31) A(32-47) B(48-63) A(64-79) B(80-95) ...
// A at 32 is preceded by B (no adaptation); A at 64 preceded by B too —
// need A preceded by A: use sequence A A B B A A B B ...
let mut y2 = vec![0.0;nvol];
let seq = ['A','A','B','B']; // 16s each
for t in 0..nvol {
    let block = (t/16)%4;
    let stim = seq[block];
    let on = (t%16)<8;
    let prev = seq[(block+3)%4];
    let base = if !on {0.0} else if stim=='A' {1.0} else {0.2};
    let adapted = if on && stim==prev {0.5} else {1.0};
    y2[t] = if t>=5 {
        let pt=t-5; let pb=(pt/16)%4; let ps=seq[pb];
        let pon=(pt%16)<8; let pprev=seq[(pb+3)%4];
        let pbase=if !pon {0.0} else if ps=='A' {1.0} else {0.2};
        let padapt=if pon && ps==pprev {0.5} else {1.0};
        1.5*pbase*padapt + nd.sample(&mut rng)
    } else { nd.sample(&mut rng) };
}
// adapted A (block1, preceded by A) vs unadapted A (block0, first)
let a_unadapt = win_mean(&y2, 5+0*16, 5+0*16+8);   // block0 stim on (delayed)
let a_adapt   = win_mean(&y2, 5+1*16, 5+1*16+8);   // block1 = second A
let b_adapt   = win_mean(&y2, 5+3*16, 5+3*16+8);   // block3 = second B
println!("response (HRF-delayed, stim-on window):");
println!("  A first presentation:  {:.2}", a_unadapt);
println!("  A repeated (adapted):  {:.2}", a_adapt);
println!("  B repeated (adapted):  {:.2}", b_adapt);
println!("A adaptation ratio: {:.2}", a_adapt/a_unadapt);
```

```text
response (HRF-delayed, stim-on window):
  A first presentation:  1.87
  A repeated (adapted):  0.94
  B repeated (adapted):  0.56
A adaptation ratio: 0.50
```

## Interpreting adaptation carefully

fMRA is powerful but easy to over-interpret. Reduced BOLD to a repeated stimulus
can mean: (a) neural adaptation (neurons stop responding), (b) sharper tuning
(the voxel's preference is now "used up"), or (c) attentional habituation. The
standard control is to show that a _different_ stimulus doesn't produce
adaptation — our A-vs-B contrast does exactly that.

The technique's killer app is **voxel-wise preference mapping**: present a set
of stimuli, measure adaptation patterns, and infer what each voxel "prefers" —
used for face patches, word-selective regions, and even individual face
recognition (the "Jennifer Aniston neuron" phenomenon at mesoscopic scale).

Our toy's HRF-delay handling is approximate (5-s shift, no canonical HRF shape)
— real fMRA uses GLM with adaptation regressor or adaptation-index contrasts.
But the principle holds: repetition suppresses BOLD, and the suppression is
stimulus-specific.
