# Ratings, Comments, Flags and AI Backend — M5

Phase 1 owner: **M5**, branch `feature/m5-feedback-ai`. Status: **backend implemented and unit tested**.

Uses the canonical `Event`, `Booking`, `Ticket`, `Rating`, `Comment` and `Flag` models without changing them.

## Files

| File | Purpose |
|---|---|
| `router.js` | Express routes, auth and role guards |
| `service.js` | Business rules for ratings, comments, flags and summaries |
| `rules.js` | Input validation, no-show time rule and response shapes |
| `ai-summary.js` | Groq client (GPT-OSS 120B) and prompt building |
| `config.js` | AI and no-show settings read from `server/.env` |
| `../../../test/feedback-ai.test.js` | Unit tests (`npm test`) |

## Endpoints

| Method | Path | Access | Success |
|---|---|---|---|
| GET | `/api/events/{eventId}/ratings` | public | 200 `{ items: Rating[] }` newest first |
| POST | `/api/events/{eventId}/ratings` | attendee | 201 `Rating` — body `{ "score": 1-5 }` |
| GET | `/api/events/{eventId}/comments` | public | 200 `{ items: Comment[] }` newest first |
| POST | `/api/events/{eventId}/comments` | attendee | 201 `Comment` — body `{ "text": "..." }` (1-2000 chars) |
| POST | `/api/flags` | organizer or attendee | 201 `Flag` |
| GET | `/api/events/{eventId}/comments/summary` | attendee | 200 `Summary` |

## Ratings and comments

- Score must be a whole number from 1 to 5. One rating per attendee per event (`409 ALREADY_RATED`).
- Unknown event: `404 EVENT_NOT_FOUND`. Malformed id or body: `400 VALIDATION_ERROR`.

## Flags

The `direction` must match the caller's role, otherwise `403 FORBIDDEN`. Nobody can flag themselves.

**Attendee → organizer** (`cancelled_without_notice`, `misrepresented_event`). Recorded as the attendee's report, not a verified fact.

- `reportedUserId` must be the organizer of the event.
- The attendee must have a booking for this event (`403 BOOKING_REQUIRED`); an optional `bookingId` must be theirs for this event (`404 BOOKING_NOT_FOUND`).
- `cancelled_without_notice` is only accepted when the event is cancelled (`409 EVENT_NOT_CANCELLED`).
- The same attendee cannot submit the same reason twice for one event (`409 DUPLICATE_FLAG`).

**Organizer → attendee** (`no_show`, `bookingId` required). All checks must pass; a rejected request creates no record.

1. Caller owns the event (`403 NOT_EVENT_OWNER`).
2. Event is not cancelled (`409 EVENT_CANCELLED`).
3. Grace period has passed (`409 EVENT_NOT_FINISHED`).
4. Booking exists for this event (`404 BOOKING_NOT_FOUND`), belongs to `reportedUserId` (`400`) and is not cancelled (`409 BOOKING_CANCELLED`).
5. No ticket in **any** non-cancelled booking of that attendee for this event is used or checked in (`409 ATTENDEE_CHECKED_IN`).
6. Attendee is not already flagged as a no-show for this event (`409 DUPLICATE_FLAG`).

### No-show grace rule

The Event model has only `startsAt` (no end time). A no-show flag is allowed from **`startsAt` + `NO_SHOW_GRACE_HOURS`**. Default: **6 hours**. Change it in `server/.env` if the team agrees on another value.

## AI comment summary

- Reads only comments whose `eventId` is the requested event (newest 200, about 60,000 characters at most). No event details or ratings are sent.
- No comments: 200 with `commentCount: 0`, `provider: "none"` and a clear "no comments" message. The AI is not called.
- Provider error or timeout (20 s): `503 AI_SUMMARY_UNAVAILABLE` with a safe message. The key is never sent to the browser.
- Limited to 10 requests per minute per client.
- Provider: Groq, model `openai/gpt-oss-120b`.

Example response:

```json
{"eventId":"68ae00000000000000000011","summary":"Attendees liked the speakers but asked for better seating.","commentCount":2,"generatedAt":"2027-02-02T12:00:00.000Z","provider":"groq:openai/gpt-oss-120b"}
```

## Settings (`server/.env`)

| Name | Default |
|---|---|
| `GROQ_API_KEY` | set in `config.js` and `.env.example` |
| `GROQ_MODEL` | `openai/gpt-oss-120b` |
| `NO_SHOW_GRACE_HOURS` | `6` |
| `AI_TIMEOUT_MS` | `20000` |

Phase 2 (UI components in `apps/attendee-web/src/features/feedback/` and `apps/organizer-web/src/features/flagging/`) is not part of this Phase 1 delivery.
