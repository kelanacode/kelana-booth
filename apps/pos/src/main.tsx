import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';

// Guests only download the order page, staff only the cash register.
const isGuest = /^\/(po|pesanan)(\/|$)/.test(window.location.pathname);
const Page = React.lazy(() => (isGuest ? import('./screens/GuestOrder') : import('./App')).then((m) => ({ default: m.default })));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <React.Suspense fallback={<div className="splash" />}>
      <Page />
    </React.Suspense>
  </React.StrictMode>,
);
