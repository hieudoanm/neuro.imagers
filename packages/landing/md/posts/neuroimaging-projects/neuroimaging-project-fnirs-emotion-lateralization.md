---
title: 'fNIRS Frontal Asymmetry: Approach vs Withdrawal'
description: 'Simulated emotional-image trials over homologous prefrontal channels: approach shows +0.66 asymmetry, withdrawal -0.54, t=17.7 — the hemodynamic correlate of Davidson's model.'
date: '2026-11-30'
order: 25
series: 'fNIRS'
tags: [fnirs, emotion, asymmetry, prefrontal, affect]
---

# fNIRS Frontal Asymmetry: Approach vs Withdrawal

# Frontal asymmetry — the approach/withdrawal axis

Davidson's approach/withdrawal model: left frontal cortex dominates _approach_
emotions (happiness, anger), right frontal dominates _withdrawal_ (fear,
sadness). With fNIRS you can't measure EEG alpha, but you _can_ measure the
hemodynamic correlate — lateralized HbO changes over left vs right prefrontal
cortex.

This notebook synthesizes 40 emotional-image trials (20 approach, 20 withdrawal)
over homologous left/right prefrontal channels. Approach trials activate left >
right; withdrawal the reverse. We compute the asymmetry index and test the group
difference.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 10.0f64;
let n = (30.0*fs) as usize;   // 30 s per trial epoch (baseline + image + recovery)
let mut rng = StdRng::seed_from_u64(67);
let nd = Normal::new(0.0, 1.0).unwrap();

// hemodynamic response: slow bump peaking ~6 s after stimulus at t=5 s
fn hrf(t: f64) -> f64 {
    let dt = t - 5.0;
    if dt <= 0.0 { 0.0 } else { (dt/5.0)*(1.0-dt/12.0).max(0.0)*(-(dt)/15.0).exp() }
}
// image period: t in [5,25] s; measure mean HbO in [8,20] s window
fn synth(approach: bool, seed: u64, n: usize, fs: f64) -> (Vec<f64>, Vec<f64>) {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 0.5).unwrap();
    let (l_delta, r_delta) = if approach { (0.8, -0.2) } else { (-0.2, 0.8) };
    (0..n).map(|i| {
        let t = i as f64/fs;
        let h = hrf(t);
        let drift: f64 = 0.01*t + nd.sample(&mut r)*0.3;
        (l_delta*h + drift + nd.sample(&mut r),
         r_delta*h + drift*0.8 + nd.sample(&mut r))
    }).unzip()
}

let n_app = 20; let n_wd = 20;
let mut app_l = Vec::new(); let mut app_r = Vec::new();
let mut wd_l = Vec::new(); let mut wd_r = Vec::new();
for i in 0..n_app {
    let (l,r) = synth(true, 300+i as u64, n, fs);
    app_l.push(l); app_r.push(r);
}
for i in 0..n_wd {
    let (l,r) = synth(false, 400+i as u64, n, fs);
    wd_l.push(l); wd_r.push(r);
}
// asymmetry index per trial: mean(L-R)/(mean(L+R)) in response window
let w0 = (8.0*fs) as usize; let w1 = (20.0*fs) as usize;
let asym = |l: &Vec<Vec<f64>>, r: &Vec<Vec<f64>>| -> Vec<f64> {
    l.iter().zip(r).map(|(le,re)| {
        let lm: f64 = le[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
        let rm: f64 = re[w0..w1].iter().sum::<f64>()/(w1-w0) as f64;
        (lm-rm)/(lm+rm).abs().max(1e-6)
    }).collect()
};
let (aa, aw) = (asym(&app_l,&app_r), asym(&wd_l,&wd_r));
let mean = |v: &Vec<f64>| v.iter().sum::<f64>()/v.len() as f64;
let sd = |v: &Vec<f64>, m: f64| (v.iter().map(|x| (x-m).powi(2)).sum::<f64>()/v.len() as f64).sqrt();
let (ma, mwa) = (mean(&aa), sd(&aa, mean(&aa)));
let (mw, mww) = (mean(&aw), sd(&aw, mean(&aw)));
println!("asymmetry index (L-R)/(L+R):");
println!("  approach:   {:.3} ± {:.3}", ma, mwa);
println!("  withdrawal: {:.3} ± {:.3}", mw, mww);
// Welch t
let se = ((mwa*mwa/n_app as f64)+(mww*mww/n_wd as f64)).sqrt();
println!("  t = {:.2}", (ma-mw)/se);
```

```text
asymmetry index (L-R)/(L+R):
  approach:   0.655 ± 0.236
  withdrawal: -0.541 ± 0.188
  t = 17.72
```

## From EEG alpha to fNIRS hemodynamics

The classic frontal-asymmetry literature uses EEG alpha power (less alpha = more
activation) over left/right prefrontal sites. fNIRS measures the _metabolic_
correlate — HbO concentration changes — which is slower (peak ~6 s) but doesn't
need electrical contact quality and works in populations where EEG is
impractical.

Our asymmetry index normalizes the left-right difference by their sum, making it
scale-free across subjects and sessions. The expected pattern: approach emotions
→ positive asymmetry (left > right), withdrawal → negative. Real effects are
smaller (~0.05–0.15) and require careful baseline correction and artifact
rejection — frontalis muscle activity and talking contaminate prefrontal fNIRS
badly.

The deeper point: emotional lateralization is one of the most replicated but
also most debated findings in affective neuroscience — effect sizes shrink under
powered replication, and the "approach/ withdrawal" axis is probably better
thought of as a _motivational direction_ continuum than a binary valence split.
