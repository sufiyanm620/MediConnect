# MediConnect

MediConnect is a Next.js appointment platform with patient, doctor, and admin
workspaces. It uses React, MongoDB, Mongoose, Tailwind CSS, and role-based JWT
sessions.

## Local setup

Use the Node.js version in `.nvmrc` and its bundled npm. With nvm installed:

```sh
nvm install
nvm use
npm ci
```

Configure local development using the variable names in `.env.example` and keep
local values in the ignored `.env.local`. Use a development-only MongoDB database
and local-only authentication credentials. The build requires a MongoDB URI at
configuration time, even when it does not open a database connection.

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
npm test
npm run build
```

`npm ci` installs the exact versions in `package-lock.json`. The type check
generates Next.js route types before running TypeScript. The unit tests cover
appointment slot formatting and the installed Sharp image processor.

After building, run the HTTP smoke test with a local MongoDB 8.x `mongod`
executable on your PATH (verified with 8.2.4):

```sh
npm run test:smoke
```

The smoke test starts its own loopback MongoDB and production-mode Next.js
processes on temporary ports. It uses synthetic accounts and only removes the
temporary database directory it created. It checks public discovery, protected
pages, login for each role, and appointment booking, approval, completion,
review, and admin statistics.

The legacy `migrate:booking-slots` command applies database writes. It is separate
from installation, builds, and tests.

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
- Role-specific logout expires that cookie and clears legacy authentication
  storage. JWTs remain stateless. A separately retained token expires on its
  original schedule.
- Sign-in and signup limit attempts per normalized email and per role in fixed
  windows that expire automatically. The limits are shared by route aliases
  within a Node process. Horizontally scaled deployments need shared counters.

## Legacy appointment ownership

Booking uses the clinic's wall-clock date and half-hour schedule. Set
`CLINIC_TIMEZONE` to an IANA timezone to override `Asia/Kolkata`. An unconfigured
schedule uses 09:00–17:00, while a malformed schedule blocks new bookings.
Fees are copied from the doctor's record at booking time. The dashboard counts
completed fees as billed, and only completed visits marked paid as collected.

Status changes include the status last displayed by the caller. MongoDB checks
that status in the same write that changes the status and slot key. Older
clients can omit the field and use the server's initial snapshot. Admin
appointment removal archives the record. An active archived visit is cancelled
and remains in patient history.

Patient access requires the matching immutable `patientId` or an unambiguous
legacy `userId`. Doctor access requires the matching `doctorId`. Email matches
and conflicting patient IDs do not grant access. Admin list access is retained.

To inspect an isolated snapshot, point `OWNERSHIP_AUDIT_URI` at an explicit port on
127.0.0.1 and a database named `mediconnect_audit` (optionally with a lowercase
suffix). Run `node scripts/report-appointment-ownership.mjs` for counts. Add
`--include-ids` only when appointment IDs are needed for follow-up. The script
reads IDs and reports missing, invalid, or conflicting references. It performs
no writes and never loads the application's database configuration.
