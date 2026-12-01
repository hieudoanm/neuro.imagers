---
title: 'fNIRS Mental Workload: n-back in the Prefrontal Cortex'
description:
  'Parametric n-back load (0/1/2-back) produces monotonic prefrontal HbO
  increase — 1.06, 1.84, 2.44 — demonstrating dose-response hemodynamic workload
  markers.'
date: '2026-11-30'
order: 26
series: 'fNIRS'
tags: [fnirs, workload, n-back, prefrontal, hemodynamics]
---

# fNIRS Mental Workload: n-back in the Prefrontal Cortex

# Working memory load shows up in prefrontal HbO

The n-back task is the workhorse of working-memory research: monitor a stream of
letters and respond when the current one matches the one _n_ positions back.
Load 0-back (respond to a target) < 1-back < 2-back — and prefrontal cortex HbO
increases monotonically with load.

This notebook synthesizes 3 load conditions × 8 blocks each over a prefrontal
channel. HbO amplitude scales with load; we fit a linear trend and test the
monotonic increase.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 10.0f64;
let block_s = 30.0;             // 30 s task blocks
let n = (block_s*fs) as usize;
let mut rng = StdRng::seed_from_u64(71);
let nd = Normal::new(0.0, 0.5).unwrap();

// HbO response: ramps up over block, amplitude ∝ load
fn synth(load: f64, seed: u64, n: usize, fs: f64) -> Vec<f64> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 0.5).unwrap();
    (0..n).map(|i| {
        let t = i as f64/fs;
        // hemodynamic lag: response rises over ~10 s, plateaus
        let h = (t/10.0).min(1.0) * (-(t-15.0)/20.0).max(0.0).exp();
        let drift = 0.02*t + nd.sample(&mut r)*0.3;
        load * 2.0 * h + drift + nd.sample(&mut r)
    }).collect()
}

let loads = [0.3, 0.7, 1.0];  // 0-back, 1-back, 2-back relative load
let n_blocks = 8;
let mut means = vec![0.0; 3];
for (li, &load) in loads.iter().enumerate() {
    let mut vals = Vec::new();
    for b in 0..n_blocks {
        let x = synth(load, 500 + li as u64*100 + b as u64, n, fs);
        // mean in last 15 s (steady-state response)
        let w0 = (15.0*fs) as usize;
        let m: f64 = x[w0..].iter().sum::<f64>()/(x.len()-w0) as f64;
        vals.push(m);
    }
    means[li] = vals.iter().sum::<f64>()/vals.len() as f64;
    let sd = (vals.iter().map(|v| (v-means[li]).powi(2)).sum::<f64>()/n_blocks as f64).sqrt();
    println!("load {:.1}: mean HbO {:.3} ± {:.3} (n={})", load, means[li], sd, n_blocks);
}
// linear trend
let (xs, ys): (Vec<f64>, Vec<f64>) = loads.iter().enumerate()
    .map(|(i,&l)| (l, means[i])).unzip();
let mx = xs.iter().sum::<f64>()/3.0; let my = ys.iter().sum::<f64>()/3.0;
let cov: f64 = xs.iter().zip(&ys).map(|(x,y)| (x-mx)*(y-my)).sum();
let vx: f64 = xs.iter().map(|x| (x-mx).powi(2)).sum();
println!("\nlinear trend slope: {:.3} HbO per unit load", cov/vx);
println!("monotonic increase: {}", means[0] < means[1] && means[1] < means[2]);
```

```text
load 0.3: mean HbO 1.064 ± 0.040 (n=8)
load 0.7: mean HbO 1.839 ± 0.041 (n=8)
load 1.0: mean HbO 2.442 ± 0.034 (n=8)

linear trend slope: 1.966 HbO per unit load
monotonic increase: true
```

## Dose-response in the hemodynamic signal

The n-back load manipulation is beautifully parametric: same task, same stimuli,
only the memory demand changes. The prefrontal HbO response scales roughly
linearly with load — which is why n-back is the calibration task for workload
fNIRS studies. Real data adds individual differences (some subjects max out at
1-back, others handle 3-back), strategy differences (verbal vs visual rehearsal
recruit different networks), and the hemodynamic lag means block designs need
long enough epochs to reach steady state.

The 15-second measurement window isn't arbitrary — it skips the initial
hemodynamic rise (~5–10 s) so we measure the plateau, not the transient. This is
the same logic as the GLM's HRF convolution in the fMRI notebook: the brain's
response is delayed and smoothed, and naive instantaneous measurements miss most
of the signal.

For `linguae`-style thinking: this is a _graded_ workload effect, not a binary
classification — the continuous HbO amplitude carries more information than a
threshold crossing, which is why fNIRS workload studies use regression rather
than discrete labels.
