import React from 'react';
import RatingsPanel from './RatingsPanel.jsx';
import CommentsPanel from './CommentsPanel.jsx';
import CommentSummary from './CommentSummary.jsx';
import FlagOrganizer from './FlagOrganizer.jsx';
import './feedback.css';

export default function EventFeedback({ eventId, organizerId, bookingId, showFlag = true }) {
  if (!eventId) return null;
  return (
    <div className="fb-root" key={eventId}>
      <h2 className="fb-title">Feedback</h2>
      <RatingsPanel eventId={eventId} />
      <CommentSummary eventId={eventId} />
      <CommentsPanel eventId={eventId} />
      {showFlag && <FlagOrganizer eventId={eventId} organizerId={organizerId} bookingId={bookingId} />}
    </div>
  );
}
