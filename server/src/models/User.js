import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const userSchema = new Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: ['organizer', 'attendee'], immutable: true },
}, { timestamps: true, versionKey: false });
export const User = model('User', userSchema);
