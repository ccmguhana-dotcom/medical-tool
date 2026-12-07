import type { ReactNode } from 'react';
import { usePageTitle } from '@/shared/lib/usePageTitle';

export function PageTitle({ text, children }: { text: string; children?: ReactNode }) {
  usePageTitle(text);
  return (
    <div className="title">
      <h1>{text}</h1>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}
