# Frozen endpoint ownership — M1 baseline

| Owner | HTTP | API path | Role / access |
|---|---|---|---|
| M1 | POST | `/api/auth/register` | public; role in body |
| M1 | POST | `/api/auth/login` | public |
| M1 | GET | `/api/auth/me` | authenticated |
| M2 | POST | `/api/events` | owner organizer |
| M2 | PATCH | `/api/events/{eventId}` | organizer owning event |
| M2 | PATCH | `/api/events/{eventId}/cancel` | organizer owning event |
| M2 | POST | `/api/events/{eventId}/ticket-types` | organizer owning event |
| M2 | GET | `/api/organizer/events` | organizer; own events |
| M3 | GET | `/api/events` | public, published events; search/category/date |
| M3 | GET | `/api/events/{eventId}` | public |
| M4 | POST | `/api/bookings` | attendee; simulated checkout |
| M4 | GET | `/api/bookings/my` | attendee |
| M4 | PATCH | `/api/bookings/{bookingId}/cancel` | booking attendee |
| M4 | POST | `/api/tickets/check-in` | event owner organizer |
| M4 | GET | `/api/organizer/events/{eventId}/bookings` | owner organizer only |
| M5 | POST | `/api/events/{eventId}/ratings` | attendee |
| M5 | GET | `/api/events/{eventId}/ratings` | public |
| M5 | GET | `/api/events/{eventId}/comments` | public |
| M5 | POST | `/api/events/{eventId}/comments` | attendee |
| M5 | POST | `/api/flags` | organizer or attendee; direction-specific rules |
| M5 | GET | `/api/events/{eventId}/comments/summary` | attendee; summary of stored comments ONLY |

**All paths above are agreed project implementation proposals**, not prescribed by the lecturer. The exact requests, response structures and error codes are documented in `openapi.yaml`.

- Request/response ID fields are `id`, `eventId`, `ticketTypeId`, `bookingId` etc., all stringified MongoDB ObjectIds.
- Bearer token is sent as `Authorization: Bearer <token>`.
- Error response is `{"error":{"code":"...","message":"...","details":[]}}`.
- `401` missing/invalid token, `403` wrong role/ownership, `404` unknown resource, `409` inventory unavailable, duplicate, or invalid state, `400` invalid input.
- Never trust client-supplied organizerId, attendeeId or total price; derive identity from the token and price from current ticket-type data.
- Owner must update `openapi.yaml`, submit a change proposal and obtain M1 review before modifying any frozen public contract.
- Initial server only implements M1 auth endpoints; M2-M5 are intentional empty router slots until the owner builds them.
