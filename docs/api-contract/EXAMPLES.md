# Manual API examples — data shapes for team integration

**Only the M1 examples below are executable in the initial foundation.** Other examples show agreed future behavior when their owner implements the endpoint. All IDs and example tokens are illustrative.

## M1 — register (implemented)

Request: `POST /api/auth/register`
```json
{"fullName":"Sara Samir","email":"sara@example.test","password":"SafePass1234","role":"attendee"}
```

Successful response: HTTP 201
```json
{"user":{"id":"68ae00000000000000000002","fullName":"Sara Samir","email":"sara@example.test","role":"attendee"},"accessToken":"<signed-token>","tokenType":"Bearer"}
```

## M1 — login (implemented)

Request: `POST /api/auth/login`
```json
{"email":"sara@example.test","password":"SafePass1234"}
```

M1 GET `/api/auth/me` with `Authorization: Bearer <signed-token>` yields `{"user":{...}}`.

## M2 — create event (not implemented yet)

Request: `POST /api/events` with Organizer JWT:
```json
{"title":"Cairo Tech Meetup","description":"Technology talks","category":"Technology","startsAt":"2027-02-01T18:00:00Z","venue":"Cairo Hall","imageUrl":"https://example.com/event.jpg"}
```
Owner ID is derived from JWT, not provided by browser.

Request: `POST /api/events/68ae00000000000000000011/ticket-types`
```json
{"name":"General","pricePiasters":25000,"capacity":80}
```

## M3 — discovery filters (not implemented yet)

`GET /api/events?search=tech&category=Technology&date=2027-02-01` returns `{"items":[<Event>,...]}`. Event includes ticketTypes.

## M4 — simulated booking + check-in (not implemented yet)

Request: `POST /api/bookings` with attendee JWT:
```json
{"eventId":"68ae00000000000000000011","ticketTypeId":"68ae00000000000000000021","quantity":2,"simulatedCheckoutAccepted":true}
```
Response: HTTP 201 with Booking + Tickets. Stock availability enforced by backend transaction and conditional inventory update. Example failure: HTTP 409 `INSUFFICIENT_CAPACITY`.

Request: `POST /api/tickets/check-in` with organizer JWT:
```json
{"ticketCode":"TK_<opaque-random-code>"}
```
Possible failures: HTTP 409 `TICKET_ALREADY_USED`, HTTP 403 wrong event organizer.

## M5 — feedback, flags and AI (not implemented yet)

`POST /api/events/{eventId}/ratings` -> `{"score":5}`.
`POST /api/events/{eventId}/comments` -> `{"text":"Great speakers"}`.
`POST /api/flags` -> `{"reportedUserId":"<id>","eventId":"<id>","direction":"organizer_to_attendee","reason":"no_show","bookingId":"<id>"}`.
`GET /api/events/{eventId}/comments/summary` -> `{"eventId":"<id>","summary":"...","commentCount":2,"generatedAt":"...","provider":"..."}`.
