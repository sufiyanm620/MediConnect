# Phase 5 local load results

## Method

Reproduce with `npm run build` and `npm run test:load` in a test checkout.
These readings are from an Apple Silicon macOS machine, Node 22.23.5, npm
10.9.9 and MongoDB 8.2.4. The timed run did not run the browser or smoke suites
concurrently. Each pool cap used a new loopback replica set, two Next.js
processes, and equivalent fixtures with 1,000 doctors and 6,000 appointments.
See the [workload definition](verification.md#synthetic-workload).

| Pool cap | Read concurrency | Requests/s | p50 ms | p95 ms | p99 ms | Observed Mongo connections | Unexpected errors |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 1 | 288.25 | 2.22 | 6.01 | 22.63 | 8 | 0/180 |
| 2 | 8 | 1,025.50 | 7.03 | 14.79 | 16.65 | 8 | 0/180 |
| 2 | 24 | 997.98 | 20.56 | 52.47 | 57.58 | 8 | 0/180 |
| 15 | 1 | 274.22 | 2.13 | 6.86 | 23.45 | 12 | 0/180 |
| 15 | 8 | 902.89 | 7.26 | 18.18 | 21.39 | 23 | 0/180 |
| 15 | 24 | 1,193.35 | 16.75 | 38.60 | 56.57 | 34 | 0/180 |

Each read batch included 30 expected authorization denials. The 24-way
same-slot race produced one 201 and 23 conflicts with each pool cap. The
persisted fee matched the doctor record. The 24 separate-slot writes all
succeeded; p95 was 28.29 ms (cap 2) and 21.26 ms (cap 15). Both instances shared
the login limit: 10 normal denials and two throttled responses per pool run.

An initial booking run produced one success, 11 expected conflicts, and 12
unexpected 503s. Sanitized logs traced the 503s to one app instance's model/index
startup state. After the fix, the live slot index still gates writes, and both
post-fix benchmark runs completed with zero unexpected responses.

The smaller pool used fewer connections. Its p95 rose and throughput flattened
from 8 to 24 active requests; the larger pool traded connection count for
better results in the most concurrent case in this run. A per-server connection
count includes both app processes, monitoring sockets and fixture clients.
These are short, local measurements and do not establish production capacity.
Longer staging soaks with database CPU, pool queue, and tail latency telemetry
remain a follow-up.
