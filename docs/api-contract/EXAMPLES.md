# API Request and Response Examples

These examples describe implemented backend requests and responses. IDs, tokens and ticket codes are illustrative.

## M1 — Registration and login

`POST /api/auth/register`

```json
{"fullName":"Sara Samir","email":"sara@example.test","password":"SafePass1234","role":"attendee"}
```

HTTP 201:

```json
{"user":{"id":"68ae00000000000000000002","fullName":"Sara Samir","email":"sara@example.test","role":"attendee"},"accessToken":"<signed-token>","tokenType":"Bearer"}
```

`POST /api/auth/login`:

```json
{"email":"sara@example.test","password":"SafePass1234"}
```

HTTP 200 returns the same auth-result shape. `GET /api/auth/me` requires `Authorization: Bearer <signed-token>` and returns `{"user":{...}}`.

## M2 — Organizer event and ticket type

`POST /api/events` with an Organizer token:

```json
{"title":"Cairo Tech Meetup","description":"Technology talks","category":"Technology","startsAt":"2027-02-01T18:00:00Z","venue":"Cairo Hall","imageUrl":"https://example.com/event.jpg"}
```

The server derives `organizerId` from authentication. The created Event status is `published`; only its organizer may later edit or cancel it.

`POST /api/events/68ae00000000000000000011/ticket-types`:

```json
{"name":"General","pricePiasters":25000,"capacity":80}
```

Price is stored as integer piasters. M2 must not decrease capacity below currently allocated tickets; M4 owns the concurrency-safe inventory changes.

## M3 — Event discovery

`GET /api/events?search=tech&category=Technology&date=2027-02-01`

Illustrative response:

```json
{"items":[{"id":"68ae00000000000000000011","organizerId":"68ae00000000000000000001","title":"Cairo Tech Meetup","description":"Technology talks","category":"Technology","startsAt":"2027-02-01T18:00:00Z","venue":"Cairo Hall","imageUrl":"https://example.com/event.jpg","status":"published","ticketTypes":[{"id":"68ae00000000000000000021","eventId":"68ae00000000000000000011","name":"General","pricePiasters":25000,"capacity":80,"soldCount":0,"available":80}]}]}
```

Date filtering uses the UTC calendar day, not the browser display timezone. Displayed availability is informational. M4 checks actual stock at checkout.

## M4 — Simulated booking

`POST /api/bookings` with an Attendee token:

```json
{"eventId":"68ae00000000000000000011","ticketTypeId":"68ae00000000000000000021","quantity":2,"simulatedCheckoutAccepted":true}
```

HTTP 201: example confirming **one Booking with two distinct Tickets**:

```json
{"id":"68ae00000000000000000031","attendeeId":"68ae00000000000000000002","eventId":"68ae00000000000000000011","ticketTypeId":"68ae00000000000000000021","quantity":2,"unitPricePiasters":25000,"totalPiasters":50000,"status":"confirmed","checkoutMethod":"simulated","tickets":[{"id":"68ae00000000000000000041","bookingId":"68ae00000000000000000031","ticketCode":"TK_sample_random_001","status":"issued","checkedInAt":null},{"id":"68ae00000000000000000042","bookingId":"68ae00000000000000000031","ticketCode":"TK_sample_random_002","status":"issued","checkedInAt":null}]}
```

The sample codes above are **not secure production ticket codes**. The backend generates high-entropy unique codes. Insufficient capacity returns HTTP 409 and `INSUFFICIENT_INVENTORY`; do not leave a partial booking, ticket or inventory update.

### Booking history and cancellation

- `GET /api/bookings/my` returns only the signed-in attendee's bookings and ticket details.
- `PATCH /api/bookings/{bookingId}/cancel` accepts only a confirmed booking owned by the attendee with no used tickets. Normally cancellation must occur before the event starts. For an organizer-cancelled event, explicit cancellation can be used for record cleanup.
- Successful cancellation marks the booking `cancelled`, makes its tickets unusable, and restores inventory **exactly once**. Repeated cancellation returns a controlled state conflict.

### Organizer booking / attendee list

`GET /api/organizer/events/68ae00000000000000000011/bookings` returns `{"items":[<OrganizerBooking>, ...]}`. Every Booking includes attendee information and individual Tickets including `ticketCode` and `status`. Only the organizer who owns that event can view this response.

### Mandatory manual check-in

`POST /api/tickets/check-in` with the event owner's Organizer token:

```json
{"ticketCode":"TK_sample_random_001"}
```

M2's Organizer UI obtains this `ticketCode` from the authorized event booking/attendee list and displays **Mark as Used**. M4 verifies the ticket and atomically updates its `status` from `issued` to `used` with `checkedInAt` set. Reuse, cancelled events, cancelled bookings and foreign organizers must be rejected.

### QR bonus — M2 display/scanner, M4 check-in

M4 creates unique ticket IDs and unpredictable `ticketCode` values. M2 encodes one ticket-specific verifiable reference in a QR representation and supplies a reusable display component. M3 hosts that component in the attendee's ticket view. M2's scanner decodes/verifies the QR reference and sends the resolved `ticketCode` to the **same** M4 check-in endpoint shown above. The scanner reports success only if M4 confirms the one-time check-in. QR handling does not create a second check-in API.

## M5 — Ratings, comments, flags and AI

`POST /api/events/{eventId}/ratings`:

```json
{"score":5}
```

`GET /api/events/{eventId}/ratings` returns `{"items":[<Rating>, ...]}`.

`POST /api/events/{eventId}/comments`:

```json
{"text":"Great speakers"}
```

`GET /api/events/{eventId}/comments` returns `{"items":[<Comment>, ...]}`.

Attendee report of an organizer:

```json
{"reportedUserId":"68ae00000000000000000001","eventId":"68ae00000000000000000011","direction":"attendee_to_organizer","reason":"misrepresented_event","details":"The listed venue did not match the event."}
```

An attendee may instead report `cancelled_without_notice` as an allegation; the backend does not require the event to be cancelled. The report records the attendee's allegation; it is not an automatically verified claim.

Organizer report of a no-show:

```json
{"reportedUserId":"68ae00000000000000000002","eventId":"68ae00000000000000000011","bookingId":"68ae00000000000000000031","direction":"organizer_to_attendee","reason":"no_show"}
```

M5 must verify ownership, a genuine non-cancelled booking, an uncancelled event, the event having started, and **no checked-in ticket in any uncancelled booking for this attendee at the same event**. Reports before `startsAt` return 409 with `NO_SHOW_NOT_ELIGIBLE`.

`GET /api/events/{eventId}/comments/summary` is available to attendees and may return:

```json
{"eventId":"68ae00000000000000000011","summary":"Visitors praised the talks and suggested clearer venue directions.","commentCount":2,"generatedAt":"2027-02-02T12:00:00Z","provider":"configured-model"}
```

Summarize **only comments for the requested event**. Handle no-comments and provider-failure cases without inventing feedback or exposing API keys.

## Common errors and boundaries

```json
{"error":{"code":"INSUFFICIENT_INVENTORY","message":"Not enough tickets available"}}
```

Authorization uses `Authorization: Bearer <token>`. Error payload shape, status values, exact path ownership and schema definitions are maintained in `openapi.yaml` and `ENDPOINT-OWNERS.md`.

An omitted flag `bookingId` is returned as `null`. Nonempty comment summaries require server-only provider configuration; empty comments return an empty summary and `provider: "none"`. Provider failures return 502 (`SUMMARY_PROVIDER_ERROR`), and missing configuration or oversized input returns 503 (`SUMMARY_UNAVAILABLE`).
