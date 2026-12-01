---
title: 'Go/No-Go: The Brain's Brake Pedal'
description: 'N2/P3 response-inhibition ERPs in a synthetic go/no-go task — correct withhold vs commission error.'
date: '2026-11-30'
order: 31
series: 'ERP'
tags: [erp, eeg, inhibition, n2, p3]
---

# N2/P3 — response inhibition in the go/no-go task

Press a button for every letter _except_ X — that's the go/no-go task, the
standard probe of response inhibition. Withhold correctly and two ERPs appear:
an **N2** (~200 ms, fronto-central negativity) reflecting conflict detection,
and a **P3** (~300 ms, positivity) reflecting successful suppression. Fail to
withhold and you get a commission error.

This notebook synthesizes go/nogo epochs: nogo trials get the N2+P3 template;
~10% of nogo trials become commission errors (button pressed anyway, no
inhibition ERP). We compare correct-withhold vs commission.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand_distr::{Distribution, Normal};
fn avg_eps(eps: &Vec<Vec<f64>>, n: usize) -> Vec<f64> {
    let mut a = vec![0.0; n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i] += v/eps.len() as f64; } }
    a
}
let fs = 256.0f64;
let pre = 0.2*fs; let post = 0.6*fs;
let n = (pre+post) as usize;
let mut rng = StdRng::seed_from_u64(131);
let nd = Normal::new(0.0, 1.0).unwrap();

// N2 (neg ~200ms) + P3 (pos ~300ms) for successful inhibition
fn erp(t_ms: f64, inhibit: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    -inhibit*3.0*g(200.0,30.0) + inhibit*5.0*g(300.0,50.0)
}

let n_go = 200; let n_nogo = 80; let n_commission = 8;
let mut nogo_ok = Vec::new(); let mut nogo_err = Vec::new();
for i in 0..(n_go+n_nogo) {
    let is_nogo = i >= n_go;
    if !is_nogo { continue; }  // go trials: no inhibition ERP
    let is_comm = nogo_err.len() < n_commission && i >= n_go + n_nogo - n_commission;
    let amp = if is_comm { 0.2 } else { 1.0 };
    let ep: Vec<f64> = (0..n).map(|j| {
        let t_ms = (j as f64 - pre)/fs*1000.0;
        erp(t_ms, amp) + nd.sample(&mut rng)
    }).collect();
    if is_comm { nogo_err.push(ep); } else { nogo_ok.push(ep); }
}
let (a_ok, a_err) = (avg_eps(&nogo_ok,n), avg_eps(&nogo_err,n));
let w0 = (pre+0.18*fs) as usize; let w1 = (pre+0.35*fs) as usize;
let win = |a: &Vec<f64>| a[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
println!("mean amplitude 180-350 ms:");
println!("  correct withhold (n={}): {:.3}", nogo_ok.len(), win(&a_ok));
println!("  commission error  (n={}): {:.3}", nogo_err.len(), win(&a_err));
println!("  inhibition effect: {:.3}", win(&a_ok)-win(&a_err));
```

```text
mean amplitude 180-350 ms:
  correct withhold (n=72): 1.970
  commission error  (n=8): 0.476
  inhibition effect: 1.494
```

## Two ERPs, two jobs

The N2 and P3 aren't redundant — they index different stages. The N2 reflects
_conflict monitoring_: the prepotent "press" response is still active, creating
response conflict that must be resolved. The P3 reflects _successful
inhibition_: the brake actually engaged. Commission errors show neither — the
conflict was detected but the suppression failed, or wasn't even attempted.

This maps onto the broader predictive-processing framework: the N2 is a
prediction-error signal ("I was about to do the wrong thing"), the P3 is an
outcome-evaluation signal ("I successfully stopped"). Reduced N2/P3 amplitudes
are reported in ADHD and substance-use disorders — consistent with weakened
inhibitory control circuitry.

For BCI: the go/no-go P3 is a candidate control signal for "don't move" commands
— detecting the inhibition state could let a neuroprosthetic distinguish
intentional stillness from paralysis.
