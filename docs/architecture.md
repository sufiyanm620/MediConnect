# MediConnect architecture and API

MediConnect is an appointment-booking project with patient, doctor, and admin
workspaces. It demonstrates full-stack authorization and data integrity using
Next.js App Router, React, Node.js, MongoDB, Mongoose, and Sharp. Cloudinary is an
optional provider for profile photos. Admin approval is not independent medical
licence verification. There is no AI assistant, payment processing, or video
consultation workflow.

```mermaid
flowchart LR
    Guests["Guests"] --> UI["Next.js and React pages"]
    Users["Patients, doctors, admins"] --> UI
    UI --> MW["Route middleware: roles and origin"]
    MW --> API["Next.js API route handlers"]
    API --> SVC["Validation, auth, booking and read services"]
    SVC --> DB["Mongoose and MongoDB replica set"]
    API --> Photo["Sharp image validation and re-encoding"]
    Photo --> Cloud["Signed Cloudinary upload"]
```

| Folder | Responsibility |
| --- | --- |
| `app/` | Public routes, role workspaces, shared UI, and Next.js route handlers |
| `lib/` | Session checks, validation, index checks, projections, MongoDB setup |
| `services/` | Patient auth, doctor directory and appointment reads, booking and photos |
| `models/` | Mongoose schemas for doctors, users, and appointments |
| `scripts/` | Read-only legacy reports and explicit, bounded disposable migration tooling |
| `test/` | Unit, production-mode HTTP, browser, and synthetic performance checks |

## Data model

```mermaid
erDiagram
    USER ||--o{ APPOINTMENT : owns
    DOCTOR ||--o{ APPOINTMENT : accepts
    DOCTOR ||--o{ DOCTOR_ACCOUNT_ACTION : audited
    USER {
      ObjectId _id PK
      string email UK
      string passwordHash
    }
    DOCTOR {
      ObjectId _id PK
      string slug UK
      string email UK
      string verificationStatus
      string accountStatus
      string availability
      number sessionVersion
    }
    APPOINTMENT {
      ObjectId _id PK
      string patientId FK
      string doctorId FK
      string bookingSlotKey UK
      string status
      string fees
    }
    DOCTOR_ACCOUNT_ACTION {
      ObjectId doctorId FK
      string administrator
      date timestamp
      string reason
    }
```

These are logical relationships, not database-enforced foreign keys. Account
password hashes are stored in excluded-by-default `password` fields.
Appointments store immutable account identifiers and snapshot fields for display.
The partial unique slot index covers records with `bookingSlotKey`; historical
terminal rows are not required to hold a key. Legacy `userId` is accepted only
when it does not conflict with a recorded patient ID. Ambiguous doctor snapshots
are marked separately for admins and do not grant doctor access. Auth throttles
and admin sessions use separate TTL collections; expiry also has to pass in code.

## User flows and concurrency

- Guests can discover public doctors, view profiles, and see anonymous reviews.
- Patients sign in to book available slots, see their appointment history, cancel
  active visits, and review completed ones.
- Doctors can edit their own profile. Eligible doctors see their appointments
  and change the status of visits they own.
- Admins manage accounts, view appointment and patient summaries, and take
  audited doctor lifecycle actions. Admins cannot see patients' medical
  histories through the list APIs.

```mermaid
stateDiagram-v2
    [*] --> Pending: Book and reserve slot
    Pending --> Approved: Doctor or admin approves
    Pending --> Rejected: Doctor or admin rejects
    Pending --> Cancelled
    Approved --> Completed
    Approved --> Cancelled
```

The API validates calendar date, clinic time, schedule, eligibility, and
server-owned fees. Booking and suspension write the same doctor record in
transactions. The database orders those competing writes. The partial unique
index prevents duplicate active appointments, and conditional updates compare
expected status when changing a row. Cancelled, rejected and completed rows
release their slot; archiving appointments retains their history.

Doctor verification, account suspension, and appointment availability are
independent. Legacy doctors stay unclassified and retain existing access.
Pending doctors can sign in to edit their profiles but cannot accept bookings.
Suspension blocks sign-in, invalidates prior JWT versions, and leaves existing
appointments unchanged. Reinstatement requires a new sign-in.

## Authentication, authorization, and privacy

The browser uses one HttpOnly cookie per role, Secure in production. JWTs are
verified for signature, algorithm, role, lifetime, and account identity.
Browser mutations require the trusted origin. An API client may send a bearer
JWT without role cookies; mixing the two transports is rejected. Protected API
routes check role and ownership independently of page middleware. Each patient
and doctor login creates a MongoDB record bound to a random session ID, role
and immutable account ID, with the same expiry as the signed token. MongoDB
does not store the JWT. Revoking the current session before clearing its cookie
invalidates that token on every instance without logging out other devices.
Cookie-free bearer requests use the same check and may revoke their own session
through the role-specific logout endpoint. Browser admin sessions retain their
existing separate revocation store. A TTL index reclaims expired account
sessions; authorization checks expiry even before MongoDB physically removes the
row. An unavailable account session store denies access, including on protected
pages. Earlier stateless patient and doctor tokens are rejected; sign in again.
Doctor suspension also checks the account state and increments its version, so
sessions from before suspension cannot regain access after reinstatement.
API responses use field allowlists and `private, no-store`.
Do not use demo environments for real patient records.

## API map

| Routes | Methods and access |
| --- | --- |
| `/api/users` | GET admin user list; POST public signup; PUT public login; DELETE patient logout |
| `/api/auth/signup`, `/api/auth/login` | POST patient registration and login aliases |
| `/api/auth/session` | GET verifies browser cookies, with optional `role`; explicitly scoped requests never borrow another role |
| `/api/profile` | GET/PATCH the signed-in patient's profile |
| `/api/profile/image?role=...` | POST raw JPEG, PNG or WebP for the expected patient or doctor session |
| `/api/doctors` | GET public directory; POST/PATCH admin creation and availability |
| `/api/doctors/[id]` | GET public by ID/slug, optionally `details=1`; PATCH admin profile/lifecycle; DELETE admin archive |
| `/api/doctors/signup`, `/api/doctors/login` | POST pending registration / doctor login; DELETE doctor logout on login route |
| `/api/doctors/me` | GET/PATCH expected doctor's own profile, including pending accounts |
| `/api/appointments` | GET scoped history, dashboard or availability; POST patient booking; PATCH role-scoped status/review; DELETE admin archival |
| `/api/appointments?reviewsDoctor=...` | GET bounded public anonymous reviews |
| `/api/admin/login`, `/api/admin/stats`, `/api/admin/doctors`, `/api/admin/seed` | Admin login/logout, protected stats/listing, and protected no-op seed status |
| `/api/health/live`, `/api/health/ready` | GET coarse liveness and database readiness with no account data |

History reads require `scope=patient|doctor|admin`. Cursor lists keep their array
shape and return `X-Next-Cursor`; reuse it as `after` with the same filters.
Dashboard totals are not computed from the current page. Errors use
`{ "error": "..." }`; common status codes are 400 for validation, 401 for missing
or invalid sessions, 403 for prohibited access, 409 for conflicts, 429 for
throttling, and 503 for unavailable prerequisites.

## Maintenance and known limitations

Dashboard queries can still scan matching history; substring and computed-rank
search are not the same as indexed prefix lookup. Cursor paging is not a
point-in-time snapshot. Configured third-party photo URLs may disclose the
browser's IP to the image host; unrecognized historical images are not proxied
by the server. The app has one configured admin identity. No regulatory
compliance, retention program, or clinical suitability has been verified.

Existing homepage numbers (including appointment, satisfaction, and clinic
counts), the AI-oriented hero/care claims, testimonials, and similar copy are
demo content, not measured service metrics or verified endorsements. Review
them separately before representing the application publicly. This phase does
not change branding or visual copy.
