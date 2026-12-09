import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DetachedTimerWindow } from './components/DetachedTimerWindow.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LocalProfileProvider } from './context/LocalProfileContext.tsx';
import './index.css';

const isDetachedTimerRoute =
  typeof window !== 'undefined' && window.location.hash === '#desktop-timer';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isDetachedTimerRoute ? (
      <DetachedTimerWindow />
    ) : (
      <LocalProfileProvider>
        <App />
      </LocalProfileProvider>
    )}
  </ErrorBoundary>
);


