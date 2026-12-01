---
title: 'Value-Based Decisions: Drift Rate Follows Reward'
description:
  'DDM with reward-scaled drift and stake-scaled boundary: accuracy climbs
  10%→100% and RT halves as value difference grows.'
date: '2026-11-30'
order: 60
series: 'Computational'
tags: [ddm, neuroeconomics, value-based-decision, reward]
---

# Bigger stakes → faster, more careful choices

In value-based decision tasks, the drift-diffusion model predicts: drift rate
scales with **reward difference** (easy choices accumulate evidence faster) and
boundary with **stakes** (bigger rewards → more caution). This notebook
simulates choices between options of varying value and measures choice
accuracy + RT.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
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
let dt = 0.002; let s = 0.08; let tmax = 4.0;
let n_trials = 300;
// value differences: small (hard) to large (easy)
for &vd in &[0.05f64, 0.15, 0.3, 0.6] {
    // drift proportional to value difference; boundary higher for big stakes
    let v = 0.12 + 1.2*vd;      // drift scales with value diff
    let a = 0.9 + 0.3*vd;       // caution scales with stakes
    let mut rng = StdRng::seed_from_u64((vd*1000.0) as u64);
    let nd = Normal::new(0.0,1.0).unwrap();
    let mut rts=Vec::new(); let mut correct=0;
    for _ in 0..n_trials {
        let (t,c) = ddm_trial(v,a,s,dt,tmax,&mut rng,&nd);
        rts.push(t*1000.0+250.0);
        if c==1 {correct+=1;}
    }
    rts.sort_by(|a,b| a.partial_cmp(b).unwrap());
    let acc = correct as f64/n_trials as f64;
    let med = rts[n_trials/2];
    println!("value diff {:.2}: acc {:.0}%, median RT {:.0}ms (v={:.2}, a={:.2})",
        vd, 100.0*acc, med, v, a);
}
```

```text
value diff 0.05: acc 10%, median RT 4250ms (v=0.18, a=0.92)
value diff 0.15: acc 95%, median RT 3444ms (v=0.30, a=0.95)
value diff 0.30: acc 100%, median RT 2302ms (v=0.48, a=0.99)
value diff 0.60: acc 100%, median RT 1542ms (v=0.84, a=1.08)
```

## The drift-boundary trade-off in value decisions

The model makes a specific prediction: **hard choices** (small value difference)
have low drift → slow, error-prone; **easy choices** have high drift → fast,
accurate. But stakes complicate it — big rewards raise the boundary (more
caution), partially offsetting the drift advantage.

This is the computational basis of **drift-diffusion models of value-based
choice** used in neuroeconomics — fitting the model to choice data reveals
whether individual differences in "decision quality" come from noisier
accumulation (s), weaker value sensitivity (v scaling), or lower caution (a).

The feedback-related negativity (FRN) — the ERP to unexpected losses — connects
here: dopamine prediction-error signals are thought to _update_ the drift rate
on subsequent trials. A full model would close the loop: outcome → FRN →
next-trial drift adjustment.
