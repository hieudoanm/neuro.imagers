---
title: 'Inner Speech: Alpha Suppression Without Sound'
description:
  'Rest vs inner vs overt speech: alpha power over language channels drops to
  6%/4% of baseline — inner voice has a measurable signature.'
date: '2026-11-30'
order: 58
series: 'EEG'
tags: [eeg, alpha, inner-speech, language]
---

# The voice in your head has a measurable EEG signature

Silent reading and inner speech aren't "nothing happening" — they recruit the
same language network as overt speech, including **alpha suppression** over left
temporal language areas. Inner speech is measurable: imagine saying a sentence
and alpha power drops over Wernicke's area.

This notebook synthesizes three conditions — rest, inner speech, overt speech —
and compares alpha power over "language" channels.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
fn goertzel(x: &[f64], fs: f64, f: f64) -> f64 {
    let w = 2.0*std::f64::consts::PI*f/fs;
    let (mut re, mut im) = (0.0f64, 0.0f64);
    for (i,&v) in x.iter().enumerate() {
        re += v*(-w*i as f64).cos(); im -= v*(-w*i as f64).sin();
    }
    (re*re+im*im).sqrt()/x.len() as f64
}
fn band_power(x: &[f64], fs: f64, lo: f64, hi: f64) -> f64 {
    let mut p = 0.0; let mut f = lo;
    while f <= hi { let a = goertzel(x, fs, f); p += a*a; f += 0.5; }
    p
}
let fs = 256.0f64;
let n = (20.0*fs) as usize;
let nch = 16; // 8 left-temporal "language", 8 occipital "control"

fn synth(cond: &str, seed: u64, n: usize, fs: f64, nch: usize) -> Vec<Vec<f64>> {
    let mut r = StdRng::seed_from_u64(seed);
    let nd = Normal::new(0.0, 1.0).unwrap();
    let mut data = vec![vec![0.0;n]; nch];
    for ch in 0..nch {
        let is_lang = ch < nch/2;
        for i in 0..n {
            let t = i as f64/fs;
            // baseline alpha everywhere
            let alpha_amp = match cond {
                "inner" if is_lang => 2.0,   // suppressed
                "overt" if is_lang => 1.5,   // more suppressed
                _ => 8.0,                     // rest: strong alpha
            };
            // beta/gamma added during speech-like conditions
            let speech = if cond != "rest" {
                3.0*(2.0*std::f64::consts::PI*20.0*t).sin()
                    + 2.0*(2.0*std::f64::consts::PI*40.0*t).sin()
            } else {0.0};
            data[ch][i] = alpha_amp*(2.0*std::f64::consts::PI*10.0*t + 0.3*(2.0*std::f64::consts::PI*0.5*t).sin()).sin()
                + speech + nd.sample(&mut r);
        }
    }
    data
}

for cond in ["rest", "inner", "overt"] {
    let data = synth(cond, 437, n, fs, nch);
    // mean alpha power over language vs control channels
    let bp_ch = |ch: usize| band_power(&data[ch], fs, 8.0, 12.0);
    let lang: Vec<f64> = (0..nch/2).map(bp_ch).collect();
    let ctrl: Vec<f64> = (nch/2..nch).map(bp_ch).collect();
    let m = |v: &Vec<f64>| v.iter().sum::<f64>()/v.len() as f64;
    println!("{:>5}: alpha power — language {:.1}, control {:.1}, ratio {:.2}",
        cond, m(&lang), m(&ctrl), m(&lang)/m(&ctrl));
}
```

```text
rest: alpha power — language 16.0, control 16.0, ratio 1.00
inner: alpha power — language 1.0, control 16.0, ratio 0.06
overt: alpha power — language 0.6, control 16.0, ratio 0.04
```

## Why alpha suppression indexes activation

The "idling" hypothesis: alpha rhythms reflect _inhibited_ cortex — when a
region becomes active, its alpha power drops. This is why alpha blocking over
occipital cortex marks eyes-open vision, and why alpha suppression over language
areas marks speech processing — overt or imagined.

Our toy shows the _spatial specificity_: language channels suppress alpha during
inner/overt speech while control channels stay at baseline. Real inner-speech
studies find the effect is left-lateralized and stronger for phonological
(sound-based) than semantic inner speech — supporting the "inner voice" being
partly a motor simulation.

Clinical hook: inner-speech decoding is a BCI frontier — locked-in patients
could communicate via imagined speech, and alpha/beta suppression over language
areas is the control signal being explored.
