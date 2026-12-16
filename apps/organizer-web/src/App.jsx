import React from 'react';
import AuthApp from '../../shared/AuthApp.jsx';
import Workspace from './Workspace.jsx';

export default function App() {
  return <AuthApp role="organizer"><Workspace /></AuthApp>;
}
