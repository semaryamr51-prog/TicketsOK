import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const flagSchema = new Schema({
  reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reportedUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', default: null },
  direction: { type: String, required: true, enum: ['attendee_to_organizer', 'organizer_to_attendee'] },
  reason: { type: String, required: true, enum: ['cancelled_without_notice', 'misrepresented_event', 'no_show'] },
  details: { type: String, trim: true, maxlength: 1200, default: '' },
}, { timestamps: true, versionKey: false });
export const Flag = model('Flag', flagSchema);
