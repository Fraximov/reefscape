import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const SharedLayout = lazy(() => import('./components/ui/SharedLayout').then((module) => ({ default: module.SharedLayout })));
const appPath = location.pathname.slice(import.meta.env.BASE_URL.length - 1);
const share = appPath.match(/^\/share\/([^/]+)\/?$/);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {share ? (
      <Suspense fallback={<p className="studio" role="status">Opening shared reef…</p>}><SharedLayout token={share[1]} /></Suspense>
    ) : <App />}
  </StrictMode>,
);
