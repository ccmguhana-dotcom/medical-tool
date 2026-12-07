import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import { describeError, isApiError } from '@/shared/api/errors';

/**
 * Puts the server's per-field messages next to their inputs and returns the text for the form-level message.
 * `fieldMap` maps request field names ("admin.email") to form field names ("adminEmail").
 */
export function applyServerError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fieldMap: Record<string, FieldPath<T>> = {}): string {
  if (isApiError(error)) {
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      setError(fieldMap[field] ?? (field as FieldPath<T>), { type: 'server', message });
    }
    if (error.kind === 'validation') return error.message;
  }
  return describeError(error);
}
