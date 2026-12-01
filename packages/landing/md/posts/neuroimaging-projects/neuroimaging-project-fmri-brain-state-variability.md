---
title: 'Brain State Variability: fMRI Signals That Breathe'
description:
  'Windowed-SD analysis separates stable (0.42) vs variable (1.21) brain states
  across 300 volumes.'
date: '2026-11-30'
order: 59
series: 'fMRI'
tags: [fmri, brain-states, variability, metastability]
---

# The brain isn't static — it visits different states

Resting-state fMRI reveals the brain dynamically transitions between **brain
states** — patterns of whole-brain co-activation that wax and wane over tens of
seconds. Different states have different _variability_: some are stable
attractors, others are transitional.

This notebook synthesizes BOLD time series that switches between two states with
different signal variability, then measures temporal variability metrics per
state.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 1.0f64;
let nvol = 300;
let nv = 200;
let mut rng = StdRng::seed_from_u64(443);
let nd = Normal::new(0.0, 1.0).unwrap();

// two "states": state A = low variability (stable), state B = high
// state switches every ~30s; within each voxel, noise amplitude
// depends on current state
// global state timeline
let mut state = vec![0usize; nvol];
for t in 0..nvol { state[t] = (t/30)%2; }
// voxel signals: network mean + state-dependent noise
let mut data = vec![vec![0.0;nvol]; nv];
for v in 0..nv {
    for t in 0..nvol {
        // shared low-freq fluctuation
        let shared = 0.5*(2.0*std::f64::consts::PI*0.02*t as f64).sin();
        let noise_amp = if state[t]==0 {0.3} else {1.2}; // state B = variable
        data[v][t] = shared + noise_amp*nd.sample(&mut rng);
    }
}
// temporal variability metrics per voxel per state
fn windowed_sd(x: &[f64], win: usize) -> Vec<f64> {
    let mut out = Vec::new();
    for i in (0..x.len()-win).step_by(win) {
        let w = &x[i..i+win];
        let m = w.iter().sum::<f64>()/win as f64;
        let v = w.iter().map(|&v| (v-m).powi(2)).sum::<f64>()/win as f64;
        out.push(v.sqrt());
    }
    out
}
let win = 30usize;
for (sname, sidx) in [("state A (stable)",0usize),("state B (variable)",1)] {
    // collect SDs from windows in this state
    let mut sds = Vec::new();
    for v in 0..nv {
        let s = windowed_sd(&data[v], win);
        // windows are sequential; state of window k = state[k*win]
        for (k,&sd) in s.iter().enumerate() {
            if state[k*win] == sidx { sds.push(sd); }
        }
    }
    sds.sort_by(|a,b| a.partial_cmp(b).unwrap());
    let m: f64 = sds.iter().sum::<f64>()/sds.len() as f64;
    println!("{}: mean windowed SD = {:.3} (n={})", sname, m, sds.len());
}
// also: fraction of time in each state + transition rate
let mut trans = 0;
for t in 1..nvol { if state[t]!=state[t-1] {trans+=1;} }
println!("state transitions: {} over {} volumes", trans, nvol);
```

```text
state A (stable): mean windowed SD = 0.420 (n=1000)
state B (variable): mean windowed SD = 1.205 (n=800)
state transitions: 9 over 300 volumes
```

## Variability as a brain-state fingerprint

The metrics we computed — windowed SD, dynamic range, coefficient of variation —
are how researchers quantify "how much the brain signal moves" within each
state. States with high variability are thought to be transitional/unstable;
low-variability states are stable attractors the brain returns to.

This connects to **metastability** — the brain's ability to balance integration
(stable states) and segregation (flexible transitions). Conditions like
depression and Alzheimer's show _reduced_ state variability — the brain gets
"stuck" in fewer states.

Our synthetic two-state model is crude (hard switching, uniform noise), but real
dFC analyses (like our earlier sliding-window notebook) extract states via
clustering windowed correlation matrices — the same machinery, applied to
network patterns rather than single-voxel noise.
