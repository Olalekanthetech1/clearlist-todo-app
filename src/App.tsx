/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, type ReactNode } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';

const AuthPage = lazy(() =>
  import('./components/AuthPage').then((module) => ({ default: module.AuthPage }))
);
const WorkspacePage = lazy(() =>
  import('./components/WorkspacePage').then((module) => ({
    default: module.WorkspacePage,
  }))
);
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

function AuthLoadingScreen() {
  return (
    <main
      className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6"
      aria-busy="true"
      aria-label="Checking session"
    >
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
      </div>
    </main>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<AuthLoadingScreen />}>
              <Routes>
              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <AuthPage initialMode="login" />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/signup"
                element={
                  <PublicOnlyRoute>
                    <AuthPage initialMode="signup" />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/"
                element={
                  <RequireAuth>
                    <WorkspacePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/lists/:listId"
                element={
                  <RequireAuth>
                    <WorkspacePage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
