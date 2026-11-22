import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ratingSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  attendeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  score: { type: Number, required: true, min: 1, max: 5, validate: Number.isSafeInteger },
}, { timestamps: true, versionKey: false });
ratingSchema.index({ eventId: 1, attendeeId: 1 }, { unique: true });
export const Rating = model('Rating', ratingSchema);
