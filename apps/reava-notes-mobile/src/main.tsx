import React from 'react';
import ReactDOM from 'react-dom/client';
import '@reava/core/styles.css';
import { NotesMobileApp } from './NotesMobileApp';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="h-[100dvh] w-screen overflow-hidden">
      <NotesMobileApp />
    </div>
  </React.StrictMode>
);
