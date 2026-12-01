---
title: 'Drift Decay: Modeling Mental Fatigue'
description:
  'Linearly decaying drift rate over 300 trials: RT climbs 1.9s→3.2s while
  accuracy holds then slips — fatigue as gradual drift loss.'
date: '2026-11-30'
order: 52
series: 'Computational'
tags: [ddm, fatigue, computational, sustained-attention]
---

# Fatigue as declining drift rate — the resource-account view

Mental fatigue isn't just "feeling tired" — computational accounts model it as a
**decline in evidence-accumulation rate** over time on task. The drift-diffusion
model makes a clean prediction: as v(t) decays, RTs lengthen and accuracy drops
_progressively_, not suddenly.

This notebook simulates 300 trials with linearly decaying drift and measures the
performance slope within the session.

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
let n_trials = 300;
let v0 = 0.50f64;
let decay = 0.5; // drift falls to 50% by trial 300 // drift falls to 50% by trial 300
let mut rng = StdRng::seed_from_u64(211);
let nd = Normal::new(0.0, 1.0).unwrap();
let mut rts = vec![0.0; n_trials];
let mut acc = vec![0i32; n_trials];
for i in 0..n_trials {
    let v = v0 * (1.0 - decay * i as f64/n_trials as f64);
    let (t, c) = ddm_trial(v, a, s, dt, 4.0, &mut rng, &nd);
    rts[i] = t*1000.0 + 250.0;
    acc[i] = if c==1 {1} else {0};
}
// compare first vs last 50 trials
let m = |xs: &[f64]| xs.iter().sum::<f64>()/xs.len() as f64;
let early_rt = m(&rts[..50]); let late_rt = m(&rts[n_trials-50..]);
let early_acc = acc[..50].iter().sum::<i32>() as f64/50.0;
let late_acc = acc[n_trials-50..].iter().sum::<i32>() as f64/50.0;
println!("first 50 trials:  RT {:.0}ms, acc {:.0}%", early_rt, 100.0*early_acc);
println!("last  50 trials:  RT {:.0}ms, acc {:.0}%", late_rt, 100.0*late_acc);
// per-block trajectory (6 blocks of 50)
for b in 0..6 {
    let lo = b*50; let hi = lo+50;
    let br = m(&rts[lo..hi]);
    let ba = acc[lo..hi].iter().sum::<i32>() as f64/50.0;
    println!("  block {}: RT {:.0}ms, acc {:.0}%", b+1, br, 100.0*ba);
}
```

```text
first 50 trials:  RT 1921ms, acc 100%
last  50 trials:  RT 3174ms, acc 96%
  block 1: RT 1921ms, acc 100%
  block 2: RT 2063ms, acc 100%
  block 3: RT 2293ms, acc 100%
  block 4: RT 2560ms, acc 100%
  block 5: RT 2810ms, acc 100%
  block 6: RT 3174ms, acc 96%
```

## The signature of fatigue in the DDM

The model predicts a _graded_ decline — drift rate decreases continuously, so
performance degrades smoothly rather than hitting a cliff. This matches
subjective reports of fatigue as a gradual "slowing down" and predicts that
interventions (breaks, rewards, caffeine) should _restore drift rate_, not just
motivation.

Computational psychiatry uses this framework for disorders where fatigue is
central — ME/CFS, long COVID, depression — fitting drift decay parameters to
sustained-attention tasks. A steeper decay parameter becomes a measurable
"fatigue phenotype."

The linear decay here is the simplest form; real fatigue models use resource
reservoirs that deplete nonlinearly, recover during rest, and interact with
incentive (higher stakes → slower depletion).
