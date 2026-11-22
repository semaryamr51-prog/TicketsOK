# Tickets OK — Canonical Database Schema (M1)

This diagram describes the existing Mongoose models in `server/src/models/`. The project uses **two web applications with one shared backend/database**. M1 maintains these canonical models; other members reuse them rather than creating duplicates.

```mermaid
erDiagram
    USER ||--o{ EVENT : organizes
    USER ||--o{ BOOKING : makes
    EVENT ||--o{ TICKET_TYPE : offers
    EVENT ||--o{ BOOKING : receives
    TICKET_TYPE ||--o{ BOOKING : selected_in
    BOOKING ||--o{ TICKET : issues
    EVENT ||--o{ RATING : rated_for
    USER ||--o{ RATING : submits
    EVENT ||--o{ COMMENT : discussed_in
    USER ||--o{ COMMENT : authors
    EVENT ||--o{ FLAG : involves
    USER ||--o{ FLAG : reports
    USER ||--o{ FLAG : is_reported
    BOOKING |o--o{ FLAG : evidence_for

    USER {
      ObjectId _id PK
      string fullName
      string email UK
      string passwordHash
      enum role "organizer|attendee"
    }
    EVENT {
      ObjectId _id PK
      ObjectId organizerId FK
      string title
      string description
      string category
      datetime startsAt
      string venue
      string imageUrl
      enum status "published|cancelled"
      datetime cancelledAt
    }
    TICKET_TYPE {
      ObjectId _id PK
      ObjectId eventId FK
      string name
      int pricePiasters
      int capacity
      int soldCount
    }
    BOOKING {
      ObjectId _id PK
      ObjectId attendeeId FK
      ObjectId eventId FK
      ObjectId ticketTypeId FK
      int quantity
      int unitPricePiasters
      int totalPiasters
      enum status "confirmed|cancelled"
      enum checkoutMethod "simulated"
      datetime cancelledAt
    }
    TICKET {
      ObjectId _id PK
      ObjectId bookingId FK
      ObjectId eventId FK
      ObjectId ticketTypeId FK
      string ticketCode UK
      enum status "issued|used|void"
      datetime checkedInAt
    }
    RATING {
      ObjectId _id PK
      ObjectId eventId FK
      ObjectId attendeeId FK
      int score
    }
    COMMENT {
      ObjectId _id PK
      ObjectId eventId FK
      ObjectId attendeeId FK
      string text
    }
    FLAG {
      ObjectId _id PK
      ObjectId reporterId FK
      ObjectId reportedUserId FK
      ObjectId eventId FK
      ObjectId bookingId FK
      enum direction "attendee_to_organizer|organizer_to_attendee"
      enum reason "cancelled_without_notice|misrepresented_event|no_show"
      string details
    }
```

All schemas use Mongoose timestamps. `Event.startsAt` is the currently modeled scheduling field; the schema has **no event end time**. Status strings above match the existing model code and should not be silently renamed to `active` or other values.

## Reference and uniqueness policy

- `User.email`, `Ticket.ticketCode`, `TicketType(eventId, name)` and `Rating(eventId, attendeeId)` are unique in the existing schemas.
- Cross-module references use MongoDB ObjectId fields. A Ticket also has a separate **opaque, unique** `ticketCode` that M4 issues; this reference can be used by M2's QR adapter and by M4's manual check-in endpoint.
- M2 creates events/ticket types and manages event cancellation; M4 owns Booking/Ticket records, `soldCount`, availability changes, cancellations and authoritative check-in.
- `pricePiasters`, `unitPricePiasters` and `totalPiasters` are integers. Ticket prices are taken from the database at checkout, not from client-supplied totals.
- A Booking selects one TicketType with a positive integer quantity (current Mongoose maximum: 20), and a successful Booking issues exactly that quantity of Ticket records.

## Booking and inventory invariants

- TicketType availability is `capacity - soldCount`; `soldCount` tracks confirmed, not-individually-cancelled allocations. It must remain between zero and capacity.
- M4 must atomically claim stock using a conditional inventory update and create the confirmed Booking and all Tickets as one transaction or equivalent safe all-or-nothing operation. Competing requests for final stock cannot both succeed.
- M2 may not reduce capacity below allocated tickets. Capacity edits must be protected against simultaneous M4 bookings.
- Booking cancellation is allowed only for the owning attendee when the booking is confirmed and has no used tickets. It is blocked after event start except for explicit cleanup of bookings affected by an organizer-cancelled event. Cancellation invalidates tickets and returns sold inventory exactly once.
- Event cancellation leaves booking history traceable but makes all issued tickets unusable for new check-in, even if a historical Booking record still reads `confirmed`. New checkout and check-in are rejected for cancelled events.
- M2/M4 must coordinate event cancellation with in-flight checkout so an event cancelled before completion cannot leave a newly usable booking; backend status checks without concurrency protection are insufficient.

## Manual and QR check-in

- **Manual check-in is mandatory.** M2 displays each ticket in the organizer booking/attendee list and supplies a **Mark as Used** action. The request uses M4's `ticketCode` in `POST /api/tickets/check-in`.
- **QR scanning is the selected bonus.** M2 generates a verifiable ticket-specific QR representation of the M4-issued opaque ticket reference, supplies the attendee QR display component, and scans/decodes it for organizer use. M3 hosts the display component.
- Both routes invoke the same M4 check-in operation. It validates ownership, active (`published`) event, confirmed booking, correct ticket association, and `issued` ticket status, and atomically switches the ticket to `used` once. Repeated scans or manual actions cannot use a ticket twice.
- QR codes must not expose passwords, API keys or unnecessary attendee personal data. The QR scanner cannot report success without M4's backend confirmation.

## Flags and AI

- An attendee may report organizer misconduct using `cancelled_without_notice` or `misrepresented_event`. These are stored user reports, not system-verified findings; no notification or adjudication service is added.
- An organizer may submit `no_show` only for their own uncancelled event, after the event's agreed completion/grace threshold, and only for an attendee with genuine, non-cancelled booking(s). M5 must check **all** non-cancelled bookings for the attendee and event: any used Ticket makes a no-show report ineligible.
- Because the existing Event model has no `endsAt`, M1 and M5 must agree on a grace duration relative to `startsAt` before implementing no-show checks. This is an implementation policy, not an additional course feature.
- M5's AI summary reads only comments linked to the requested event and handles empty lists and provider errors safely. AI credentials remain server-side.

## Documentation status

The diagram above reflects the **existing canonical model fields**. The stock, cancellation, flagging and check-in rules describe behavior that feature owners still need to implement and test. The image file `database-schema.png` is retained from the shared repository baseline; use the live model code and this updated textual diagram when verifying fields.
