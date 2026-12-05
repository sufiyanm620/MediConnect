# Verification and local performance

Use a freshly cloned copy, the versions in `.nvmrc` and `package.json`, and
a MongoDB 8.x Community Server executable named `mongod` on PATH. The HTTP,
browser, and load harnesses launch their own loopback MongoDB replica set in a
temporary directory and start production-mode Next.js with synthetic credentials.
They do not read a database URL from your shell or connect to a deployed site.
Use a checkout without `.env.local` or other runtime dotenv files for tests.

```sh
nvm use
npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm audit --audit-level=low
npm audit --omit=dev --audit-level=low
npm run build
npm run test:smoke
npm run test:browser:install
npm run test:browser
```

On Ubuntu, install browser system packages with
`npm run test:browser:install -- --with-deps`. Locally you may instead set
`BROWSER_EXECUTABLE_PATH` to your installed Chromium/Chrome executable. Do not
pass a remote debugger or production application URL. Browser traffic is
restricted to its fixture origin. Node coverage reports the loaded source
libraries and the photo service; it is not end-to-end coverage of bundled
Next.js routes. Review missed branches as well as totals. Route handlers,
transaction error paths, and provider failures need runtime tests even when
their helper coverage is high.

The CI workflow runs for pull requests, pushes to `main`/improvement branches,
and manual runs. It uses an Ubuntu runner, checksum-pinned official actions,
`contents: read`, no persisted checkout credential, npm package-cache reuse
from the lockfile, and only synthetic report artifacts. MongoDB is installed
from the signed MongoDB 8.0 APT repository; each suite creates and tears down its
own replica set. No deploy job or production secret is configured. After an
approved first hosted run, require the **Build, test, and audit** check and an
independent review on `main`; disallow force-push and branch deletion. Consider
enabling secret scanning. Syntax checks are not a substitute for a hosted run.

## Synthetic workload

See [Phase 5 results](performance.md) for the local comparison and the
booking-race observation.

```sh
npm run test:load -- --plan
npm run test:load
```

The benchmark accepts no target URL. For each pool size (2 and 15 connections
per server per app process), it seeds an equivalent fresh database with 1,000
doctors and 6,000 completed appointments and starts two app processes. After a
warmup directory read, it runs 180 mixed reads per concurrency level (1, 8, 24)
covering directory, search, cursor pages, doctor and patient dashboards, and
expected denial of admin data. It then races 24 bookings for the same slot,
checks unrelated bookings in parallel, and checks cross-process rate limiting.
The benchmark fails if the database holds a duplicate or a browser-supplied
fee changes the price.

Results are JSON lines: statuses, unexpected error rate, wall-clock throughput,
and nearest-rank p50/p95/p99 response times (milliseconds including body reads).
Expected 401, 409 and 429 responses are counted, not treated as network errors.
Pool comparisons use MongoDB's observed server-wide current connection count
and connections opened since setup. Those include monitoring and fixture
connections and are not per-app internal queue metrics. Repeat runs on the
same machine under similar load; do not infer production concurrency from
one warm local run.

## Previously verified Phase 4 measurements

These measurements were taken with disposable databases in the previous phase.
They are not new Phase 5 load readings.

| Measurement | Before | After |
| --- | ---: | ---: |
| Uncompressed directory JSON for fixture | 72,353 bytes for all 299 rows | 4,132 bytes for 17 rows |
| Specialty directory documents examined | 4,000 | 26 |
| Patient history documents examined | 6,000 | 27 |
| One synthetic JPEG re-encoded and resized | 291,294 bytes | 2,770 bytes |

Do not use these results to claim a production capacity or a uniform image
compression ratio.
