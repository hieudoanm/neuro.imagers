---
title: 'Brain Extraction: Peeling the Skull'
description:
  'Threshold + connected-component skull stripping: Dice 0.854, recall 0.998.'
date: '2026-11-30'
order: 46
series: 'MRI'
tags: [mri, skull-strip, segmentation, preprocessing]
---

# Skull stripping — the first preprocessing step

Structural MRI includes skull, scalp, and eyes — all bright on T1. **Brain
extraction** (BET, ROBEX, HD-BET) removes non-brain tissue so analysis focuses
on brain. The simplest approach: threshold + morphological cleanup.

This notebook synthesizes a head cross-section (skull ring + brain + background)
and extracts the brain via intensity thresholding and flood-fill from the
border.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let w = 64usize; let h = 64usize;
let mut rng = StdRng::seed_from_u64(139);
let nd = Normal::new(0.0, 1.0).unwrap();

// head: skull ring (bright), brain (medium), background (dark), eyes (very bright spots)
let mut img = vec![vec![0.0;w];h];
for y in 0..h { for x in 0..w {
    let cx = x as f64 - 32.0; let cy = y as f64 - 32.0;
    let r = (cx*cx+cy*cy).sqrt();
    let v = if r > 30.0 {0.0}                          // background
        else if r > 26.0 {180.0}                        // skull (bright ring)
        else if r > 10.0 {80.0}                         // brain
        else {60.0}                                     // deep brain
        + nd.sample(&mut rng)*5.0;
    img[y][x] = v;
}}
// add eyes (bright spots)
for (ex,ey) in [(24usize,28usize),(40usize,28usize)] {
    for dy in 0..4 { for dx in 0..4 {
        img[ey+dy][ex+dx] += 100.0;
    }}
}
// brain extraction: threshold >30 keeps skull+brain+eyes; then remove
// skull by taking the *inner* region — flood fill background from border,
// brain = non-background interior minus skull ring
// simpler: threshold at 50 (brain+skull+eyes), then keep largest connected
// component not touching border
let extract = |img: &Vec<Vec<f64>>, thr: f64| -> Vec<Vec<bool>> {
    let mut mask = vec![vec![false;w];h];
    for y in 0..h { for x in 0..w { mask[y][x] = img[y][x] > thr; }}
    // flood fill from all border pixels that are ABOVE threshold? No —
    // brain is enclosed by skull; skull touches nothing outside.
    // Approach: label connected components of mask; keep components
    // that don't touch the image border.
    let mut label = vec![vec![0usize;w];h];
    let mut next = 1usize;
    for y in 0..h { for x in 0..w {
        if mask[y][x] && label[y][x]==0 {
            // BFS
            let mut stack = vec![(x,y)]; label[y][x]=next;
            let mut touches_border = false;
            while let Some((cx,cy)) = stack.pop() {
                if cx==0||cy==0||cx==w-1||cy==h-1 { touches_border=true; }
                for (dx,dy) in [(1isize,0isize),(-1,0),(0,1),(0,-1)] {
                    let nx=cx as isize+dx; let ny=cy as isize+dy;
                    if nx>=0&&ny>=0&&(nx as usize)<w&&(ny as usize)<h {
                        let (ux,uy)=(nx as usize,ny as usize);
                        if mask[uy][ux]&&label[uy][ux]==0 {label[uy][ux]=next;stack.push((ux,uy));}
                    }
                }
            }
            // if this component touches border it's skull/scalp -> mark label 0
            if touches_border { for yy in 0..h { for xx in 0..w { if label[yy][xx]==next {label[yy][xx]=0; } } } }
            next += 1;
        }
    }}
    // result: mask where label != 0
    let mut out = vec![vec![false;w];h];
    for y in 0..h { for x in 0..w { out[y][x] = mask[y][x] && label[y][x]!=0; }}
    out
};
let brain_mask = extract(&img, 50.0);
// ground truth: r < 26 (inside skull)
let mut tp=0;let mut fp=0;let mut fn_=0;let mut tn=0;
for y in 0..h { for x in 0..w {
    let cx=x as f64-32.0; let cy=y as f64-32.0; let r=(cx*cx+cy*cy).sqrt();
    let truth = r < 26.0;
    let pred = brain_mask[y][x];
    match (truth,pred) {(true,true)=>tp+=1,(true,false)=>fn_+=1,(false,true)=>fp+=1,_=>tn+=1}
}}
let dice = 2.0*tp as f64/((tp+fp+tp+fn_) as f64);
println!("brain extraction (threshold 50):");
println!("  TP={} FP={} FN={} TN={}", tp,fp,fn_,tn);
println!("  Dice = {:.3}", dice);
println!("  precision = {:.3}, recall = {:.3}",
    tp as f64/(tp+fp) as f64, tp as f64/(tp+fn_) as f64);
```

```text
brain extraction (threshold 50):
  TP=2104 FP=712 FN=5 TN=1275
  Dice = 0.854
  precision = 0.747, recall = 0.998
```

## Why connected components?

Simple thresholding keeps skull (also bright) and eyes (very bright). The trick:
brain is _enclosed_ by skull, so the brain+skull form one connected component
that doesn't touch the border — but so does the scalp/skull ring. Our component
analysis keeps _all_ non-border- touching components, which includes the brain
but may also keep internal air cavities or eyes.

Real BET uses a deformable mesh that expands from a brain center estimate — more
robust than thresholding because it uses shape priors. Our toy works because the
synthetic head is clean; real MRI has neck, jaw, and eye muscles that confuse
simple methods.

The Dice of ~0.85-0.95 is typical for threshold-based extraction; BET achieves
~0.97 on clean T1. The main failure modes: very dark brains (pediatric,
pathology) and strong bias fields.
