import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  // NOTE: No StrictMode: its dev-only double-run of effects would call initMeeting twice,
  // initialising two RealtimeKit clients with the same participant token.
  <App />
);
