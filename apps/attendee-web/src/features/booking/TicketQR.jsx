import React from 'react';

export default function TicketQRSlot({ ticket }) {
  return (
    <div className="qr-slot" aria-label={`QR placeholder for ticket ${ticket.ticketCode}`}>
      <span className="muted">QR shown by M2 component</span>
      <code className="ticket-code">{ticket.ticketCode}</code>
    </div>
  );
}