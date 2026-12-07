import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/api/queryKeys';
import { fetchClinic, fetchClinics } from './api';
import type { ClinicFilters } from './filters';

export const useClinics = (filters: ClinicFilters) =>
  useQuery({
    queryKey: queryKeys.clinics.list(filters),
    queryFn: ({ signal }) => fetchClinics(filters, signal),
    placeholderData: keepPreviousData,
  });

export const useClinic = (id: string) =>
  useQuery({
    queryKey: queryKeys.clinics.detail(id),
    queryFn: ({ signal }) => fetchClinic(id, signal),
  });
