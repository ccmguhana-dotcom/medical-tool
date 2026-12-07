import { Loader } from '@mantine/core';
import type { ReactNode } from 'react';
import { describeError, isApiError } from '@/shared/api/errors';
import { Button } from './Button';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="empty" role="status" aria-live="polite">
      <Loader size="sm" color="sky.7" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, title, onRetry }: { error: unknown; title?: string; onRetry?: () => void }) {
  const forbidden = isApiError(error) && error.kind === 'forbidden';
  return (
    <div className="empty" role="alert">
      <h2>{forbidden ? 'No permission' : (title ?? 'Could not load this')}</h2>
      <p>{describeError(error)}</p>
      {onRetry && !forbidden && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
