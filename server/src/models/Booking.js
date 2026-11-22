import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const bookingSchema = new Schema({
  attendeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true, immutable: true },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true, immutable: true },
  ticketTypeId: { type: Schema.Types.ObjectId, ref: 'TicketType', required: true, immutable: true },
  quantity: { type: Number, required: true, min: 1, max: 20, validate: Number.isSafeInteger },
  unitPricePiasters: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  totalPiasters: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed', index: true },
  cancelledAt: { type: Date, default: null },
  checkoutMethod: { type: String, enum: ['simulated'], default: 'simulated' },
}, { timestamps: true, versionKey: false });
bookingSchema.index({ eventId: 1, attendeeId: 1 });
export const Booking = model('Booking', bookingSchema);
