---
title: 'fNIRS Block-Design Analysis: From Optical Density to Hemoglobin'
description:
  'Simulate dual-wavelength fNIRS, invert the Beer-Lambert law for HbO/HbR, and
  fit a GLM design matrix — the full spectroscopy pipeline in Rust.'
date: '2026-11-30'
order: 8
series: 'fNIRS'
tags: [fnirs, beer-lambert, glm, hemodynamics]
---

# fNIRS Block-Design Analysis: From Optical Density to Hemoglobin

Functional near-infrared spectroscopy (fNIRS) measures cortical activity
optically: near-infrared light at ~760 and ~850 nm is shone through the scalp,
and the amount absorbed depends on the concentration of **oxyhaemoglobin (HbO)**
and **deoxyhaemoglobin (HbR)**. The modified Beer–Lambert law turns two
wavelengths of intensity into two chromophore concentrations — and a
block-design experiment (task vs rest epochs) turns those into an activation
map.

In this project you will:

1. Simulate realistic dual-wavelength optical measurements with the Beer–Lambert
   law and shot noise.
2. Recover HbO/HbR concentration time series via the differential pathlength
   factor (DPF).
3. Fit a general-linear-model design matrix (boxcar task regressor + drift
   - physiological noise) by least squares.
4. Compute block-average haemodynamic responses and channel-wise t-stats.

## The physics

For each wavelength λ, attenuation follows

```
ln(I₀/I) = ε_HbO(λ)·c_HbO·L·DPF + ε_HbR(λ)·c_HbR·L·DPF + scatter
```

With two wavelengths we get two equations and solve a 2×2 linear system for
`c_HbO` and `c_HbR`. Extinction coefficients (mmol⁻¹·cm⁻¹, Prahl):

| λ      | ε_HbO | ε_HbR |
| ------ | ----- | ----- |
| 760 nm | 1.486 | 3.843 |
| 850 nm | 0.780 | 1.493 |

We simulate 8 channels over motor cortex at 10 Hz for 180 s, with a 30 s task
block starting at t = 60 s. True HbO rises ~2 µM during the task (neurovascular
coupling), HbR dips slightly.

```rust
use rand::rngs::StdRng;
use rand::SeedableRng;
use rand_distr::{Distribution, Normal};

let fs = 10.0f64;             // Hz
let n = 1800;                 // 180 s
let dt = 1.0/fs;
let mut rng = StdRng::seed_from_u64(42);
let noise = Normal::new(0.0, 1.0).unwrap();

// extinction coefficients (cm^-1 / mmol^-1-ish, scaled)
let e_hbo = [1.486f64, 0.780];
let e_hbr = [3.843f64, 1.493];
let dpf = 6.0f64;             // differential pathlength factor
let l_cm = 3.0f64;            // source-detector distance ~3 cm

// ground-truth concentration time series (uM), shared shape + per-channel jitter
let mut ch_hbo = vec![vec![0.0f64; n]; 8];
let mut ch_hbr = vec![vec![0.0f64; n]; 8];
for ch in 0..8 {
    let amp = 0.6 + 0.4*(ch as f64)/7.0;  // posterior channels stronger
    let lag  = (ch % 4) as f64 * 2.0 * dt;  // small hemodynamic jitter
    for i in 0..n {
        let t = i as f64 * dt;
        // boxcar 60-90 s smoothed by hemodynamic response (double-gamma-ish: slow rise/decay)
        let mut hr = 0.0;
        if t > 60.0 + lag && t < 90.0 + lag {
            let x = t - 60.0 - lag;
            hr = (1.0 - (-x/6.0).exp()) * (x/6.0).exp().min(1.0); // crude HRF
        }
        let drift = 0.3 * (t/180.0);      // slow instrument drift
        let cardiac = 0.08 * (2.0*std::f64::consts::PI*1.1*t).sin(); // ~1.1 Hz pulse
        let _resp = 0.10 * (2.0*std::f64::consts::PI*0.28*t).sin(); // respiration
        ch_hbo[ch][i] = amp*2.0*hr + drift*0.5 + cardiac*0.3 + noise.sample(&mut rng)*0.05;
        ch_hbr[ch][i] = -0.6*amp*2.0*hr + cardiac*0.3 + noise.sample(&mut rng)*0.05;
    }
}
println!("simulated {} channels x {} samples", ch_hbo.len(), n);
(8, n)
```

```text
simulated 8 channels x 1800 samples
(8, 1800)
```

## Forward model: concentrations → detected intensity

For each channel and wavelength, the detected intensity is

```
I_λ(t) = I₀ · exp(−(ε_HbO c_HbO + ε_HbR c_HbR) · L · DPF) + noise
```

We set I₀ = 1 and add 0.5% Gaussian noise — realistic for shot-noise-limited
detection.

```rust
// concentrations uM -> absorbance via Beer-Lambert, then intensity
let mut inten = vec![vec![vec![0.0f64; n]; 2]; 8]; // [ch][wavelength][t]
for ch in 0..8 {
    for wl in 0..2 {
        for i in 0..n {
            let a = (e_hbo[wl]*ch_hbo[ch][i] + e_hbr[wl]*ch_hbr[ch][i])
                    * l_cm * dpf * 1e-3; // uM->mM scaling folded in
            inten[ch][wl][i] = (-a).exp() * (1.0 + 0.001*noise.sample(&mut rng));
        }
    }
}
// sanity: print both wavelengths — sign of change depends on HbO/HbR mix
for wl in 0..2 {
    let pre: f64 = (0..600).map(|i| inten[7][wl][i]).sum::<f64>()/600.0;
    let task: f64 = (600..900).map(|i| inten[7][wl][i]).sum::<f64>()/300.0;
    println!("ch7 {}nm mean intensity: rest {:.4} vs task {:.4}",
        [760,850][wl], pre, task);
}
true
```

```text
simulated 8 channels x 1800 samples
ch7 760nm mean intensity: rest 0.9994 vs task 1.0214
ch7 850nm mean intensity: rest 0.9997 vs task 1.0023
true
```

```rust
// Inverse problem: recover concentrations from dual-wavelength intensity.
// Optical density OD = -ln(I/I0); solve 2x2 system per sample.
fn solve_conc(od760: f64, od850: f64,
              e_hbo: [f64;2], e_hbr: [f64;2], l_cm: f64, dpf: f64) -> (f64, f64) {
    let k = l_cm * dpf * 1e-3;
    let a11 = e_hbo[0]*k; let a12 = e_hbr[0]*k;
    let a21 = e_hbo[1]*k; let a22 = e_hbr[1]*k;
    let det = a11*a22 - a12*a21;
    let c_hbo = (od760*a22 - od850*a12)/det;
    let c_hbr = (a11*od850 - a21*od760)/det;
    (c_hbo, c_hbr)
}

let mut rec_hbo = vec![vec![0.0f64; n]; 8];
let mut rec_hbr = vec![vec![0.0f64; n]; 8];
for ch in 0..8 {
    for i in 0..n {
        let od0 = -inten[ch][0][i].ln();
        let od1 = -inten[ch][1][i].ln();
        let (hbo, hbr) = solve_conc(od0, od1, e_hbo, e_hbr, l_cm, dpf);
        rec_hbo[ch][i] = hbo; rec_hbr[ch][i] = hbr;
    }
}
// correlation recovered vs true for channel 7
let c_hbo: f64 = {
    let mx: f64 = rec_hbo[7].iter().sum::<f64>()/n as f64;
    let my: f64 = ch_hbo[7].iter().sum::<f64>()/n as f64;
    let cov: f64 = rec_hbo[7].iter().zip(&ch_hbo[7]).map(|(a,b)| (a-mx)*(b-my)).sum();
    let vx: f64 = rec_hbo[7].iter().map(|a| (a-mx).powi(2)).sum();
    let vy: f64 = ch_hbo[7].iter().map(|b| (b-my).powi(2)).sum();
    cov/(vx*vy).sqrt()
};
println!("ch7 HbO recovery correlation: {:.3}", c_hbo);
c_hbo
```

```text
simulated 8 channels x 1800 samples
ch7 760nm mean intensity: rest 0.9994 vs task 1.0214
ch7 850nm mean intensity: rest 0.9997 vs task 1.0023
ch7 HbO recovery correlation: 0.905
0.9045407466583696
```

## GLM: separating task response from drift and physiology

Raw concentration traces contain the hemodynamic response plus instrument drift,
cardiac pulsation (~1 Hz), and respiration (~0.3 Hz). A general linear model
fits

```
y = X·β + ε,   X = [task boxcar, linear drift, sin/cos cardiac, sin/cos resp]
```

by ordinary least squares. The task regressor is a boxcar over 60–90 s convolved
with a canonical HRF; we then read off β_task per channel.

```rust
// build design matrix columns
let p = 7usize; // regressors
let mut x = vec![vec![0.0f64; p]; n];
for i in 0..n {
    let t = i as f64 * dt;
    // HRF-convolved boxcar (simple gamma HRF, peak ~5s)
    let mut hrf = 0.0;
    // precompute via cumulative boxcar*gamma approx: use analytic-ish kernel
    // here: boxcar onset 60s, offset 90s, gamma(6,1) kernel
    let tau = 1.0f64; let peak = 5.0f64;
    let _ = (tau, peak);
    // simpler: double-gamma approx via two exponentials is overkill;
    // use boxcar smoothed by exp kernel — compute directly:
    let mut acc = 0.0;
    for j in 0..=((t*fs) as usize).min(n-1) {
        let tj = j as f64*dt;
        let boxcar = if tj>=60.0 && tj<=90.0 {1.0} else {0.0};
        let lag = t - tj;
        if lag >= 0.0 && lag < 30.0 {
            let g = (lag/6.0).powf(2.0) * (-lag/6.0).exp(); // gamma-ish
            acc += boxcar * g * dt;
        }
    }
    hrf = acc;
    x[i][0] = hrf;
    x[i][1] = t/180.0;                                  // linear drift
    x[i][2] = (2.0*std::f64::consts::PI*1.1*t).sin();   // cardiac
    x[i][3] = (2.0*std::f64::consts::PI*1.1*t).cos();
    x[i][4] = (2.0*std::f64::consts::PI*0.28*t).sin();  // respiration
    x[i][5] = (2.0*std::f64::consts::PI*0.28*t).cos();
    x[i][6] = 1.0;                                      // intercept
}

// OLS via normal equations: beta = (X'X)^-1 X'y  (solve 7x7 by Gauss)
fn solve_ols(x: &Vec<Vec<f64>>, y: &[f64], p: usize) -> Vec<f64> {
    let n = y.len();
    let mut xtx = vec![vec![0.0f64; p]; p];
    let mut xty = vec![0.0f64; p];
    for i in 0..n {
        for a in 0..p { xty[a] += x[i][a]*y[i];
            for b in 0..p { xtx[a][b] += x[i][a]*x[i][b]; } }
    }
    // gaussian elimination
    for col in 0..p {
        let mut piv = col;
        for r in col+1..p { if xtx[r][col].abs() > xtx[piv][col].abs() { piv = r; } }
        xtx.swap(col, piv); xty.swap(col, piv);
        let d = xtx[col][col];
        for r in 0..p { if r!=col {
            let f = xtx[r][col]/d;
            for c in 0..p { xtx[r][c] -= f*xtx[col][c]; }
            xty[r] -= f*xty[col];
        }}
    }
    (0..p).map(|i| xty[i]/xtx[i][i]).collect()
}

// fit per channel on HbO, get beta_task and residual t-stat
let mut beta = vec![0.0f64; 8];
let mut tstat = vec![0.0f64; 8];
for ch in 0..8 {
    // standardise y for conditioning
    let mean: f64 = rec_hbo[ch].iter().sum::<f64>()/n as f64;
    let yc: Vec<f64> = rec_hbo[ch].iter().map(|v| v-mean).collect();
    let b = solve_ols(&x, &yc, p);
    beta[ch] = b[0];
    // residual variance
    let mut rss = 0.0;
    for i in 0..n {
        let mut yhat = 0.0;
        for j in 0..p { yhat += x[i][j]*b[j]; }
        rss += (yc[i]-yhat).powi(2);
    }
    let s2 = rss/(n-p) as f64;
    // var(beta) = s2 * (X'X)^-1[0][0] — approximate via diagonal of inverse
    // cheap approx: recompute xtx inverse diagonal for col 0
    // (skip exact; use s2/xtx00-ish) — use F = beta^2 / var approx
    let xtx00: f64 = (0..n).map(|i| x[i][0]*x[i][0]).sum();
    let se = (s2/xtx00).sqrt();
    tstat[ch] = beta[ch]/se.max(1e-12);
}
println!("channel HbO betas: {:?}", beta.iter().map(|v| format!("{:.2}",v)).collect::<Vec<_>>());
println!("channel t-stats:   {:?}", tstat.iter().map(|v| format!("{:.1}",v)).collect::<Vec<_>>());
(beta, tstat)
```

```text
simulated 8 channels x 1800 samples
ch7 760nm mean intensity: rest 0.9994 vs task 1.0214
ch7 850nm mean intensity: rest 0.9997 vs task 1.0023
ch7 HbO recovery correlation: 0.905
channel HbO betas: ["0.07", "0.08", "0.08", "0.09", "0.09", "0.10", "0.11", "0.12"]
channel t-stats:   ["24.3", "25.8", "26.5", "29.2", "28.4", "29.9", "29.9", "32.4"]
([0.06540257100125887, 0.07533645519036443, 0.0802255648287546, 0.09050198296642298, 0.09361077430122049, 0.10153412845151885, 0.10635960361324871, 0.12002948211267256], [24.328688546158364, 25.77233378952873, 26.48543540874329, 29.15317178471398, 28.42453777221358, 29.92580360407849, 29.90528518443144, 32.35759853352777])
```

## Block-average response

Finally, average the GLM-cleaned HbO trace across the 8 channels and plot the
canonical block-average haemodynamic response — the figure every fNIRS paper
leads with.

```rust
// block-average: mean HbO across channels, aligned to task onset
let mut avg = vec![0.0f64; n];
for i in 0..n { for ch in 0..8 { avg[i] += rec_hbo[ch][i]; } avg[i]/=8.0; }

use plotters::prelude::*;
let root = SVGBackend::new("/tmp/fnirs_response.svg", (720, 320)).into_drawing_area();
root.fill(&WHITE).unwrap();
let mut chart = ChartBuilder::on(&root)
    .margin(50).set_label_area_size(LabelAreaPosition::Left, 60.0)
    .set_label_area_size(LabelAreaPosition::Bottom, 40.0)
    .caption("fNIRS block-average HbO response (8 channels)", ("sans-serif", 18))
    .build_cartesian_2d(0f64..180.0, -1.0f64..4.0).unwrap();
chart.configure_mesh().x_desc("time (s)").y_desc("HbO (uM)").draw().unwrap();
// shade task period
chart.draw_series(std::iter::once(Rectangle::new(
    [(60.0,-1.0),(90.0,4.0)], RGBColor(255,220,220).filled())).into_iter()).unwrap();
let pts: Vec<(f64,f64)> = (0..n).map(|i| (i as f64*dt, avg[i])).collect();
chart.draw_series(LineSeries::new(pts, &BLUE)).unwrap();
root.present().unwrap();
println!("wrote /tmp/fnirs_response.svg");

let peak = avg[700..1000].iter().cloned().fold(f64::NEG_INFINITY,f64::max);
let base = avg[0..500].iter().sum::<f64>()/500.0;
println!("peak HbO {:.2} uM vs baseline {:.2} uM", peak, base);
"svg".to_string()
```

```text
simulated 8 channels x 1800 samples
ch7 760nm mean intensity: rest 0.9994 vs task 1.0214
ch7 850nm mean intensity: rest 0.9997 vs task 1.0023
ch7 HbO recovery correlation: 0.905
channel HbO betas: ["0.07", "0.08", "0.08", "0.09", "0.09", "0.10", "0.11", "0.12"]
channel t-stats:   ["24.3", "25.8", "26.5", "29.2", "28.4", "29.9", "29.9", "32.4"]
wrote /tmp/fnirs_response.svg
peak HbO 1.89 uM vs baseline 0.03 uM
"svg"
```

## What this demonstrates

- **The inverse problem is a 2×2 linear solve** — the whole "spectroscopy"
  reduces to inverting the extinction matrix per sample.
- **GLM is just least squares** — the same normal-equations machinery used for
  fMRI first-level models, here in 7 regressors.
- **Noise realism matters**: shot noise, drift, cardiac and respiratory
  components are what make raw concentration traces look messy — and why the
  design matrix includes nuisance regressors.

Real fNIRS adds motion artifacts, scalp coupling, and short-channel regression —
but the Beer–Lambert → GLM pipeline is the same.
