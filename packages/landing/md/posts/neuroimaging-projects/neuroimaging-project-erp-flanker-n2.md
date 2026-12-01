---
title: 'Flanker Conflict: The N2 ERP Component'
description:
  'Congruent vs incongruent flanker ERPs: N2 negativity -2.9µV larger for
  conflict, plus an 83ms RT cost.'
date: '2026-11-30'
order: 55
series: 'ERP'
tags: [erp, eeg, n2, conflict, flanker]
---

# N2 — the brain's "wait, that conflicts" signal

In the flanker task, an arrow points left or right, flanked by distractor arrows
pointing the same (congruent) or opposite (incongruent) way. You must respond to
the _center_ arrow while ignoring the flankers. Incongruent trials produce a
fronto-central **N2** (~200–300 ms negativity) — conflict monitoring in action.

This notebook synthesizes flanker ERPs: incongruent trials get an extra N2
negativity plus slightly slower RTs. We measure the conflict effect on the N2
window.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
let pre = 0.2*fs; let post = 0.5*fs;
let n = (pre+post) as usize;
let mut rng = StdRng::seed_from_u64(409);
let nd = Normal::new(0.0, 1.0).unwrap();

// ERP templates (µV): P3-like positivity both conditions;
// incongruent adds N2 negativity at ~250ms
fn erp(t_ms: f64, incongruent: bool) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    let n2 = if incongruent { -4.0*g(250.0,35.0) } else { 0.0 };
    let p3 = 5.0*g(350.0,60.0);
    let n1 = -2.0*g(120.0,20.0);
    n1 + n2 + p3
}
let n_con = 200; let n_inc = 200;
let mut con = Vec::new(); let mut inc = Vec::new();
for i in 0..(n_con+n_inc) {
    let is_inc = i >= n_con;
    let ep: Vec<f64> = (0..n).map(|j| {
        let t_ms = (j as f64 - pre)/fs*1000.0;
        erp(t_ms, is_inc) + nd.sample(&mut rng)
    }).collect();
    if is_inc { inc.push(ep); } else { con.push(ep); }
}
let avg = |eps: &Vec<Vec<f64>>| -> Vec<f64> {
    let mut a = vec![0.0;n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i]+=v/eps.len() as f64; } }
    a
};
let (ac, ai) = (avg(&con), avg(&inc));
// N2 window 200-300ms, P3 window 300-450ms
let w = |a: &Vec<f64>, lo_ms: f64, hi_ms: f64| -> f64 {
    let i0 = (pre + lo_ms/1000.0*fs) as usize;
    let i1 = (pre + hi_ms/1000.0*fs) as usize;
    a[i0..i1].iter().sum::<f64>()/(i1-i0) as f64
};
let (n2c, n2i) = (w(&ac,200.0,300.0), w(&ai,200.0,300.0));
let (p3c, p3i) = (w(&ac,300.0,450.0), w(&ai,300.0,450.0));
println!("flanker conflict effect:");
println!("  N2 (200-300ms): congruent {:.2}, incongruent {:.2}, diff {:.2}", n2c, n2i, n2i-n2c);
println!("  P3 (300-450ms): congruent {:.2}, incongruent {:.2}, diff {:.2}", p3c, p3i, p3i-p3c);
// conflict also slows RT — simulate RT difference
let mut rng2 = StdRng::seed_from_u64(410);
let rt_con: Vec<f64> = (0..n_con).map(|_| 480.0 + rng2.random::<f64>()*80.0).collect();
let rt_inc: Vec<f64> = (0..n_inc).map(|_| 560.0 + rng2.random::<f64>()*80.0).collect();
let mc: f64 = rt_con.iter().sum::<f64>()/rt_con.len() as f64;
let mi: f64 = rt_inc.iter().sum::<f64>()/rt_inc.len() as f64;
println!("  RT: congruent {:.0}ms, incongruent {:.0}ms, conflict cost {:.0}ms", mc, mi, mi-mc);
```

```text
flanker conflict effect:
  N2 (200-300ms): congruent 1.37, incongruent -1.56, diff -2.93
  P3 (300-450ms): congruent 3.80, incongruent 3.62, diff -0.18
  RT: congruent 519ms, incongruent 602ms, conflict cost 83ms
```

## N2 vs error-related negativity — different conflicts

The flanker N2 and the ERN (previous notebook's error negativity) both index
conflict, but they're dissociable: N2 fires on _response conflict_ (flanker
interference, even when you answer correctly), ERN fires on _outcome error_ (you
actually made a mistake). Lesion and TMS studies show they depend on partially
different networks — N2 on anterior cingulate, ERN on supplementary motor area.

The conflict effect is one of the most robust ERP findings — it appears in
essentially every interference paradigm (Stroop, Simon, go/no-go). Reduced N2
amplitude is reported in ADHD and older adults, consistent with weakened
conflict monitoring.

For the blog series: this is the second "conflict" notebook after go/no-go —
together they cover the two main conflict-monitoring paradigms (response
inhibition vs interference resolution).
