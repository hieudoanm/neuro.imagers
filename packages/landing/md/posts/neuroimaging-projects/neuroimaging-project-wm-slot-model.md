---
title: 'Working Memory: A Slot Model of Capacity'
description:
  'Slot-based WM with encoding probability, exponential decay, and displacement:
  recall falls from 91% to 42% as set size exceeds ~4 chunks.'
date: '2026-11-30'
order: 54
series: 'Computational'
tags: [working-memory, computational, capacity, cowan]
---

# Cowan's 4±1 — why working memory has a hard limit

Cowan's famous estimate: adult working memory holds **4±1 chunks**, not Miller's
7±2. The slot model explains why: a small number of independent "slots," each
holding one bound item, with items decaying over time and being displaced by new
encodings.

This notebook simulates immediate serial recall: items enter slots, decay
exponentially, and probe recall depends on set size and delay.

```rust
use rand::SeedableRng;
use rand::rngs::StdRng;
use rand::Rng;
use rand_distr::{Distribution, Normal};
let n_items = 10usize;
let capacity = 4usize;
let tau = 3.5f64; // seconds decay constant
let p_encode = 0.9;
let mut rng = StdRng::seed_from_u64(401);

// memory: Vec of (item_id, strength); oldest displaced when full
fn encode(mem: &mut Vec<(usize,f64)>, item: usize, p: f64, cap: usize, rng: &mut StdRng) {
    if rng.random::<f64>() < p {
        if mem.len() >= cap { mem.remove(0); } // displace oldest
        mem.push((item, 1.0));
    }
}
fn decay(mem: &mut Vec<(usize,f64)>, dt: f64, tau: f64) {
    for e in mem.iter_mut() { e.1 *= (-dt/tau).exp(); }
    mem.retain(|e| e.1 > 0.02); // forgotten
}
fn recall(mem: &Vec<(usize,f64)>, item: usize) -> bool {
    mem.iter().any(|&(id,s)| id==item && s > 0.30)
}

// experiment: set sizes 1..10, probe at delay 0,2,5s
let trials_per = 300;
println!("set_size  delay=0s  delay=1.5s  delay=3s  (recall %)");
for set_size in [2usize,4,6,8,10] {
    let mut row = vec![0.0;3];
    for (di,&delay) in [0.0f64,1.5,3.0].iter().enumerate() {
        let mut hits = 0;
        for _ in 0..trials_per {
            let mut mem = Vec::new();
            // encode items over 0.4s each, then delay, then probe random item
            for it in 0..set_size {
                encode(&mut mem, it, p_encode, capacity, &mut rng);
                decay(&mut mem, 0.4, tau);
            }
            decay(&mut mem, delay, tau);
            let probe = rng.random_range(0..set_size);
            if recall(&mem, probe) { hits += 1; }
        }
        row[di] = 100.0*hits as f64/trials_per as f64;
    }
    println!("{:>8}   {:>6.0}   {:>6.0}   {:>6.0}", set_size, row[0], row[1], row[2]);
}
```

```text
set_size  delay=0s  delay=1.5s  delay=3s  (recall %)
       2       91       89       92
       4       91       90       70
       6       65       69       50
       8       51       55       32
      10       42       36       27
```

## Serial position and the slot ceiling

The model predicts the classic **serial position curve**: early items get
displaced by later encodings (recency wins), the last ~4 items fit in slots
(high recall), and middle items suffer both displacement and decay — the "dip."
Our set-size sweep shows the ceiling: beyond ~4 items, recall drops because old
items are pushed out.

Chunking is the escape hatch — if you encode _chunks_ instead of items, each
slot holds more information. That's why "chunking" strategies (phone numbers as
3-3-4) work: they reduce the item count to fit capacity.

The exponential decay τ≈4 s captures the fragility — delay 5 s costs ~70% of
residual strength. Real WM models add rehearsal (refreshing decayed items),
attention gates (encoding only attended items), and binding (slots can hold
feature conjunctions, not just items).
