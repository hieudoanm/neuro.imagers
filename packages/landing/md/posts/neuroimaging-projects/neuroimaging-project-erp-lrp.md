---
title: 'LRP: The Brain's Get-Ready Signal'
description: 'Lateralized readiness potential from simulated left/right button presses — contralateral-minus-ipsilateral difference wave shows -2.6 units of pre-movement negativity.'
date: '2026-11-30'
order: 23
series: 'ERP'
tags: [eeg, erp, lrp, motor-preparation, bci]
---

# LRP: The Brain's Get-Ready Signal

# Lateralized readiness potential — the pre-movement cue

Before you press a button, the motor cortex contralateral to the response hand
shows a slow negative drift starting ~1 s before the movement — the
**lateralized readiness potential (LRP)**. Subtract the ipsilateral signal and
the lateralization emerges cleanly.

This notebook synthesizes response-locked epochs for left- vs right-hand button
presses over motor electrodes C3 (left) and C4 (right). Contralateral negativity
ramps up before t=0; we compute the lateralized difference wave and measure the
pre-movement slope.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
let pre = 1.0*fs; let post = 0.2*fs;   // -1000..+200 ms around press
let n = (pre+post) as usize;
let mut rng = StdRng::seed_from_u64(41);
let nd = Normal::new(0.0, 1.0).unwrap();

// For a LEFT-hand press: right motor cortex (C4) goes negative pre-move
// For RIGHT-hand: left cortex (C3) goes negative. Build both channels.
fn synth(left_hand: bool, seed: u64, n: usize, pre: f64, fs: f64) -> (Vec<f64>, Vec<f64>) {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    (0..n).map(|j| {
        let t_ms = (j as f64 - pre)/fs*1000.0;  // negative = pre-press
        // LRP ramp: negativity grows from -800 to 0 ms, then resolves
        let ramp = if t_ms < -800.0 { 0.0 }
            else if t_ms < 0.0 { (t_ms + 800.0)/800.0 }  // 0..1 rising toward press
            else { (1.0 - t_ms/200.0).max(0.0) };      // decay post
        let contra = -6.0 * ramp * ramp;   // contralateral negativity
        let ipsi = -1.0 * ramp;            // small bilateral component
        // left_hand -> C4 (right) is contralateral; C3 (left) ipsilateral
        let (c3, c4) = if left_hand { (ipsi, contra) } else { (contra, ipsi) };
        (c3 + nd.sample(&mut r), c4 + nd.sample(&mut r))
    }).unzip()
}

let n_left = 80; let n_right = 80;
let mut l_c3 = Vec::new(); let mut l_c4 = Vec::new();
let mut r_c3 = Vec::new(); let mut r_c4 = Vec::new();
for i in 0..n_left {
    let (a,b) = synth(true, 100+i as u64, n, pre, fs);
    l_c3.push(a); l_c4.push(b);
}
for i in 0..n_right {
    let (a,b) = synth(false, 200+i as u64, n, pre, fs);
    r_c3.push(a); r_c4.push(b);
}
let avg = |eps: &Vec<Vec<f64>>| -> Vec<f64> {
    let mut a = vec![0.0;n];
    for ep in eps { for (i,&v) in ep.iter().enumerate() { a[i] += v/eps.len() as f64; } }
    a
};
let (la3, la4) = (avg(&l_c3), avg(&l_c4));
let (ra3, ra4) = (avg(&r_c3), avg(&r_c4));
// LRP = contralateral - ipsilateral, averaged over hands
// left hand: contra=C4 ipsi=C3 -> (C4-C3); right: (C3-C4)
let lrp: Vec<f64> = (0..n).map(|j| {
    let left = la4[j]-la3[j];
    let right = ra3[j]-ra4[j];
    (left+right)/2.0
}).collect();
// measure mean in -300..-100 ms pre-press window
let w0 = (pre - 0.3*fs) as usize; let w1 = (pre - 0.1*fs) as usize;
let m: f64 = lrp[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
// baseline -1000..-800
let b0 = 0usize; let b1 = (pre-0.8*fs) as usize;
let b: f64 = lrp[b0..b1].iter().sum::<f64>()/(b1-b0) as f64;
println!("LRP mean -300..-100 ms: {:.3}", m);
println!("LRP baseline -1000..-800 ms: {:.3}", b);
println!("lateralized negativity: {:.3}", m-b);
```

```text
LRP mean -300..-100 ms: -2.623
LRP baseline -1000..-800 ms: -0.015
lateralized negativity: -2.609
```

## Reading the lateralization

The LRP only appears when you subtract ipsilateral from contralateral — the raw
motor signals are bilateral and noisy. For left-hand presses, C4 (right
hemisphere) goes more negative than C3; for right-hand, the reverse. Averaging
the two "contra-minus-ipsi" difference waves doubles the signal because the
lateralization flips sign with hand while the noise doesn't.

The ~800 ms ramp before movement is the motor system's _preparation_ — the
readiness potential proper (RP) is the bilateral component, the LRP isolates the
lateralized part. This is why LRP is used in BCI: it predicts _which_ hand will
move before the movement happens, giving a pre-movement control signal.

Caveats: real LRP is smaller (~-1 to -3 µV), contaminated by the readiness
potential and attention-related slow potentials, and requires careful baseline
and artifact handling — eye blinks and muscle tension produce lateralized slow
signals that can masquerade as LRP.
