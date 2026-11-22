import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const eventSchema = new Schema({
  organizerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  category: { type: String, required: true, trim: true, maxlength: 60, index: true },
  startsAt: { type: Date, required: true, index: true },
  venue: { type: String, required: true, trim: true, maxlength: 240 },
  imageUrl: { type: String, required: true, trim: true },
  status: { type: String, enum: ['published', 'cancelled'], default: 'published', index: true },
  cancelledAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });
export const Event = model('Event', eventSchema);
