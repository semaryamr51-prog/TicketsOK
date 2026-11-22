# Tickets OK

Event ticketing platform with separate Organizer and Attendee web applications and a shared Express API backed by MongoDB.

## Technology

- React + Vite (two web applications)
- Node.js + Express (shared API)
- MongoDB + Mongoose (database and models)
- JWT authentication with role-based authorization
- OpenAPI 3.0 specification

## Project structure

```text
apps/
  organizer-web/            Organizer application
  attendee-web/             Attendee application
server/
  src/models/              Shared MongoDB models
  src/modules/auth/        Authentication and user roles
  src/modules/events/      Organizer event management (M2)
  src/modules/discovery/   Event discovery (M3)
  src/modules/booking/     Bookings, ticketing and check-in (M4)
  src/modules/feedback-ai/ Feedback and comment summarization (M5)
docs/
  api-contract/            OpenAPI contract, examples and ownership
  database-schema/        Database relationship diagram and rules
  TEAM_START.md            Member responsibilities and handoff
fixtures/                 Sample cross-module responses
```

## Current implementation

| Module | Status | Owner |
|---|---|---|
| Database models and schema | Defined | M1 |
| Authentication, role authorization | Implemented; integration test with MongoDB pending | M1 |
| Organizer and Attendee sign-in pages | Implemented | M1 |
| Organizer event management | Assigned; implementation pending | M2 |
| Event discovery, search and filters | Assigned; implementation pending | M3 |
| Booking, capacity control and QR check-in | Assigned; implementation pending | M4 |
| Ratings, comments, flags and comment summaries | Assigned; implementation pending | M5 |

The API specification describes the complete integration contract. Most business endpoints have not been implemented yet.

## Local development

Use **Node.js 22+** and a MongoDB Atlas deployment with transaction support. Follow [START_HERE.md](START_HERE.md) for complete setup instructions.

```powershell
npm install
Copy-Item server/.env.example server/.env
Copy-Item apps/organizer-web/.env.example apps/organizer-web/.env
Copy-Item apps/attendee-web/.env.example apps/attendee-web/.env
```

Configure `MONGODB_URI` and a strong random `JWT_SECRET` in `server/.env`. Never commit environment files or credentials.

```powershell
npm run seed -w server
npm run dev
```

- Organizer UI: http://localhost:5173
- Attendee UI: http://localhost:5174
- API health: http://localhost:4000/api/health

```powershell
npm test
npm run build
```

The seed script creates local test accounts (`organizer@example.test` and `attendee@example.test` with the password `DemoOnly123!`). Do not use these accounts or credentials in a public deployment.

## Team development

- [Existing GitHub repository setup](GITHUB_SETUP.md)
- [Team responsibilities](docs/TEAM_START.md)
- [Database design and rules](docs/database-schema/ERD.md)
- [API specification](docs/api-contract/openapi.yaml)
- [Endpoint ownership](docs/api-contract/ENDPOINT-OWNERS.md)
- [Example API requests and responses](docs/api-contract/EXAMPLES.md)

The existing five feature branches are reused; do not recreate or overwrite them. Open pull requests into `integration` and merge reviewed, tested changes to `main`.

## Scope

Checkout is simulated. No real payment integration is included. The event-specific comment summarization feature is assigned to M5. Unique-ticket QR check-in and deployment are the selected bonus features.
