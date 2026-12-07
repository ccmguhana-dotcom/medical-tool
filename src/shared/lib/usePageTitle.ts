import { useEffect } from 'react';

export function usePageTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Platform Console`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
