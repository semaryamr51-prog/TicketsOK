import React from 'react';
import TicketQR from '../../../../shared/TicketQR.jsx';

export default function TicketQRSlot({ ticket, booking }) {
  const ticketCode = typeof ticket?.ticketCode === 'string' ? ticket.ticketCode : '';
  let message = '';
  if (ticket?.status === 'used' || ticket?.checkedInAt) message = 'This ticket has already been checked in.';
  else if (ticket?.status === 'void') message = 'This ticket is invalid because it was cancelled.';
  else if (booking?.status === 'cancelled') message = 'This booking is cancelled. Its tickets cannot be used.';
  else if (booking?.event?.status === 'cancelled') message = 'This event is cancelled. Its tickets cannot be used.';
  else if (!ticketCode.trim()) message = 'QR code unavailable: the ticket code is missing.';
  else if (ticket?.status !== 'issued' || booking?.status !== 'confirmed' || booking?.event?.status !== 'published') message = 'QR code unavailable for this ticket.';

  return (
    <div className="m4-ticket-qr" aria-label={ticketCode ? `Ticket ${ticketCode}` : 'Ticket QR unavailable'}>
      {message ? <p className="m4-muted" role="status">{message}</p> : <TicketQR ticketCode={ticketCode} />}
      {ticketCode && <code className="m4-ticket-code">{ticketCode}</code>}
    </div>
  );
}
