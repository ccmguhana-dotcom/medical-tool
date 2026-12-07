import type { ClinicStatus } from './schemas';

/** "Read-only" -> "status-readonly", matching the reference CSS. */
export const statusClass = (status: ClinicStatus): string => `status-${status.toLowerCase().replace('-', '')}`;
