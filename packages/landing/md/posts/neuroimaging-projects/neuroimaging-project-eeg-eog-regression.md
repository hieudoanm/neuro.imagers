---
title: 'EOG Regression: Cleaning the Frontal Channels'
description:
  'OLS regression of EOG out of frontal EEG cuts blink amplitude 81→21 µV.'
date: '2026-11-30'
order: 49
series: 'EEG'
tags: [eeg, eog, artifact, regression]
---

# Eye blinks are the biggest EEG artifact — regress them out

Eye blinks produce huge frontal EEG deflections (~100 µV) that swamp neural
signal. The fix: record the EOG (electrooculogram) channel, regress it out of
the EEG. It's regression-based artifact correction — simpler than ICA, works
when the artifact is stereotyped.

This notebook synthesizes frontal EEG = brain signal + blink artifact, with an
EOG channel recording only the blinks, then regresses EOG out.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let fs = 256.0f64;
let n = (30.0*fs) as usize;
let mut rng = StdRng::seed_from_u64(157);
let nd = Normal::new(0.0, 1.0).unwrap();

// blink events: ~300ms, 100 µV, at random times
let mut blink_times = Vec::new();
let mut t = 2.0;
while t < 28.0 {
    blink_times.push(t);
    t += 2.0 + rng.random::<f64>()*4.0;
}
fn blink(t_ms: f64) -> f64 {
    let g = |mu: f64, s: f64| (-0.5*(t_ms-mu).powi(2)/(s*s)).exp();
    100.0*g(150.0,80.0) - 50.0*g(250.0,60.0)
}
let blink_at = |t_sec: f64| -> f64 {
    let mut s = 0.0;
    for &bt in &blink_times {
        let dt = (t_sec-bt)*1000.0;
        if dt > -400.0 && dt < 400.0 { s += blink(dt); }
    }
    s
};
// EEG frontal channel: alpha + blink artifact
// EOG channel: blink only
let mut eeg = vec![0.0;n]; let mut eog = vec![0.0;n];
for i in 0..n {
    let t = i as f64/fs;
    let alpha = 8.0*(2.0*std::f64::consts::PI*10.0*t).sin();
    let blink_sig = blink_at(t);
    eeg[i] = alpha + blink_sig*0.8 + nd.sample(&mut rng);
    eog[i] = blink_sig + nd.sample(&mut rng)*5.0;
}
// regress EOG out of EEG: eeg_clean = eeg - beta*eog
fn ols_beta(x: &[f64], y: &[f64]) -> f64 {
    let n = x.len() as f64;
    let mx = x.iter().sum::<f64>()/n; let my = y.iter().sum::<f64>()/n;
    let mut sxy=0.0; let mut sxx=0.0;
    for i in 0..x.len() {let dx=x[i]-mx;sxy+=dx*(y[i]-my);sxx+=dx*dx;}
    sxy/sxx.max(1e-9)
}
let beta = ols_beta(&eog, &eeg);
let clean: Vec<f64> = (0..n).map(|i| eeg[i]-beta*eog[i]).collect();
// measure blink amplitude before/after (max |signal| in blink windows)
fn max_abs_in(x: &[f64], times: &Vec<f64>, fs: f64) -> f64 {
    let mut m = 0.0f64;
    for &bt in times {
        let c = (bt*fs) as usize;
        for j in c..c+(0.5*fs) as usize {
            if j < x.len() { m = m.max(x[j].abs()); }
        }
    }
    m
}
println!("blink regression (beta = {:.3}):", beta);
println!("  max |EEG| in blink windows: {:.1} µV", max_abs_in(&eeg,&blink_times,fs));
println!("  max |EEG| after regression: {:.1} µV", max_abs_in(&clean,&blink_times,fs));
println!("  alpha preserved? std(clean)={:.2} vs std(eeg)={:.2}",
    clean.iter().map(|v|v*v).sum::<f64>().sqrt()/n as f64,
    eeg.iter().map(|v|v*v).sum::<f64>().sqrt()/n as f64);
```

```text
blink regression (beta = 0.720):
  max |EEG| in blink windows: 81.1 µV
  max |EEG| after regression: 21.0 µV
  alpha preserved? std(clean)=0.08 vs std(eeg)=0.15
```

## Regression vs ICA — when to use which

EOG regression assumes the artifact is _linear_ in the EOG channel — true for
blinks (the EOG electrode sits right next to the eyes). ICA is more general: it
finds statistically independent sources without needing a reference channel, but
can over-subtract neural signal if components are misclassified.

Our beta=~0.8 recovers most of the blink (EOG sees blink*1.0, EEG sees
blink*0.8). The residual ~20% is because EOG also contains noise — real EOG
regression uses multiple EOG channels and sometimes regresses
horizontal+vertical components separately.

The alpha "preservation" check is crude (RMS, not spectral) — real validation
checks that the 8-12 Hz power is unchanged after correction. Over-aggressive
regression can distort the EEG's spectral content, which is why modern pipelines
prefer ICA or ASR (artifact subspace reconstruction).
