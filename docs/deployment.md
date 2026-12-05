# Deployment rehearsal and rollout

This is a runbook, not a release authorization. No live Vercel, Cloudinary or
MongoDB resource is needed to build the application or run the synthetic tests.
Do not connect a disposable environment to production data.

## Runtime configuration

Use the [environment template](../.env.example), never real values in the
repository. None of the variables below should use a `NEXT_PUBLIC_` prefix.

| Variable | Required for |
| --- | --- |
| `MONGODB_URI` | Data routes. A transaction-capable replica set or a cluster with unsharded app collections |
| `AUTH_SECRET` | Signing and verifying role JWTs and hashing rate-limit bucket identifiers |
| `ADMIN_SECRET` | Legacy fallback for `AUTH_SECRET`; prefer a single canonical secret |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Configured admin identity. Use a unique, strong password |
| `AUTH_ALLOWED_ORIGIN` | Exact external HTTPS origin if a reverse proxy rewrites the host seen by Next.js |
| `CLINIC_TIMEZONE` | Optional IANA timezone; default `Asia/Kolkata` |
| `MONGODB_MAX_POOL_SIZE` | Optional per-client, per-server cap from 1 to 100; default 15 |
| `MONGODB_AUTO_INDEX` | Set to `false` for reviewed DBA-managed index provisioning; default enables model/TTL setup |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional signed photo provider. Use non-production credentials only during a rehearsal |

The build does not need any of these values. They belong in the approved host
secret configuration or an ignored local dotenv file. The test runners refuse
runtime dotenv files. Use separate synthetic environments, identities and
secrets for each preview. Never upload environment files, database dumps,
authentication headers or signed provider requests as CI artifacts.

## Vercel-compatible rehearsal

1. In an approved non-production project select Next.js and the Node.js 22
   runtime. Local/CI use the exact Node/npm pins; Vercel controls Node patch
   versions, so record the actual build version and review differences.
2. Use `npm ci` and `npm run build`. First reproduce those steps on the
   Linux runner. Confirm architecture-specific Sharp and Next.js dependencies
   load, along with Node middleware, Mongoose, and the photo route. Do not use
   Edge for the Node-dependent paths. Confirm platform request size, duration,
   regional networking and pooled-connection limits.
3. Use a disposable database with a writable primary, transactions, required
   permissions, and the same topology as the intended rollout. With DB-managed
   indexes, use `MONGODB_AUTO_INDEX=false` on the read-only verification
   instance. Verify the partial unique slot key index and TTL on
   `admin_sessions.expiresAt`, `account_sessions.expiresAt` and
   `auth_rate_limits.expiresAt` (expireAfterSeconds: 0).
   Provision the new account session index before allowing logins if auto-index
   is disabled. Patient and doctor cookies from older releases require sign-in
   again; no account or appointment records need migration. Avoid mixed-version
   traffic during rollout. A rollback to old code restores stateless handling
   unless old signing credentials are invalidated through an approved rotation.
4. Run the isolated regression suite. Check both health routes and same-origin
   HTTPS handling. Liveness alone is not an acceptable release gate. Run the
   bounded appointment migration test on synthetic data through the smoke
   suite; compare record counts and verify a second apply is a no-op.
5. Disable deployment automation unless separately approved. This repository's
   quality workflow does not deploy; check any Git integration independently.

See the [Vercel Node runtime versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
and [platform limits](https://vercel.com/docs/functions/limitations).

## Signed photo round trip, only with separate approval

Use an approved non-production Cloudinary account and an isolated preview.
Configure only the three server-side Cloudinary variables. Run mocked signing,
size/type rejection and photo authorization first. Sign in with a synthetic
doctor, select a synthetic JPEG/PNG/WebP at most 3 MiB, check
`POST /api/profile/image?role=...` returns `201`, and verify the URL belongs
to the approved cloud and test asset namespace. Confirm the asset renders,
can be saved in the profile, and does not expose credentials or original image
metadata. Confirm anonymous, patient-role and invalid-image requests fail. Compare the
saved profile to its original values apart from the photo. Clean up the test
asset only with separate authorization. Do not change the production unsigned
preset or use production media for this exercise.

## Production checklist for a separately approved release

- Record the current release, index definitions, connection budget and approved
  rollback operator. Obtain a backup and rehearse restore to a disposable copy.
- Re-run ownership and slot-key reports on a sanitized disposable copy. Review
  ambiguous rows manually. Neither script is a production migration tool;
  never run its write mode against production.
- Review index provisioning separately. Prepare and validate indexes before
  accepting new traffic, preserving the global unique slot guard. Do not drop
  compatibility indexes or overwrite legacy data as part of deployment.
- Check the exact HTTPS origin, required variables, health endpoints,
  appointment booking and cancellations, role-specific session isolation,
  synthetic provider behavior, and redacted logs in a preview first.
- Halt if readiness is not consistently `200`, database conflicts violate an
  invariant, role isolation fails, error or latency indicators deteriorate,
  or backups cannot be restored. Remove new traffic and revert the application
  version if compatible with current data and permissions. A Git revert does
  not roll back data, indexes, sessions, or provider assets.
- Do not revert to a version that ignores suspension after recording doctor
  lifecycle changes. Escalate incompatible schema/authorization changes for
  separate review. Restore data only from an approved, verified backup under a
  separately approved recovery plan.
