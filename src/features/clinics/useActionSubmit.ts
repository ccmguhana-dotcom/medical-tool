import { notifications } from '@mantine/notifications';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import { useSubmitLock } from '@/shared/lib/useSubmitLock';
import { applyServerError } from '@/shared/ui/serverErrors';
import type { ClinicDetail } from './schemas';

/**
 * Runs a clinic mutation once per submit (extra clicks/Enters while it runs are ignored), shows the server's
 * field messages next to their inputs, and shows the success toast ONLY after the server said yes.
 */
export function useActionSubmit<V, F extends FieldValues = FieldValues>(opts: {
  mutation: UseMutationResult<ClinicDetail, Error, V>;
  success: string | ((clinic: ClinicDetail) => string);
  onDone?: () => void;
  setError?: UseFormSetError<F>;
  fieldMap?: Record<string, FieldPath<F>>;
}) {
  const [error, setMessage] = useState<string | null>(null);
  const once = useSubmitLock();
  const { mutation } = opts;

  const submit = (payload: V) =>
    once(async () => {
      setMessage(null);
      try {
        const clinic = await mutation.mutateAsync(payload);
        notifications.show({ message: typeof opts.success === 'function' ? opts.success(clinic) : opts.success, autoClose: 4500 });
        opts.onDone?.();
      } catch (e) {
        setMessage(opts.setError ? applyServerError(e, opts.setError, opts.fieldMap) : applyServerError(e, (() => {}) as UseFormSetError<FieldValues>));
      }
    });
  return { submit, error, pending: mutation.isPending };
}

