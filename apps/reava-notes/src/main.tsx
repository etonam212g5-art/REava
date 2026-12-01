import React from 'react';
import ReactDOM from 'react-dom/client';
import '@reava/core/styles.css';
import { NotesApp } from './NotesApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="h-screen w-screen overflow-hidden">
      <NotesApp />
    </div>
  </React.StrictMode>
);
