import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ticketSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true, immutable: true },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true, immutable: true },
  ticketTypeId: { type: Schema.Types.ObjectId, ref: 'TicketType', required: true, immutable: true },
  ticketCode: { type: String, unique: true, required: true, immutable: true },
  status: { type: String, enum: ['issued', 'used', 'void'], default: 'issued' },
  checkedInAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });
export const Ticket = model('Ticket', ticketSchema);
