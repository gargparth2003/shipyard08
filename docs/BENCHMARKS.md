# Benchmarks

Run `npm run benchmark` to produce [engine.json](benchmarks/engine.json). The run uses Apple M4, macOS arm64, and Node.js 26.13.1. Each release runs in an independent session and uses immediate ticks. A warm-up run precedes measurement.

| Engine sample | Completed | Policy denials | Automatic rollbacks | Lifecycle p95 |
| --- | ---: | ---: | ---: | ---: |
| 10 | 8 | 1 | 1 | 0.1814 ms |
| 100 | 80 | 10 | 10 | 0.1332 ms |
| 500 | 400 | 50 | 50 | 0.0729 ms |

At 500 runs, the batch took 34.6678 ms and peak observed JS heap usage was about 19.2 MB. The recorded p95 was 0.0058 ms per pipeline tick, 0.0018 ms for health evaluation, 0.0048 ms for reconciliation, and 0.0040 ms for the rollback tick. The outcome ratios follow the selected deterministic fixtures. Heap sampling and sub-millisecond timings vary with garbage collection, warm-up, and system activity.

Browser scenarios use a 150 ms scheduler. Their wall durations and the independent Docker and Kubernetes timings are described in the corresponding evidence. Neither the local engine timings nor the k3d results establish cloud deployment throughput.
