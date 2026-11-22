# Organizer Events Backend — M2

Phase 1 owner: **M2**, branch `feature/m2-organizer`.

Implement organizer-only Event creation, editing and cancellation; event-owner listing; TicketType creation. Respect canonical `Event.status` (`published` / `cancelled`), `TicketType.capacity` and `soldCount`, and the current `pricePiasters` field. M2 defines capacity but M4 owns inventory updates; coordinate capacity edits and event cancellation with M4 to prevent concurrent booking inconsistencies.

M2 also owns the **QR bonus adapter** (ticket-specific representation, decoding/verification), implemented in a separate M2-owned service/component using ticket references issued by M4. Do not change Booking/Ticket state in this module. Manual check-in uses M4's API and M2's UI in Phase 2.

See `docs/api-contract/openapi.yaml` and `docs/api-contract/ENDPOINT-OWNERS.md`. The existing router is only a starter slot until implemented.
