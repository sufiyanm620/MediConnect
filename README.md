# MediConnect

MediConnect is a Next.js appointment platform with patient, doctor, and admin
workspaces. It uses React, MongoDB, Mongoose, Tailwind CSS, and role-based JWT
sessions.

The project implements doctor discovery, patient appointments, doctor
workspaces, and admin operations. It does not implement an AI assistant,
independent licence verification, or payment processing.

- [Architecture, data, and endpoint guide](docs/architecture.md)
- [Testing, CI, and synthetic performance](docs/verification.md)
- [Deployment rehearsal and rollback](docs/deployment.md)
- [Security review notes and limitations](docs/security-review.md)

## Local setup

Use the Node.js version in `.nvmrc` and its bundled npm. With nvm installed:

```sh
nvm install
nvm use
npm ci
```

Open the MediConnect repository folder in VS Code. To use the installed
TypeScript compiler for editor diagnostics, run **TypeScript: Select TypeScript
Version** and choose **Use Workspace Version**. `npm run typecheck` generates
Next.js route types and checks the project without starting a server.

Configure local development using the variable names in `.env.example` and keep
local values in the ignored `.env.local`. Use a development-only MongoDB replica set
and local-only authentication credentials. Runtime data routes require a URI; a
production build and the liveness probe do not connect to MongoDB.

```sh
npm run dev
```

Open http://localhost:3000.

## Checks

```sh
npm audit
npm audit --omit=dev
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

`npm ci` installs the exact versions in `package-lock.json`. The type check
generates Next.js route types before running TypeScript. The unit tests cover
appointment slot formatting and the installed Sharp image processor.

After building in a checkout without runtime dotenv files, use a local MongoDB
8.x `mongod` executable on PATH for the disposable integration and browser
suites:

```sh
npm run test:smoke
npm run test:browser:install
npm run test:browser
```

The test runner starts its own single-member loopback replica set and production-mode
Next.js on temporary ports. It uses synthetic accounts and only removes the
temporary database directory it created. It checks public discovery, protected
pages, login for each role, and appointment booking, approval, completion,
review, and admin statistics. It also checks doctor lifecycle permissions and
uses a MongoDB change stream to confirm booking and suspension commit order.

The booking slot migration is dry-run by default. See the audit procedure below.

## Lists and dashboards

- `GET /api/doctors`, `/api/admin/doctors`, `/api/users`, and appointment history
  requests keep their array responses. They return up to 25 rows by default
  (`limit=1` through `limit=50`), with an `X-Next-Cursor` header when more rows
  exist. Pass that value as `after` with the same search, sort, filter, and
  role. Do not concatenate pages across different filters.
- The default list order is creation date and `_id`, newest first. `_id`
  breaks ties, including records without a creation timestamp. Pagination
  is not a point-in-time snapshot: changing a record's filters or sort keys
  between reads can move it. Stable rows are not skipped by a new insertion
  ahead of the current cursor.
- Doctor discovery supports `q`, `specialty`, and `sort` (`recommended`,
  `fees`, `experience`). Legacy fee strings are not rewritten. Text search
  and computed sorts are bounded in output but can still scan matching rows.
- Appointment dashboards use `view=dashboard` to return role-scoped totals
  and bounded recent lists. Paid and unpaid fee snapshots remain distinct.
  Public profiles use `details=1` for related doctors. No patient feedback
  text, author, individual rating, or review-derived aggregate is published.
- The MongoDB client is reused per warm application instance. The pool starts
  with zero idle connections and caps at 15 per server by default. Set
  `MONGODB_MAX_POOL_SIZE` between 1 and 100 only after sizing for the database
  connection limit and the number of concurrent app instances.

## Authentication

- Browser logins set an HttpOnly cookie for the chosen role. The session endpoint
  returns only the verified role. Public pages select admin, doctor, then patient
  when multiple sessions coexist. Protected pages only consider their own role.
- Protected pages redirect with a relative login URL, which preserves the
  browser's scheme, host, and port. The login page validates the return path
  against the signed-in role before navigating.
- Appointment list and update requests require one `scope` query parameter
  (`patient`, `doctor`, or `admin`). Booking and deletion are fixed to patient and
  admin, respectively. The public review request does not require a session.
- API clients that already have a JWT can send it as `Authorization: Bearer`
  without authentication cookies. Browser sign-in responses do not issue a token
  in JSON. The server rejects mixed authentication transports.
- Browser mutations must come from the same origin. For a reverse proxy that
  rewrites the application origin as seen by Next.js, set the server-only
  `AUTH_ALLOWED_ORIGIN` to the exact public origin (scheme, host, and port).
- Role-specific browser logout revokes the current MongoDB session, expires
  its cookie and clears legacy authentication storage. Patient and doctor
  logins each get a separate session; signing out does not affect another device
  or role. A copied token stops working as soon as logout succeeds. Patient
  and doctor sessions issued before this change require a fresh sign-in;
  no account or appointment data is migrated.
- Sign-in and signup limit attempts per normalized email and per role in fixed
  windows. MongoDB increments the counters atomically and shares them across
  route aliases and app instances. Old counters and account/admin sessions use TTL
  indexes. Authentication fails closed if the shared store is unavailable.
  Align instance clocks and provision the three auth TTL
  indexes before enabling traffic.

## Profile photos

Only doctors upload through `/api/profile/image` for their directory profiles.
The server verifies the expected session, caps input at 3 MiB, validates
JPEG/PNG/WebP bytes, strips image metadata, and signs the Cloudinary upload.
New patient uploads and image URL changes are disabled. The patient profile
preserves existing references; previously public URLs are not made private.
Configure the three server-only `CLOUDINARY_*` values in `.env.example` for an
existing Cloudinary account. Without them, uploads return a retryable error;
existing images and profile edits still work. Disable the old unsigned upload
preset separately once all clients are updated. No provider setting is changed
by the application.

Historical image references are not rewritten. Known, versioned Cloudinary
URLs use responsive delivery. Other existing remote images are loaded directly
by the browser, not fetched through an app-controlled image proxy. Allowed new
doctor image references must be local assets or HTTPS links to public-looking
hostnames.

## Operations and read-only preflight

- `/api/health/live` reports that Next.js can respond without using MongoDB.
  `/api/health/ready` returns `200` only when MongoDB responds, a read-only
  transaction works, the booking slot index matches, and all three auth TTL indexes
  are present. Otherwise it returns `503`. Both responses are non-cacheable;
  readiness coalesces probes and reuses results for at most one second per instance.
- Booking checks the slot index and transaction topology before each applicable
  write. It refuses to book when either prerequisite fails. Failed probes are not a
  reason to repair, drop, or recreate an index without separate approval.
- Operational warnings are JSON events. Use `event` to track booking conflict,
  index, auth throttling, transaction, and provider failures in existing log tools.
  Events do not include accounts, payloads, headers, database identifiers, or raw exceptions.

Before any production rollout, review the following without changing production data:

1. Confirm the Node.js runtime and pinned versions on the hosting platform, and
   confirm the database and function regions, network access, and socket budget.
   On Vercel use the Node.js runtime for the Mongoose and Sharp paths, not Edge.
2. Confirm a writable replica set, or a cluster with transaction support and
   unsharded app collections. In particular, the current global partial unique
   slot index must remain valid; sharding the appointments collection is out of scope.
3. Compare the existing booking index to `slotKeyIndex` and both `expiresAt`
   indexes to TTL `0`. Check the new list indexes against the deployed models.
   Where a separate DBA provisions indexes, set `MONGODB_AUTO_INDEX=false` to
   keep the app from creating collections or indexes during boot or auth.
4. With authorized read-only access, run the ownership and slot review on a
   sanitized disposable copy. Reconcile any ambiguity separately. Do not run
   a write-mode migration or create indexes as part of this checklist.
5. Verify live/readiness and the expected HTTPS origin in an isolated preview.
   Check a signed upload using approved non-production Cloudinary credentials
   before retiring the old unsigned preset. Leave existing references alone.

## Booking and appointments

Booking uses the clinic's wall-clock date and half-hour schedule. Set
`CLINIC_TIMEZONE` to an IANA timezone to override `Asia/Kolkata`. An unconfigured
schedule uses 09:00-17:00, while a malformed schedule blocks new bookings.
Fees are copied from the doctor's record at booking time. The dashboard counts
completed fees as billed, and only completed visits marked paid as collected.

Status changes include the status last displayed by the caller. MongoDB checks
that status in the same write that changes the status and slot key. Older
clients can omit the field and use the server's initial snapshot. Admin
appointment removal archives the record. An active archived visit is cancelled
and remains in patient history.

## Legacy appointment ownership

Patient access requires the matching immutable `patientId` or an unambiguous
legacy `userId`. Doctor access requires the matching `doctorId`. Email matches
and conflicting patient IDs do not grant access. Admin list access is retained.

To inspect an isolated snapshot, point `OWNERSHIP_AUDIT_URI` at an explicit port on
127.0.0.1 and a database named `mediconnect_audit` (optionally with a lowercase
suffix). Run `node scripts/report-appointment-ownership.mjs` for counts. Add
`--include-ids` only when appointment IDs are needed for follow-up. The script
reads IDs and reports missing, invalid, or conflicting references. It performs
no writes and never loads the application's database configuration.

## Slot index audit and rehearsal

Point `BOOKING_AUDIT_URI` at an isolated, credentials-free MongoDB instance on
127.0.0.1 with an explicit port and a database named `mediconnect_audit`
(an underscore suffix is allowed). The tool refuses non-loopback targets.

- `npm run migrate:booking-slots` reports duplicates, malformed records,
  ambiguous ownership, missing keys, and the index definition without writing.
- Add `-- --include-ids` only when record IDs are needed for reconciliation.
- On a disposable copy with booking writes stopped, `-- --apply --limit=100`
  adds at most 100 missing keys. The report blocks writes on conflicting active
  records or an incompatible index. It never deletes or reclassifies records.
- Repeat the dry run and verify the record counts and index after each batch.
  The current tool stops after 100,000 scanned records. Larger datasets need
  a separately reviewed rehearsal plan.

## Doctor account lifecycle

Professional verification, account access, and booking availability are
independent. Existing records need no migration or automatic classification.

| Account | Public directory and profile | Doctor sign-in | New bookings |
| --- | --- | --- | --- |
| Legacy, no verification record | Keep existing visibility and show “Verification not recorded” | Keep existing access | Keep existing availability rules |
| New, pending verification | Exclude from public discovery | Allow restricted access to the doctor’s own profile and status | Block |
| Approved and active | Show “Approved by clinic admin” where the profile is public | Allow | Allow when appointment availability has an open slot |
| Suspended or archived | Exclude from public discovery | Block sign-in and deny existing sessions on protected requests | Block |

Admin approval is a clinic workflow decision, not independent licence
verification. The admin-only directory (`/admin/doctor-list`) includes every
state. Verify, suspend, reinstate, and archive require a reason. MongoDB commits
each action and its audit entry together in `doctor_account_actions`. Audit
entries contain the administrator identity, timestamp, reason, and before/after
states. Do not enter patient information in action reasons.

Suspension and archival invalidate existing doctor JWTs by advancing a session
version, which is checked against the doctor record on protected requests.
Reinstatement requires a fresh sign-in. Existing appointments are not edited;
use **View appointments** on the doctor's admin card to review them. Matches
based only on old snapshots are labelled as possible legacy matches. An
administrator should confirm those separately before taking action.

Booking and lifecycle changes write the same doctor record inside transactions,
so a booking that commits first remains intact, and a booking that runs after
suspension is rejected. The appointment slot index still enforces uniqueness.
These writes require a transaction-capable MongoDB replica set or sharded
cluster and the app's normal collection read/write and creation permissions.
A standalone server is not supported for these writes; there is no unsafe
non-transactional fallback. Verify this prerequisite before any rollout.
