---
title: 'Rigid Registration: Aligning Two Scans'
description:
  'Exhaustive SSD search recovers the exact (+3,-2) shift with a clean error
  landscape.'
date: '2026-11-30'
order: 45
series: 'MRI'
tags: [mri, registration, ssd, preprocessing]
---

# Same brain, moved 3 mm → find the shift

Rigid registration finds the translation/rotation that best aligns two images of
the same anatomy. It's the first step in every fMRI pipeline — motion
correction, atlas registration, longitudinal studies all need it.

This notebook synthesizes a "brain" image and a shifted/noisy copy, then
searches over translations to recover the shift via SSD.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let w = 48usize; let h = 48usize;
let mut rng = StdRng::seed_from_u64(137);
let nd = Normal::new(0.0, 1.0).unwrap();

fn brain(x: usize, y: usize) -> f64 {
    let cx = x as f64 - 24.0; let cy = y as f64 - 24.0;
    let r = (cx*cx+cy*cy).sqrt();
    if r > 22.0 { return 0.0; }
    // asymmetric "brain": two hemispheres + ventricle
    let vent = if (x as f64-24.0).abs()<3.0 && (y as f64-24.0).abs()<8.0 {20.0} else {0.0};
    50.0 + vent + ((x as f64*0.3).sin()*5.0)
}
let mut ref_img = vec![vec![0.0;w];h];
let mut mov_img = vec![vec![0.0;w];h];
for y in 0..h { for x in 0..w {
    ref_img[y][x] = brain(x,y) + nd.sample(&mut rng)*2.0;
    // moving image: shifted by (+3,-2), noisier
    let sx = (x as f64 - 3.0) as isize;
    let sy = (y as f64 + 2.0) as isize;
    mov_img[y][x] = if sx>=0&&sy>=0&&(sx as usize)<w&&(sy as usize)<h {
        brain(sx as usize, sy as usize) + nd.sample(&mut rng)*4.0
    } else {0.0};
}}
// SSD over translation search (ignore scale for simplicity)
let ssd = |a: &Vec<Vec<f64>>, b: &Vec<Vec<f64>>, dx: isize, dy: isize| -> f64 {
    let mut s = 0.0; let mut c = 0;
    for y in 0..h { for x in 0..w {
        let mx = x as isize + dx; let my = y as isize + dy;
        if mx>=0&&my>=0&&(mx as usize)<w&&(my as usize)<h {
            let d = a[y][x]-b[my as usize][mx as usize];
            s += d*d; c += 1;
        }
    }}
    s/c as f64
};
// search dx,dy in [-6,6]
let mut best = (0isize,0isize,f64::INFINITY);
for dy in -6isize..=6 { for dx in -6isize..=6 {
    let v = ssd(&ref_img,&mov_img,dx,dy);
    if v < best.2 { best = (dx,dy,v); }
}}
println!("true shift: moving image shifted by (+3,-2) in source coords");
println!("recovered shift: dx={}, dy={} (SSD {:.1})", best.0, best.1, best.2);
// SSD landscape around optimum
println!("\nSSD landscape (rows=dy, cols=dx):");
for dy in (-3isize..=3).rev() {
    let mut row = String::new();
    for dx in -3isize..=3 {
        row.push_str(&format!("{:6.0}", ssd(&ref_img,&mov_img,best.0+dx,best.1+dy)));
    }
    println!("{}", row);
}
```

```text
true shift: moving image shifted by (+3,-2) in source coords
recovered shift: dx=3, dy=-2 (SSD 20.9)

SSD landscape (rows=dy, cols=dx):
   461   390   341   326   346   383   444
   395   311   244   221   243   297   369
   354   257   164   125   161   238   325
   339   233   122    21   120   214   310
   365   264   166   124   169   246   337
   403   316   242   219   246   305   378
   439   365   312   293   310   352   418
```

## SSD is naive but illustrative

Sum-of-squared-differences assumes same contrast and no outliers — real
registration uses normalized cross-correlation, mutual information (for
different modalities), or normalized gradient fields. But SSD on same-modality,
same-subject images works fine.

Our search is exhaustive over ±6 px — real registration uses multi-resolution
pyramids (coarse-to-fine) and gradient descent for speed. The recovered shift
should be ~(−3,+2) (inverse of the applied +3,−2), modulo the 5% scale we
ignored.

Rigid registration assumes only translation+rotation — no scaling, shearing, or
deformation. For same-subject, same-session scans that's usually fine. Across
sessions or populations you need affine (12-parameter) or nonlinear (deformable)
registration.
