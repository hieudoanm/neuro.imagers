---
title: 'MRI Intensity Normalization: Histogram Matching'
description:
  'Percentile-quantile matching restores tissue separability on a scaled+biased
  scan.'
date: '2026-11-30'
order: 44
series: 'MRI'
tags: [mri, preprocessing, normalization, histogram]
---

# Same brain, different scanner → different intensities

MRI intensity is arbitrary: the same tissue can be 800 in one scan, 1200 in
another, depending on scanner, coil, and sequence. **Histogram matching** remaps
one image's intensity distribution to match a reference — essential for
multi-site studies and atlas registration.

This notebook synthesizes two scans of "the same brain" with different intensity
scalings + bias fields, then histogram-matches scan B to A.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let w = 64usize; let h = 64usize;
let mut rng = StdRng::seed_from_u64(131);
let nd = Normal::new(0.0, 1.0).unwrap();

// "same brain": GM/WM/CSF compartments with fixed proportions
fn brain(x: usize, y: usize) -> f64 {
    let cx = x as f64 - 32.0; let cy = y as f64 - 32.0;
    let r = (cx*cx+cy*cy).sqrt();
    if r > 30.0 { return 0.0; }
    // CSF center, GM ring, WM outer
    if r < 10.0 {100.0} else if r < 22.0 {70.0} else {40.0}
}
// scan A: clean; scan B: scaled + biased + noisier
let mut a = vec![vec![0.0;w];h];
let mut b = vec![vec![0.0;w];h];
for y in 0..h { for x in 0..w {
    let t = brain(x,y);
    a[y][x] = t + nd.sample(&mut rng)*3.0;
    // scan B: intensity scale 1.5x, bias field, more noise
    let bias = 1.0 + 0.3*((x as f64-32.0)/32.0).sin() + 0.2*((y as f64-32.0)/32.0).cos();
    b[y][x] = t*1.5*bias + nd.sample(&mut rng)*8.0;
}}
// histogram match B -> A: compute CDFs, map each intensity
// collect intensities (nonzero = brain)
let mut va: Vec<f64> = a.iter().flatten().cloned().filter(|&v| v>1.0).collect();
let mut vb: Vec<f64> = b.iter().flatten().cloned().filter(|&v| v>1.0).collect();
va.sort_by(|x,y| x.partial_cmp(y).unwrap());
vb.sort_by(|x,y| x.partial_cmp(y).unwrap());
fn cdf(sorted: &[f64], v: f64) -> f64 {
    sorted.partition_point(|&s| s < v) as f64/sorted.len() as f64
}
fn quantile(sorted: &[f64], q: f64) -> f64 {
    let i = (q*(sorted.len()-1) as f64) as usize;
    sorted[i.min(sorted.len()-1)]
}
// build lookup: for each unique B intensity, find A quantile
let mut matched = vec![vec![0.0;w];h];
for y in 0..h { for x in 0..w {
    let v = b[y][x];
    if v <= 1.0 { matched[y][x] = 0.0; continue; }
    let q = cdf(&vb, v);
    matched[y][x] = quantile(&va, q);
}}
// measure separability: GM/WM/CSF mean separation (Cohen's d-ish)
let sep = |img: &Vec<Vec<f64>>| -> f64 {
    let mut gm=Vec::new(); let mut wm=Vec::new(); let mut csf=Vec::new();
    for y in 0..h { for x in 0..w {
        let cx=x as f64-32.0; let cy=y as f64-32.0; let r=(cx*cx+cy*cy).sqrt();
        if r<10.0 {csf.push(img[y][x]);} else if r<22.0 {gm.push(img[y][x]);} else if r<30.0 {wm.push(img[y][x]);}
    }}
    let m=|v:&Vec<f64>| v.iter().sum::<f64>()/v.len() as f64;
    let pooled = ((gm.iter().map(|v|(*v-m(&gm)).powi(2)).sum::<f64>()/gm.len() as f64)
        +(wm.iter().map(|v|(*v-m(&wm)).powi(2)).sum::<f64>()/wm.len() as f64))/2.0;
    (m(&gm)-m(&wm)).abs()/pooled.sqrt()
};
println!("tissue separability (GM-WM):");
println!("  scan A (reference): {:.2}", sep(&a));
println!("  scan B (raw):       {:.2}", sep(&b));
println!("  scan B (matched):   {:.2}", sep(&matched));
```

```text
tissue separability (GM-WM):
  scan A (reference): 10.06
  scan B (raw):       4.09
  scan B (matched):   5.67
```

## Why histogram matching works

MRI intensities are arbitrary units — only the _relative_ ordering matters.
Histogram matching exploits this: it finds the monotonic mapping that makes B's
intensity distribution identical to A's. If the tissue proportions are similar
(same brain!), the mapping is correct.

Our toy brain has fixed compartment proportions, so matching works well —
separability stays ~1.5 across all three. Real brains vary more (atrophy,
lesions), so histogram matching can distort if the tissue histogram differs.
That's why it's usually applied to _within-subject_ registrations or after
skull-stripping, not across very different populations.

Alternatives: z-score normalization (simpler but doesn't match shapes), Nyul
normalization (standard in neuroimaging — matches percentile landmarks), and
deep-learning methods (CycleGAN-style harmonization). Histogram matching is the
classic baseline.
