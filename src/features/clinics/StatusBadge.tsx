import { Icon } from '@/shared/ui/Icon';
import type { ClinicStatus } from './schemas';
import { statusClass } from './statusClass';

export function StatusBadge({ status }: { status: ClinicStatus }) {
  return (
    <span className={`status ${statusClass(status)}`}>
      <Icon name={status} size={15} />
      {status}
    </span>
  );
}
