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
