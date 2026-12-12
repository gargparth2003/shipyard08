# Benchmarks

Run `npm run benchmark` to produce [engine.json](benchmarks/engine.json). The run uses Apple M4, macOS arm64, and Node.js 26.13.1. Each release runs in an independent session and uses immediate ticks. A warm-up run precedes measurement.

| Engine sample | Completed | Policy denials | Automatic rollbacks | Lifecycle p95 |
| --- | ---: | ---: | ---: | ---: |
| 10 | 8 | 1 | 1 | 0.1814 ms |
| 100 | 80 | 10 | 10 | 0.1332 ms |
| 500 | 400 | 50 | 50 | 0.0729 ms |

At 500 runs, the batch took 34.6678 ms and peak observed JS heap usage was about 19.2 MB. The recorded p95 was 0.0058 ms per pipeline tick, 0.0018 ms for health evaluation, 0.0048 ms for reconciliation, and 0.0040 ms for the rollback tick. The outcome ratios follow the selected deterministic fixtures. Heap sampling and sub-millisecond timings vary with garbage collection, warm-up, and system activity.

## Paced browser demonstration

Chromium recorded one execution per strategy on the live public deployment. The 150 ms scheduler and operator approval delay contribute to wall time. [Browser timings](benchmarks/browser.json)

| Demonstration | Outcome | Elapsed |
| --- | --- | ---: |
| Rolling | Completed | 3,563 ms |
| Canary | Rolled back | 2,362 ms |
| Blue-green | Completed | 3,103 ms |

## Local infrastructure

The final loopback-only k3d experiment measured 3,885 ms for the healthy v2 rollout and 302 ms for undo and recovery after the 503 readiness fixture. The sample API returned v2 and the Deployment reported two ready replicas. Engine benchmarks, paced browser runs, and this single-machine Kubernetes exercise measure distinct workloads. [Local lab](LOCAL_KUBERNETES_LAB.md)

## Browser performance

Lighthouse 13.8.0 measured 100 performance and 100 accessibility in an isolated mobile simulation on the local production preview. The recorded LCP was 753 ms, total blocking time was 87 ms, and cumulative layout shift was 0. The initial concurrent run scored 80 performance. These are point-in-time lab measurements. [Lighthouse result](evidence/lighthouse.json)
