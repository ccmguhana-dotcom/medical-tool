import type { UseMutationResult } from '@tanstack/react-query';
import type { FormEventHandler, ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { ConsoleModal } from '@/shared/ui/ConsoleModal';
import { FormError } from '@/shared/ui/form';
import { useActionSubmit } from './useActionSubmit';
import type { ClinicDetail } from './schemas';

interface Props {
  title: string;
  submitLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

/** The shell shared by every clinic action: a titled dialog, a form, an error line, a submit and a Cancel button. */
export function ActionDialog({ title, submitLabel, pendingLabel, danger, pending, error, onClose, onSubmit, children }: Props) {
  return (
    <ConsoleModal title={title} onClose={onClose} busy={pending}>
      <form onSubmit={onSubmit} noValidate>
        {children}
        <FormError message={error} />
        <div className="actions">
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={pending}>
            {pending ? (pendingLabel ?? 'Saving…') : submitLabel}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
        </div>
      </form>
    </ConsoleModal>
  );
}

/** Confirmation for actions without input (suspend, reactivate, resend invite, reset admin access). */
export function ConfirmDialog<V>({
  title, text, action, danger, mutation, payload, success, onClose,
}: { title: string; text: ReactNode; action: string; danger?: boolean; mutation: UseMutationResult<ClinicDetail, Error, V>; payload: V; success: string; onClose: () => void }) {
  const { submit, error, pending } = useActionSubmit({ mutation, success, onDone: onClose });
  return (
    <ActionDialog
      title={title}
      submitLabel={action}
      pendingLabel="Working…"
      danger={danger}
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(payload);
      }}
    >
      <p>{text}</p>
    </ActionDialog>
  );
}
