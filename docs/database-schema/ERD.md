# Tickets OK — Canonical Database ERD (M1)

```mermaid
erDiagram
    USER ||--o{ EVENT : organizes
    USER ||--o{ BOOKING : makes
    EVENT ||--|{ TICKET_TYPE : offers
    EVENT ||--o{ BOOKING : receives
    TICKET_TYPE ||--o{ BOOKING : selected_in
    BOOKING ||--|{ TICKET : issues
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
      string email UK
      string passwordHash
      enum role "organizer|attendee"
      string fullName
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
    }
    TICKET {
      ObjectId _id PK
      ObjectId bookingId FK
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
      enum direction
      enum reason
    }
```

Canonical Mongoose schemas live in `server/src/models/`. This document is the conceptual model; refer to code for all validators and timestamps.

## Reference and index policy

- MongoDB ObjectId references are used throughout. Models are canonical; do not create duplicate `User`, `Event`, or `Booking` schemas in feature modules.
- `User.email`, `Ticket.ticketCode`, and `Rating(eventId, attendeeId)` have uniqueness constraints. `TicketType(eventId, name)` is also unique.
- `TicketType.soldCount` means **currently confirmed/uncancelled sold quantity**, not lifetime sales, and is initially zero.
- Availability = `capacity - soldCount`. M4 must ensure it never becomes negative, including concurrent bookings.
- One Booking selects exactly one TicketType and quantity >= 1. One Booking generates one Ticket per quantity.
- M2 owns event and ticket-type creation; M4 owns soldCount, Booking and Ticket lifecycle.
- For SQLite/PostgreSQL alternatives, consult M1 before changing this canonical design.

## Cross-module lifecycle decisions (proposed; sign off with M2/M4/M5)

1. **Published events only** can be booked. A cancelled event cannot be booked or checked into.
2. **Booking confirmation**: M4 rechecks event status, atomically increments ticket stock if enough capacity, saves booking and tickets in one MongoDB transaction.
3. **Booking cancellation**: M4 changes a confirmed booking to cancelled, voids remaining tickets and decrements the sold count **exactly once** in one transaction. Reject duplicate cancellation.
4. **Event cancellation**: M2 controls `Event.status=cancelled`; M4 invalidates confirmed bookings/tickets and handles stock rules in an agreed atomic workflow or compensating process. No real refund or emails.
5. **Check-in**: M4 verifies ticketCode, underlying event/booking validity and organizer ownership. Atomically transitions Ticket `issued` to `used` once. Never accept a reused/void ticket.
6. **No-show flag**: M5 verifies event ended, organizer owns event, booking is confirmed, and no linked Ticket is used. Do not auto-punish flagged people.
7. **Price** is stored in integer Egyptian piasters, not floating-point EGP (250.00 EGP -> 25000 piasters). Always snapshot the price onto the Booking.
8. **Date/time** is stored and returned as ISO 8601 UTC; frontends render users' local date/time.
9. **QR** should represent a long random opaque ticketCode (not a personal identifier) and is only validated server-side.
10. **Transactions** need a replica-set/Atlas cluster. A normal standalone MongoDB setup is insufficient to test the booking race properly.

These are team choices consistent with the uploaded plan, **not extra official course requirements**.
