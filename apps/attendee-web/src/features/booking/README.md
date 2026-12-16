# Attendee checkout and bookings — M3 and M4

**M3** provides ticket selection, quantity and simulated checkout. The authenticated client submits `POST /api/bookings` and opens `/bookings/:bookingId` using the returned booking ID. M4's backend checks availability and prices, reserves inventory and issues tickets.

**M4** provides My Bookings (`/bookings`), booking details, eligible cancellation and My Tickets (`/tickets`). The UI joins the attendee's bookings with event and ticket-type data. It formats stored booking and cancellation timestamps locally and shows a dash when a date is missing.

Each eligible issued ticket uses the shared QR renderer and M2's signed payload endpoint. Used, void or cancelled tickets show their status. See the [booking API and inventory rules](../../../../../server/src/modules/booking/README.md).
