import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const commentSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  attendeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
}, { timestamps: true, versionKey: false });
export const Comment = model('Comment', commentSchema);
