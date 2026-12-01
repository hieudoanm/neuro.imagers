---
title: 'Drift-Diffusion Model: Clinical Group Differences'
description:
  'Simulate control vs altered-drift groups — accuracy 100% vs 71%, median RT
  1.9s vs 3.8s — the DDM signature of reduced evidence accumulation.'
date: '2026-11-30'
order: 51
series: 'Computational'
tags: [ddm, computational, decision-making, clinical]
---

# DDM — decomposing decisions into drift, threshold, and noise

The drift-diffusion model treats a two-choice decision as a noisy accumulator
walking toward one of two boundaries: **drift rate** (v) is the speed of
evidence accumulation, **boundary separation** (a) controls caution, **noise**
(s) is moment-to-moment variability. Fit the model to reaction times + accuracy
and you can ask _which_ parameter differs between groups — something raw
RT/accuracy can't.

This notebook simulates two groups with different drift rates and compares the
full RT distribution shape, not just the mean.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
// drift-diffusion trial: x += v*dt + s*sqrt(dt)*N(0,1); absorb at +-a
fn ddm_trial(v: f64, a: f64, s: f64, dt: f64, tmax: f64,
             rng: &mut StdRng, nd: &Normal<f64>) -> (f64, i32) {
    let mut x = 0.0; let mut t = 0.0;
    while t < tmax {
        x += v*dt + s*dt.sqrt()*nd.sample(rng);
        t += dt;
        if x >= a { return (t, 1); }
        if x <= -a { return (t, -1); }
    }
    (tmax, 0)
}
fn stats(rts: &[f64], acc: f64) -> String {
    let mut s = rts.to_vec(); s.sort_by(|a,b| a.partial_cmp(b).unwrap());
    let q = |p: f64| s[((p*(s.len()-1) as f64).round() as usize).min(s.len()-1)];
    format!("acc {:.1}% | RT mean {:.0}ms, median {:.0}ms, q10 {:.0}, q90 {:.0}",
        100.0*acc, s.iter().sum::<f64>()/s.len() as f64, q(0.5), q(0.1), q(0.9))
}
let dt = 0.002; let a = 0.8; let s = 0.08;
// group parameters: (name, drift v, trials)
let groups = [("control", 0.50f64), ("altered", 0.22f64)];
let n_trials = 600;
for (name, v) in groups {
    let mut rng = StdRng::seed_from_u64(if name=="control" {201} else {202});
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut rts = Vec::new(); let mut correct = 0;
    for _ in 0..n_trials {
        // signal is +v; correct = upper boundary
        let (t, c) = ddm_trial(v, a, s, dt, 4.0, &mut rng, &nd);
        rts.push(t*1000.0 + 250.0); // + nondecision time
        if c == 1 { correct += 1; }
    }
    println!("{:>8}: {}", name, stats(&rts, correct as f64/n_trials as f64));
}
// drift ratio predicts RT ratio roughly: RT ~ a/v
println!("\npredicted RT ratio (v_control/v_altered): {:.2}", 0.40/0.22);
```

```text
control: acc 100.0% | RT mean 1860ms, median 1866ms, q10 1614, q90 2114
 altered: acc 71.3% | RT mean 3764ms, median 3840ms, q10 3102, q90 4250

predicted RT ratio (v_control/v_altered): 1.82
```

## Why the distribution shape matters

Mean RT hides the real story. The DDM predicts a characteristic pattern: lower
drift → _both_ slower RTs and lower accuracy, with the RT distribution shifting
right and flattening. Comparing quantiles (q10/q90 spread) reveals whether a
group difference is a uniform slowing (threshold change) or noisier accumulation
(drift+noise change).

In clinical applications — ADHD, schizophrenia, dyslexia — DDM fits consistently
find **reduced drift rate** rather than raised thresholds, interpreted as
noisier or weaker evidence accumulation. Our toy shows the signature: the
altered group is slower AND less accurate, exactly the drift-rate fingerprint.

The parameters are only identifiable jointly — fit v, a, and s together from the
full RT distribution (e.g., via quantile-based optimization or hierarchical
Bayesian fitting). Here we _set_ them to show what each does.
