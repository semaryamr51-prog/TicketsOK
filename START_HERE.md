# Development setup

## Prerequisites

- Node.js 22 or newer and npm
- Git
- A MongoDB Atlas development database with an application user and access configured for your current network
- An editor such as VS Code

The database design is based on MongoDB collections and Mongoose schemas, not SQL tables.

## Install dependencies

Open the `tickets-ok` directory (the directory containing the root `package.json`) in a terminal.

```powershell
node --version
npm --version
npm install
```

If this is the first dependency installation, commit the resulting `package-lock.json` after verifying it contains no secrets. Team members should use the same lockfile.

## Set up local environment files

```powershell
Copy-Item server/.env.example server/.env
Copy-Item apps/organizer-web/.env.example apps/organizer-web/.env
Copy-Item apps/attendee-web/.env.example apps/attendee-web/.env
```

Edit `server/.env`:

- `MONGODB_URI`: your MongoDB Atlas connection string, including the database name
- `JWT_SECRET`: a private random secret with at least 32 characters
- `PORT`: defaults to `4000`
- `CORS_ORIGINS`: defaults to the two local Vite URLs

Generate a random secret locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep `.env` files and credentials off GitHub. Each developer should have their own environment file. Never add production credentials to example configuration.

## Start the development environment

After MongoDB connectivity is configured:

```powershell
npm run seed -w server
npm run dev
```

Open:

- `http://localhost:5173` — Organizer
- `http://localhost:5174` — Attendee
- `http://localhost:4000/api/health` — API health

Use the seeded accounts only for local development:

| Role | Email | Password |
|---|---|---|
| Organizer | `organizer@example.test` | `DemoOnly123!` |
| Attendee | `attendee@example.test` | `DemoOnly123!` |

Alternatively, register a new account from either application. Authentication requires a running API and a working MongoDB connection.

## Checks

```powershell
npm test
npm run build
```

These checks cover the current automated tests and web builds. They do not prove that Atlas connectivity, the complete booking lifecycle, or cross-module integration works. Test these separately after implementing the relevant modules.

## Next steps

1. Verify authentication against MongoDB.
2. Review `docs/database-schema/ERD.md` and `docs/api-contract/openapi.yaml` with the team.
3. Import the approved files into the existing repository using [GITHUB_SETUP.md](GITHUB_SETUP.md).
4. Start the member modules according to `docs/TEAM_START.md`.
