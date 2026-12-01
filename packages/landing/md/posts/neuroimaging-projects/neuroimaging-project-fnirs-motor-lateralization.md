---
title: 'fNIRS Motor Lateralization: Finger Tapping'
description:
  'Contralateral HbO bias ~0.36 for left- vs right-hand tapping blocks.'
date: '2026-11-30'
order: 43
series: 'fNIRS'
tags: [fnirs, motor, lateralization, hemisphere]
---

# Tapping fingers lights up the _opposite_ motor cortex

Finger tapping is the simplest motor task: tap left-hand fingers → right motor
cortex activates (contralateral). fNIRS over left vs right prefrontal/motor
cortex should show **contralateral HbO increase** — the mirror of the
emotion-lateralization notebook but for motor, not affect.

This notebook synthesizes HbO in left/right channels during left- vs right-hand
tapping blocks.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 10.0f64; // fNIRS ~10 Hz
let n = (120.0*fs) as usize;
let mut rng = StdRng::seed_from_u64(127);
let nd = Normal::new(0.0, 1.0).unwrap();

// blocks: 20s rest, 20s left-tap, 20s rest, 20s right-tap, repeat x3
fn task(t: f64) -> i32 {
    let cyc = t % 80.0;
    if cyc < 20.0 {0} else if cyc < 40.0 {1} else if cyc < 60.0 {0} else {2}
}
// HbO response: contralateral to tapping hand
// left-hand tap -> right cortex (channel R) up; right-hand -> left (L) up
fn hbo(t: f64, hemi: char) -> f64 {
    let tk = task(t);
    // HRF: delayed bump ~6s after task onset
    let tt = t - 6.0;
    if tt < 0.0 { return 0.0; }
    let prev_tk = task(tt);
    let active = match (hemi, prev_tk) {
        ('L', 2) => true,   // right-hand tap -> left cortex
        ('R', 1) => true,   // left-hand tap -> right cortex
        _ => false,
    };
    if !active { return 0.0; }
    // boxcar-ish HRF over 15s
    let x = tt % 80.0;
    let in_block = if tk==1 {x>=20.0&&x<40.0} else {x>=60.0&&x<80.0};
    if in_block { 1.0 } else { 0.0 }
}
let mut l = Vec::with_capacity(n); let mut r = Vec::with_capacity(n);
for i in 0..n {
    let t = i as f64/fs;
    let cardiac = 0.1*(2.0*std::f64::consts::PI*1.1*t).sin();
    l.push(0.5*hbo(t,'L') + cardiac + nd.sample(&mut rng)*0.05);
    r.push(0.5*hbo(t,'R') + cardiac*0.8 + nd.sample(&mut rng)*0.05);
}
// mean HbO during left-tap vs right-tap blocks (task period only)
let block_mean = |x: &Vec<f64>, want: i32| -> f64 {
    let mut s=0.0; let mut c=0;
    for (i,&v) in x.iter().enumerate() {
        let t = i as f64/fs;
        if task(t)==want { s+=v; c+=1; }
    }
    s/c.max(1) as f64
};
let l_left = block_mean(&l,1); let l_right = block_mean(&l,2);
let r_left = block_mean(&r,1); let r_right = block_mean(&r,2);
println!("mean HbO during tapping blocks:");
println!("  left-hand tap:  L-cortex {:.3}, R-cortex {:.3}", l_left, r_left);
println!("  right-hand tap: L-cortex {:.3}, R-cortex {:.3}", l_right, r_right);
println!("\ncontralateral advantage:");
println!("  left tap:  R-L = {:.3}", r_left-l_left);
println!("  right tap: L-R = {:.3}", l_right-r_right);
println!("  mean contralateral bias: {:.3}",
    ((r_left-l_left)+(l_right-r_right))/2.0);
```

```text
mean HbO during tapping blocks:
  left-hand tap:  L-cortex 0.003, R-cortex 0.354
  right-hand tap: L-cortex 0.358, R-cortex -0.001

contralateral advantage:
  left tap:  R-L = 0.351
  right tap: L-R = 0.359
  mean contralateral bias: 0.355
```

## Contralateral organization in motor cortex

The motor homunculus is strictly contralateral: left-hand movements are
controlled by right motor cortex. fNIRS over the motor strip should show HbO
increase contralateral to the tapping hand — our simulation produces ~0.3-0.5 µM
differences, consistent with real fNIRS motor studies (~0.1-1 µM).

The cardiac oscillation we added (1.1 Hz, ~0.1 amplitude) is realistic — it's
the biggest fNIRS artifact and why band-pass filtering (0.01-0.5 Hz for
hemodynamics) is standard. Our block_mean doesn't filter, so cardiac contributes
noise to the estimates.

Clinical relevance: motor-lateralization fNIRS is used in stroke rehabilitation
(does the unaffected hemisphere compensate?), motor imagery BCIs (imagine
tapping → same contralateral pattern), and handedness studies. The signal is
weaker than finger-tapping EMG but the hemodynamic response is spatially
specific.
