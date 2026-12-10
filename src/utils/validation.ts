import type { AuthMode, TaskCategory } from '../types/todo';

// Synchronized with firebase-blueprint.json
export const LIST_NAME_MIN_LENGTH = 1;
export const LIST_NAME_MAX_LENGTH = 100;
export const LIST_DESCRIPTION_MAX_LENGTH = 500;
export const ITEM_TEXT_MIN_LENGTH = 1;
export const ITEM_TEXT_MAX_LENGTH = 500;
export const DUE_DATE_LENGTH = 10;
export const DUE_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const ID_MAX_LENGTH = 128;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PASSWORD_MIN_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= ID_MAX_LENGTH &&
    ID_PATTERN.test(id)
  );
}

export function validateEmail(rawEmail: string): string | null {
  const email = rawEmail.trim();
  if (!email) {
    return 'Email address is required.';
  }
  if (!EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address (for example, name@example.com).';
  }
  return null;
}

export function validatePassword(password: string, mode: AuthMode): string | null {
  if (mode === 'reset') {
    return null;
  }
  if (!password) {
    return 'Password is required.';
  }
  if (mode === 'signup' && password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  return null;
}

export function validateAuthForm(
  email: string,
  password: string,
  mode: AuthMode
): { email: string | null; password: string | null } {
  return {
    email: validateEmail(email),
    password: validatePassword(password, mode),
  };
}

export function validateListName(rawName: string): {
  valid: boolean;
  value: string;
  error: string | null;
} {
  const value = rawName.trim();
  if (value.length < LIST_NAME_MIN_LENGTH) {
    return {
      valid: false,
      value,
      error: 'List name cannot be empty.',
    };
  }
  if (value.length > LIST_NAME_MAX_LENGTH) {
    return {
      valid: false,
      value,
      error: `List name must be ${LIST_NAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, value, error: null };
}

export function validateListDescription(
  rawDescription: string | null | undefined
): { valid: boolean; value: string | null; error: string | null } {
  const value = typeof rawDescription === 'string' ? rawDescription.trim() : '';
  if (value.length > LIST_DESCRIPTION_MAX_LENGTH) {
    return {
      valid: false,
      value,
      error: `List description must be ${LIST_DESCRIPTION_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, value: value || null, error: null };
}

export function validateItemText(rawText: string): {
  valid: boolean;
  value: string;
  error: string | null;
} {
  const value = rawText.trim();
  if (value.length < ITEM_TEXT_MIN_LENGTH) {
    return {
      valid: false,
      value,
      error: 'Task description cannot be empty.',
    };
  }
  if (value.length > ITEM_TEXT_MAX_LENGTH) {
    return {
      valid: false,
      value,
      error: `Task description must be ${ITEM_TEXT_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, value, error: null };
}

export function validateCategory(rawCategory: string | null | undefined): TaskCategory {
  const ALLOWED_CATEGORIES: TaskCategory[] = [
    'General',
    'Work',
    'Personal',
    'Shopping',
    'Finance',
    'Health',
  ];
  if (!rawCategory) return 'General';
  const trimmed = rawCategory.trim() as TaskCategory;
  return ALLOWED_CATEGORIES.includes(trimmed) ? trimmed : 'General';
}

export function validateDueDate(rawDate: string | null | undefined): {
  valid: boolean;
  value: string | null;
  error: string | null;
} {
  if (rawDate === null || rawDate === undefined) {
    return { valid: true, value: null, error: null };
  }
  const trimmed = rawDate.trim();
  if (!trimmed) {
    return { valid: true, value: null, error: null };
  }
  if (trimmed.length !== DUE_DATE_LENGTH || !DUE_DATE_PATTERN.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Due date must use YYYY-MM-DD format.',
    };
  }

  const [yearStr, monthStr, dayStr] = trimmed.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid calendar due date.',
    };
  }

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid calendar due date.',
    };
  }

  return { valid: true, value: trimmed, error: null };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/weak-password':
      return `Password is too weak. Choose a password with at least ${PASSWORD_MIN_LENGTH} characters.`;
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication yet. Enable it under Authentication → Sign-in method in the Firebase Console.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication service. Check your connection and try again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Authentication failed. Please try again.';
  }
}

export function parseUserFriendlyError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'You do not have permission to access or modify this data.';
        }
        return parsed.error;
      }
    } catch {
      // Not JSON, return standard error message
    }
    if (error.message.trim()) {
      return error.message;
    }
  }
  return fallback;
}
