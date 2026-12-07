import { Modal } from '@mantine/core';
import type { ReactNode } from 'react';

/** The reference's <dialog>: title, a "Close" link, Esc to close, focus kept inside and returned to the opener. */
export function ConsoleModal({
  title, onClose, children, size = 520, busy = false, closeOnEscape = true, label,
}: { title: string; onClose: () => void; children: ReactNode; size?: number; busy?: boolean; closeOnEscape?: boolean; label?: string }) {
  return (
    <Modal
      opened
      onClose={busy ? () => {} : onClose}
      title={title}
      size={size}
      centered
      closeOnEscape={closeOnEscape && !busy}
      closeOnClickOutside={!busy}
      trapFocus
      returnFocus
      overlayProps={{ color: '#10243a', backgroundOpacity: 0.35 }}
      closeButtonProps={{ children: 'Close', 'aria-label': label ?? `Close ${title}`, disabled: busy }}
      classNames={{ content: 'modal-content', header: 'modal-header', title: 'modal-title', close: 'modal-close', body: 'modal-body' }}
    >
      {children}
    </Modal>
  );
}
