import type { ReactNode, Ref } from 'react';
import { usePageTitle } from '@/shared/lib/usePageTitle';

export function PageTitle({ text, children, headingRef }: { text: string; children?: ReactNode; headingRef?: Ref<HTMLHeadingElement> }) {
  usePageTitle(text);
  return (
    <div className="title">
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
        {text}
      </h1>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}
