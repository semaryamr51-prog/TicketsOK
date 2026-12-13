import React from 'react';

const modules = import.meta.glob('./FlagAttendee.jsx', { eager: true });
const FlagAttendee = modules['./FlagAttendee.jsx']?.default;

export default function FlagAttendeeSlot(props) {
  if (!FlagAttendee) return null;
  return <FlagAttendee {...props} />;
}
