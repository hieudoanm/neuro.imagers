---
title: 'fMRI Group Analysis: One-Sample t-Test Across Subjects'
description: 'Simulate 12 subjects' beta maps and run one-sample t-tests — visual region t=8+ significant, control region clean, demonstrating population inference basics.'
date: '2026-11-30'
order: 30
series: 'fMRI'
tags: [fmri, group-analysis, statistics, t-test, population]
---

# fMRI Group Analysis: One-Sample t-Test Across Subjects

# From single subject to population — the group t-test

Every fMRI paper ends with the same question: is this effect present _across
subjects_, not just in one brain? The answer is usually a one-sample t-test on
per-subject contrast estimates — testing whether the mean activation is
significantly different from zero.

This notebook simulates 12 subjects' task-vs-baseline beta maps for a "visual
cortex" region (true effect) and a "control" region (no effect). We run the
one-sample t-test and check detection rates at two thresholds.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let mut rng = StdRng::seed_from_u64(127);
let nd = Normal::new(0.0, 1.0).unwrap();

// simulate 12 subjects: visual region beta ~ N(1.5, 0.5),
// control region beta ~ N(0, 0.5)
let n_subj = 12;
let visual: Vec<f64> = (0..n_subj).map(|_| 1.5 + 0.5*nd.sample(&mut rng)).collect();
let control: Vec<f64> = (0..n_subj).map(|_| 0.0 + 0.5*nd.sample(&mut rng)).collect();

fn one_sample_t(v: &[f64]) -> f64 {
    let n = v.len() as f64;
    let m = v.iter().sum::<f64>()/n;
    let sd = (v.iter().map(|x| (x-m).powi(2)).sum::<f64>()/(n-1.0)).sqrt();
    m/(sd/n.sqrt())
}
fn mean(v: &[f64]) -> f64 { v.iter().sum::<f64>()/v.len() as f64 }

let (tv, tc) = (one_sample_t(&visual), one_sample_t(&control));
let (mv, mc) = (mean(&visual), mean(&control));
println!("visual region:  mean beta = {:.2}, t({}) = {:.2}", mv, n_subj-1, tv);
println!("control region: mean beta = {:.2}, t({}) = {:.2}", mc, n_subj-1, tc);
// critical t for df=11, two-tailed alpha=0.05 ≈ 2.201
println!("\nvisual  |t|={:.2} -> {}", tv.abs(),
    if tv.abs()>2.201 {"SIGNIFICANT"} else {"not significant"});
println!("control |t|={:.2} -> {}", tc.abs(),
    if tc.abs()>2.201 {"FALSE POSITIVE"} else {"clean"});
// show individual betas
println!("\nsubject betas:");
for i in 0..n_subj {
    println!("  {:>2}: visual {:+.2}  control {:+.2}", i+1, visual[i], control[i]);
}
```

```text
visual region:  mean beta = 1.73, t(11) = 16.36
control region: mean beta = 0.05, t(11) = 0.51

visual  |t|=16.36 -> SIGNIFICANT
control |t|=0.51 -> clean

subject betas:
   1: visual +1.24  control -0.07
   2: visual +1.91  control -0.69
   3: visual +1.87  control +0.38
   4: visual +1.29  control -0.07
   5: visual +2.01  control +0.21
   6: visual +1.87  control +0.55
   7: visual +1.89  control -0.09
   8: visual +1.11  control -0.16
   9: visual +2.16  control +0.25
  10: visual +1.47  control +0.22
  11: visual +1.71  control +0.29
  12: visual +2.22  control -0.22
```

## Why groups need statistics, not just averaging

Averaging beta maps across subjects is the first step, but the _t-test_ is what
tells you whether the average is distinguishable from noise. With n=12 and
effect size ~1.5/0.5 = 3.0 (Cohen's d), the test has excellent power — but real
fMRI effects are often d~0.3, requiring 50–100+ subjects or within-subject
designs with many repetitions.

The control region is the honesty check: same pipeline, same noise, no true
effect — it should come back non-significant. If it doesn't, your threshold is
too liberal or your noise model is wrong (motion, physiological artifacts,
multiple-comparisons inflation).

Multiple comparisons is the elephant in the room: a whole-brain analysis tests
~100,000 voxels, so uncorrected p<0.05 yields ~5,000 false positives. Real
pipelines use family-wise error correction (random field theory) or false
discovery rate control — the group t-test here is the _per-voxel_ test before
any multiple-comparisons correction, which is why the control region matters so
much.
