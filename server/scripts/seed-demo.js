import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDatabase } from '../src/config/db.js';
import { config } from '../src/config/env.js';
import { User, Event, TicketType, Booking, Ticket, Comment, Rating } from '../src/models/index.js';

async function run() {
  if (!config.mongoUri) throw new Error('Configure server/.env first');
  await connectDatabase(config.mongoUri);
  const passwordHash = await bcrypt.hash('DemoOnly123!', 12); // local/dev only: replace immediately
  const owner = await User.findOneAndUpdate({ email: 'organizer@example.test' }, { $setOnInsert: { fullName: 'Demo Organizer', email: 'organizer@example.test', passwordHash, role: 'organizer' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  const attendee = await User.findOneAndUpdate({ email: 'attendee@example.test' }, { $setOnInsert: { fullName: 'Demo Attendee', email: 'attendee@example.test', passwordHash, role: 'attendee' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  let event = await Event.findOne({ organizerId: owner.id, title: 'Cairo Tech Meetup' });
  if (!event) event = await Event.create({ organizerId: owner.id, title: 'Cairo Tech Meetup', description: 'Technology talks and networking', category: 'Technology', startsAt: '2027-02-01T18:00:00Z', venue: 'Cairo Convention Hall', imageUrl: 'https://placehold.co/900x500/png?text=Tickets+OK' });
  let type = await TicketType.findOne({ eventId: event.id, name: 'General' });
  if (!type) type = await TicketType.create({ eventId: event.id, name: 'General', pricePiasters: 25000, capacity: 80, soldCount: 2 });
  await TicketType.findOneAndUpdate({ eventId: event.id, name: 'VIP' }, { $setOnInsert: { eventId: event.id, name: 'VIP', pricePiasters: 60000, capacity: 20, soldCount: 0 } }, { upsert: true, setDefaultsOnInsert: true });
  let booking = await Booking.findOne({ attendeeId: attendee.id, eventId: event.id, ticketTypeId: type.id });
  if (!booking) booking = await Booking.create({ attendeeId: attendee.id, eventId: event.id, ticketTypeId: type.id, quantity: 2, unitPricePiasters: 25000, totalPiasters: 50000, status: 'confirmed' });
  const count = await Ticket.countDocuments({ bookingId: booking.id });
  if (count === 0) await Ticket.insertMany(Array.from({ length: 2 }, () => ({ bookingId: booking.id, eventId: event.id, ticketTypeId: type.id, ticketCode: `TK_${randomBytes(24).toString('base64url')}` })));
  await Rating.findOneAndUpdate({ attendeeId: attendee.id, eventId: event.id }, { $setOnInsert: { attendeeId: attendee.id, eventId: event.id, score: 5 } }, { upsert: true });
  if (!await Comment.exists({ attendeeId: attendee.id, eventId: event.id, text: 'Great lineup!' })) await Comment.create({ attendeeId: attendee.id, eventId: event.id, text: 'Great lineup!' });
  console.log('DEVELOPMENT SEED COMPLETE — demo accounts: organizer@example.test and attendee@example.test / DemoOnly123!');
}
run().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => mongoose.disconnect());
