# Event Discovery – Member 3 (M3) (`feature/m3-attendee`)
Read-only backend module that lets attendees browse, filter and view published events together with their ticket types.

## 1. Scope & Ownership Boundaries
**Owns**
- `GET /api/events` (list + search/category/date filters)
- `GET /api/events/:eventId` (event details)
- Input validation for these two endpoints
- Mapping `Event` and `TicketType` documents to response DTOs

**Does NOT touch**
- Booking, inventory deduction (`soldCount` is only read, never written), cancellation logic
- Auth, QR codes, ratings/flags
- Event and ticket-type creation or editing (organizer module)
- Mongoose models (`server/src/models/`) and shared error helpers (`server/src/shared/errors.js`), which are only imported

## 2. Directory & File Structure
```text
server/
├── src/modules/discovery/
│   ├── index.js        # Re-exports discoveryRouter for app.js
│   ├── router.js       # Defines the two GET routes
│   ├── controller.js   # Express handlers: validate input, call service, send JSON or 404
│   ├── service.js      # MongoDB queries + Event/TicketType -> DTO mapping
│   ├── validation.js   # Parses/validates eventId and list query params
│   └── README.md       # This file
└── test/
    └── discovery.test.js  # Integration tests for both endpoints (node:test + real MongoDB)
```

## 3. API Endpoints / Component Props Contract
Mounted by `app.js` at `/api`. Both endpoints are **public** (no auth).

### `GET /api/events`
Lists **published** events, sorted by `startsAt` ascending (then `_id`).

| Param | In | Type | Required | Rule |
|---|---|---|---|---|
| `search` | query | string | No | Trimmed, max 100 chars, case-insensitive match on `title` or `description` |
| `category` | query | string | No | Trimmed, max 100 chars, exact match |
| `date` | query | string `YYYY-MM-DD` | No | Must be a real calendar date; matches that UTC day |

Response `200`:
```json
{
  "items": [
    {
      "id": "68ae00000000000000000001",
      "organizerId": "68ae00000000000000000abc",
      "title": "Cairo Tech Meetup",
      "description": "Technology talks",
      "category": "Technology",
      "startsAt": "2027-02-01T18:00:00.000Z",
      "venue": "Cairo Hall",
      "imageUrl": "https://example.com/event.jpg",
      "status": "published",
      "cancelledAt": null,
      "ticketTypes": [
        {
          "id": "68ae00000000000000000101",
          "eventId": "68ae00000000000000000001",
          "name": "General",
          "pricePiasters": 25000,
          "capacity": 80,
          "soldCount": 2
        }
      ]
    }
  ]
}
```

### `GET /api/events/:eventId`
Returns one event (same event object as above, not wrapped in `items`). **Cancelled events are still returned** with `"status": "cancelled"` and an ISO `cancelledAt`.

| Param | In | Type | Required | Rule |
|---|---|---|---|---|
| `eventId` | path | string | Yes | 24-character hex ObjectId |

### Error status codes
Error bodies use `{ "error": { "code": "...", ... } }`; the full envelope is built by `AppError` in `shared/errors.js`.

| Status | `error.code` | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Malformed `eventId`, bad `date`, repeated or array/object query param, text over 100 chars |
| `404` | `NOT_FOUND` | No event with the given `eventId` ("Event not found") |
| `401` / `403` / `409` | – | Not used by this module |

## 4. Business Rules & Edge Cases
- **Visibility:** the list returns `status: "published"` only. The detail endpoint returns any existing event, including `cancelled`.
- **Search:** case-insensitive, matches `title` OR `description`. Regex special characters are escaped, so `(tech` is plain text and returns `200` with no results.
- **Category:** exact, case-sensitive match (`Tech` does not match `Technology`).
- **Date filter:** uses the **UTC** day, range `[00:00Z, next 00:00Z)`. `2027-02-02T00:30:00Z` belongs to `2027-02-02`.
- **Filter combination:** `search`, `category` and `date` combine with AND.
- **Blank values:** `?search=&category=%20&date=` are trimmed and ignored.
- **Rejected input (`400`):** `date=abc`, `date=2027-02-30`, `date=01-02-2027`, `search=a&search=b`, `category[x]=1`, any text over 100 characters, `eventId` not 24 hex characters.
- **Ordering:** events by `startsAt` asc, then `_id` asc. Ticket types by `pricePiasters` asc, then `name` asc (cheapest first).
- **Ticket types:** loaded with one query for all returned events. An event with none returns `"ticketTypes": []`.
- **Prices:** `pricePiasters` is an integer in piasters. `soldCount` and `capacity` are returned raw (no remaining/sold-out field is computed).
- **Read-only:** no writes to the database. Queries use `.lean()` and results are mapped to DTOs (ids as strings, dates as ISO strings).

## 5. Setup & Running Tests
**Environment variables** (copy placeholders from `.env.example`; never commit real values):

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Must be `test` or the suite refuses to run |
| `MONGODB_URI_TEST` | Test database URI (default `mongodb://127.0.0.1:27017/tickets_ok_test`) |

Needs a running MongoDB. `npm test` runs `node --test test/*.test.js`, so `test/discovery.test.js` is picked up automatically. Run from the `server/` folder:

```bash
# macOS / Linux / Git Bash
NODE_ENV=test MONGODB_URI_TEST=mongodb://127.0.0.1:27017/tickets_ok_test npm test
```
```powershell
# Windows PowerShell
$env:NODE_ENV="test"; $env:MONGODB_URI_TEST="mongodb://127.0.0.1:27017/tickets_ok_test"; npm test
```

**Safety guards in the test suite**
- Refuses to run unless `NODE_ENV=test`.
- Refuses to run unless the database name is `tickets_ok_test` or ends with `_test` / `-test`.
- Cleanup deletes only the events (and their ticket types) created by the suite's own `organizerId`.
