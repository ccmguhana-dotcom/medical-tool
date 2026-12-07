import type { ClinicFilters } from '@/features/clinics/filters';

export const queryKeys = {
  session: ['session'] as const,
  clinics: {
    all: ['clinics'] as const,
    list: (filters: ClinicFilters) => ['clinics', 'list', filters] as const,
    detail: (id: string) => ['clinics', 'detail', id] as const,
  },
  plans: { options: ['plans', 'options'] as const },
};
