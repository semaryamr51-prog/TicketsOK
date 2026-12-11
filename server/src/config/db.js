import mongoose from 'mongoose';
import * as models from '../models/index.js';

export async function connectDatabase(uri) {
  if (!uri) throw new Error('MONGODB_URI is missing. See server/.env.example.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all(Object.values(models).map((model) => model.init()));
  console.log('MongoDB connected');
}
