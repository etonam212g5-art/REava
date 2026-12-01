import React from 'react';
import ReactDOM from 'react-dom/client';
import '@reava/core/styles.css';
import { OfficeApp } from './OfficeApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="h-screen w-screen overflow-hidden">
      <OfficeApp />
    </div>
  </React.StrictMode>
);
