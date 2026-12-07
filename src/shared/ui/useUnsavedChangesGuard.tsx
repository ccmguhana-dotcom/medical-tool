import { useEffect, useRef, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import { Button } from './Button';
import { ConsoleModal } from './ConsoleModal';

/**
 * Warns before leaving a form that has unsaved edits: in-app navigation (links, back/forward) shows a
 * confirmation dialog, and closing the tab uses the browser's own prompt.
 * Call `allowLeave()` right before navigating away after a successful save.
 */
export function useUnsavedChangesGuard(dirty: boolean): { dialog: ReactNode; allowLeave: () => void } {
  const allowed = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (allowed.current) return;
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const dialog =
    blocker.state === 'blocked' ? (
      <ConsoleModal title="Leave without saving?" onClose={() => blocker.reset()}>
        <p>You have changes that are not saved. If you leave now, they will be lost.</p>
        <div className="actions">
          <Button variant="secondary" onClick={() => blocker.reset()}>
            Stay on this page
          </Button>
          <Button variant="danger" onClick={() => blocker.proceed()}>
            Leave without saving
          </Button>
        </div>
      </ConsoleModal>
    ) : null;

  return {
    dialog,
    allowLeave: () => {
      allowed.current = true;
    },
  };
}
