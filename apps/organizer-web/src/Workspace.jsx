import React from 'react';
import { Alert } from './components/ui.jsx';
import EventBookings from './features/checkin/EventBookings.jsx';
import QrScanner from './features/checkin/QrScanner.jsx';
import EventForm from './features/events/EventForm.jsx';
import EventManage from './features/events/EventManage.jsx';
import EventsList from './features/events/EventsList.jsx';
import { matchRoute, useHashRoute } from './lib/useHashRoute.js';

const TABS = [
  { href: '#/events', label: 'My events', names: ['list', 'manage', 'edit', 'bookings'] },
  { href: '#/events/new', label: 'Create event', names: ['create'] },
  { href: '#/scan', label: 'Scan QR', names: ['scan'] },
];

function Screen({ route, navigate }) {
  switch (route.name) {
    case 'list': return <EventsList />;
    case 'create': return <EventForm navigate={navigate} />;
    case 'edit': return <EventForm eventId={route.eventId} navigate={navigate} />;
    case 'manage': return <EventManage eventId={route.eventId} />;
    case 'bookings': return <EventBookings eventId={route.eventId} />;
    case 'scan': return <QrScanner />;
    default: return <Alert kind="error">This page does not exist. <a href="#/events">Go to my events</a></Alert>;
  }
}

export default function Workspace() {
  const { path, navigate } = useHashRoute();
  const route = matchRoute(path);
  return (
    <div className="org-workspace">
      <nav className="org-tabs" aria-label="Organizer navigation">
        {TABS.map((tab) => (
          <a key={tab.href} href={tab.href} className={`org-tab${tab.names.includes(route.name) ? ' org-tab-active' : ''}`} aria-current={tab.names.includes(route.name) ? 'page' : undefined}>{tab.label}</a>
        ))}
      </nav>
      <Screen key={path} route={route} navigate={navigate} />
    </div>
  );
}
