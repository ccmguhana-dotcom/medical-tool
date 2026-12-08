import type { ClinicFilters } from '@/features/clinics/filters';

export const queryKeys = {
  session: ['session'] as const,
  clinics: {
    all: ['clinics'] as const,
    list: (filters: ClinicFilters) => ['clinics', 'list', filters] as const,
    detail: (id: string) => ['clinics', 'detail', id] as const,
    duplicates: (input: object) => ['clinics', 'duplicates', input] as const,
    adminIdentity: (input: object) => ['clinics', 'admin-identity', input] as const,
  },
  plans: {
    all: ['plans'] as const,
    list: ['plans', 'list'] as const,
    detail: (id: string) => ['plans', 'detail', id] as const,
  },
  audit: {
    all: ['audit'] as const,
    list: (params: { clinic: string; page: number }) => ['audit', 'list', params] as const,
    forClinic: (clinicId: string) => ['audit', 'clinic', clinicId] as const,
  },
};
