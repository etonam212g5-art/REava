import React from 'react';
import ReactDOM from 'react-dom/client';
import '@reava/core/styles.css';
import './alarm.css';
import { AlarmApp } from './AlarmApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="h-[100dvh] w-screen overflow-hidden">
      <AlarmApp />
    </div>
  </React.StrictMode>
);
