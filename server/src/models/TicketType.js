import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ticketTypeSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  pricePiasters: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  capacity: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  soldCount: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
}, { timestamps: true, versionKey: false });
ticketTypeSchema.index({ eventId: 1, name: 1 }, { unique: true });
// M4: update soldCount with an atomic capacity guard; UI checks alone are unsafe.
export const TicketType = model('TicketType', ticketTypeSchema);
