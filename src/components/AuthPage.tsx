import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AuthMode } from '../types/todo';
import {
  mapFirebaseAuthError,
  validateAuthForm,
  validateEmail,
} from '../utils/validation';
import { ThemeToggle } from './ThemeToggle';

interface AuthPageProps {
  initialMode: Extract<AuthMode, 'login' | 'signup'>;
}

export function AuthPage({ initialMode }: AuthPageProps) {
  const { logIn, signUp, logInWithGoogle, logInWithGitHub, sendPasswordReset } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email: string | null;
    password: string | null;
  }>({ email: null, password: null });
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [githubSubmitting, setGithubSubmitting] = useState(false);

  const signInTabRef = useRef<HTMLAnchorElement>(null);
  const signUpTabRef = useRef<HTMLAnchorElement>(null);

  const isSignup = initialMode === 'signup' && !resetMode;
  const activeMode: AuthMode = resetMode ? 'reset' : initialMode;

  const clearFeedback = () => {
    setFieldErrors({ email: null, password: null });
    setServerError(null);
    setResetSentTo(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setResetSentTo(null);

    if (resetMode) {
      const emailErr = validateEmail(email);
      setFieldErrors({ email: emailErr, password: null });
      if (emailErr) return;

      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setResetSentTo(email.trim());
      } catch (err) {
        setServerError(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const errors = validateAuthForm(email, password, activeMode);
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        await signUp(email, password);
      } else {
        await logIn(email, password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setResetSentTo(null);
    setGoogleSubmitting(true);
    try {
      await logInWithGoogle();
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(mapFirebaseAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleGitHubSignIn = async () => {
    setServerError(null);
    setResetSentTo(null);
    setGithubSubmitting(true);
    try {
      await logInWithGitHub();
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(mapFirebaseAuthError(err));
    } finally {
      setGithubSubmitting(false);
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      if (initialMode === 'login') {
        clearFeedback();
        navigate('/signup');
        window.setTimeout(() => signUpTabRef.current?.focus(), 0);
      } else {
        clearFeedback();
        navigate('/login');
        window.setTimeout(() => signInTabRef.current?.focus(), 0);
      }
    }
  };

  const isBusy = submitting || googleSubmitting;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to authentication form
      </a>

      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <CheckSquare
              className="h-5 w-5 text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              ClearList
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle compact />
            <Link
              to={initialMode === 'signup' ? '/login' : '/signup'}
              onClick={() => {
                setResetMode(false);
                clearFeedback();
              }}
              className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
            >
              {initialMode === 'signup' ? 'Sign in instead' : 'Create an account'}
            </Link>
          </div>
        </div>
      </header>

      <main
        id="auth-main"
        className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16"
      >
        <section
          aria-labelledby="auth-heading"
          className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm"
        >
          <div className="mb-6">
            <h1
              id="auth-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance"
            >
              {resetMode
                ? 'Reset your password'
                : isSignup
                  ? 'Create your account'
                  : 'Sign in to ClearList'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {resetMode
                ? 'Enter your account email and we will send you a password reset link.'
                : isSignup
                  ? 'Start organizing your personal task lists across any device.'
                  : 'Enter your email and password to view your task lists.'}
            </p>
          </div>

          {!resetMode && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 mb-6 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <Link
                ref={signInTabRef}
                to="/login"
                role="tab"
                aria-selected={!isSignup}
                onClick={clearFeedback}
                onKeyDown={handleTabKeyDown}
                className={`min-h-10 flex items-center justify-center text-sm font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  !isSignup
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Sign in
              </Link>
              <Link
                ref={signUpTabRef}
                to="/signup"
                role="tab"
                aria-selected={isSignup}
                onClick={clearFeedback}
                onKeyDown={handleTabKeyDown}
                className={`min-h-10 flex items-center justify-center text-sm font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSignup
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Create account
              </Link>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-3 text-sm text-red-800 dark:text-red-300"
            >
              <AlertCircle
                className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{serverError}</span>
            </div>
          )}

          {resetSentTo && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-3 text-sm text-emerald-800 dark:text-emerald-300"
            >
              <CheckCircle2
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Password reset instructions sent to{' '}
                <strong className="font-semibold">{resetSentTo}</strong>. Check
                your inbox and spam folder.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Email address
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: null }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? 'auth-email-error' : undefined
                }
                placeholder="you@example.com"
                disabled={isBusy}
                className={`w-full min-h-11 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border rounded-lg transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 disabled:bg-slate-50 dark:disabled:bg-slate-900 ${
                  fieldErrors.email
                    ? 'border-red-500 dark:border-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.email && (
                <p
                  id="auth-email-error"
                  className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Password
                  </label>
                  {!isSignup && (
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(true);
                        clearFeedback();
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded whitespace-nowrap"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: null }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password ? 'auth-password-error' : undefined
                    }
                    placeholder={
                      isSignup ? 'At least 6 characters' : 'Enter your password'
                    }
                    disabled={isBusy}
                    className={`w-full min-h-11 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border rounded-lg transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 disabled:bg-slate-50 dark:disabled:bg-slate-900 ${
                      fieldErrors.password
                        ? 'border-red-500 dark:border-red-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p
                    id="auth-password-error"
                    className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    {fieldErrors.password}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-11 mt-2 px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {resetMode
                ? submitting
                  ? 'Sending reset link...'
                  : 'Send reset link'
                : isSignup
                  ? submitting
                    ? 'Creating account...'
                    : 'Create account'
                  : submitting
                    ? 'Signing in...'
                    : 'Sign in'}
            </button>
          </form>

          {resetMode ? (
            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  clearFeedback();
                }}
                className="w-full min-h-10 inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to sign in</span>
              </button>
            </div>
          ) : (
            <div className="mt-5">
              <div className="relative flex items-center py-2">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="shrink-0 mx-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                  or
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isBusy}
                className="w-full min-h-11 mt-2 px-4 py-2.5 inline-flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap"
              >
                {googleSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>
                  {googleSubmitting ? 'Connecting...' : 'Continue with Google'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleGitHubSignIn}
                disabled={isBusy}
                className="w-full min-h-11 mt-2.5 px-4 py-2.5 inline-flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap"
              >
                {githubSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg
                    className="h-4 w-4 shrink-0 fill-current"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"
                    />
                  </svg>
                )}
                <span>
                  {githubSubmitting ? 'Connecting...' : 'Continue with GitHub'}
                </span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
