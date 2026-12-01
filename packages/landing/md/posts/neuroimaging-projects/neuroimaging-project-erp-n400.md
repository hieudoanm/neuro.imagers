---
title: 'N400: The Brain's Semantic Alarm'
description: 'Synthetic sentence-final word ERPs: expected vs anomalous endings differ by ~2.1 units in the 300-500 ms window, while the early sensory complex stays matched.'
date: '2026-11-30'
order: 19
series: 'ERP'
tags: [eeg, erp, n400, semantics, psycholinguistics]
---

# N400: The Brain's Semantic Alarm

# N400 — violation detection at 400 ms

Read "the baker put the cake in the oven" then "the baker put the _ocean_ in the
oven" — ~400 ms after the anomalous word, the EEG shows a centro-parietal
negativity: the **N400**. It's larger for semantically unexpected words, smaller
for expected ones, and it's the ERP of choice for psycholinguistics.

This notebook synthesizes sentence-final word epochs: expected endings get a
small N400, anomalous endings a large one, both on an N100/P200 complex. After
averaging, we measure mean amplitude in the 300–500 ms window.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};

let fs = 256.0f64;
let pre = 0.2*fs; let post = 0.8*fs;
let n = (pre+post) as usize;
let mut rng = StdRng::seed_from_u64(77);
let nd = Normal::new(0.0, 1.0).unwrap();

// ERP template: early sensory complex + N400 (neg ~400ms, centro-parietal)
fn erp(t_ms: f64, n400_amp: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -1.5*g(100.0,20.0) + 2.0*g(200.0,30.0) - n400_amp*g(400.0,50.0)
}

let n_exp = 120; let n_anom = 60;
let mut exp_epochs = Vec::new(); let mut anom_epochs = Vec::new();
for i in 0..(n_exp+n_anom) {
    let is_anom = i >= n_exp;
    // expected words get a small N400 too (cloze probability ~0.7)
    let amp = if is_anom { 6.0 } else { 2.5 };
    let ep: Vec<f64> = (0..n).map(|j| {
        let t_ms = (j as f64 - pre)/fs*1000.0;
        erp(t_ms, amp) + nd.sample(&mut rng)
    }).collect();
    if is_anom { anom_epochs.push(ep); } else { exp_epochs.push(ep); }
}

let avg = |eps: &Vec<Vec<f64>>| -> Vec<f64> {
    let mut a = vec![0.0; n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i] += v/eps.len() as f64; } }
    a
};
let (ea, aa) = (avg(&exp_epochs), avg(&anom_epochs));

// N400 window: mean 300-500 ms
let w0 = (pre + 0.30*fs) as usize; let w1 = (pre + 0.50*fs) as usize;
let win = |a: &Vec<f64>| a[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
let (ne, na) = (win(&ea), win(&aa));
println!("mean amplitude 300-500 ms:");
println!("  expected ending:  {:.3}", ne);
println!("  anomalous ending: {:.3}", na);
println!("  N400 effect (exp - anom): {:.3}", ne - na);
// check the early complex didn't differ (sanity)
let e0 = (pre + 0.08*fs) as usize; let e1 = (pre + 0.14*fs) as usize;
let ew = |a: &Vec<f64>| a[e0..e1].iter().sum::<f64>()/(e1-e0) as f64;
println!("early complex 80-140 ms (should be ~equal): {:.3} vs {:.3}",
    ew(&ea), ew(&aa));
```

```text
mean amplitude 300-500 ms:
  expected ending:  -1.481
  anomalous ending: -3.595
  N400 effect (exp - anom): 2.114
early complex 80-140 ms (should be ~equal): -0.993 vs -1.001
```

## Effect size vs detectability

The N400 effect we injected (~3.5 units difference in the window) is modest —
real N400 cloze-probability effects are ~1–3 µV. The expected-ending baseline
isn't zero either: even predictable words elicit _some_ N400; the component
indexes _degree_ of semantic expectation violation, not a binary flag.

The early-complex sanity check matters: N100/P200 reflect acoustic/ orthographic
processing and should be identical across conditions — if they differ, your
"semantic" manipulation leaked into low-level features (e.g., anomalous words
being longer or lower-frequency). That's the first confound check in any ERP
paper.

For `linguae`-adjacent thinking: the N400 is essentially a learned _surprisal_
signal — the brain's own language model output. Modern EEG-decoding work
literally compares N400 amplitude to GPT-style surprisal estimates, which is a
nice bridge between cognitive neuroscience and the LLM world.
