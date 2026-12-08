import { useState } from 'react';
import { Button } from '@/shared/ui/Button';

/** Copies the Clinic ID. Reports success only when the browser really copied it. */
export function CopyClinicId({ clinicCode, label }: { clinicCode: string; label: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(clinicCode);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };
  return (
    <>
      <Button type="button" variant="secondary" className="small" aria-label="Copy Clinic ID" onClick={() => void copy()}>
        {label}
      </Button>
      <span role="status" className="muted">
        {result === 'copied' && 'Copied'}
        {result === 'failed' && 'Could not copy. Select the ID and copy it manually.'}
      </span>
    </>
  );
}
